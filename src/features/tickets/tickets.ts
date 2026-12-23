// Tickets (#84, baseline §1d, TKT-01, TKT-02): making one for a customer, the inbox's list and the open ticket. Every
// function takes the signed-in staff member's own workspace database (requireWorkspace), so another workspace's
// tickets can't be reached: an ID from there simply isn't found.
import { asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { member, user } from "@/db/schema";
import { customer, message, ticket, ticketCounter, ticketEvent, TICKET_PRIORITIES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { staffName } from "@/features/app-frame/staff-name";
import { customerName } from "@/features/customers/customers";
import type { TicketPriority, TicketStatus } from "./labels";

/** A staff member as a ticket names them: the assignee menu, "created by", "Added by". */
export type StaffMember = { id: string; name: string };

/** The workspace's staff, by name: until Release 4 only its owner. */
export async function workspaceStaff(accounts: Db, workspaceId: string): Promise<StaffMember[]> {
  const rows = await accounts
    .select({ id: user.id, email: user.email, firstName: user.firstName, surname: user.surname })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, workspaceId));
  return rows
    .map((row) => ({ id: row.id, name: staffName(row) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }) || a.id.localeCompare(b.id));
}

/** What the New ticket form sends. assignee: a staff member's ID, or "" for Unassigned. */
export type NewTicketInput = { email: string; name: string; subject: string; message: string; priority: string; assignee: string };

export type TicketErrors = Partial<Record<"email" | "name" | "subject" | "message", string>>;

export type CreateResult =
  | { ok: true; id: string; number: number }
  | { ok: false; fieldErrors: TicketErrors }
  /** Something the form never sends, such as an assignee from another workspace. Nothing is saved. */
  | { ok: false; status: 400 };

const emailInput = z.email({ error: "Enter a valid email address" });
const nameInput = z.string().max(100, { error: "Use 100 characters or fewer" });
const subjectInput = z.string().min(1, { error: "Enter a subject" }).max(250, { error: "Use 250 characters or fewer" });
const messageInput = z
  .string()
  .min(1, { error: "Enter the customer's message" })
  .max(20_000, { error: "Keep it under 20,000 characters" });

const emailOf = (raw: string) => raw.trim().toLowerCase();

/** The customer with this email, ignoring case, if there is one. */
async function customerWithEmail(db: Pick<WorkspaceDb, "select">, email: string) {
  const [found] = await db
    .select({ id: customer.id, name: customer.name, email: customer.email })
    .from(customer)
    .where(sql`lower(${customer.email}) = ${email}`)
    .limit(1);
  return found ?? null;
}

/** "Known customer: Priya Shah" as the email is typed: the customer this email belongs to, or null for a new one. */
export async function knownCustomer(db: WorkspaceDb, raw: string): Promise<{ name: string } | null> {
  const email = emailInput.safeParse(emailOf(raw));
  if (!email.success) return null;
  const found = await customerWithEmail(db, email.data);
  return found ? { name: customerName(found) } : null;
}

/**
 * Makes a ticket as the staff member `by.staffId`: the customer by their email (a known one, ignoring case, or a new
 * one with the optional name), the subject (1 to 250 characters), the customer's message (1 to 20,000), the priority
 * and the assignee (one of `by.staff`, or none). It starts as New. The customer, the ticket, its number, its first
 * message and its "created" line are saved together or not at all.
 */
export async function createTicket(
  db: WorkspaceDb,
  by: { staffId: string; staff: StaffMember[] },
  raw: NewTicketInput,
): Promise<CreateResult> {
  const priority = TICKET_PRIORITIES.find((p) => p === raw.priority);
  const assignee = raw.assignee === "" ? null : by.staff.find((s) => s.id === raw.assignee)?.id;
  if (!priority || assignee === undefined) return { ok: false, status: 400 };

  const email = emailInput.safeParse(emailOf(raw.email));
  const name = nameInput.safeParse(raw.name.trim());
  const subject = subjectInput.safeParse(raw.subject.trim());
  const body = messageInput.safeParse(raw.message.trim());
  const fieldErrors: TicketErrors = {};
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!name.success) fieldErrors.name = name.error.issues[0].message;
  if (!subject.success) fieldErrors.subject = subject.error.issues[0].message;
  if (!body.success) fieldErrors.message = body.error.issues[0].message;
  if (!email.success || !name.success || !subject.success || !body.success) return { ok: false, fieldErrors };

  return db.transaction(async (tx) => {
    // A new customer, unless one has the email; if another request adds them first, theirs is used.
    const [added] = await tx
      .insert(customer)
      .values({ email: email.data, name: name.data || null })
      .onConflictDoNothing()
      .returning({ id: customer.id });
    const customerId = added?.id ?? (await customerWithEmail(tx, email.data))!.id;

    // The next number: the counter's row stays locked until this transaction ends, so numbers are gapless.
    const [{ number }] = await tx
      .insert(ticketCounter)
      .values({ lastNumber: 1 })
      .onConflictDoUpdate({ target: ticketCounter.one, set: { lastNumber: sql`${ticketCounter.lastNumber} + 1` } })
      .returning({ number: ticketCounter.lastNumber });

    const [made] = await tx
      .insert(ticket)
      .values({ number, subject: subject.data, priority, customerId, assigneeId: assignee, createdBy: by.staffId })
      .returning({ id: ticket.id, createdAt: ticket.createdAt });
    await tx.insert(message).values({ ticketId: made.id, customerId, addedBy: by.staffId, body: body.data, createdAt: made.createdAt });
    await tx.insert(ticketEvent).values({ ticketId: made.id, actorId: by.staffId, kind: "created", createdAt: made.createdAt });
    return { ok: true as const, id: made.id, number };
  });
}

