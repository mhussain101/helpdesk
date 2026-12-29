// Tickets (#84, baseline §1d, TKT-01, TKT-02): making one for a customer, the inbox's list and the open ticket. Every
// function takes the signed-in staff member's own workspace database (requireWorkspace), so another workspace's
// tickets can't be reached: an ID from there simply isn't found.
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, isNull, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  CCS_MAX,
  customer,
  message,
  outgoingEmail,
  ticket,
  ticketCc,
  ticketCounter,
  ticketEvent,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type MESSAGE_KINDS,
  type TICKET_FIELDS,
  user,
  type LeftOut,
} from "@/db/workspace-schema";
import type { MainDb } from "@/db/client";
import type { WorkspaceDb } from "@/db/workspaces";
import { staffName } from "@/features/app-frame/staff-name";
import { signInTime } from "@/features/auth/sign-in-audit";
import { customerName, isId, NAME_MAX } from "@/features/customers/customers";
import { isSampleCustomer, SAMPLE_CUSTOMER_EMAIL } from "@/features/customers/sample-customer";
import { attachFiles, deleteFilesOf, filesOn, recordFiles, type FileDeps, type FileRefusal, type FilesToAttach, type ShownFile } from "@/features/files/files";
import { STORAGE_FULL } from "@/features/files/file-rules";
import { whatFits } from "@/features/files/storage";
import { isOwnAddress, isStaffAddress, supportAddressesOf } from "@/features/receiving/own-addresses";
import { ticketCcs, type Cc } from "./ccs";
import { recordReplyEmail, replyDeliveries, type Delivery, type EmailToSend } from "@/features/customer-email/customer-email";
import { askedPage, inboxView, type InboxSort, type TicketsView } from "./inbox-view";
import { statusChoices, type TicketPriority, type TicketStatus } from "./labels";

/** What a history line can be about. */
export type TicketField = (typeof TICKET_FIELDS)[number];

/** What the ticket's header changes (#86); the customer is changed from the customer panel (changeCustomer). */
export type HeaderField = Exclude<TicketField, "customer">;

/** The customer's own message, a public reply, or an internal note (#87). */
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** A staff member as a ticket names them: the assignee menu, "created by", "Added by". */
export type StaffMember = { id: string; name: string };

/** The workspace's staff, by name: until Release 4 only its owner. */
export async function workspaceStaff(db: WorkspaceDb): Promise<StaffMember[]> {
  const rows = await db
    .select({ id: user.id, email: user.email, firstName: user.firstName, surname: user.surname })
    .from(user);
  return rows
    .map((row) => ({ id: row.id, name: staffName(row) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }) || a.id.localeCompare(b.id));
}

/** An assignee's name from their user ID, given the workspace's staff: none is "Unassigned". */
export const staffNames = (staff: StaffMember[]) => (id: string | null) =>
  id === null ? "Unassigned" : (staff.find((s) => s.id === id)?.name ?? "A former staff member");

/** What the New ticket form sends. assignee: a staff member's ID, or "" for Unassigned. */
export type NewTicketInput = { email: string; name: string; subject: string; message: string; priority: string; assignee: string };

export type TicketErrors = Partial<Record<"email" | "name" | "subject" | "message", string>>;

/** Change customer's fields (#88). */
export type CustomerErrors = Pick<TicketErrors, "email" | "name">;

export type CreateResult =
  /** Files that can't be attached (#195): nothing is saved. */
  | { ok: false; fileErrors: FileRefusal[] }
  | { ok: true; id: string; number: number }
  | { ok: false; fieldErrors: TicketErrors }
  /** Something the form never sends, such as an assignee from another workspace. Nothing is saved. */
  | { ok: false; status: 400 };

export const emailInput = z.email({ error: "Enter a valid email address" });
const nameInput = z.string().max(NAME_MAX, { error: "Use 100 characters or fewer" });
const NAME_MISSING = "Enter the customer's name";
/** The longest subject a ticket has. */
export const SUBJECT_MAX = 250;
export const subjectInput = z.string().min(1, { error: "Enter a subject" }).max(SUBJECT_MAX, { error: "Use 250 characters or fewer" });
/** Any message's text; `empty` is what an empty one is told. */
export const messageInput = (empty: string) => z.string().min(1, { error: empty }).max(20_000, { error: "Keep it under 20,000 characters" });

export const emailOf = (raw: string) => raw.trim().toLowerCase();

/** The customer with this email, ignoring case, if there is one. */
export async function customerWithEmail(db: Pick<WorkspaceDb, "select">, email: string) {
  const [found] = await db
    .select({ id: customer.id, name: customer.name, email: customer.email, suspendedAt: customer.suspendedAt })
    .from(customer)
    .where(sql`lower(${customer.email}) = ${email}`)
    .limit(1);
  return found ?? null;
}

/** A customer already in the workspace, as a form that asks for an email names them. */
export type KnownCustomer = { id: string; name: string };

/** "Known customer: Priya Shah" as the email is typed: the customer this email belongs to, or null for a new one. */
export async function knownCustomer(db: WorkspaceDb, raw: string): Promise<KnownCustomer | null> {
  const email = emailInput.safeParse(emailOf(raw));
  if (!email.success) return null;
  const found = await customerWithEmail(db, email.data);
  return found ? { id: found.id, name: customerName(found) } : null;
}

/** A new customer needs a name (owner, 23 Dec 2026). A known one doesn't: the form doesn't ask for it. */
async function missingName(db: WorkspaceDb, email: string, name: string): Promise<boolean> {
  return !name && !(await customerWithEmail(db, email));
}

/** The ID of the customer with this email: a new one, unless one has it; if another request adds them first, theirs. */
export async function customerFor(tx: Pick<WorkspaceDb, "select" | "insert">, email: string, name: string): Promise<string> {
  const [added] = await tx
    .insert(customer)
    .values({ email, name: name || null })
    .onConflictDoNothing()
    .returning({ id: customer.id });
  return added?.id ?? (await customerWithEmail(tx, email))!.id;
}

/** Gives the customer with this address (in lower case) this name, if one is given and they have none: a saved name is never replaced (#144, #193). */
export async function fillName(tx: Pick<WorkspaceDb, "update">, address: string, name: string | null): Promise<void> {
  if (!name) return;
  await tx
    .update(customer)
    .set({ name, updatedAt: sql`now()` })
    .where(and(eq(sql`lower(${customer.email})`, address), isNull(customer.name)));
}

/**
 * Makes a ticket as the staff member `by.staffId`: the customer by their email (a known one, ignoring case, or a new
 * one with their name), the subject (1 to 250 characters), the customer's message (1 to 20,000), the priority
 * and the assignee (one of `by.staff`, or none). It starts as New. The customer, the ticket, its number, its first
 * message and its "created" line are saved together or not at all, and with them the files uploaded for the message (#195).
 */
