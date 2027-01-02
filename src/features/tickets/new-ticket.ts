// Making a ticket (#84, baseline §1d, TKT-01): what New ticket sends and is told, the rules for a subject and a message, and the next
// number. A customer's own message becomes a ticket through place() (place.ts), which saves it with insertTicket here.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { message, ticket, ticketCounter, TICKET_PRIORITIES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerFor, emailInput, emailOf, missingName, NAME_MAX } from "@/features/customers/customers";
import { STORAGE_FULL } from "@/features/files/file-rules";
import { attachFiles, inTicket, recordFiles, type FileRefusal, type FilesToAttach } from "@/features/files/files";
import { whatFits } from "@/features/files/storage";
import type { StaffMember } from "./staff";
import { justMade, type MadeTicket } from "./ticket-change";

/** What the New ticket form sends. assignee: a staff member's ID, or "" for Unassigned. */
export type NewTicketInput = { email: string; name: string; subject: string; message: string; priority: string; assignee: string };

export type TicketErrors = Partial<Record<"email" | "name" | "subject" | "message", string>>;

export type CreateResult =
  /** Files that can't be attached (#195): nothing is saved. */
  | { ok: false; fileErrors: FileRefusal[] }
  | { ok: true; id: string; number: number }
  | { ok: false; fieldErrors: TicketErrors }
  /** Something the form never sends, such as an assignee from another workspace. Nothing is saved. */
  | { ok: false; status: 400 };

export const nameInput = z.string().max(NAME_MAX, { error: "Use 100 characters or fewer" });
export const NAME_MISSING = "Enter the customer's name";
/** The longest subject a ticket has. */
export const SUBJECT_MAX = 250;
export const subjectInput = z.string().min(1, { error: "Enter a subject" }).max(SUBJECT_MAX, { error: "Use 250 characters or fewer" });
/** Any message's text; `empty` is what an empty one is told. */
export const messageInput = (empty: string) => z.string().min(1, { error: empty }).max(20_000, { error: "Keep it under 20,000 characters" });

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
  return attachFiles(files, inTicket(id), (kept) =>
    db.transaction(async (tx) => {
      if ((await whatFits(tx, kept, new Date())).leftOut.length > 0) return noRoom;
      const customerId = await customerFor(tx, email.data, name.data);
      const { number, messageId } = await insertTicket(
        tx,
        { id, subject: subject.data, priority, customerId, assigneeId: assignee, createdBy: by.staffId, source: "staff" },
        body.data,
      );
      await recordFiles(tx, { ticketId: id, messageId }, kept);
      return { ok: true as const, id, number };
    }),
  );
}

type Writing = Pick<WorkspaceDb, "select" | "insert" | "update">;

/** Its files don't all fit in the workspace's storage (#201): nothing is saved, and staff choose which to take off. */
export const noRoom: { ok: false; fileErrors: FileRefusal[] } = { ok: false, fileErrors: [{ uploadId: null, error: STORAGE_FULL.staff }] };

/**
 * Saves a ticket with the next number, the customer's first message and its "created" line. from: the email the
 * message came in, if it did, and which of the workspace's addresses that was written to (#203). cameAt: when that was, if it
 * then waited in Held (#427): the ticket, the message and the line are from that time, and only the updated time is now. at: for
 * more lines written with it. Call it in a transaction.
 */
export async function insertTicket(
  tx: Writing,
  values: Pick<typeof ticket.$inferSelect, "subject" | "priority" | "customerId" | "assigneeId" | "createdBy" | "source"> & { id?: string },
  body: string,
  from: { mailMessageId: string | null; writtenTo: string | null; cameAt?: Date } | null = null,
): Promise<{ id: string; number: number; messageId: string; at: MadeTicket }> {
  // The next number: the counter's row stays locked until this transaction ends, so numbers are gapless.
  const [{ number }] = await tx
    .insert(ticketCounter)
    .values({ lastNumber: 1 })
    .onConflictDoUpdate({ target: ticketCounter.one, set: { lastNumber: sql`${ticketCounter.lastNumber} + 1` } })
    .returning({ number: ticketCounter.lastNumber });
  const [made] = await tx
    .insert(ticket)
    .values({ ...values, number, createdAt: from?.cameAt })
    .returning({ id: ticket.id, createdAt: ticket.createdAt });
  const { customerId, createdBy } = values;
  const [first] = await tx
    .insert(message)
    .values({ ticketId: made.id, customerId, addedBy: createdBy, body, mailMessageId: from?.mailMessageId, writtenTo: from?.writtenTo, createdAt: made.createdAt })
    .returning({ id: message.id });
  const at = justMade(tx, made.id);
  await justMade(tx, made.id, from?.cameAt).line({ kind: "created", by: values.source !== "staff" ? { customerId } : createdBy ? { staffId: createdBy } : null });
  return { id: made.id, number, messageId: first.id, at };
}
