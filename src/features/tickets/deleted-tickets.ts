// Deleting and restoring a ticket (#92, TKT-09), the page of a deleted one, and what the daily job erases for good (#93).
import { and, eq, lte, sql } from "drizzle-orm";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerName, isId } from "@/features/customers/customers";
import { deleteFilesOf, type FileDeps } from "@/features/files/files";
import { may } from "@/features/workspaces/permissions";
import { daysLeft, goneAt, goneIfDeletedBy } from "./deleted-days";
import { deletedAsSpam, writeDeletion } from "./ticket-change";

type Writing = Pick<WorkspaceDb, "select" | "insert" | "update">;

/** 403: they may not delete tickets (permissions.ts). 404: no such ticket here, or it is gone for good. */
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
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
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
  // The clock now, after the lock, as for any change (openForChange). But always later than a suspension the customer already has, even
  // one from this same millisecond: the same time means that this suspended them (suspendedWith).
  const suspendedAt = sql`(select ${customer.suspendedAt} from ${customer} where ${customer.id} = ${customerId})`;
  const at = await writeDeletion(tx, id, { kind, by }, sql`greatest(clock_timestamp(), ${suspendedAt} + interval '1 millisecond')`);
  const after = kind === "restored" ? null : at;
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