export async function createTicket(
  db: WorkspaceDb,
  by: { staffId: string; staff: StaffMember[] },
  raw: NewTicketInput,
  files?: FilesToAttach,
): Promise<CreateResult> {
  const priority = TICKET_PRIORITIES.find((p) => p === raw.priority);
  const assignee = raw.assignee === "" ? null : by.staff.find((s) => s.id === raw.assignee)?.id;
  if (!priority || assignee === undefined) return { ok: false, status: 400 };

  const email = emailInput.safeParse(emailOf(raw.email));
  const name = nameInput.safeParse(raw.name.trim());
  const subject = subjectInput.safeParse(raw.subject.trim());
  const body = messageInput("Enter the customer's message").safeParse(raw.message.trim());
  const fieldErrors: TicketErrors = {};
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!name.success) fieldErrors.name = name.error.issues[0].message;
  if (email.success && name.success && (await missingName(db, email.data, name.data))) fieldErrors.name = NAME_MISSING;
  if (!subject.success) fieldErrors.subject = subject.error.issues[0].message;
  if (!body.success) fieldErrors.message = body.error.issues[0].message;
  if (!email.success || !name.success || !subject.success || !body.success || fieldErrors.name) return { ok: false, fieldErrors };

  // Its ID is made here, as its files go in its own folder first.
  const id = randomUUID();
  return attachFiles(files, id, (kept) =>
    db.transaction(async (tx) => {
      if ((await whatFits(tx, kept, new Date())).leftOut.length > 0) return noRoom;
      const customerId = await customerFor(tx, email.data, name.data);
      const { messageId, ...made } = await insertTicket(
        tx,
        { id, subject: subject.data, priority, customerId, assigneeId: assignee, createdBy: by.staffId, source: "staff" },
        body.data,
      );
      await recordFiles(tx, { ticketId: id, messageId }, kept);
      return { ok: true as const, ...made };
    }),
  );
}

type Writing = Pick<WorkspaceDb, "select" | "insert" | "update">;

/** Its files don't all fit in the workspace's storage (#201): nothing is saved, and staff choose which to take off. */
const noRoom: { ok: false; fileErrors: FileRefusal[] } = { ok: false, fileErrors: [{ uploadId: null, error: STORAGE_FULL }] };

/**
 * Saves a ticket with the next number, the customer's first message and its "created" line. from: the email the
 * message came in, if it did, and which of the workspace's addresses that was written to (#203). Call it in a transaction.
 */
async function insertTicket(
  tx: Writing,
  values: Pick<typeof ticket.$inferSelect, "subject" | "priority" | "customerId" | "assigneeId" | "createdBy" | "source"> & { id?: string },
  body: string,
  from: { mailMessageId: string; writtenTo: string | null } | null = null,
): Promise<{ id: string; number: number; messageId: string }> {
  // The next number: the counter's row stays locked until this transaction ends, so numbers are gapless.
  const [{ number }] = await tx
    .insert(ticketCounter)
    .values({ lastNumber: 1 })
    .onConflictDoUpdate({ target: ticketCounter.one, set: { lastNumber: sql`${ticketCounter.lastNumber} + 1` } })
    .returning({ number: ticketCounter.lastNumber });
  const [made] = await tx
    .insert(ticket)
    .values({ ...values, number })
    .returning({ id: ticket.id, createdAt: ticket.createdAt });
  const { customerId, createdBy } = values;
  const [first] = await tx
    .insert(message)
    .values({ ticketId: made.id, customerId, addedBy: createdBy, body, mailMessageId: from?.mailMessageId, writtenTo: from?.writtenTo, createdAt: made.createdAt })
    .returning({ id: message.id });
  await tx.insert(ticketEvent).values({
    ticketId: made.id,
    actorId: createdBy,
    customerId: values.source === "staff" ? null : customerId,
    kind: "created",
    createdAt: made.createdAt,
  });
  return { id: made.id, number, messageId: first.id };
}

/**
 * Makes a ticket of a customer's own web form request (#144): New, Normal and Unassigned, for the customer with this
 * email, or a new one. The name they gave fills an empty saved name but never replaces one. madeBy: the staff member who
 * let it through from the Held list (#147), who gets a history line after the customer's. Call it in a transaction.
 */
export async function ticketFromRequest(
  tx: Writing,
  request: { email: string; name: string; subject: string; body: string },
  madeBy: string | null = null,
): Promise<{ id: string; number: number; messageId: string }> {
  const customerId = await customerFor(tx, request.email, request.name);
  await fillName(tx, emailOf(request.email), request.name);
  const made = await insertTicket(
    tx,
    { subject: request.subject, priority: "normal", customerId, assigneeId: null, createdBy: null, source: "web_form" },
    request.body,
  );
  // At the transaction's time, as everything insertTicket wrote; seq keeps it after the "created" line.
  if (madeBy) await tx.insert(ticketEvent).values({ ticketId: made.id, actorId: madeBy, kind: "let_through" });
  return made;
}

/**
 * Makes a ticket of a customer's email (#148): New, Normal and Unassigned, for the customer with this address (in lower
 * case), who stays as they are, or a new one with this name. inReplyTo: the number of the ticket it answered but
 * couldn't join (#149), which gets a history line. madeBy: the staff member who let it through from the Held list (#150),
 * who gets one after it. Call it in a transaction.
 */
export async function ticketFromEmail(
  tx: Writing,
  email: { address: string; name: string; subject: string; body: string; mailMessageId: string; writtenTo: string | null },
  inReplyTo: number | null = null,
  madeBy: string | null = null,
): Promise<{ id: string; number: number; messageId: string }> {
  const customerId = await customerFor(tx, email.address, email.name);
  const made = await insertTicket(
    tx,
    { subject: email.subject, priority: "normal", customerId, assigneeId: null, createdBy: null, source: "email" },
    email.body,
    email,
  );
  if (inReplyTo !== null) await tx.insert(ticketEvent).values({ ticketId: made.id, customerId, kind: "in_reply_to", toValue: String(inReplyTo) });
  if (madeBy) await tx.insert(ticketEvent).values({ ticketId: made.id, actorId: madeBy, kind: "let_through" });
  return made;
}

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
    .where(and(inArray(ticketCc.ticketId, found.map(({ id }) => id)), eq(sql`lower(${customer.email})`, address)));
  const isTheirs = (id: string, email: string) => emailOf(email) === address || copiedOn.some((cc) => cc.id === id);
  const named = [...ids.map((id) => found.find((t) => t.id === ticketOf(id))), ...numbers.map((number) => found.find((t) => t.number === number))]
    .filter((t) => t !== undefined)
    .map(({ id, number, deletedAt, email }) => ({ id, number, joins: deletedAt === null && isTheirs(id, email) }));
  return named.find((t) => t.joins) ?? named[0] ?? null;
}

