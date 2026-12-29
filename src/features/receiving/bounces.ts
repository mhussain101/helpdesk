// What an email that couldn't be delivered (#151, EML-03, baseline §1k) does beyond the email itself, which customer email
// records: a reply's ticket goes back to Open, and staff are told. A confirm email's, a receipt's or that of "Ask for
// details" (#202) is only recorded: it shows nowhere. An email that was delivered (#250) changes nothing on its ticket.
import type { RegionDbs } from "@/db/client";
import type { WorkspaceDb } from "@/db/workspaces";
import { recordSignUpBounce } from "@/features/auth/bounced-email";
import { lastSentReply, recordOutcome, type WhenFirstBounced } from "@/features/customer-email/customer-email";
import type { FindingDeps } from "@/features/customer-email/sender";
import { countStaffBounce } from "@/features/email-counts/staff-emails";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { reopenUndelivered } from "@/features/tickets/tickets";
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
export async function receiveBounce(deps: FindingDeps, news: UndeliveredEmail): Promise<Bounced | null> {
  const about = await recordOutcome(deps, news, reopenItsTicket);
  return about && { workspace: about.workspace, db: about.db, failed: news.failed, again: about.bounced === "again", news: about.step };
}

/**
 * Records that an email of ours couldn't be delivered, whoever it was to: a workspace's customer, or else its staff (#287), or
 * else someone signing up (#274). Gives what receiveBounce does, so null for the last two.
 */
export async function receiveUndelivered(deps: FindingDeps & { regionDbs: RegionDbs }, news: UndeliveredEmail): Promise<Bounced | null> {
  const bounced = await receiveBounce(deps, news);
  if (!bounced && !(await countStaffBounce(deps, news))) await recordSignUpBounce(deps.regionDbs, news);
  return bounced;
}

/** For the test page: what receiveBounce does when the mail service says that the last reply on this ticket couldn't be delivered to this address, one it was sent to (#192), or else the customer's. Null when there is none. */
export async function bounceLastReply(deps: FindingDeps, address: string, number: number, failed?: string): Promise<Bounced | null> {
  const last = await lastSentReply(deps, address, number);
  if (!last || (failed && ![last.to, ...last.cc].includes(failed))) return null;
  return receiveBounce(deps, { ...last, failed: [failed || last.to] });
}

/** The same, for one that was delivered: to everyone it was sent to. */
export async function deliverLastReply(deps: FindingDeps, address: string, number: number) {
  const last = await lastSentReply(deps, address, number);
  return last && recordOutcome(deps, { ...last, delivered: [last.to, ...last.cc] });
}
