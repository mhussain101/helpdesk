// The open ticket (#84, TKT-02): its conversation, which is its messages and its history in one thread, with its files.
// It is looked up in one workspace's own database (requireWorkspace), so another workspace's tickets can't be reached: an ID from there simply isn't found.
import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { customer, message, ticket, type MESSAGE_KINDS, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { replyDeliveries, type Delivery } from "@/features/customer-email/customer-email";
import { customerName, isId } from "@/features/customers/customers";
import { filesOn, type ShownFile } from "@/features/files/files";
import { ticketCcs, type Cc } from "./ccs";
import { goneIfDeletedBy } from "./deleted-days";
import type { TicketStatus } from "./labels";
import { ticketHistory, type By, type HistoryLine, type TicketField } from "./ticket-change";

/** The customer's own message, a public reply, or an internal note (#87). */
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** One entry in a ticket's thread, oldest first: a message, or a history line. */
export type ThreadEntry =
  /**
   * addedBy, actorId: a staff member's user ID, or null for ChatNow itself (the sample ticket, #90) or the customer
   * (a ticket they sent, #144): its "created" line then says what they are called now.
   */
  /**
   * delivery: what became of a public reply's email (#142); null for one that is never emailed, and for other messages.
   * byEmail: the customer sent it by email, however the ticket itself came (#149). fromPortal: they sent it from the customer portal (#521), which staff are never told, or by an upload link (#506), which has its own history line: it only says nothing of how it came. writtenTo: which of the workspace's addresses that email was to (#203), or null when that wasn't recorded. cc: what its writer is called now, when
   * they aren't the ticket's customer but were a CC (#193), still one or not; null for any other message. files: those attached to it (#195), in order.
   * leftOut: those on the customer's email that weren't kept (#198).
   */
  | { kind: "message"; type: MessageKind; id: string; body: string; addedBy: string | null; at: Date; delivery: Delivery | null; byEmail: boolean; fromPortal: boolean; writtenTo: string | null; cc: string | null; files: ShownFile[]; leftOut: LeftOut[] }
  | { kind: "created"; id: string; actorId: string | null; customer: string | null; at: Date }
  | { kind: "deleted" | "marked_as_spam" | "restored" | "let_through" | "upload_link_sent"; id: string; actorId: string | null; at: Date }
  /** A staff member added or removed a CC (#192). cc: what they are called now. */
  | { kind: "cc_added" | "cc_removed"; id: string; actorId: string | null; cc: string; at: Date }
  /** The customer's email made these people CCs (#193). ccs: what they are called now, in the order written. */
  | { kind: "copied_in"; id: string; customer: string; ccs: string[]; at: Date }
  /** An email copied in this person, but the ticket had as many CCs as it can (#193). */
  | { kind: "cc_left_out"; id: string; name: string; at: Date }
  /** The customer's email answered this other ticket, but couldn't join it (#149). Its ID is null once it is gone for good. */
  | { kind: "in_reply_to"; id: string; customer: string; ticket: { number: number; id: string | null }; at: Date }
  /** A reply couldn't be delivered, which changed the ticket's status (#151). */
  | { kind: "undelivered"; id: string; from: TicketStatus; to: TicketStatus; at: Date }
  /** The customer pressed "Mark as solved" in the portal (#525). */
  | { kind: "solved_by_customer"; id: string; at: Date }
  /** This many of the customer's files came by an upload link (#506). */
  | { kind: "upload_link_used"; id: string; customer: string; count: number; at: Date }
  /**
   * from and to as stored: an assignee is a user ID, null for Unassigned. A customer is what they are called now.
   * customer: whose reply caused it (#149), or null when a staff member did it. keptAsCc: the old customer became a CC (#194).
   */
  | { kind: "changed"; id: string; actorId: string | null; customer: string | null; field: TicketField; from: string | null; to: string | null; keptAsCc: boolean; at: Date };

/** A message in a ticket's thread. */
export type ThreadMessage = Extract<ThreadEntry, { kind: "message" }>;

export type OpenTicket = typeof ticket.$inferSelect & {
  customer: { id: string; name: string | null; email: string; phone: string | null; suspendedAt: Date | null };
  /** The people copied on it (#192), in the order they were added. */
  ccs: Cc[];
  thread: ThreadEntry[];
};

/** Who a message is from: the customer, the CC who wrote it (#193), or the staff member, by the name authors gives their ID. */
export const messageSender = (entry: ThreadMessage, customer: string, authors: (staffId: string | null) => string) =>
  entry.type === "customer" ? (entry.cc ?? customer) : authors(entry.addedBy);

/** A file in the Files sheet (#196): who sent it and when are its message's. */
export type TicketFile = ShownFile & { from: string; at: Date };

/** Every file on the ticket, the newest message's first; one message's stay in the order they were attached. */
export function ticketFiles(open: Pick<OpenTicket, "customer" | "thread">, authors: (staffId: string | null) => string): TicketFile[] {
  return open.thread
    .flatMap((entry) => (entry.kind === "message" ? [entry] : []))
    .reverse()
    .flatMap((entry) => entry.files.map((file) => ({ ...file, from: messageSender(entry, customerName(open.customer), authors), at: entry.at })));
}

/** The IDs of the customers a history line names. Each kind is listed, so that a new one must say whether it names any. */
function customersIn(line: HistoryLine): string[] {
  const by = "by" in line && line.by && "customerId" in line.by ? [line.by.customerId] : [];
  switch (line.kind) {
    case "changed":
      return line.field === "customer" ? [...by, line.from, line.to] : by;
    case "cc_added":
    case "cc_removed":
      return [...by, line.cc];
    case "copied_in":
      return [...by, ...line.ccs];
    case "created":
    case "let_through":
    case "in_reply_to":
    case "undelivered":
    case "solved_by_customer":
    case "cc_left_out":
    case "deleted":
    case "marked_as_spam":
    case "restored":
    case "upload_link_sent":
    case "upload_link_used":
      return by;
  }
}

/** A ticket of this workspace with its customer and thread, or null: an unknown ID, one that isn't an ID at all, or a deleted ticket. */
export async function getTicket(db: WorkspaceDb, id: string, now = new Date()): Promise<OpenTicket | null> {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ ticket, customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, suspendedAt: customer.suspendedAt } })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(ticket.id, id), isNull(ticket.deletedAt)));
  if (!found) return null;
  const [messages, history, deliveries, ccs, files] = await Promise.all([
    db.select().from(message).where(eq(message.ticketId, id)).orderBy(asc(message.createdAt), asc(message.id)),
    ticketHistory(db, id),
    replyDeliveries(db, id, now),
    ticketCcs(db, id),
    filesOn(db, id),
  ]);
  const ids = [...history.flatMap(customersIn), ...messages.flatMap((m) => m.customerId ?? [])];
  const named = ids.length ? await db.select().from(customer).where(inArray(customer.id, ids)) : [];
  const called = new Map(named.map((c) => [c.id, customerName(c)]));
  const answered = history.flatMap((line) => (line.kind === "in_reply_to" ? [line.number] : []));
  const there = answered.length
    ? await db
        .select({ id: ticket.id, number: ticket.number })
        .from(ticket)
        .where(and(inArray(ticket.number, answered), or(isNull(ticket.deletedAt), gt(ticket.deletedAt, goneIfDeletedBy(now)))))
    : [];
  const who = (by: By | null) => ({
    actorId: by && "staffId" in by ? by.staffId : null,
    customer: by && "customerId" in by ? called.get(by.customerId)! : null,
  });
  // Oldest first; at the same moment a message comes before the history line it goes with.
  const thread: ThreadEntry[] = [
    ...messages.map((m) => ({
      kind: "message" as const,
      type: m.kind,
      id: m.id,
      body: m.body,
      addedBy: m.addedBy,
      at: m.createdAt,
      delivery: deliveries.get(m.id) ?? null,
      byEmail: m.mailMessageId !== null,
      // Nobody typed it in, it is no email, and it didn't come with the ticket: only the portal and an upload link are left.
      fromPortal: m.kind === "customer" && m.addedBy === null && m.mailMessageId === null && (m.id !== messages[0].id || found.ticket.source === "portal"),
      writtenTo: m.writtenTo,
      cc: m.customerId && m.customerId !== found.ticket.customerId ? called.get(m.customerId)! : null,
      files: files.get(m.id) ?? [],
      leftOut: m.leftOut ?? [],
    })),
    ...history.map((line): ThreadEntry => {
      const { id: lineId, at } = line;
      switch (line.kind) {
        case "changed":
          return line.field === "customer"
            ? { kind: line.kind, id: lineId, ...who(line.by), field: line.field, from: called.get(line.from)!, to: called.get(line.to)!, keptAsCc: line.keptAsCc === true, at }
            : { kind: line.kind, id: lineId, ...who(line.by), field: line.field, from: line.from, to: line.to, keptAsCc: false, at };
        case "created":
          return { kind: line.kind, id: lineId, ...who(line.by), at };
        case "cc_added":
        case "cc_removed":
          return { kind: line.kind, id: lineId, actorId: line.by.staffId, cc: called.get(line.cc)!, at };
        case "copied_in":
          return { kind: line.kind, id: lineId, customer: called.get(line.by.customerId)!, ccs: line.ccs.map((cc) => called.get(cc)!), at };
        case "cc_left_out":
          return { kind: line.kind, id: lineId, name: line.name, at };
        case "undelivered":
          return { kind: line.kind, id: lineId, from: line.from, to: line.to, at };
        case "solved_by_customer":
          return { kind: line.kind, id: lineId, at };
        case "upload_link_used":
          return { kind: line.kind, id: lineId, customer: called.get(line.by.customerId)!, count: line.count, at };
        case "in_reply_to": {
          const { number } = line;
          return { kind: line.kind, id: lineId, customer: called.get(line.by.customerId)!, ticket: { number, id: there.find((t) => t.number === number)?.id ?? null }, at };
        }
        default:
          return { kind: line.kind, id: lineId, actorId: line.by.staffId, at };
      }
    }),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.kind === "message" ? 0 : 1) - (b.kind === "message" ? 0 : 1));
  return { ...found.ticket, customer: found.customer, ccs, thread };
}