/** The statuses that a customer's reply, or a reply that couldn't be delivered, makes Open (baseline §1k); New stays New. */
const REOPENED: TicketStatus[] = ["pending", "on_hold", "solved"];

/**
 * Adds a customer's emailed reply to their ticket (#149), or to one they are a CC on (#193): the message, the ticket's updated time and, when it was
 * Pending, On-hold or Solved, Open with a history line, all at the same time. The assignee stays. Returns the message's
 * ID, or null, with nothing
 * written, when it can't join after all: the ticket was deleted, moved to another customer or lost them as a CC meanwhile. Call it in a
 * transaction.
 */
export async function addCustomerReply(tx: Writing & Pick<WorkspaceDb, "$count">, id: string, email: { address: string; body: string; mailMessageId: string; writtenTo: string | null }): Promise<string | null> {
  const [current] = await tx
    .select({ status: ticket.status, deletedAt: ticket.deletedAt, customerId: ticket.customerId })
    .from(ticket)
    .where(eq(ticket.id, id))
    .for("update");
  if (!current || current.deletedAt) return null;
  // Read after the lock, as in addMessage.
  const from = await customerWithEmail(tx, email.address);
  if (!from) return null;
  const isCc = async () => (await tx.$count(ticketCc, and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, from.id)))) > 0;
  if (from.id !== current.customerId && !(await isCc())) return null;

  const reopens = REOPENED.includes(current.status);
  await tx
    .update(ticket)
    .set({ ...(reopens && { status: "open" }), updatedAt: sql`clock_timestamp()` })
    .where(eq(ticket.id, id));
  const createdAt = sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`;
  const [added] = await tx
    .insert(message)
    .values({ ticketId: id, customerId: from.id, body: email.body, mailMessageId: email.mailMessageId, writtenTo: email.writtenTo, createdAt })
    .returning({ id: message.id });
  if (reopens) {
    await tx.insert(ticketEvent).values({
      ticketId: id,
      customerId: from.id,
      kind: "changed",
      field: "status",
      fromValue: current.status,
      toValue: "open",
      createdAt,
    });
  }
  return added.id;
}

/**
 * Brings a ticket back when a reply on it couldn't be delivered (#151): its updated time moves and, when it was Pending,
 * On-hold or Solved, it is Open with a history line, at the same time. The assignee stays. A deleted ticket stays as it is
 * (owner, 25 Dec 2026). Returns whether it made the ticket Open, or null for a deleted one. Call it in a transaction.
 */
export async function reopenUndelivered(tx: Writing, id: string): Promise<{ reopened: boolean } | null> {
  const [current] = await tx.select({ status: ticket.status, deletedAt: ticket.deletedAt }).from(ticket).where(eq(ticket.id, id)).for("update");
  if (!current || current.deletedAt) return null;
  const reopens = REOPENED.includes(current.status);
  await tx
    .update(ticket)
    .set({ ...(reopens && { status: "open" }), updatedAt: sql`clock_timestamp()` })
    .where(eq(ticket.id, id));
  if (!reopens) return { reopened: false };
  await tx.insert(ticketEvent).values({
    ticketId: id,
    kind: "undelivered",
    field: "status",
    fromValue: current.status,
    toValue: "open",
    createdAt: sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`,
  });
  return { reopened: true };
}

/** The sample ticket (#90, baseline §1e), word for word. Its message: owner, 23 Dec 2026. */
const SAMPLE = {
  email: SAMPLE_CUSTOMER_EMAIL,
  name: "Sample customer",
  subject: "SAMPLE: Unable to sign in after a password reset",
  message: [
    "Hi, this is a sample message so you can try replying.",
    "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three times.",
    "Can you help me get back into my account?",
    "Thanks",
  ].join("\n\n"),
};

/**
 * Makes the sample ticket when the owner finishes onboarding (#90): a real ticket, #1, from "Sample customer", New,
 * Normal and assigned to the owner. ChatNow made it, so its message's "Added by" and its "created" line have no staff
 * member. At most once per workspace, and only as its first ticket: the ticket counter is its record, and that row
 * outlives the ticket, so a second call, two at once, or one after the sample is deleted makes nothing and gives null.
 */
export async function makeSampleTicket(db: WorkspaceDb, by: { ownerId: string }): Promise<{ id: string } | null> {
  return db.transaction(async (tx) => {
    const [first] = await tx.insert(ticketCounter).values({ lastNumber: 1 }).onConflictDoNothing().returning({ number: ticketCounter.lastNumber });
    if (!first) return null;
    const customerId = await customerFor(tx, SAMPLE.email, SAMPLE.name);
    const [made] = await tx
      .insert(ticket)
      .values({ number: first.number, subject: SAMPLE.subject, customerId, assigneeId: by.ownerId, createdBy: null })
      .returning({ id: ticket.id, createdAt: ticket.createdAt });
    await tx.insert(message).values({ ticketId: made.id, customerId, addedBy: null, body: SAMPLE.message, createdAt: made.createdAt });
    await tx.insert(ticketEvent).values({ ticketId: made.id, actorId: null, kind: "created", createdAt: made.createdAt });
    return { id: made.id };
  });
}

/** A change from the ticket's header (#86): a status, a priority, an assignee's ID ("" for Unassigned) or a subject. */
export type TicketChange = { field: HeaderField; value: string };

export type ChangeResult =
  /** changed: false when it already had that value, so nothing was written. */
  | { ok: true; changed: boolean }
  /** A subject refused in place. */
  | { ok: false; error: string }
  /** 400: something the header never sends (New again, Closed, an assignee from another workspace). 404: no such ticket here. 410: it is deleted. */
  | { ok: false; status: 400 | 404 | 410 };

/**
 * Changes one of a ticket's status, priority, assignee or subject as the staff member `by.staffId` (TKT-02). A real
 * change moves the ticket's updated time and writes one history line with the value before and after, together;
 * choosing the value it already has writes nothing. A deleted ticket can't be changed (#92). The ticket's row is locked while it is read, so two changes at
 * once each see the other's result as their "before".
 */
