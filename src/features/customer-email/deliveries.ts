// What the screens show of the emails to a customer: the mark on each public reply, and when they were asked for their details.
import { and, desc, eq, gt } from "drizzle-orm";
import { customer, message, outgoingEmail, ticket, ticketFile } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { goAsLinks } from "@/features/files/file-rules";
import { sendingSince, UNSENT, wentOrGoing, type EmailState } from "./states";

/**
 * What a public reply's mark says: its state, which send of it that is about (as in CustomerEmail), the customer's address, the
 * CCs' (#192), and those it was delivered to (#250) or couldn't be. left: how many of the day's emails were left when that was
 * too few, and dayLimit the limit then (#206); null in any other state. asLinks: its files are too big to attach, so its email has links to them (#197).
 * withUploadLink: its email carries an upload link (#505).
 */
export type Delivery = { state: EmailState; attempt: number; to: string; cc: string[]; left: number | null; dayLimit: number | null; delivered: string[]; failed: string[]; asLinks: boolean; withUploadLink: boolean };

/** What became of the email of each public reply on a ticket, by message ID. A reply that isn't here was not emailed. */
export async function replyDeliveries(db: WorkspaceDb, ticketId: string, now = new Date()): Promise<Map<string, Delivery>> {
  const emails = await db
    .select({ email: outgoingEmail, customerEmail: customer.email, withUploadLink: message.withUploadLink })
    .from(outgoingEmail)
    .innerJoin(message, eq(outgoingEmail.messageId, message.id))
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(outgoingEmail.ticketId, ticketId), eq(outgoingEmail.kind, "reply")));
  const files = await db.select({ messageId: ticketFile.messageId, size: ticketFile.size }).from(ticketFile).where(eq(ticketFile.ticketId, ticketId));
  const found = new Map<string, Delivery>();
  for (const { email, customerEmail, withUploadLink } of emails) {
    const lost = email.state === "sending" && email.updatedAt < sendingSince(now);
    const state = lost ? "failed" : email.state;
    // Moved to the sample customer since: it can't be sent again.
    if (UNSENT.includes(state) && isSampleCustomer(customerEmail)) continue;
    const { attempt, to, cc, left, dayLimit, failed } = email;
    found.set(email.messageId!, {
      state,
      attempt,
      to,
      cc,
      left,
      dayLimit,
      failed,
      delivered: email.delivered.filter((address) => !failed.includes(address)),
      asLinks: goAsLinks(files.filter(({ messageId }) => messageId === email.messageId)),
      withUploadLink,
    });
  }
  return found;
}

/** The last time, after `since`, that this customer was sent "Ask for details" (#202), or is being sent it now; null when they weren't. One that failed doesn't count. */
export async function detailsAskedAt(db: Pick<WorkspaceDb, "select">, customerId: string, since: Date, now: Date): Promise<Date | null> {
  const [last] = await db
    .select({ at: outgoingEmail.attemptedAt })
    .from(outgoingEmail)
    .where(and(eq(outgoingEmail.kind, "details"), eq(outgoingEmail.customerId, customerId), gt(outgoingEmail.attemptedAt, since), wentOrGoing(now)))
    .orderBy(desc(outgoingEmail.attemptedAt))
    .limit(1);
  return last?.at ?? null;
}
