// Held messages (#147, EML-04, baseline §1k): what was sent in but hasn't become a ticket, which the owner reads, makes
// a ticket of or deletes: web form requests whose sender hasn't confirmed them (src/features/web-form), and emails that
// shouldn't become a ticket by themselves (#150, src/features/receiving), and either from a suspended customer (#186),
// until lifting the suspension lets them through.
// Every function takes the signed-in staff member's own workspace database (requireWorkspace) and refuses anyone but
// the owner. A message counts only until its days are up, whether or not the daily job has deleted it yet.
import { and, asc, count, desc, eq, gt, inArray, isNull, lte, notExists, type SQL } from "drizzle-orm";
import { customer, heldFile, heldMessage, outgoingEmail, type HELD_REASONS, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId, suspendedSender, type SuspendResult } from "@/features/customers/customers";
import type { FileDeps } from "@/features/files/files";
import { copyHeldFiles, deleteHeldFiles, heldFiles, recordLeftOut, storingFiles } from "@/features/files/incoming-files";
import { placeHeldEmail } from "@/features/receiving/receiving";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { askedPage } from "@/features/tickets/inbox-view";
import { ticketFromRequest } from "@/features/tickets/tickets";
import { recordAutomaticEmail, type EmailToSend } from "@/features/workspace-mail/workspace-mail";
import { isOwner } from "@/features/workspaces/workspaces";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;

type HeldReason = (typeof HELD_REASONS)[number];

/** Why a message is held, as the list and the open message say it (baseline §1k, §1l). */
export const HELD_REASON_LABELS: Record<HeldReason, string> = {
  unconfirmed: "Waiting for the sender to confirm",
  virus: "May contain a virus",
  spam: "Looks like spam",
  delivery_failure: "Delivery failure notice",
  automatic_reply: "Automatic reply",
  own_address: "From one of your own addresses",
  staff: "From a staff member",
  suspended_customer: "From a suspended customer",
  too_many: "Too many emails from this sender",
};

type By = { staffId: string; role: string };

export type HeldRow = {
  id: string;
  subject: string;
  /** Empty for an email whose sender gave none. */
  senderName: string;
  senderEmail: string;
  reason: HeldReason;
  receivedAt: Date;
  /** The days until it is deleted for good: 1 on the last. */
  daysLeft: number;
};

/** A page of the Held list. from, to, total, previous and next: as the inbox's (InboxList). */
export type HeldList = {
  rows: HeldRow[];
  page: number;
  from: number;
  to: number;
  total: number;
  previous: number | null;
  next: number | null;
};

const daysLeft = (expiresAt: Date, now: Date) => Math.ceil((expiresAt.getTime() - now.getTime()) / DAY_MS);

const rowColumns = {
  id: heldMessage.id,
  subject: heldMessage.subject,
  senderName: heldMessage.senderName,
  senderEmail: heldMessage.senderEmail,
  reason: heldMessage.reason,
  receivedAt: heldMessage.receivedAt,
};

/** The messages waiting, the newest first, 50 to a page: a page past the end is the last. Null for anyone but the owner. */
export async function heldList(db: WorkspaceDb, by: By, page: string | undefined, now = new Date()): Promise<HeldList | null> {
  if (!isOwner(by)) return null;
  const waiting = and(isNull(heldMessage.ticketId), gt(heldMessage.expiresAt, now));
  const [{ total }] = await db.select({ total: count() }).from(heldMessage).where(waiting);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(askedPage(page), pages);
  const found = await db
    .select({ ...rowColumns, expiresAt: heldMessage.expiresAt })
    .from(heldMessage)
    .where(waiting)
    .orderBy(desc(heldMessage.receivedAt), desc(heldMessage.id))
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE);
  const from = total === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  return {
    rows: found.map(({ expiresAt, ...row }) => ({ ...row, daysLeft: daysLeft(expiresAt, now) })),
    page: current,
    from,
    to: total === 0 ? 0 : from + found.length - 1,
    total,
    previous: current > 1 ? current - 1 : null,
    next: current < pages ? current + 1 : null,
  };
}

/** byEmail: it came by email, not from the web form. files: its own (#198, #199), which nothing opens until it is a ticket. leftOut: those that weren't kept. */
export type OpenHeldMessage = HeldRow & { body: string; byEmail: boolean; files: { name: string; size: number }[]; leftOut: LeftOut[] };

export type OpenHeldResult =
  | { state: "held"; message: OpenHeldMessage }
  /** It became this ticket meanwhile. */
  | { state: "ticket"; ticketId: string }
  /** Deleted, its days are up, or never this workspace's. */
  | { state: "gone" };

