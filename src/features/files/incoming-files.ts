// Files on a customer's email (#198, TKT-04). Every file of an allowed type is kept on its message, however many there are; the
// rest are left out, and the message says so. A held email's files wait in a folder of their own, and are copied into the
// ticket's once it becomes one. Those in the held folder go with the held message.
import { randomUUID } from "node:crypto";
import { asc, eq, inArray } from "drizzle-orm";
import { heldFile, message, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { IncomingFile } from "@/lib/mailer";
import { END_BYTES, START_BYTES } from "@/lib/file-store";
import { isReally } from "./file-content";
import { extensionOf, FILE_MAX_BYTES, typeOf } from "./file-rules";
import { fileKey, nameOf, recordFiles, tidy, type FileDeps, type KeptFile } from "./files";

/** A picture inside the text that is smaller than this is a signature's logo. */
const LOGO_BYTES = 5 * 1024;
/** What signs an email rather than being sent with it: S/MIME's and PGP's. */
const SIGNATURE_TYPES = ["application/pkcs7-signature", "application/x-pkcs7-signature", "application/pgp-signature"];
const SIGNATURE_NAMES = ["smime.p7s", "signature.asc"];

export type NewFile = KeptFile & { content: Buffer };

type Tx = Pick<WorkspaceDb, "select" | "insert" | "update">;

export const heldKey = ({ workspace }: FileDeps, heldId: string, id: string) => `files/${workspace.id}/held/${heldId}/${id}`;

/** Its name with an ending that says its type, if it has none; one with no name at all is "image.png", "file.pdf" or "file" (owner, 28 Dec 2026). */
function fullName({ name, type }: IncomingFile): string {
  const given = nameOf(name ?? "").toWellFormed();
  if (given && /\.[^.\s]+$/.test(given)) return given;
  const extension = extensionOf(type);
  const start = given || (extension && type.startsWith("image/") ? "image" : "file");
  return extension ? `${start}.${extension}` : start;
}

/** Which of an email's files are kept, and which are left out and why. A signature's logo, and a digital signature, are neither: nobody sent them. */
export function sortIncoming(files: IncomingFile[]): { kept: NewFile[]; leftOut: LeftOut[] } {
  const kept: NewFile[] = [];
  const leftOut: LeftOut[] = [];
  for (const file of files) {
    const name = fullName(file);
    const size = file.content.length;
    if (file.inline && file.type.startsWith("image/") && size < LOGO_BYTES) continue;
    if (SIGNATURE_TYPES.includes(file.type) || SIGNATURE_NAMES.includes(name.toLowerCase())) continue;
    const content = Buffer.from(file.content.buffer, file.content.byteOffset, size);
    const type = typeOf(name);
    if (size > FILE_MAX_BYTES) leftOut.push({ name, reason: "size" });
    else if (!type || size === 0 || !isReally(type, { start: content.subarray(0, START_BYTES), end: content.subarray(-END_BYTES) })) leftOut.push({ name, reason: "type" });
    else kept.push({ id: randomUUID(), name, type, size, content });
  }
  return { kept, leftOut };
}

/**
 * Runs a change that stores files as it saves their rows. When it fails, what it stored is removed again. run: gets the files to
 * use, whose store remembers what it was given; it must have saved the rows, or failed, by the time it is done.
 */
export async function storingFiles<T>(files: FileDeps, run: (files: FileDeps) => Promise<T>): Promise<T> {
  const stored: string[] = [];
  const { store } = files;
  const remembering: FileDeps["store"] = {
    ...store,
    put(region, key, file) {
      stored.push(key);
      return store.put(region, key, file);
    },
    copy(region, from, to) {
      stored.push(to);
      return store.copy(region, from, to);
    },
  };
  try {
    return await run({ ...files, store: remembering });
  } catch (error) {
    if (stored.length > 0) await tidy(files, stored);
    throw error;
  }
}

/** Waits for them all, even when one fails, so that none is stored after storingFiles has removed the rest. */
async function all(calls: Promise<unknown>[]): Promise<void> {
  const failed = (await Promise.allSettled(calls)).find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
}

const putAll = ({ store, workspace }: FileDeps, kept: NewFile[], keyOf: (id: string) => string) =>
  all(kept.map(({ id, type, content }) => store.put(workspace.region, keyOf(id), { type, content })));

const rowsOf = (kept: NewFile[]): KeptFile[] => kept.map(({ id, name, type, size }) => ({ id, name, type, size }));

/** Puts a new message's files in its ticket's folder, and records them. Call it in storingFiles, in the message's transaction. */
export async function storeFiles(tx: Tx, files: FileDeps, on: { ticketId: string; messageId: string }, kept: NewFile[]): Promise<void> {
  await putAll(files, kept, (id) => fileKey(files, on.ticketId, id));
  await recordFiles(tx, on, rowsOf(kept));
}

/** The same for a held message. */
export async function storeHeldFiles(tx: Tx, files: FileDeps, heldMessageId: string, kept: NewFile[]): Promise<void> {
  if (kept.length === 0) return;
  await putAll(files, kept, (id) => heldKey(files, heldMessageId, id));
  await recordHeldFiles(tx, heldMessageId, rowsOf(kept));
}

/** Records the files in a held message's folder. Call it in the transaction that saves the message. */
export async function recordHeldFiles(tx: Pick<WorkspaceDb, "insert">, heldMessageId: string, kept: KeptFile[]): Promise<void> {
  if (kept.length > 0) await tx.insert(heldFile).values(kept.map((file) => ({ ...file, heldMessageId })));
}

/** Records what was left out of a new message. */
export async function recordLeftOut(tx: Tx, messageId: string, leftOut: LeftOut[] = []): Promise<void> {
  if (leftOut.length > 0) await tx.update(message).set({ leftOut }).where(eq(message.id, messageId));
}

/** A held message's files, in order. */
export const heldFiles = (db: Pick<WorkspaceDb, "select">, heldMessageId: string) =>
  db.select().from(heldFile).where(eq(heldFile.heldMessageId, heldMessageId)).orderBy(asc(heldFile.seq));

/**
 * Gives a held message's files to the ticket's message it became. Copied, not moved, so that nothing is lost when that can't be
 * saved: the held ones go with the held message, when its days are up. Call it in storingFiles, in the ticket's transaction.
 */
export async function copyHeldFiles(tx: Tx, files: FileDeps, heldMessageId: string, on: { ticketId: string; messageId: string }): Promise<void> {
  const held = await heldFiles(tx, heldMessageId);
  const { store, workspace } = files;
  await all(
    held.map(async ({ id }) => {
      const copied = await store.copy(workspace.region, heldKey(files, heldMessageId, id), fileKey(files, on.ticketId, id));
      if (!copied) throw new Error(`Held file ${id} isn't in the store.`);
    }),
  );
  await recordFiles(tx, on, held.map(({ id, name, type, size }) => ({ id, name, type, size })));
}

/** Deletes these held messages' files from the store, before their rows go. */
export async function deleteHeldFiles(db: Pick<WorkspaceDb, "select">, files: FileDeps, heldMessageIds: string[]): Promise<void> {
  if (heldMessageIds.length === 0) return;
  const rows = await db.select().from(heldFile).where(inArray(heldFile.heldMessageId, heldMessageIds));
  if (rows.length > 0) await files.store.remove(files.workspace.region, rows.map(({ id, heldMessageId }) => heldKey(files, heldMessageId, id)));
}