export async function changeTicket(
  db: WorkspaceDb,
  by: { staffId: string; staff: StaffMember[] },
  id: string,
  change: TicketChange,
): Promise<ChangeResult> {
  let value: string | null;
  switch (change.field) {
    case "status":
    case "priority": {
      const known = change.field === "status" ? TICKET_STATUSES : TICKET_PRIORITIES;
      const found = known.find((v) => v === change.value);
      if (!found) return { ok: false, status: 400 };
      value = found;
      break;
    }
    case "assignee": {
      const found = change.value === "" ? null : by.staff.find((s) => s.id === change.value)?.id;
      if (found === undefined) return { ok: false, status: 400 };
      value = found;
      break;
    }
    case "subject": {
      const subject = subjectInput.safeParse(change.value.trim());
      if (!subject.success) return { ok: false, error: subject.error.issues[0].message };
      value = subject.data;
      break;
    }
    default:
      return { ok: false, status: 400 };
  }
  if (!isId(id)) return { ok: false, status: 404 };
  const property = ({ status: "status", priority: "priority", assignee: "assigneeId", subject: "subject" } as const)[change.field];
  const column = ticket[property];

  return db.transaction(async (tx) => {
    const [current] = await tx.select({ status: ticket.status, deletedAt: ticket.deletedAt, value: column }).from(ticket).where(eq(ticket.id, id)).for("update");
    if (!current) return { ok: false as const, status: 404 as const };
    if (current.deletedAt) return { ok: false as const, status: 410 as const };
    if (current.value === value) return { ok: true as const, changed: false };
    if (change.field === "status" && !(statusChoices(current.status) as string[]).includes(value!)) return { ok: false as const, status: 400 as const };

    // The clock now, after the lock, not when the transaction began: a change that waited comes after the one it waited for.
    await tx
      .update(ticket)
      .set({ [property]: value, updatedAt: sql`clock_timestamp()` })
      .where(eq(ticket.id, id));
    await tx.insert(ticketEvent).values({
      ticketId: id,
      actorId: by.staffId,
      kind: "changed",
      field: change.field,
      fromValue: current.value,
      toValue: value,
      // Exactly the ticket's new updated time.
      createdAt: sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`,
    });
    return { ok: true as const, changed: true };
  });
}

/** Who Change customer moves a ticket to (#88): the known customer the form found, or an email with a new one's name. */
export type ChosenCustomer = { customerId: string } | { email: string; name: string };

/** Whose addresses are the helpdesk's own: the main database, and the workspace. */
type Helpdesk = { main: MainDb; workspace: { slug: string; region: string } };

/** What becomes of the old customer (#194). keepAsCc: whether the box was ticked, or undefined when it wasn't there. */
export type OldCustomer = Helpdesk & { keepAsCc: boolean | undefined };

export type ChangeCustomerResult =
  /** changed: false when it is already their ticket, so nothing was written. */
  | { ok: true; changed: boolean }
  | { ok: false; fieldErrors: CustomerErrors }
  /** 400: a customer this workspace hasn't got. 404: no such ticket here. 410: it is deleted. */
  | { ok: false; status: 400 | 404 | 410 };

/**
 * Moves a ticket that was logged under the wrong person to another customer, as the staff member `by.staffId` (#88):
 * a known one, by ID or by email ignoring case, or a new one made from the email and name. The customer's
 * messages on it become the new customer's too (owner, 23 Dec 2026), but a CC's stay theirs (#193). The move, any new customer, the ticket's updated
 * time and one history line are saved together. One who was a CC no longer is (#192). Its own customer again writes nothing. A deleted ticket can't be moved
 * (#92). old: with keepAsCc the old customer becomes a CC, whose messages stay theirs (#194), unless they can't be one by now: the
 * ticket is then moved all the same.
 */
export async function changeCustomer(db: WorkspaceDb, by: { staffId: string }, id: string, to: ChosenCustomer, old?: OldCustomer): Promise<ChangeCustomerResult> {
  let find: (tx: Pick<WorkspaceDb, "select" | "insert">) => Promise<string | undefined>;
  if ("customerId" in to) {
    const { customerId } = to;
    if (!isId(customerId)) return { ok: false, status: 400 };
    find = async (tx) => (await tx.select({ id: customer.id }).from(customer).where(eq(customer.id, customerId)))[0]?.id;
  } else {
    const email = emailInput.safeParse(emailOf(to.email));
    const name = nameInput.safeParse(to.name.trim());
    const fieldErrors: CustomerErrors = {};
    if (!email.success) fieldErrors.email = email.error.issues[0].message;
    if (!name.success) fieldErrors.name = name.error.issues[0].message;
    if (email.success && name.success && (await missingName(db, email.data, name.data))) fieldErrors.name = NAME_MISSING;
    if (!email.success || !name.success || fieldErrors.name) return { ok: false, fieldErrors };
    find = (tx) => customerFor(tx, email.data, name.data);
  }
  if (!isId(id)) return { ok: false, status: 404 };

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(ticket).where(eq(ticket.id, id)).for("update");
    if (!current) return { ok: false as const, status: 404 as const };
    if (current.deletedAt) return { ok: false as const, status: 410 as const };
    const customerId = await find(tx);
    if (!customerId) return { ok: false as const, status: 400 as const };
    if (customerId === current.customerId) return { ok: true as const, changed: false };

    // First, so a new customer who was a CC leaves room for the old one.
    await tx.delete(ticketCc).where(and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, customerId)));
    const person = async (which: string) => (await tx.select().from(customer).where(eq(customer.id, which)))[0];
    const kept =
      old?.keepAsCc === true &&
      canHaveCcs(current, await person(customerId)) &&
      (await tx.$count(ticketCc, eq(ticketCc.ticketId, id))) < CCS_MAX &&
      (await canStayAsCc(tx, old, current, await person(current.customerId)));

    // As in changeTicket: the clock now, after the lock, and the same time on the line.
    await tx
      .update(ticket)
      .set({ customerId, updatedAt: sql`clock_timestamp()` })
      .where(eq(ticket.id, id));
    if (kept) await tx.insert(ticketCc).values({ ticketId: id, customerId: current.customerId });
    else {
      await tx
        .update(message)
        .set({ customerId })
        .where(and(eq(message.ticketId, id), eq(message.customerId, current.customerId)));
    }
    await tx.insert(ticketEvent).values({
      ticketId: id,
      actorId: by.staffId,
      kind: "changed",
      field: "customer",
      fromValue: current.customerId,
      toValue: customerId,
      // Null when it was asked for but couldn't be done: that isn't a staff member's no.
      keptAsCc: kept || (old?.keepAsCc === false ? false : null),
      createdAt: sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`,
    });
    return { ok: true as const, changed: true };
  });
}

/** What the composer sends (#87): a public reply with the status to set, or an internal note, which has none. */
export type NewMessage = { kind: "reply"; body: string; status: string } | { kind: "note"; body: string };

export type AddMessageResult =
  /** email: a public reply's, saved with it and now to be sent (sendReply). None for a note, or the sample or a suspended customer. */
  | { ok: true; email?: EmailToSend }
  /** Files that can't be attached (#195): nothing is saved. */
  | { ok: false; fileErrors: FileRefusal[] }
  /** Refused in place: the text, or because the ticket was deleted meanwhile, so what was typed is kept. */
  | { ok: false; error: string }
  /** 400: a kind or status the composer never sends. 404: no such ticket here. */
  | { ok: false; status: 400 | 404 };

