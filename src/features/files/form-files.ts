// Files on the web form (#199, WEB-01, TKT-04). Anyone can send the form, so its files have limits of their own, and nobody gets
// an address to upload to before the bot check has passed (requests.ts). They wait where any upload does; once all are there
// they are copied into the held request's own folder, and it is the copies that are checked and kept.
import { randomUUID, timingSafeEqual } from "node:crypto";
import type { UploadTarget } from "@/lib/file-store";
import { scramble } from "@/lib/secret";
import { isReally } from "./file-content";
import { FORM_FILES_NOT_UPLOADED, formFileErrors, formTypeRefused, typeOf } from "./file-rules";
import { nameOf, tidy, uploadKey, type FileDeps, type KeptFile } from "./files";
import { storedAsJpeg } from "./heic-pictures";
import { heldKey } from "./incoming-files";

/** How long a sender has to upload their files, on a slow phone too (owner, 28 Dec 2026). */
const PASS_FOR_MS = 30 * 60 * 1000;

/** targets: where to put each file, in order. pass: what the second send needs, which only someone past the bot check has. */
export type FormUploads = { pass: string; targets: UploadTarget[] };

/** What a pass says. heldId: the held request it is good for, which there is only one of at a time. */
type Pass = { heldId: string; until: number; uploads: { uploadId: string; name: string }[] };

export const formFileName = (name: string) => nameOf(name).toWellFormed();

const signatureOf = ({ workspace }: FileDeps, payload: string) => scramble("web form uploads", `${workspace.id}/${payload}`);

/** Where these files, which formFileErrors has nothing against, may be uploaded: each no bigger than it is said to be. */
export async function startFormUploads(files: FileDeps, chosen: { name: string; size: number }[], now: Date): Promise<FormUploads> {
  const uploads = chosen.map(({ name }) => ({ uploadId: randomUUID(), name }));
  const targets = await Promise.all(
    uploads.map(({ uploadId, name }, i) => files.store.uploadTarget(files.workspace.region, uploadKey(files, uploadId), { type: typeOf(name)!, maxBytes: chosen[i].size })),
  );
  const payload = Buffer.from(JSON.stringify({ heldId: randomUUID(), until: now.getTime() + PASS_FOR_MS, uploads } satisfies Pass)).toString("base64url");
  return { pass: `${payload}.${signatureOf(files, payload)}`, targets };
}

/** What this workspace signed, or null: not ours, or too old. */
export function openPass(files: FileDeps, pass: string, now: Date): Pass | null {
  const [payload, signature = ""] = pass.split(".");
  const [ours, theirs] = [Buffer.from(signatureOf(files, payload)), Buffer.from(signature)];
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return null;
  const opened = JSON.parse(Buffer.from(payload, "base64url").toString()) as Pass;
  return opened.until > now.getTime() ? opened : null;
}

/**
 * Puts what was uploaded in the held request's folder and saves the request with it: save gets the files, for recordHeldFiles, and
 * says which it used, or null when it didn't save the request. Those it didn't use are removed. When one is missing or breaks a rule nothing is saved. The uploads go either way: another try
 * brings its own.
 */
export async function keepFormFiles(files: FileDeps, { heldId, uploads }: Pass, save: (kept: KeptFile[]) => Promise<KeptFile[] | null>): Promise<{ ok: true } | { ok: false; errors: string[] }> {
  const { store, workspace } = files;
  const copies = uploads.map(({ uploadId, name }) => ({ id: randomUUID(), name, type: typeOf(name)!, from: uploadKey(files, uploadId) }));
  const keyOf = (id: string) => heldKey(files, heldId, id);
  let used: KeptFile[] = [];
  try {
    // Each waits for its own errors, so that none is stored after the rest are removed.
    const looks = await Promise.all(
      copies.map(async ({ id, from }) => {
        try {
          return (await store.copy(workspace.region, from, keyOf(id))) ? await store.look(workspace.region, keyOf(id)) : null;
        } catch (error) {
          console.error("The file store failed:", workspace.id, String(error));
          return null;
        }
      }),
    );
    const found = copies.flatMap(({ id, name, type }, i) => {
      const look = looks[i];
      return look ? [{ file: { id, name, type, size: look.size }, look }] : [];
    });
    if (found.length < copies.length) return { ok: false, errors: [FORM_FILES_NOT_UPLOADED] };
    const kept = found.map(({ file }) => file);
    const untrue = found.filter(({ file, look }) => file.size > 0 && !isReally(file.type, look)).map(({ file }) => formTypeRefused(file.name));
    const errors = [...formFileErrors(kept), ...untrue];
    if (errors.length > 0) return { ok: false, errors };
    // After the limits, which count what was sent: a JPEG can be bigger than its HEIC (#200).
    const converted = await Promise.allSettled(kept.map(async (file) => ({ id: file.id, ...(await storedAsJpeg(files, keyOf(file.id), file)) })));
    const usable = converted.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    if (usable.length < kept.length) return { ok: false, errors: [FORM_FILES_NOT_UPLOADED] };
    used = (await save(usable)) ?? [];
    return { ok: true };
  } finally {
    await tidy(files, [...copies.map(({ from }) => from), ...copies.filter(({ id }) => !used.some((one) => one.id === id)).map(({ id }) => keyOf(id))]);
  }
}
