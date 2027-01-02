// What still fits in a workspace's 1 GB of files (#201, docs/requirements/files.md). How much they use: storage-used.ts.
import { sql } from "drizzle-orm";
import type { LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { refusal, STORAGE_FULL, STORAGE_MAX_BYTES, type FilesAudience } from "./file-rules";
import { startUpload, type FileDeps } from "./files";
import { storageUsed } from "./storage-used";

type Reading = Pick<WorkspaceDb, "select">;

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

/** Whether this many more bytes fit now. Only a first answer, before an upload: whatFits settles it. */
export async function hasRoomFor(db: Reading, bytes: number, now?: Date): Promise<boolean> {
  return (await storageUsed(db, now)) + bytes <= STORAGE_MAX_BYTES;
}

/**
 * startUpload for a file of a message that is being written, refused at once when it wouldn't fit. before: the bytes of the files already
 * chosen for the same message, as the browser says; whether they all fit is checked again when the message is saved. by: who is told.
 */
export async function startUploadThatFits(db: Reading, files: FileDeps, asked: { name: string; size: number }, before: number, by: FilesAudience): ReturnType<typeof startUpload> {
  if (refusal(asked) === null && !(await hasRoomFor(db, Math.max(0, before) + asked.size))) return { ok: false, error: STORAGE_FULL[by] };
  return startUpload(files, asked);
}
