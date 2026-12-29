// How much of its 1 GB a workspace's files use (#201, docs/requirements/files.md), and what still fits. Counted from the sizes
// in its own database, never from the store: so Amazon's raw copies, and uploads that never joined a message, don't count.
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { heldFile, heldMessage, ticket, ticketFile, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { goneIfDeletedBy } from "@/features/tickets/tickets";
import { refusal, STORAGE_FULL, STORAGE_MAX_BYTES } from "./file-rules";
import { startUpload, type FileDeps } from "./files";

type Reading = Pick<WorkspaceDb, "select">;

/**
 * The bytes a workspace's files use: those on tickets, a deleted one's too while it can be restored, and those on messages
 * that are held. Of a held message that became a ticket only the ticket's count.
 */
export async function storageUsed(db: Reading, now = new Date()): Promise<number> {
  const total = (size: typeof ticketFile.size | typeof heldFile.size) => ({ bytes: sql`coalesce(sum(${size}), 0)`.mapWith(Number) });
  const [onTickets] = await db
    .select(total(ticketFile.size))
    .from(ticketFile)
    .innerJoin(ticket, eq(ticketFile.ticketId, ticket.id))
    .where(or(isNull(ticket.deletedAt), gt(ticket.deletedAt, goneIfDeletedBy(now))));
  const [held] = await db
    .select(total(heldFile.size))
    .from(heldFile)
    .innerJoin(heldMessage, eq(heldFile.heldMessageId, heldMessage.id))
    .where(and(isNull(heldMessage.ticketId), gt(heldMessage.expiresAt, now)));
  return onTickets.bytes + held.bytes;
}

/**
 * Which of these new files fit, in order, and which are left out: each that would take the workspace past its limit. Call it in
 * the transaction that records them: whoever adds files at the same time waits for that to end, so they never pass the limit
 * together. Call it before a ticket or a customer is locked, as everyone does, so that no two wait for each other.
 */
export async function whatFits<T extends { name: string; size: number }>(
  tx: Reading & Pick<WorkspaceDb, "execute">,
  files: T[],
  now: Date,
): Promise<{ kept: T[]; leftOut: LeftOut[] }> {
  if (files.length === 0) return { kept: [], leftOut: [] };
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('file-storage', 0))`);
  let used = await storageUsed(tx, now);
  const kept: T[] = [];
  const leftOut: LeftOut[] = [];
  for (const file of files) {
    if (used + file.size > STORAGE_MAX_BYTES) {
      leftOut.push({ name: file.name, reason: "storage" });
      continue;
    }
    used += file.size;
    kept.push(file);
  }
  return { kept, leftOut };
}

/**
 * startUpload for a staff member's file, refused at once when it wouldn't fit. before: the bytes of the files already chosen for
 * the same message, as their browser says; whether they all fit is checked again when the message is saved.
 */
export async function startStaffUpload(db: Reading, files: FileDeps, asked: { name: string; size: number }, before: number): ReturnType<typeof startUpload> {
  if (refusal(asked) === null && (await storageUsed(db)) + Math.max(0, before) + asked.size > STORAGE_MAX_BYTES) return { ok: false, error: STORAGE_FULL };
  return startUpload(files, asked);
}