export type InboxRow = {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  updatedAt: Date;
  customer: { name: string | null; email: string };
};

/** The inbox: the workspace's tickets, most recently updated first. Filters, sorting and pages come with #89. */
export async function inboxTickets(db: WorkspaceDb): Promise<InboxRow[]> {
  return db
    .select({
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      assigneeId: ticket.assigneeId,
      updatedAt: ticket.updatedAt,
      customer: { name: customer.name, email: customer.email },
    })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .orderBy(desc(ticket.updatedAt), desc(ticket.number));
}

/** One entry in a ticket's thread, oldest first: a message, or a history line. */
export type ThreadEntry =
  | { kind: "message"; id: string; body: string; addedBy: string; at: Date }
  | { kind: "created"; id: string; actorId: string; at: Date };

export type OpenTicket = typeof ticket.$inferSelect & {
  customer: { id: string; name: string | null; email: string };
  thread: ThreadEntry[];
};

const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** A ticket of this workspace with its customer and thread, or null: an unknown ID, or one that isn't an ID at all. */
export async function getTicket(db: WorkspaceDb, id: string): Promise<OpenTicket | null> {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ ticket, customer: { id: customer.id, name: customer.name, email: customer.email } })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(eq(ticket.id, id));
  if (!found) return null;
  const [messages, events] = await Promise.all([
    db.select().from(message).where(eq(message.ticketId, id)).orderBy(asc(message.createdAt), asc(message.id)),
    db.select().from(ticketEvent).where(eq(ticketEvent.ticketId, id)).orderBy(asc(ticketEvent.createdAt), asc(ticketEvent.id)),
  ]);
  // Oldest first; at the same moment a message comes before the history line it goes with.
  const thread: ThreadEntry[] = [
    ...messages.map((m) => ({ kind: "message" as const, id: m.id, body: m.body, addedBy: m.addedBy, at: m.createdAt })),
    ...events.map((e) => ({ kind: e.kind, id: e.id, actorId: e.actorId, at: e.createdAt })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.kind === "message" ? 0 : 1) - (b.kind === "message" ? 0 : 1));
  return { ...found.ticket, customer: found.customer, thread };
}

// Times on tickets are in the workspace's time zone until personal time zones in Release 4 (baseline §1j).
const parts = (at: Date, timezone: string) => {
  const get = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: timezone, ...options }).format(at);
  return {
    day: get({ year: "numeric", month: "2-digit", day: "2-digit" }),
    year: get({ year: "numeric" }),
    date: get({ day: "numeric", month: "short" }),
    clock: get({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  };
};

/** "21 Dec", with the year when it isn't this year: the header's "created 21 Dec". */
export function ticketDate(at: Date, timezone: string, now = new Date()): string {
  const when = parts(at, timezone);
  return when.year === parts(now, timezone).year ? when.date : `${when.date} ${when.year}`;
}

/** An inbox row's time: "09:31" today, else the date. */
export function rowTime(at: Date, timezone: string, now = new Date()): string {
  const when = parts(at, timezone);
  return when.day === parts(now, timezone).day ? when.clock : ticketDate(at, timezone, now);
}

/** A message's or history line's time: "09:31" today, else "21 Dec, 09:31". */
export function threadTime(at: Date, timezone: string, now = new Date()): string {
  const when = parts(at, timezone);
  return when.day === parts(now, timezone).day ? when.clock : `${ticketDate(at, timezone, now)}, ${when.clock}`;
}
