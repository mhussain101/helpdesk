// Files on tickets (#195, TKT-04). The browser uploads a file straight to the private store of the workspace's data region
// (startUpload), into a waiting place that is no ticket's; the stored file is checked there (checkUpload). When its message is
// saved it is copied into the ticket's own folder and the copy is checked again, since the browser could still replace the first
// one; only then is it recorded. Everything here is one workspace's: another's upload or file isn't found.
import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import { ticket, ticketFile } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import type { FileStore, UploadTarget } from "@/lib/file-store";
import { isReally } from "./file-content";
import { FILE_MAX_BYTES, FILES_MAX, isPicture, notUploaded, refusal, shownAs, TOO_MANY_FILES, typeOf, typeRefused } from "./file-rules";

/** The store, and whose files: a workspace and its data region. */
export type FileDeps = { store: FileStore; workspace: { id: string; region: string } };

/** A file the browser has uploaded, by the ID startUpload gave it, and its name. */
export type Chosen = { uploadId: string; name: string };

export type FilesToAttach = FileDeps & { chosen: Chosen[] };

/** Why files can't be attached. uploadId: the one it is about, or null when it is about them all. */
export type FileRefusal = { uploadId: string | null; error: string };

/** A file as its message shows it. picture: a thumbnail that opens it; any other is a name that downloads it. */
export type ShownFile = { id: string; name: string; size: number; picture: boolean };

const uploadKey = ({ workspace }: FileDeps, uploadId: string) => `uploads/${workspace.id}/${uploadId}`;
export const fileKey = ({ workspace }: FileDeps, ticketId: string, id: string) => `files/${workspace.id}/${ticketId}/${id}`;

/** Its name without what can't be seen but changes how it reads, such as the mark that turns "gpj.exe" round. */
export const nameOf = (name: string) => name.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(-255);

/** Where the browser may put a file of this name and size, or why not. */
export async function startUpload(deps: FileDeps, asked: { name: string; size: number }): Promise<({ ok: true; uploadId: string } & UploadTarget) | { ok: false; error: string }> {
  const name = nameOf(asked.name);
  const error = refusal({ name, size: asked.size });
  if (error) return { ok: false, error };
  const uploadId = randomUUID();
  const target = await deps.store.uploadTarget(deps.workspace.region, uploadKey(deps, uploadId), { type: typeOf(name)!, maxBytes: FILE_MAX_BYTES });
  return { ok: true, uploadId, ...target };
}

/** The size of the stored file, or why it can't be attached. One that breaks a rule is removed. */
async function check({ store, workspace }: FileDeps, key: string, name: string): Promise<{ ok: true; size: number } | { ok: false; error: string }> {
  const stored = await store.look(workspace.region, key);
  if (!stored) return { ok: false, error: notUploaded(name) };
  const type = typeOf(name);
  const error = refusal({ name, size: stored.size }) ?? (type && isReally(type, stored) ? null : typeRefused(name));
  if (!error) return { ok: true, size: stored.size };
  await store.remove(workspace.region, [key]);
  return { ok: false, error };
}

/** Checks an upload as soon as it is there, so that a refusal shows before the message is sent. */
export async function checkUpload(deps: FileDeps, { uploadId, name }: Chosen) {
  return isId(uploadId) ? check(deps, uploadKey(deps, uploadId), nameOf(name)) : { ok: false as const, error: notUploaded(nameOf(name)) };
}

export type KeptFile = { id: string; name: string; type: string; size: number };

async function keep(deps: FileDeps, ticketId: string, chosen: Chosen): Promise<{ ok: true; file: KeptFile } | { ok: false; error: string }> {
  const name = nameOf(chosen.name);
  const id = randomUUID();
  const { store, workspace } = deps;
  const key = fileKey(deps, ticketId, id);
  const lost = { ok: false as const, error: notUploaded(name) };
  if (!isId(chosen.uploadId)) return lost;
  const uploaded = uploadKey(deps, chosen.uploadId);
  try {
    if (!(await store.copy(workspace.region, uploaded, key))) return lost;
    const checked = await check(deps, key, name);
    if (checked.ok) return { ok: true, file: { id, name, type: typeOf(name)!, size: checked.size } };
    await store.remove(workspace.region, [uploaded]);
    return checked;
  } catch (error) {
    console.error("The file store failed:", workspace.id, String(error));
    await tidy(deps, [key]);
    return lost;
  }
}

