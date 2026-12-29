// An email that couldn't be delivered (#151, EML-03, baseline §1k): the address doesn't exist, the mailbox refuses it, or
// the mail service no longer sends to it because an earlier one bounced. Its workspace is the one whose built-in address
// it came from. A reply's mark then says so, and its ticket goes back to Open. A confirm email's, a receipt's
// or that of "Ask for details" (#202) is only recorded: it shows nowhere. An email that was delivered (#250) comes the same way, and turns its reply's mark green.
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { outgoingEmail, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { countEmails } from "@/features/email-counts/email-counts";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { reopenUndelivered } from "@/features/tickets/tickets";
import { isSendingNow, markBounced, markDelivered } from "@/features/customer-email/customer-email";
import type { DeliveredEmail, UndeliveredEmail } from "@/lib/mailer";
import { workspaceWithAddress, type ReceivingDeps } from "./receiving";

/**
 * The workspace whose email it was, the address it was for, and each that failed. again: it was known to have bounced, and nothing that shows
 * changed. news: to email staff now (sendTicketNews, #154), or null when it was known, wasn't a reply, or its ticket is
 * deleted.
 */
export type Bounced = { workspace: { id: string; name: string; region: string }; db: WorkspaceDb; to: string; failed: string[]; again: boolean; news: TicketNews | null };

/** Which email of ours the mail service's news is about, and its workspace. */
type About = Pick<Bounced, "workspace" | "db"> & { email: typeof outgoingEmail.$inferSelect };

/**
 * Null for an email that the workspace with this address never sent. Throws when that can't be told yet, as an email is
 * being sent whose ID isn't saved: the mail service then tells us again.
 */
async function sentEmail(deps: ReceivingDeps, { serviceId, from }: { serviceId: string; from: string }): Promise<About | null> {
  const found = await workspaceWithAddress(deps, from);
  if (!found) return null;
  const { db } = found;
  const [email] = await db.select().from(outgoingEmail).where(eq(outgoingEmail.serviceId, serviceId));
  if (!email) {
    if (await isSendingNow(db)) throw new Error("News of an email came while one was being sent, which may be the one it is about.");
    return null;
  }
  return { workspace: found.workspace, db, email };
}

/** Records that an email was delivered (#250), which changes nothing on its ticket. Null, with nothing changed, for one that this workspace never sent; throws as sentEmail does. */
export async function receiveDelivery(deps: ReceivingDeps, news: DeliveredEmail): Promise<{ workspace: { name: string }; to: string } | null> {
  const about = await sentEmail(deps, news);
  if (!about) return null;
  await markDelivered(about.db, about.email.id, news.delivered);
  return { workspace: about.workspace, to: about.email.to };
}

/** Records that an email couldn't be delivered. Null, with nothing changed, for one that this workspace never sent; throws as sentEmail does. */
export async function receiveBounce(deps: ReceivingDeps, news: UndeliveredEmail): Promise<Bounced | null> {
  const about = await sentEmail(deps, news);
  if (!about) return null;
  const { workspace, db, email } = about;
  const { added, ...outcome } = await db.transaction(async (tx): Promise<Pick<Bounced, "again" | "news"> & { added: number }> => {
    // The ticket before its email, the order everything else locks them in.
    if (email.ticketId) await tx.select({ id: ticket.id }).from(ticket).where(eq(ticket.id, email.ticketId)).for("update");
    const { first, added } = await markBounced(tx, email.id, news.failed);
    if (!first) return { again: true, news: null, added };
    const ticketId = email.kind === "reply" ? email.ticketId : null;
    const undelivered = ticketId && (await reopenUndelivered(tx, ticketId));
    return { again: false, added, news: ticketId && undelivered ? { kind: "undelivered", ticketId, emailId: email.id, ...undelivered } : null };
  });
  if (added > 0) await countEmails(db, "bounced", added);
  return { workspace, db, to: email.to, failed: news.failed, ...outcome };
}

/** The last reply emailed on ticket #number, in the workspace with this address, as the mail service's news names it. */
async function lastReply(deps: ReceivingDeps, address: string, number: number): Promise<{ serviceId: string; from: string; to: string; cc: string[] } | null> {
  const found = await workspaceWithAddress(deps, address);
  if (!found) return null;
  const { db } = found;
  const [last] = await db
    .select({ serviceId: outgoingEmail.serviceId, to: outgoingEmail.to, cc: outgoingEmail.cc })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .where(and(eq(ticket.number, number), eq(outgoingEmail.kind, "reply"), inArray(outgoingEmail.state, ["sent", "bounced"]), isNotNull(outgoingEmail.serviceId)))
    .orderBy(desc(outgoingEmail.createdAt))
    .limit(1);
  return last?.serviceId ? { serviceId: last.serviceId, from: address, to: last.to, cc: last.cc } : null;
}

/** For the test page: what receiveBounce does when the mail service says that the last reply on this ticket couldn't be delivered to this address, one it was sent to (#192), or else the customer's. Null when there is none. */
export async function bounceLastReply(deps: ReceivingDeps, address: string, number: number, failed?: string): Promise<Bounced | null> {
  const last = await lastReply(deps, address, number);
  if (!last || (failed && ![last.to, ...last.cc].includes(failed))) return null;
  return receiveBounce(deps, { ...last, failed: [failed || last.to] });
}

/** The same, for receiveDelivery: to everyone it was sent to. */
export async function deliverLastReply(deps: ReceivingDeps, address: string, number: number) {
  const last = await lastReply(deps, address, number);
  return last && receiveDelivery(deps, { ...last, delivered: [last.to, ...last.cc] });
}
