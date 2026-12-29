// Emails to staff about tickets (#154, baseline §1k): a new ticket, a customer's reply, and a reply that couldn't be
// delivered. Whatever causes one gives its news with what it saved, and the caller sends it afterwards
// (sendTicketNews), so a mail problem never loses a ticket. They come from ChatNow itself, not from the workspace, so
// they are in no outgoing_email row and use up none of its daily emails (#143, #145).
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { customer, message, outgoingEmail, ticket, ticketFile, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerName } from "@/features/customers/customers";
import { countStaffEmail } from "@/features/email-counts/staff-emails";
import { filesLine } from "@/features/files/file-rules";
import { workspaceLink } from "@/features/tenancy/links";
import { type MailDeps } from "@/features/customer-email/customer-email";
import { emailBody, oneLine, type Part } from "@/lib/email-body";
import { handOver } from "@/lib/hand-over";

/** Something that happened on a ticket that staff may want to know. by: the staff member who did it, who isn't told, or null. */
export type TicketNews = { ticketId: string } & (
  | { kind: "new_ticket"; by: string | null }
  /** messageId: the reply. */
  | { kind: "customer_reply"; messageId: string; by: string | null }
  /** emailId: the reply's email. reopened: whether that made the ticket Open. */
  | { kind: "undelivered"; emailId: string; reopened: boolean }
);

/** main: the main database, which knows the workspace's subdomain now. regionDbs: for counting them (#287). workspace.region: its data region, where these are sent from (#188), as they carry what a customer wrote. */
type StaffMailDeps = Pick<MailDeps, "mailer" | "pause"> & { main: MainDb; regionDbs: RegionDbs; db: WorkspaceDb; workspace: { id: string; region: string } };

const LAST_LINE = "You can't answer by replying to this email. To stop these emails, open Your details.";

/**
 * Emails the news to the ticket's assignee, or to every staff member when it has none: only those who switched it on in
 * "Your details", and never whoever did it themselves. Nothing goes for a ticket deleted meanwhile. Never throws for a mail
 * problem: one that can't go, after three tries, is logged, and the rest still go.
 */
export async function sendTicketNews(deps: StaffMailDeps, news: TicketNews): Promise<void> {
  const [about] = await deps.db
    .select({ number: ticket.number, subject: ticket.subject, assigneeId: ticket.assigneeId })
    .from(ticket)
    .where(and(eq(ticket.id, news.ticketId), isNull(ticket.deletedAt)));
  if (!about) return;
  const by = news.kind === "undelivered" ? null : news.by;
  const staff = await deps.db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(
      and(
        eq(user.ticketEmails, true),
        about.assigneeId ? eq(user.id, about.assigneeId) : undefined,
        by ? ne(user.id, by) : undefined,
      ),
    );
  if (staff.length === 0) return;
  const written = await write(deps.db, news, about);
  if (!written) return;

  const link = await workspaceLink(deps.main, deps.workspace.id, `/inbox/${news.ticketId}`);
  const content = {
    region: deps.workspace.region,
    subject: written.subject,
    ...emailBody([...written.parts, { button: "Open ticket", link }, LAST_LINE]),
    // Other systems don't answer it, and one forwarded to a helpdesk's address is held there, so no loop starts (#150).
    headers: { "Auto-Submitted": "auto-generated" },
  };
  const counting: Promise<void>[] = [];
  for (const { id, email } of staff) {
    try {
      const taken = await handOver(deps, { to: email, ...content, idempotencyKey: `staff/${written.key}/${id}` });
      counting.push(countStaffEmail(deps, "staff", taken.id));
    } catch (error) {
      console.error(`Email to staff not sent (${news.kind}). Workspace:`, deps.workspace.id, String(error));
    }
  }
  // After the last one, so that counting holds none up.
  await Promise.all(counting);
}

/** The email's words (baseline §1k). key: names this news, and no other. Null when what it is about is gone. */
async function write(
  db: WorkspaceDb,
  news: TicketNews,
  { number, subject }: { number: number; subject: string },
): Promise<{ key: string; subject: string; parts: Part[] } | null> {
  if (news.kind === "undelivered") {
    const [email] = await db.select({ to: outgoingEmail.to, failed: outgoingEmail.failed }).from(outgoingEmail).where(eq(outgoingEmail.id, news.emailId));
    if (!email) return null;
    const failed = new Intl.ListFormat("en-GB").format(email.failed.length > 0 ? email.failed : [email.to]);
    return {
      key: `undelivered/${news.emailId}`,
      subject: `Your reply on #${number} couldn't be delivered`,
      parts: [
        `Your reply on #${number}, "${oneLine(subject)}", couldn't be delivered to ${failed}. Check the address is right.` +
          (news.reopened ? " The ticket is Open again." : ""),
      ],
    };
  }
  // A new ticket's is its first message.
  const [wrote] = await db
    .select({ id: message.id, body: message.body, name: customer.name, email: customer.email })
    .from(message)
    .innerJoin(customer, eq(message.customerId, customer.id))
    .where(news.kind === "customer_reply" ? eq(message.id, news.messageId) : eq(message.ticketId, news.ticketId))
    .orderBy(asc(message.createdAt))
    .limit(1);
  if (!wrote) return null;
  // Listed, never attached (#198).
  const files = await db.select({ name: ticketFile.name, size: ticketFile.size }).from(ticketFile).where(eq(ticketFile.messageId, wrote.id)).orderBy(asc(ticketFile.seq));
  const name = oneLine(customerName(wrote));
  return {
    key: `${news.kind}/${wrote.id}`,
    subject: news.kind === "customer_reply" ? `${name} replied on #${number}: ${oneLine(subject)}` : `New ticket #${number}: ${oneLine(subject)}`,
    // Someone with no name is their address, written once (owner, 26 Dec 2026).
    parts: [`${wrote.name ? `${name} (${wrote.email})` : wrote.email} wrote:`, wrote.body, ...(files.length > 0 ? [filesLine(files, "Open the ticket to see")] : [])],
  };
}