/** A failure here is only logged: what was asked for is done, or refused, whatever becomes of files nobody can see. */
export async function tidy({ store, workspace }: FileDeps, keys: string[]) {
  await store.remove(workspace.region, keys).catch((error) => console.error("Files not removed from the store:", workspace.id, String(error)));
}

/**
 * Puts the chosen files in the ticket's folder and saves their message with them: save gets the files, for recordFiles. When
 * one can't be attached nothing is saved; when nothing is saved the folder is left as it was, and the uploads for another try.
 */
export async function attachFiles<T extends { ok: boolean }>(
  files: FilesToAttach | undefined,
  ticketId: string,
  save: (kept: KeptFile[]) => Promise<T>,
): Promise<T | { ok: false; fileErrors: FileRefusal[] }> {
  if (!files || files.chosen.length === 0) return save([]);
  const { chosen } = files;
  if (chosen.length > FILES_MAX) return { ok: false, fileErrors: [{ uploadId: null, error: TOO_MANY_FILES }] };

  const results = await Promise.all(chosen.map((one) => keep(files, ticketId, one)));
  const kept = results.flatMap((result) => (result.ok ? [result.file] : []));
  const fileErrors = results.flatMap((result, i) => (result.ok ? [] : [{ uploadId: chosen[i].uploadId, error: result.error }]));
  let saved = false;
  try {
    if (fileErrors.length > 0) return { ok: false, fileErrors };
    const outcome = await save(kept);
    saved = outcome.ok;
    return outcome;
  } finally {
    await tidy(files, saved ? chosen.map(({ uploadId }) => uploadKey(files, uploadId)) : kept.map(({ id }) => fileKey(files, ticketId, id)));
  }
}

/** Records the files kept for a message, such as by attachFiles. Call it in the transaction that saves the message. */
export async function recordFiles(tx: Pick<WorkspaceDb, "insert">, on: { ticketId: string; messageId: string }, kept: KeptFile[]): Promise<void> {
  if (kept.length > 0) await tx.insert(ticketFile).values(kept.map((file) => ({ ...file, ...on })));
}

/** A ticket's files, by their message's ID. */
export async function filesOn(db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<Map<string, ShownFile[]>> {
  const rows = await db.select().from(ticketFile).where(eq(ticketFile.ticketId, ticketId)).orderBy(asc(ticketFile.seq));
  const byMessage = new Map<string, ShownFile[]>();
  for (const { id, messageId, name, size, type } of rows) {
    byMessage.set(messageId, [...(byMessage.get(messageId) ?? []), { id, name, size, picture: isPicture(type) }]);
  }
  return byMessage;
}

/**
 * An address that opens this file for 5 minutes, or null: no such file here, or its ticket is deleted. as: "shown" or
 * "download", as the Files sheet asks for it (#196); from a message a picture is shown and any other file downloaded.
 */
export async function fileLink(db: WorkspaceDb, deps: FileDeps, id: string, as?: "shown" | "download"): Promise<string | null> {
  if (!isId(id)) return null;
  const [file] = await db
    .select({ ticketId: ticketFile.ticketId, name: ticketFile.name, type: ticketFile.type })
    .from(ticketFile)
    .innerJoin(ticket, eq(ticketFile.ticketId, ticket.id))
    .where(and(eq(ticketFile.id, id), isNull(ticket.deletedAt)));
  if (!file) return null;
  const { name, type } = file;
  const inline = as === "shown" ? shownAs(type) !== null : as === undefined && isPicture(type);
  return deps.store.link(deps.workspace.region, fileKey(deps, file.ticketId, id), { name, type, inline });
}

/** Deletes a ticket's files from the store, before its rows go. */
export async function deleteFilesOf(db: Pick<WorkspaceDb, "select">, deps: FileDeps, ticketId: string): Promise<void> {
  const rows = await db.select({ id: ticketFile.id }).from(ticketFile).where(eq(ticketFile.ticketId, ticketId));
  if (rows.length > 0) await deps.store.remove(deps.workspace.region, rows.map(({ id }) => fileKey(deps, ticketId, id)));
}
