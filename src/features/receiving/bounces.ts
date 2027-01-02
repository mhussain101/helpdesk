// What an email that couldn't be delivered (#151, EML-03, baseline §1k) does beyond the email itself, which customer email
// records: a reply's ticket goes back to Open, and staff are told. A confirm email's, a receipt's or that of "Ask for
// details" (#202) is only recorded: it shows nowhere. An email that was delivered (#250) changes nothing on its ticket.
import type { WorkspaceDb } from "@/db/workspaces";
import { recordOutcome, type WhenFirstBounced } from "@/features/customer-email/customer-email";
import type { FindingSenderDeps } from "@/features/customer-email/sender";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { reopenUndelivered } from "@/features/tickets/email-answers";
import type { UndeliveredEmail } from "@/lib/mailer";

/**
 * The workspace whose email it was, and each address that failed. again: it was known to have bounced, and nothing that shows
 * changed. news: to email staff now (sendTicketNews, #154), or null when it was known, wasn't a reply, or its ticket is
 * deleted.
 */
export type Bounced = { workspace: { id: string; name: string; region: string }; db: WorkspaceDb; failed: string[]; again: boolean; news: TicketNews | null };

/** A reply's ticket goes back to Open, and staff are to be told: null for any other email, or a deleted ticket. */
export const reopenItsTicket: WhenFirstBounced<TicketNews | null> = async (tx, { id: emailId, kind, ticketId }) => {
  const undelivered = kind === "reply" && ticketId ? await reopenUndelivered(tx, ticketId) : null;
  return ticketId && undelivered ? { kind: "undelivered", ticketId, emailId, ...undelivered } : null;
};

/** Records that an email to a customer couldn't be delivered. Null, with nothing changed, for one that the workspace it names never sent; throws as recordOutcome does. */
export async function receiveBounce(deps: FindingSenderDeps, news: UndeliveredEmail): Promise<Bounced | null> {
  const about = await recordOutcome(deps, news, reopenItsTicket);
  return about && { workspace: about.workspace, db: about.db, failed: news.failed, again: about.bounced === "again", news: about.step };
}