/** The whole held message with this ID, or what became of it. Null for anyone but the owner. */
export async function openHeldMessage(db: WorkspaceDb, by: By, id: string, now = new Date()): Promise<OpenHeldResult | null> {
  if (!isOwner(by)) return null;
  if (!isId(id)) return { state: "gone" };
  const [found] = await db
    .select({ ...rowColumns, body: heldMessage.body, email: heldMessage.email, leftOut: heldMessage.leftOut, ticketId: heldMessage.ticketId, expiresAt: heldMessage.expiresAt })
    .from(heldMessage)
    .where(and(eq(heldMessage.id, id), gt(heldMessage.expiresAt, now)));
  if (!found) return { state: "gone" };
  const { ticketId, expiresAt, email, leftOut, ...message } = found;
  if (ticketId) return { state: "ticket", ticketId };
  const files = (await heldFiles(db, id)).map(({ name, size }) => ({ name, size }));
  return { state: "held", message: { ...message, byEmail: email !== null, files, leftOut: email?.leftOut ?? leftOut ?? [], daysLeft: daysLeft(expiresAt, now) } };
}

/**
 * Makes the ticket of a held message that is waiting, with its receipt, which the caller sends (sendReceipt): when its
 * sender confirms it, or, with `madeBy`, when that staff member lets it through, which the ticket's history then says.
 * An email (#150) can join the ticket it answers instead, and never gets a receipt.
 * Call it in a transaction that has the message's row locked (lockHeld), so it makes one ticket at most. suspended:
 * whether its sender is a suspended customer, who is emailed nothing (#186). receipt: null then, and past the day's
 * limit (#145). files: where its own are (#198, #199), in storingFiles. news: to email the other staff (sendTicketNews, #154).
 */
export async function ticketFromHeld(
  tx: Pick<WorkspaceDb, "select" | "insert" | "update" | "$count" | "execute">,
  held: typeof heldMessage.$inferSelect,
  { files, now, suspended, madeBy = null }: { files: FileDeps; now: Date; suspended: boolean; madeBy?: string | null },
): Promise<{ ticketId: string; number: number; receipt: EmailToSend | null; news: TicketNews }> {
  if (held.email) {
    const { id: ticketId, number, messageId, news } = await placeHeldEmail(tx, held.email, now, madeBy);
    await copyHeldFiles(tx, files, held.id, { ticketId, messageId });
    await tx.update(heldMessage).set({ ticketId }).where(eq(heldMessage.id, held.id));
    return { ticketId, number, receipt: null, news };
  }
  const { id: ticketId, number, messageId } = await ticketFromRequest(
    tx,
    { email: held.senderEmail, name: held.senderName, subject: held.subject, body: held.body },
    madeBy,
  );
  await copyHeldFiles(tx, files, held.id, { ticketId, messageId });
  await recordLeftOut(tx, messageId, held.leftOut ?? []);
  await tx.update(heldMessage).set({ ticketId }).where(eq(heldMessage.id, held.id));
  const receipt = suspended ? null : await recordAutomaticEmail(tx, { ticketId, to: held.senderEmail }, now);
  return { ticketId, number, receipt, news: { kind: "new_ticket", ticketId, by: madeBy } };
}

/**
 * This one held message, while its days last, locked until the transaction ends, so a confirm, a Make a ticket and a
 * Delete at once take turns. suspendedCustomerId: its sender, if they are a suspended customer now.
 */
export async function lockHeld(tx: Pick<WorkspaceDb, "select">, which: SQL | undefined, now: Date) {
  const inTime = and(which, gt(heldMessage.expiresAt, now));
  const [sender] = await tx.select({ email: heldMessage.senderEmail }).from(heldMessage).where(inTime);
  if (!sender) return null;
  const suspendedCustomerId = await suspendedSender(tx, sender.email);
  const [held] = await tx.select().from(heldMessage).where(inTime).for("update");
  return held ? { held, suspendedCustomerId } : null;
}

const withId = (id: string) => eq(heldMessage.id, id);

/** Only the owner decides what gets through (and admins from Release 4). */
type Refused = { ok: false; status: 403 };
const refused: Refused = { ok: false, status: 403 };

/**
 * "Make a ticket": makes the ticket its sender's confirming would have, or an email's, had it never been held (#150). One that is already a ticket gives that one,
 * with nothing more to send. ticketId: null when the message is gone (owner, 25 Dec 2026: the list just shows without it).
 */
export async function ticketFromHeldMessage(
  db: WorkspaceDb,
  deps: FileDeps,
  by: By,
  id: string,
  now = new Date(),
): Promise<{ ok: true; ticketId: string | null; receipt: EmailToSend | null; news: TicketNews | null } | Refused> {
  if (!isOwner(by)) return refused;
  if (!isId(id)) return { ok: true, ticketId: null, receipt: null, news: null };
  return storingFiles(deps, (files) => db.transaction(async (tx) => {
    const found = await lockHeld(tx, withId(id), now);
    if (!found || found.held.ticketId) return { ok: true as const, ticketId: found?.held.ticketId ?? null, receipt: null, news: null };
    const suspended = found.suspendedCustomerId !== null;
    const { ticketId, receipt, news } = await ticketFromHeld(tx, found.held, { files, now, suspended, madeBy: by.staffId });
    return { ok: true as const, ticketId, receipt, news };
  }));
}