/** Under the reply box, when the ticket was deleted while it was being typed (owner, 24 Dec 2026). */
const TICKET_DELETED = "This ticket was deleted. Restore it to add this.";

/**
 * Adds a public reply or an internal note to a ticket as the staff member `by.staffId` (WS-03): 1 to 20,000
 * characters. A reply also sets the chosen status, with a history line when that changes it; a note never touches the
 * status. The message, the status, its line and the ticket's updated time are saved together, all at the same time, and
 * with them a reply's email to the customer (#142), which the caller then sends: whatever becomes of it, the reply is saved.
 * files: uploaded for a note (#195), and saved with it; a reply takes none until #197.
 */
export async function addMessage(
  db: WorkspaceDb,
  by: { staffId: string },
  id: string,
  input: NewMessage,
  { files, now = new Date() }: { files?: FilesToAttach; now?: Date } = {},
): Promise<AddMessageResult> {
  if (input.kind !== "reply" && input.kind !== "note") return { ok: false, status: 400 };
  const body = messageInput(input.kind === "reply" ? "Enter a reply" : "Enter a note").safeParse(input.body.trim());
  if (!body.success) return { ok: false, error: body.error.issues[0].message };
  if (!isId(id)) return { ok: false, status: 404 };

  return attachFiles(files, id, (kept) => db.transaction(async (tx) => {
    if ((await whatFits(tx, kept, now)).leftOut.length > 0) return noRoom;
    const [current] = await tx
      .select({ status: ticket.status, deletedAt: ticket.deletedAt, customerId: ticket.customerId })
      .from(ticket)
      .where(eq(ticket.id, id))
      .for("update");
    if (!current) return { ok: false as const, status: 404 as const };
    if (current.deletedAt) return { ok: false as const, error: TICKET_DELETED };
    const status = input.kind === "reply" ? statusChoices(current.status).find((choice) => choice === input.status) : current.status;
    if (!status) return { ok: false as const, status: 400 as const };

    // As in changeTicket: the clock now, after the lock, and the same time on everything written.
    await tx
      .update(ticket)
      .set({ status, updatedAt: sql`clock_timestamp()` })
      .where(eq(ticket.id, id));
    const createdAt = sql`(select ${ticket.updatedAt} from ${ticket} where ${ticket.id} = ${id})`;
    const [added] = await tx
      .insert(message)
      .values({ ticketId: id, kind: input.kind, addedBy: by.staffId, body: body.data, createdAt })
      .returning({ id: message.id });
    await recordFiles(tx, { ticketId: id, messageId: added.id }, kept);
    let email: EmailToSend | null = null;
    if (input.kind === "reply") {
      // Read after the lock, not joined to it: a join finds nothing if the ticket's customer changed while this waited.
      const [{ to, suspendedAt }] = await tx
        .select({ to: customer.email, suspendedAt: customer.suspendedAt })
        .from(customer)
        .where(eq(customer.id, current.customerId));
      email = await recordReplyEmail(tx, { ticketId: id, messageId: added.id, to, suspended: suspendedAt !== null }, now);
    }
    if (status !== current.status) {
      await tx.insert(ticketEvent).values({
        ticketId: id,
        actorId: by.staffId,
        kind: "changed",
        field: "status",
        fromValue: current.status,
        toValue: status,
        createdAt,
      });
    }
    return email ? { ok: true as const, email } : { ok: true as const };
  }));
}

/** How many days a deleted ticket can be restored for, before it is deleted for good (baseline §1d). */
const DELETED_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When a ticket deleted at `deletedAt` is gone for good. From that moment it is in no list and can't be restored
 * (owner, 24 Dec 2026); the next daily job erases it (eraseDeletedTickets).
 */
const goneAt = (deletedAt: Date) => new Date(deletedAt.getTime() + DELETED_DAYS * DAY_MS);

/** A ticket deleted at this moment or before is gone for good by `now`; one deleted after it can still be restored. */
export const goneIfDeletedBy = (now: Date) => new Date(now.getTime() - DELETED_DAYS * DAY_MS);

/** The days a ticket deleted at `deletedAt` has left: 30 on the day it is deleted, 1 on the last. */
const daysLeft = (deletedAt: Date, now: Date) => Math.min(DELETED_DAYS, Math.ceil((goneAt(deletedAt).getTime() - now.getTime()) / DAY_MS));

/** 403: only the workspace's owner deletes and restores (until roles, Release 4). 404: no such ticket here, or it is gone for good. */
export type DeleteResult = { ok: true } | { ok: false; status: 403 | 404 };

/**
 * Deletes a ticket as the staff member `by.staffId` (#92, TKT-09): it goes from every list and from search, and can't
 * be changed, until it is restored. It keeps its number, and everything on it stays as it was, its updated time too;
 * its history gets a "deleted" line. One that is already deleted stays as it is.
 */
export const deleteTicket = (db: WorkspaceDb, by: { staffId: string; role: string }, id: string) => setDeleted(db, by, id, true);

/**
 * Restore: puts a deleted ticket back as it was, with a "restored" line. One that isn't deleted stays as it
 * is; one whose 30 days are up isn't found, whether or not the daily job has erased it yet.
 */
export const restoreTicket = (db: WorkspaceDb, by: { staffId: string; role: string }, id: string, now = new Date()) =>
  setDeleted(db, by, id, false, now);

async function setDeleted(
  db: WorkspaceDb,
  by: { staffId: string; role: string },
  id: string,
  deleted: boolean,
  now = new Date(),
): Promise<DeleteResult> {
  if (by.role !== "owner") return { ok: false, status: 403 };
  if (!isId(id)) return { ok: false, status: 404 };
  const found = await db.transaction((tx) => setDeletedIn(tx, by, id, deleted ? "deleted" : "restored", now));
  return found ? { ok: true } : { ok: false, status: 404 };
}

/**
 * Deletes or restores a ticket in the caller's transaction, with this history line, once the caller has checked that `by`
 * may. before, after: when it was deleted, or null, before and after this; the same when there was nothing to do. Null for
 * a ticket that isn't here or is gone for good.
 */
