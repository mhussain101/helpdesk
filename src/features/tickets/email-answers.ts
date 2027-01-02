// What an email answers (EML-02): the ticket it names (#149), the customer's reply on it, which one from the portal is too (#521), and a
// ticket that comes back when an email on it couldn't be delivered (#151).
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { customer, message, outgoingEmail, ticket, ticketCc } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerWithEmail, emailOf, hasEmail } from "@/features/customers/customers";
import { goneIfDeletedBy } from "./deleted-days";
import type { TicketStatus } from "./labels";
import { openForChange, type MadeChange } from "./ticket-change";

type Writing = Pick<WorkspaceDb, "select" | "insert" | "update">;

/** What an email names as the ticket it answers: Message-IDs from its headers, then ticket numbers from its subject, each the likeliest first. */
export type Answering = { mailMessageIds: string[]; numbers: number[] };

/**
 * The ticket an email from this address (in lower case) answers (#149, EML-02): the first it names that is theirs, or that
 * they are a CC on (#193), and isn't deleted, which it joins; or else the first it names at all, which it can't. Null when it names none there is, or
 * only ones that are gone for good.
 */
export async function answeredTicket(
  db: Pick<WorkspaceDb, "select">,
  address: string,
  { mailMessageIds: ids, numbers }: Answering,
  now: Date,
): Promise<{ id: string; number: number; joins: boolean } | null> {
  if (ids.length === 0 && numbers.length === 0) return null;
  // A ticket's emails are its customer's and CCs' own (message) and those they were sent (outgoing_email). A mail service that writes
  // its own Message-ID on ours puts its ID for the email before the @ (#189), and that is what the customer's answer names.
  const serviceIdIn = (id: string) => /^<([^<>@\s]+)@/.exec(id)?.[1] ?? id;
  const [theirs, ours] = ids.length
    ? await Promise.all([
        db.select({ mailMessageId: message.mailMessageId, ticketId: message.ticketId }).from(message).where(inArray(message.mailMessageId, ids)),
        db
          .select({ mailMessageId: outgoingEmail.mailMessageId, serviceId: outgoingEmail.serviceId, ticketId: outgoingEmail.ticketId })
          .from(outgoingEmail)
          .where(or(inArray(outgoingEmail.mailMessageId, ids), inArray(outgoingEmail.serviceId, ids.map(serviceIdIn)))),
      ])
    : [[], []];
  const known = new Map([...theirs, ...ours].map((email) => [email.mailMessageId, email.ticketId]));
  const byService = new Map(ours.map((email) => [email.serviceId, email.ticketId]));
  const ticketOf = (id: string) => known.get(id) ?? byService.get(serviceIdIn(id));
  const ticketIds = ids.map(ticketOf).filter((id) => id != null);
  const found = await db
    .select({ id: ticket.id, number: ticket.number, deletedAt: ticket.deletedAt, email: customer.email })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(or(inArray(ticket.id, ticketIds), inArray(ticket.number, numbers)), or(isNull(ticket.deletedAt), gt(ticket.deletedAt, goneIfDeletedBy(now)))));
  const copiedOn = await db
    .select({ id: ticketCc.ticketId })
    .from(ticketCc)
    .innerJoin(customer, eq(ticketCc.customerId, customer.id))
    .where(and(inArray(ticketCc.ticketId, found.map(({ id }) => id)), hasEmail(address)));
  const isTheirs = (id: string, email: string) => emailOf(email) === address || copiedOn.some((cc) => cc.id === id);
  const named = [...ids.map((id) => found.find((t) => t.id === ticketOf(id))), ...numbers.map((number) => found.find((t) => t.number === number))]
    .filter((t) => t !== undefined)
    .map(({ id, number, deletedAt, email }) => ({ id, number, joins: deletedAt === null && isTheirs(id, email) }));
  return named.find((t) => t.joins) ?? named[0] ?? null;
}

/** The statuses that a customer's reply, or a reply that couldn't be delivered, makes Open (baseline §1k); New stays New. */
const REOPENED: TicketStatus[] = ["pending", "on_hold", "solved"];

/**
 * Adds a customer's reply, by email (#149), from the portal (#521) or by an upload link (#506), to their ticket, or to one they are a CC on (#193): the message, the ticket's updated time and, when it was
 * Pending, On-hold or Solved, Open with a history line, all at the same time. The assignee stays. Returns the message's
 * ID, and at, for the lines of the CCs it copies in (copyIn); or null, with nothing written, when it can't join after all:
 * the ticket was deleted, moved to another customer or lost them as a CC meanwhile. cameAt: when the reply came in, if it
 * then waited in Held (#427), which is the message's time. byUploadLink: how many files came by one, which gets a history line first. Call it in a transaction.
 */
export async function addCustomerReply(
  tx: Writing & Pick<WorkspaceDb, "$count">,
  id: string,
  reply: { address: string; body: string; mailMessageId: string | null; writtenTo: string | null; cameAt?: Date; byUploadLink?: number },
): Promise<{ messageId: string; at: MadeChange } | null> {
  const open = await openForChange(tx, id);
  if (open === "missing" || open === "deleted") return null;
  const { status, customerId } = open.ticket;
  // Read after the lock, so that a move to another customer or a CC taken off at the same moment counts.
  const from = await customerWithEmail(tx, reply.address);
  if (!from) return null;
  const isCc = async () => (await tx.$count(ticketCc, and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, from.id)))) > 0;
  if (from.id !== customerId && !(await isCc())) return null;

  const reopens = REOPENED.includes(status);
  const at = await open.change(reopens ? { status: "open" } : {});
  const [added] = await tx
    .insert(message)
    .values({ ticketId: id, customerId: from.id, body: reply.body, mailMessageId: reply.mailMessageId, writtenTo: reply.writtenTo, createdAt: reply.cameAt ?? at.time })
    .returning({ id: message.id });
  if (reply.byUploadLink) await at.line({ kind: "upload_link_used", count: reply.byUploadLink, by: { customerId: from.id } });
  if (reopens) await at.line({ kind: "changed", field: "status", from: status, to: "open", by: { customerId: from.id } });
  return { messageId: added.id, at };
}

/**
 * Brings a ticket back when a reply on it couldn't be delivered (#151): its updated time moves and, when it was Pending,
 * On-hold or Solved, it is Open with a history line, at the same time. The assignee stays. A deleted ticket stays as it is
 * (owner, 25 Dec 2026). Returns whether it made the ticket Open, or null for a deleted one. Call it in a transaction.
 */
export async function reopenUndelivered(tx: Writing, id: string): Promise<{ reopened: boolean } | null> {
  const open = await openForChange(tx, id);
  if (open === "missing" || open === "deleted") return null;
  const { status } = open.ticket;
  const reopened = REOPENED.includes(status);
  const at = await open.change(reopened ? { status: "open" } : {});
  if (reopened) await at.line({ kind: "undelivered", from: status, to: "open" });
  return { reopened };
}