/**
 * "Delete": deletes a held message and its files for good at once, so its sender's link no longer works. ticketId: null once it is
 * gone; when it became a ticket meanwhile, that ticket, and nothing is deleted.
 */
export async function deleteHeldMessage(
  db: WorkspaceDb,
  files: FileDeps,
  by: By,
  id: string,
  now = new Date(),
): Promise<{ ok: true; ticketId: string | null } | Refused> {
  if (!isOwner(by)) return refused;
  if (!isId(id)) return { ok: true, ticketId: null };
  return db.transaction(async (tx) => {
    const held = (await lockHeld(tx, withId(id), now))?.held;
    if (held && !held.ticketId) {
      // The files first: once the rows are gone, nothing says where they are.
      await deleteHeldFiles(tx, files, [held.id]);
      await tx.delete(heldMessage).where(eq(heldMessage.id, held.id));
    }
    return { ok: true as const, ticketId: held?.ticketId ?? null };
  });
}

/**
 * Lifts a customer's suspension (#185) and, with it, lets through everything still held for it, oldest first, as if "Make
 * a ticket" were pressed on each (#186, baseline §1l). tickets: how many messages that was. receipts, news: to send now, as
 * ticketFromHeldMessage's. One who isn't suspended stays as they are.
 */
export async function liftSuspension(
  db: WorkspaceDb,
  deps: FileDeps,
  by: By,
  id: string,
  now = new Date(),
): Promise<({ ok: true } & LetThrough) | Extract<SuspendResult, { ok: false }>> {
  if (!isOwner(by)) return refused;
  if (!isId(id)) return { ok: false, status: 404 };
  return storingFiles(deps, (files) => db.transaction(async (tx) => {
    const lifted = await tx.update(customer).set({ suspendedAt: null }).where(eq(customer.id, id)).returning({ id: customer.id });
    if (lifted.length === 0) return { ok: false as const, status: 404 as const };
    return { ok: true as const, ...(await letThroughFrom(tx, files, by, id, now)) };
  }));
}

/** What lifting a suspension let through. tickets: how many messages. receipts, news: to send now (sendLetThrough). */
export type LetThrough = { tickets: number; receipts: EmailToSend[]; news: TicketNews[] };

/**
 * Makes tickets of everything held from this customer for being suspended, oldest first. Call it in the transaction that
 * lifted the suspension, which has the customer locked, in storingFiles.
 */
export async function letThroughFrom(tx: Parameters<typeof ticketFromHeld>[0], files: FileDeps, by: { staffId: string }, customerId: string, now: Date): Promise<LetThrough> {
  const waiting = await tx
    .select()
    .from(heldMessage)
    .where(and(eq(heldMessage.suspendedCustomerId, customerId), isNull(heldMessage.ticketId), gt(heldMessage.expiresAt, now)))
    .orderBy(asc(heldMessage.receivedAt), asc(heldMessage.id))
    .for("update");
  const receipts: EmailToSend[] = [];
  const news: TicketNews[] = [];
  for (const held of waiting) {
    const made = await ticketFromHeld(tx, held, { files, now, suspended: false, madeBy: by.staffId });
    if (made.receipt) receipts.push(made.receipt);
    news.push(made.news);
  }
  return { tickets: waiting.length, receipts, news };
}

/**
 * The daily job: deletes every message whose days are up (expiresAt, set when it was held) and returns how many. One
 * that became a ticket goes too: its row was kept only for its sender's link. A deleted message's confirm email
 * is remembered for a day, as the limits on them count it (#145), and then forgotten here. Last go those with files (#198),
 * from the store too: while that is down they stay for the next day's job, and this throws.
 */
export async function deleteExpiredHeldMessages(db: WorkspaceDb, files: FileDeps, now = new Date()): Promise<number> {
  const isOver = lte(heldMessage.expiresAt, now);
  const itsFiles = db.select({ id: heldFile.id }).from(heldFile).where(eq(heldFile.heldMessageId, heldMessage.id));
  const deleted = await db.delete(heldMessage).where(and(isOver, notExists(itsFiles))).returning({ id: heldMessage.id });
  const dayAgo = new Date(now.getTime() - DAY_MS);
  await db
    .delete(outgoingEmail)
    .where(and(eq(outgoingEmail.kind, "confirm"), isNull(outgoingEmail.heldMessageId), lte(outgoingEmail.attemptedAt, dayAgo)));
  const withFiles = (await db.select({ id: heldMessage.id }).from(heldMessage).where(isOver)).map(({ id }) => id);
  await deleteHeldFiles(db, files, withFiles);
  if (withFiles.length > 0) await db.delete(heldMessage).where(inArray(heldMessage.id, withFiles));
  return deleted.length + withFiles.length;
}