export async function setDeletedIn(
  tx: Writing,
  by: { staffId: string },
  id: string,
  kind: "deleted" | "marked_as_spam" | "restored",
  now = new Date(),
): Promise<{ customerId: string; before: Date | null; after: Date | null } | null> {
  const [current] = await tx.select({ deletedAt: ticket.deletedAt, customerId: ticket.customerId }).from(ticket).where(eq(ticket.id, id)).for("update");
  if (!current || (current.deletedAt && current.deletedAt <= goneIfDeletedBy(now))) return null;
  const { customerId, deletedAt: before } = current;
  if ((before === null) === (kind === "restored")) return { customerId, before, after: before };
  // As in changeTicket: the clock now, after the lock. But always later than a suspension the customer already has, even
  // one from this same millisecond: the same time means that this suspended them (suspendedWith).
  const suspendedAt = sql`(select ${customer.suspendedAt} from ${customer} where ${customer.id} = ${customerId})`;
  const [line] = await tx
    .insert(ticketEvent)
    .values({ ticketId: id, actorId: by.staffId, kind, createdAt: sql`greatest(clock_timestamp(), ${suspendedAt} + interval '1 millisecond')` })
    .returning({ at: ticketEvent.createdAt });
  const after = kind === "restored" ? null : line.at;
  await tx.update(ticket).set({ deletedAt: after }).where(eq(ticket.id, id));
  return { customerId, before, after };
}

/**
 * Erases for good every ticket whose 30 days are up, with its messages, history and files, and returns how many (#93,
 * TKT-09; the daily job, src/features/auth/daily-cleanup.ts). Their customers stay, and the ticket counter doesn't
 * move, so their numbers are never given again. A ticket being restored at this moment is waited for, and then kept.
 * One whose files can't be deleted now (#195) stays for the next day's job; this throws once the others are erased.
 */
