// How a ticket changes (#305, TKT-02): lock it, refuse one that is deleted, stamp its updated time and write its history at
// exactly that time. Each writer (staff-changes.ts, email-answers.ts, ccs.ts) keeps its own rules: what it checks, when it stops, what else it saves.
// What a history line stores for each kind (ticket_event) is written and read back only here; its words are in history-words.ts.
import { and, asc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { ticket, ticketEvent, type TICKET_FIELDS } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { TicketStatus } from "./labels";

type Tx = Pick<WorkspaceDb, "select" | "insert" | "update">;

/** What a history line can be about. */
export type TicketField = (typeof TICKET_FIELDS)[number];

/** What the ticket's header changes (#86); the customer is changed from the customer panel (changeCustomer). */
export type HeaderField = Exclude<TicketField, "customer">;

type ByStaff = { staffId: string };
type ByCustomer = { customerId: string };
/** Who did what a line says: a staff member or a customer. */
export type By = ByStaff | ByCustomer;

/** A history line of a change to a ticket, or of its making. by: who did it; for "created", null is ChatNow itself (the sample ticket, #90). */
type ChangeLine =
  | { kind: "created"; by: By | null }
  /** A staff member made the ticket from a held message (#147). */
  | { kind: "let_through"; by: ByStaff }
  /** The customer's email answered the ticket with this number, but couldn't join it (#149). */
  | { kind: "in_reply_to"; number: number; by: ByCustomer }
  /** from, to: as stored on the ticket. An assignee is a user ID, null for Unassigned. */
  | { kind: "changed"; field: HeaderField; from: string | null; to: string | null; by: By }
  /** from, to: customers' IDs. keptAsCc: whether the staff member kept the old one as a CC (#194); null when they had no choice, or it couldn't be done. */
  | { kind: "changed"; field: "customer"; from: string; to: string; keptAsCc: boolean | null; by: ByStaff }
  /** A reply couldn't be delivered, which changed the ticket's status (#151). Nobody did it. */
  | { kind: "undelivered"; from: TicketStatus; to: TicketStatus }
  /** The customer pressed "Mark as solved" in the portal (#525). from: the status it had. */
  | { kind: "solved_by_customer"; from: TicketStatus; by: ByCustomer }
  /** cc: the customer's ID (#192). */
  | { kind: "cc_added" | "cc_removed"; cc: string; by: ByStaff }
  /** The customer's email made these people CCs (#193): their customer IDs, in the order written. */
  | { kind: "copied_in"; ccs: string[]; by: ByCustomer }
  /** Their public reply asked for an upload link (#505). */
  | { kind: "upload_link_sent"; by: ByStaff }
  /** This many of the customer's files came by it (#506). */
  | { kind: "upload_link_used"; count: number; by: ByCustomer }
  /** An email copied in this person, but the ticket had as many CCs as it can (#193). name: what they were called. */
  | { kind: "cc_left_out"; address: string; name: string };

/** A history line of deleting or restoring a ticket. */
type DeletionLine = { kind: "deleted" | "marked_as_spam" | "restored"; by: ByStaff };

type Line = ChangeLine | DeletionLine;

/** A line of a ticket's history, as it was written. */
export type HistoryLine = Line & { id: string; at: Date };

/** A change that has been made: what goes with it is written at its time. */
export type MadeChange<L extends ChangeLine = ChangeLine> = {
  /** The ticket's updated time, for a message written with the change; or, for justMade with a cameAt, that time. */
  time: SQL;
  /** Writes these history lines, in this order, at that time. */
  line: (...lines: L[]) => Promise<void>;
};

/** The same for a ticket that has just been made: only the lines that can be written with a new ticket or a customer's message. */
export type MadeTicket = MadeChange<Extract<ChangeLine, { kind: "created" | "let_through" | "in_reply_to" | "copied_in" | "cc_left_out" }>>;

/** A ticket locked for a change. Nothing is written, and its updated time stays, until `change`. */
export type OpenForChange = {
  ticket: typeof ticket.$inferSelect;
  /** Sets these columns, if any, and the updated time: the clock now, after the lock, so a change that waited comes after the one it waited for. */
  change: (columns?: Partial<Pick<typeof ticket.$inferSelect, "status" | "priority" | "assigneeId" | "subject" | "customerId">>) => Promise<MadeChange>;
};

/**
 * The ticket, locked until the caller's transaction ends, so changes to it take turns; or why it can't be changed. Lock
 * it before anything else the change locks.
 */
export async function openForChange(tx: Tx, id: string): Promise<OpenForChange | "missing" | "deleted"> {
  const [current] = await tx.select().from(ticket).where(eq(ticket.id, id)).for("update");
  if (!current) return "missing";
  if (current.deletedAt) return "deleted";
  return {
    ticket: current,
    change: async (columns = {}) => {
      await tx
        .update(ticket)
        .set({ ...columns, updatedAt: sql`clock_timestamp()` })
        .where(eq(ticket.id, id));
      return madeChange(tx, id);
    },
  };
}

/** What a staff member's change to a ticket that can't be changed gives. 404: no such ticket here. 410: it is deleted. */
export const REFUSED = {
  missing: { ok: false, status: 404 },
  deleted: { ok: false, status: 410 },
} as const;

/** A ticket this transaction has just made, for the lines written then: at its first updated time, or at cameAt, when its email waited in Held (#427). */
export const justMade = (tx: Tx, id: string, cameAt?: Date): MadeTicket => madeChange(tx, id, cameAt && sql`${cameAt.toISOString()}::timestamptz`);

function madeChange(tx: Tx, id: string, at?: SQL): MadeChange {
  // Read in the database, as a Date would lose the microseconds.
  const time = at ?? sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`;
  return {
    time,
    line: async (...lines) => {
      if (lines.length > 0) await tx.insert(ticketEvent).values(lines.map((line) => ({ ...stored(line), ticketId: id, createdAt: time })));
    },
  };
}

/** The line of deleting or restoring a ticket, at a time of its own, as neither moves the updated time (setDeletedIn). Returns that time. */
export async function writeDeletion(tx: Tx, id: string, line: DeletionLine, time: SQL): Promise<Date> {
  const [written] = await tx
    .insert(ticketEvent)
    .values({ ...stored(line), ticketId: id, createdAt: time })
    .returning({ at: ticketEvent.createdAt });
  return written.at;
}

type Stored = typeof ticketEvent.$inferSelect;

/** A line as ticket_event holds it. */
function stored(line: Line): Pick<typeof ticketEvent.$inferInsert, "kind" | "actorId" | "customerId" | "field" | "fromValue" | "toValue" | "keptAsCc"> {
  const { kind } = line;
  const by = "by" in line && line.by ? ("staffId" in line.by ? { actorId: line.by.staffId } : { customerId: line.by.customerId }) : {};
  switch (kind) {
    case "changed":
      return { kind, ...by, field: line.field, fromValue: line.from, toValue: line.to, keptAsCc: line.field === "customer" ? line.keptAsCc : null };
    case "undelivered":
      return { kind, field: "status", fromValue: line.from, toValue: line.to };
    case "solved_by_customer":
      return { kind, ...by, field: "status", fromValue: line.from, toValue: "solved" };
    case "in_reply_to":
      return { kind, ...by, toValue: String(line.number) };
    case "upload_link_used":
      return { kind, ...by, toValue: String(line.count) };
    case "cc_added":
    case "cc_removed":
      return { kind, ...by, toValue: line.cc };
    case "copied_in":
      return { kind, ...by, toValue: line.ccs.join(",") };
    case "cc_left_out":
      return { kind, fromValue: line.address, toValue: line.name };
    default:
      return { kind, ...by };
  }
}

/** The line a row of ticket_event holds: what `stored` made of it. */
function lineOf(row: Stored): HistoryLine {
  const { id, kind, createdAt: at } = row;
  const byStaff = { staffId: row.actorId! };
  const byCustomer = { customerId: row.customerId! };
  switch (kind) {
    case "created":
      return { id, at, kind, by: row.customerId ? byCustomer : row.actorId ? byStaff : null };
    case "changed":
      return row.field === "customer"
        ? { id, at, kind, field: row.field, from: row.fromValue!, to: row.toValue!, keptAsCc: row.keptAsCc, by: byStaff }
        : { id, at, kind, field: row.field!, from: row.fromValue, to: row.toValue, by: row.customerId ? byCustomer : byStaff };
    case "undelivered":
      return { id, at, kind, from: row.fromValue as TicketStatus, to: row.toValue as TicketStatus };
    case "solved_by_customer":
      return { id, at, kind, from: row.fromValue as TicketStatus, by: byCustomer };
    case "in_reply_to":
      return { id, at, kind, number: Number(row.toValue), by: byCustomer };
    case "upload_link_used":
      return { id, at, kind, count: Number(row.toValue), by: byCustomer };
    case "cc_added":
    case "cc_removed":
      return { id, at, kind, cc: row.toValue!, by: byStaff };
    case "copied_in":
      return { id, at, kind, ccs: row.toValue!.split(","), by: byCustomer };
    case "cc_left_out":
      return { id, at, kind, address: row.fromValue!, name: row.toValue! };
    default:
      return { id, at, kind, by: byStaff };
  }
}

/** A ticket's history, oldest first; lines of the same moment in the order they were written. */
export async function ticketHistory(db: Pick<WorkspaceDb, "select">, id: string): Promise<HistoryLine[]> {
  const rows = await db.select().from(ticketEvent).where(eq(ticketEvent.ticketId, id)).orderBy(asc(ticketEvent.createdAt), asc(ticketEvent.seq));
  return rows.map(lineOf);
}

/**
 * Who an email doesn't make a CC of this ticket again (#193): removed, the customers a staff member took off its CCs, or
 * didn't keep as one when changing its customer (#194); leftOut, the addresses that already have a line saying there was no room.
 */
export async function keptOffCcs(db: Pick<WorkspaceDb, "select">, id: string): Promise<{ removed: Set<string>; leftOut: Set<string> }> {
  const rows = await db
    .select()
    .from(ticketEvent)
    .where(and(eq(ticketEvent.ticketId, id), or(inArray(ticketEvent.kind, ["cc_removed", "cc_left_out"]), eq(ticketEvent.keptAsCc, false))));
  const lines = rows.map(lineOf);
  return {
    removed: new Set(lines.flatMap((line) => (line.kind === "cc_removed" ? [line.cc] : line.kind === "changed" && line.field === "customer" ? [line.from] : []))),
    leftOut: new Set(lines.flatMap((line) => (line.kind === "cc_left_out" ? [line.address] : []))),
  };
}

/** Whether a deleted ticket was deleted by "Mark as spam" (#187), in a query of tickets: the last line that deleted it says so. */
export const deletedAsSpam = sql<boolean>`coalesce((
  select ${ticketEvent.kind} from ${ticketEvent}
  where ${ticketEvent.ticketId} = ${ticket.id} and ${ticketEvent.kind} in ('deleted', 'marked_as_spam')
  order by ${ticketEvent.seq} desc limit 1
) = 'marked_as_spam', false)`;

/**
 * Whether a solved ticket was last solved by the customer it belongs to, with "Mark as solved" (#525), in a query of tickets. Not when it was
 * moved to another customer since. The subquery is an sql of its own, as Drizzle takes the table off the columns directly in a field when a query
 * has one table, and "id" would then be the line's.
 */
export const solvedByItsCustomer = sql<boolean>`coalesce(${sql`(
  select ${ticketEvent.kind} = 'solved_by_customer' and ${ticketEvent.customerId} = ${ticket.customerId} from ${ticketEvent}
  where ${ticketEvent.ticketId} = ${ticket.id} and ${ticketEvent.field} = 'status' and ${ticketEvent.toValue} = 'solved'
  order by ${ticketEvent.seq} desc limit 1
)`}, false)`;

/**
 * When a ticket's status last moved from one of these groups to another, in a query of tickets: a customer is shown three statuses, not six
 * (#518). Null when it never has. Whoever did it, or a reply that bounced, counts alike.
 */
export function statusMovedAt(groups: Record<TicketStatus, string>): SQL {
  const groupOf = (status: typeof ticketEvent.fromValue | typeof ticketEvent.toValue) =>
    sql`case ${status} ${sql.join(Object.entries(groups).map(([one, group]) => sql`when ${one} then ${group}`), sql` `)} end`;
  return sql`(
    select max(${ticketEvent.createdAt}) from ${ticketEvent}
    where ${ticketEvent.ticketId} = ${ticket.id} and ${ticketEvent.field} = 'status' and ${groupOf(ticketEvent.fromValue)} <> ${groupOf(ticketEvent.toValue)}
  )`;
}
