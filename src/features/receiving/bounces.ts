// An email that couldn't be delivered (#151, EML-03, baseline §1k): the address doesn't exist, the mailbox refuses it, or
// the mail service no longer sends to it because an earlier one bounced. Its workspace is the one whose built-in address
// it came from. A reply's line then says so, and its ticket goes back to Open. A confirm email's or a receipt's is only
// recorded: it shows nowhere.
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { outgoingEmail, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { reopenUndelivered } from "@/features/tickets/tickets";
import { isSendingNow, markBounced, subdomainOfAddress } from "@/features/workspace-mail/workspace-mail";
import { findPublicWorkspace } from "@/features/workspaces/workspaces";
import type { UndeliveredEmail } from "@/lib/mailer";
import type { ReceivingDeps } from "./receiving";

/**
 * The workspace whose email it was, and the address it was for. again: it was known before, and nothing changed. news: to
 * email staff now (sendTicketNews, #154), or null when it was known, wasn't a reply, or its ticket is deleted.
 */
export type Bounced = { workspace: { id: string; name: string }; db: WorkspaceDb; to: string; again: boolean; news: TicketNews | null };

/** The workspace with this built-in address, or null. */
async function workspaceOf({ accounts, workspaces }: ReceivingDeps, address: string) {
  const subdomain = subdomainOfAddress(address);
  return subdomain ? findPublicWorkspace({ db: accounts, workspaces }, subdomain) : null;
}

/**
 * Records that an email couldn't be delivered. Null, with nothing changed, for one that this workspace never sent. Throws
 * when that can't be told yet, as an email is being sent whose ID isn't saved: the mail service then tells us again.
 */
export async function receiveBounce(deps: ReceivingDeps, { serviceId, from }: UndeliveredEmail): Promise<Bounced | null> {
  const found = await workspaceOf(deps, from);
  if (!found) return null;
  const db = await found.openDb();
  const [email] = await db.select().from(outgoingEmail).where(eq(outgoingEmail.serviceId, serviceId));
  if (!email) {
    if (await isSendingNow(db)) throw new Error("A bounce came while an email was being sent, which may be the one it is about.");
    return null;
  }
  const outcome = await db.transaction(async (tx): Promise<Pick<Bounced, "again" | "news">> => {
    // The ticket before its email, the order everything else locks them in.
    if (email.ticketId) await tx.select({ id: ticket.id }).from(ticket).where(eq(ticket.id, email.ticketId)).for("update");
    if (!(await markBounced(tx, email.id))) return { again: true, news: null };
    const ticketId = email.kind === "reply" ? email.ticketId : null;
    const undelivered = ticketId && (await reopenUndelivered(tx, ticketId));
    return { again: false, news: ticketId && undelivered ? { kind: "undelivered", ticketId, emailId: email.id, ...undelivered } : null };
  });
  return { workspace: found.workspace, db, to: email.to, ...outcome };
}

/**
 * For the test page: what receiveBounce does when the mail service says that the last reply emailed on ticket #number, in
 * the workspace with this address, couldn't be delivered. Null when there is none.
 */
export async function bounceLastReply(deps: ReceivingDeps, address: string, number: number): Promise<Bounced | null> {
  const found = await workspaceOf(deps, address);
  if (!found) return null;
  const db = await found.openDb();
  const [last] = await db
    .select({ serviceId: outgoingEmail.serviceId })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .where(and(eq(ticket.number, number), eq(outgoingEmail.kind, "reply"), inArray(outgoingEmail.state, ["sent", "bounced"]), isNotNull(outgoingEmail.serviceId)))
    .orderBy(desc(outgoingEmail.createdAt))
    .limit(1);
  return last?.serviceId ? receiveBounce(deps, { serviceId: last.serviceId, from: address }) : null;
}