export async function eraseDeletedTickets(db: WorkspaceDb, files: FileDeps, now = new Date()): Promise<number> {
  const isOver = lte(ticket.deletedAt, goneIfDeletedBy(now));
  let erased = 0;
  const failures: unknown[] = [];
  for (const { id } of await db.select({ id: ticket.id }).from(ticket).where(isOver)) {
    try {
      await db.transaction(async (tx) => {
        const [over] = await tx.select({ id: ticket.id }).from(ticket).where(and(eq(ticket.id, id), isOver)).for("update");
        if (!over) return;
        // The files first: once the ticket's rows are gone, nothing says where they are.
        await deleteFilesOf(tx, files, id);
        // Messages, history lines and the files' rows go with their ticket (on delete cascade).
        await tx.delete(ticket).where(eq(ticket.id, id));
        erased += 1;
      });
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
  return erased;
}

/** Whether a deleted ticket was deleted by "Mark as spam" (#187): the last line that deleted it says so. */
const deletedAsSpam = sql<boolean>`coalesce((
  select ${ticketEvent.kind} from ${ticketEvent}
  where ${ticketEvent.ticketId} = ${ticket.id} and ${ticketEvent.kind} in ('deleted', 'marked_as_spam')
  order by ${ticketEvent.seq} desc limit 1
) = 'marked_as_spam', false)`;

/**
 * Whether marking this deleted ticket as spam is what suspended its customer (#187), and still does: markAsSpam gives both
 * the same time, and setDeletedIn and suspendCustomer see to it that a suspension from before, or a later one, has another.
 */
export const suspendedWith = (deletedAt: Date | null, suspendedAt: Date | null) => deletedAt !== null && deletedAt.getTime() === suspendedAt?.getTime();

/**
 * A deleted ticket, as the alert bar names it. spam: "Mark as spam" deleted it (#187). suspended: what its customer is
 * called when that suspended them, and they still are; null otherwise.
 */
export type DeletedTicket = { id: string; number: number; daysLeft: number; goneAt: Date; spam: boolean; suspended: string | null };

/** The deleted ticket with this ID, for the bar with Undo at its address; null for one that isn't deleted, isn't here or is gone for good. */
export async function deletedTicket(db: WorkspaceDb, id: string, now = new Date()): Promise<DeletedTicket | null> {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ number: ticket.number, deletedAt: ticket.deletedAt, spam: deletedAsSpam, customer: { name: customer.name, email: customer.email, suspendedAt: customer.suspendedAt } })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(eq(ticket.id, id));
  if (!found?.deletedAt || found.deletedAt <= goneIfDeletedBy(now)) return null;
  const { number, deletedAt, spam } = found;
  const suspended = spam && suspendedWith(deletedAt, found.customer.suspendedAt) ? customerName(found.customer) : null;
  return { id, number, daysLeft: daysLeft(deletedAt, now), goneAt: goneAt(deletedAt), spam, suspended };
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

/** A page of the inbox, as the list pane shows it. */
export type InboxList = TicketsView & {
  /** goneAt: when a deleted ticket is deleted for good; null for one that isn't deleted. spam: "Mark as spam" deleted it (#187). */
  rows: (InboxRow & { goneAt: Date | null; spam: boolean })[];
  page: number;
  /** "1–50 of 64": the first and last row's place on this page, and how many the status has. 0 when there are none. */
  from: number;
  to: number;
  total: number;
  /** The page Previous and Next go to, or null when there's none. */
  previous: number | null;
  next: number | null;
  /** False only when the workspace has no tickets at all, in any status, leaving out deleted ones. */
  anyTickets: boolean;
};

const INBOX_PAGE_SIZE = 50;

/** A column's values in a fixed order: 0 for the first of `values`, and so on. */
const placeIn = (column: typeof ticket.status | typeof ticket.priority, values: readonly string[]) =>
  sql`case ${column} ${sql.join(values.map((value, i) => sql`when ${value} then ${i}`), sql` `)} end`;

/** Each sort's one direction (WS-01). The ticket number, newest first, breaks every tie (owner, 23 Dec 2026). */
function inboxOrder(sort: InboxSort, staff: StaffMember[]) {
  switch (sort) {
    case "updated":
      return desc(ticket.updatedAt);
    case "priority":
      return desc(placeIn(ticket.priority, TICKET_PRIORITIES));
    case "requester":
      // As the Customers list: ignoring case, the email standing in for a missing name.
      return asc(sql`lower(coalesce(${customer.name}, ${customer.email}))`);
    case "status":
      return asc(placeIn(ticket.status, TICKET_STATUSES));
    case "assignee": {
      // An order by the name shown (staffName), which comes with the question: Unassigned, then each
      // staff member A to Z, then anyone no longer on the staff.
      const places = staff.map((member, i) => sql`when ${ticket.assigneeId} = ${member.id} then ${i + 1}`);
      return asc(sql`case when ${ticket.assigneeId} is null then 0 ${sql.join(places, sql` `)} else ${staff.length + 1} end`);
    }
    case "number":
      return desc(ticket.number);
  }
}

/**
 * A page of the inbox, 50 to a page (#89, baseline §1d). `asked` is the URL's status, sort and page: "All statuses"
 * leaves out Solved (and Closed), a status shows only its own, and each sort has one direction. A status or sort the
 * inbox hasn't got is the default; a page past the end shows the last one, and anything that isn't a page number the
 * first, as the Customers list does. Deleted tickets (#92) show only when asked for and until their 30 days are up, the
 * last deleted first whatever the sort (owner, 24 Dec 2026), which is kept for the other lists. `staff`: the
 * workspace's, by name, for the assignee sort.
 */
export async function inboxList(
  db: WorkspaceDb,
  staff: StaffMember[],
  asked: { status?: string; sort?: string; page?: string } = {},
  now = new Date(),
): Promise<InboxList> {
  const view = inboxView(asked);
  const kept = isNull(ticket.deletedAt);
  const shown =
    view.status === "deleted"
      ? gt(ticket.deletedAt, goneIfDeletedBy(now))
      : and(kept, view.status ? eq(ticket.status, view.status) : notInArray(ticket.status, ["solved", "closed"]));
  const [{ total }] = await db.select({ total: count() }).from(ticket).where(shown);
  const pages = Math.max(1, Math.ceil(total / INBOX_PAGE_SIZE));
  const current = Math.min(askedPage(asked.page), pages);
  const found = await db
    .select({
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      assigneeId: ticket.assigneeId,
      updatedAt: ticket.updatedAt,
      deletedAt: ticket.deletedAt,
      spam: view.status === "deleted" ? deletedAsSpam : sql<boolean>`false`,
      customer: { name: customer.name, email: customer.email },
    })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(shown)
    .orderBy(view.status === "deleted" ? desc(ticket.deletedAt) : inboxOrder(view.sort, staff), desc(ticket.number))
    .limit(INBOX_PAGE_SIZE)
    .offset((current - 1) * INBOX_PAGE_SIZE);
  const rows = found.map(({ deletedAt, ...row }) => ({ ...row, goneAt: deletedAt && goneAt(deletedAt) }));
  const from = total === 0 ? 0 : (current - 1) * INBOX_PAGE_SIZE + 1;
  return {
    ...view,
    rows,
    page: current,
    from,
    to: total === 0 ? 0 : from + rows.length - 1,
    total,
    previous: current > 1 ? current - 1 : null,
    next: current < pages ? current + 1 : null,
    anyTickets: (view.status !== "deleted" && total > 0) || (await db.select({ id: ticket.id }).from(ticket).where(kept).limit(1)).length > 0,
  };
}

/** One entry in a ticket's thread, oldest first: a message, or a history line. */
export type ThreadEntry =
  /**
   * addedBy, actorId: a staff member's user ID, or null for ChatNow itself (the sample ticket, #90) or the customer
   * (a ticket they sent, #144): its "created" line then says what they are called now.
   */
  /**
   * delivery: what became of a public reply's email (#142); null for one that is never emailed, and for other messages.
   * byEmail: the customer sent it by email, however the ticket itself came (#149). writtenTo: which of the workspace's addresses that email was to (#203), or null when that wasn't recorded. cc: what its writer is called now, when
   * they aren't the ticket's customer but were a CC (#193), still one or not; null for any other message. files: those attached to it (#195), in order.
   * leftOut: those on the customer's email that weren't kept (#198).
   */
  | { kind: "message"; type: MessageKind; id: string; body: string; addedBy: string | null; at: Date; delivery: Delivery | null; byEmail: boolean; writtenTo: string | null; cc: string | null; files: ShownFile[]; leftOut: LeftOut[] }
  | { kind: "created"; id: string; actorId: string | null; customer: string | null; at: Date }
  | { kind: "deleted" | "marked_as_spam" | "restored" | "let_through"; id: string; actorId: string | null; at: Date }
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
  /**
   * from and to as stored: an assignee is a user ID, null for Unassigned. A customer is what they are called now.
   * customer: whose reply caused it (#149), or null when a staff member did it. keptAsCc: the old customer became a CC (#194).
   */
  | { kind: "changed"; id: string; actorId: string | null; customer: string | null; field: TicketField; from: string | null; to: string | null; keptAsCc: boolean; at: Date };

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

/** A ticket of this workspace with its customer and thread, or null: an unknown ID, one that isn't an ID at all, or a deleted ticket. */
export async function getTicket(db: WorkspaceDb, id: string, now = new Date()): Promise<OpenTicket | null> {
  if (!isId(id)) return null;
  const [found] = await db
    .select({ ticket, customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, suspendedAt: customer.suspendedAt } })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(ticket.id, id), isNull(ticket.deletedAt)));
  if (!found) return null;
  const [messages, events, deliveries, ccs, files] = await Promise.all([
    db.select().from(message).where(eq(message.ticketId, id)).orderBy(asc(message.createdAt), asc(message.id)),
    db.select().from(ticketEvent).where(eq(ticketEvent.ticketId, id)).orderBy(asc(ticketEvent.createdAt), asc(ticketEvent.seq)),
    replyDeliveries(db, { ticketId: id, customerEmail: found.customer.email }, now),
    ticketCcs(db, id),
    filesOn(db, id),
  ]);
  // A "changed customer" line stores the two customers' IDs, one about CCs theirs, and one a customer wrote their own.
  const isAboutCc = (e: (typeof events)[number]) => e.kind === "cc_added" || e.kind === "cc_removed";
  const copiedIn = (e: (typeof events)[number]) => (e.kind === "copied_in" ? e.toValue!.split(",") : []);
  const ids = [
    ...events.flatMap((e) => [...(e.field === "customer" ? [e.fromValue!, e.toValue!] : isAboutCc(e) ? [e.toValue!] : copiedIn(e)), ...(e.customerId ? [e.customerId] : [])]),
    ...messages.flatMap((m) => m.customerId ?? []),
  ];
  const named = ids.length ? await db.select().from(customer).where(inArray(customer.id, ids)) : [];
  const called = new Map(named.map((c) => [c.id, customerName(c)]));
  const answered = events.flatMap((e) => (e.kind === "in_reply_to" ? [Number(e.toValue)] : []));
  const there = answered.length
    ? await db
        .select({ id: ticket.id, number: ticket.number })
        .from(ticket)
        .where(and(inArray(ticket.number, answered), or(isNull(ticket.deletedAt), gt(ticket.deletedAt, goneIfDeletedBy(now)))))
    : [];
  const shown = (field: TicketField, value: string | null) => (field === "customer" ? called.get(value!)! : value);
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
      writtenTo: m.writtenTo,
      cc: m.customerId && m.customerId !== found.ticket.customerId ? called.get(m.customerId)! : null,
      files: files.get(m.id) ?? [],
      leftOut: m.leftOut ?? [],
    })),
    ...events.map((e): ThreadEntry => {
      const { id: eventId, actorId, createdAt: at } = e;
      const by = e.customerId && called.get(e.customerId)!;
      switch (e.kind) {
        case "changed":
          return { kind: e.kind, id: eventId, actorId, customer: by, field: e.field!, from: shown(e.field!, e.fromValue), to: shown(e.field!, e.toValue), keptAsCc: e.keptAsCc === true, at };
        case "created":
          return { kind: e.kind, id: eventId, actorId, customer: by, at };
        case "cc_added":
        case "cc_removed":
          return { kind: e.kind, id: eventId, actorId, cc: called.get(e.toValue!)!, at };
        case "copied_in":
          return { kind: e.kind, id: eventId, customer: by!, ccs: copiedIn(e).map((cc) => called.get(cc)!), at };
        case "cc_left_out":
          return { kind: e.kind, id: eventId, name: e.toValue!, at };
        case "undelivered":
          return { kind: e.kind, id: eventId, from: e.fromValue as TicketStatus, to: e.toValue as TicketStatus, at };
        case "in_reply_to": {
          const number = Number(e.toValue);
          return { kind: e.kind, id: eventId, customer: by!, ticket: { number, id: there.find((t) => t.number === number)?.id ?? null }, at };
        }
        default:
          return { kind: e.kind, id: eventId, actorId, at };
      }
    }),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.kind === "message" ? 0 : 1) - (b.kind === "message" ? 0 : 1));
  return { ...found.ticket, customer: found.customer, ccs, thread };
}

/**
 * On the owner finishing onboarding (#90): makes the sample ticket in their workspace's database (`open`) and gives
 * its ID, for the inbox to open "Reply to a sample ticket" over. Null when there is none to show: it was made before,
 * or it can't be made. A failure is logged, never thrown, so the owner always reaches their inbox.
 */
export async function sampleTicketAfterOnboarding(open: () => Promise<WorkspaceDb>, ownerId: string): Promise<string | null> {
  try {
    return (await makeSampleTicket(await open(), { ownerId }))?.id ?? null;
  } catch (error) {
    console.error("Sample ticket not made after onboarding; the inbox opens without it:", ownerId, String(error));
    return null;
  }
}

/** A message in a ticket's thread. */
export type ThreadMessage = Extract<ThreadEntry, { kind: "message" }>;

/** What "Reply to a sample ticket" shows of the sample ticket: who wrote, and their message as its thread has it. */
export type SampleToReply = { id: string; customer: string; message: ThreadMessage };

/** Whether this is the sample ticket (#90): the one ChatNow itself made. */
const isSampleTicket = ({ source, createdBy }: Pick<OpenTicket, "source" | "createdBy">) => source === "staff" && createdBy === null;

/** Whether a ticket of this customer is only for trying things out: the sample ticket, whoever it was moved to, or one of the sample customer's. */
const isSample = (open: Pick<OpenTicket, "source" | "createdBy">, sender: { email: string }) => isSampleTicket(open) || isSampleCustomer(sender.email);

/** Whether a ticket of this customer can be marked as spam (#187): not a sample, whose customer can't be suspended. */
export const canBeSpam = (open: Pick<OpenTicket, "source" | "createdBy">, sender: { email: string }) => !isSample(open, sender);

/** Whether people can be copied on a ticket of this customer (#192): not on a sample. */
export const canHaveCcs = (open: Pick<OpenTicket, "source" | "createdBy">, sender: { email: string }) => !isSample(open, sender);

/**
 * Whether the ticket's customer can stay on it as a CC when it moves to another one (#194), if it has room: not on a sample,
 * nor one whom Add CC would refuse as suspended, staff or the helpdesk's own address.
 */
export async function canStayAsCc(
  db: Pick<WorkspaceDb, "select">,
  { main, workspace }: Helpdesk,
  open: Pick<OpenTicket, "source" | "createdBy">,
  old: { email: string; suspendedAt: Date | null },
): Promise<boolean> {
  const address = emailOf(old.email);
  return canHaveCcs(open, old) && old.suspendedAt === null && !(await isStaffAddress(db, address)) && !(await isOwnAddress(main, workspace, await supportAddressesOf(db), address));
}

/** The sample ticket with this ID, for its sheet (#90); null for any other ticket, or an ID this workspace hasn't got. */
export async function sampleToReply(db: WorkspaceDb, id: string): Promise<SampleToReply | null> {
  const found = await getTicket(db, id);
  const message = found?.thread.find((entry) => entry.kind === "message");
  if (!found || !isSampleTicket(found) || !message) return null;
  return { id: found.id, customer: customerName(found.customer), message };
}

export type CustomerTicket = Pick<InboxRow, "id" | "number" | "subject" | "status" | "updatedAt">;

const customerTicketColumns = { id: ticket.id, number: ticket.number, subject: ticket.subject, status: ticket.status, updatedAt: ticket.updatedAt };

/** All of a customer's tickets, and those they are a CC on (cc, #192), but deleted ones, whatever their status, for their page (#85): the newest first, by number (owner, 23 Dec 2026). */
export async function customerTickets(db: WorkspaceDb, customerId: string): Promise<(CustomerTicket & { cc: boolean })[]> {
  const copiedOn = db.select({ id: ticketCc.ticketId }).from(ticketCc).where(eq(ticketCc.customerId, customerId));
  return db
    .select({ ...customerTicketColumns, cc: sql<boolean>`${ticket.customerId} <> ${customerId}` })
    .from(ticket)
    .where(and(or(eq(ticket.customerId, customerId), inArray(ticket.id, copiedOn)), isNull(ticket.deletedAt)))
    .orderBy(desc(ticket.number));
}

/** The open ticket's customer's other tickets but deleted ones, whatever their status, most recently updated first (#88). */
export async function otherTickets(db: WorkspaceDb, open: Pick<OpenTicket, "id" | "customerId">): Promise<CustomerTicket[]> {
  return db
    .select(customerTicketColumns)
    .from(ticket)
    .where(and(eq(ticket.customerId, open.customerId), ne(ticket.id, open.id), isNull(ticket.deletedAt)))
    .orderBy(desc(ticket.updatedAt), desc(ticket.number));
}

// Times on tickets are in the workspace's time zone until personal time zones in Release 4 (baseline §1j).
const formatted = (at: Date, timezone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone, ...options }).format(at);

/** "21 Dec", with the year when it isn't this year: the header's "created 21 Dec". */
export function ticketDate(at: Date, timezone: string, now = new Date()): string {
  const date = formatted(at, timezone, { day: "numeric", month: "short" });
  const year = formatted(at, timezone, { year: "numeric" });
  return year === formatted(now, timezone, { year: "numeric" }) ? date : `${date} ${year}`;
}

/** An inbox row's, a message's or a history line's time: "21 Dec 2026, 09:31", as "Your recent sign-ins" shows it (owner, 23 Dec 2026). */
export const ticketTime = signInTime;
