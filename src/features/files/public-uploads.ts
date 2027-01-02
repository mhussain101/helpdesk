// Files that are uploaded only once their form is sent: on the web form (#199, WEB-01, TKT-04), by an upload link (#506) and on a new request in the
// portal (#523). Nobody gets an address to upload to before their way in has let them: the form's bot check has passed (web-form/requests.ts,
// portal/requests.ts), or the link works (upload-links/send-files.ts).
// The files wait where any upload does; once all are there they are copied into the folder they are kept in, and it is the copies that are
// checked and kept.
import { randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { UploadTarget } from "@/lib/file-store";
import { scramble } from "@/lib/secret";
import { isReally } from "./file-content";
import { FILES_NOT_UPLOADED, typeCantBeSent, typeOf } from "./file-rules";
import { nameOf, tidy, uploadKey, type FileDeps, type KeptFile } from "./files";
import { storedAsJpeg } from "./heic-pictures";

/** One way in, and its own limits. */
export type WayIn = {
  /** What its passes are signed as, so that one way's are no good for another. */
  signedAs: string;
  /** How long a sender has to upload their files, on a slow phone too. */
  minutes: number;
  /** What is wrong with these files: a line for each thing. */
  errorsOf: (files: { name: string; size: number }[]) => string[];
  /** What it says of a file whose content isn't what its name says. */
  typeRefused: (name: string) => string;
  /** What it says when these files, by name, aren't there. */
  notUploaded: (names: string[]) => string[];
};

/** What the web form and an upload link's page say. */
export const CANT_BE_SENT = { typeRefused: typeCantBeSent, notUploaded: () => [FILES_NOT_UPLOADED] } satisfies Partial<WayIn>;

/** targets: where to put each file, in order. pass: what the second send needs, which only someone who was let in has. */
export type PublicUploads = { pass: string; targets: UploadTarget[] };

/** What a pass says. goodFor: the one thing it is for, such as a held request's ID. */
type Pass = { goodFor: string; until: number; uploads: { uploadId: string; name: string }[] };

/** The files chosen, as the browser says them. */
export const chosenFiles = z.array(z.object({ name: z.string(), size: z.number().int().nonnegative() }));

/** The same, from a form's field. Null when they aren't as the form sends them. */
export function filesIn(field: string): z.infer<typeof chosenFiles> | null {
  try {
    return field === "" ? [] : chosenFiles.parse(JSON.parse(field));
  } catch {
    return null;
  }
}

export const publicFileName = (name: string) => nameOf(name).toWellFormed();

const signatureOf = ({ workspace }: FileDeps, { signedAs }: WayIn, payload: string) => scramble(signedAs, `${workspace.id}/${payload}`);

/** Where these files, which the way's errorsOf has nothing against, may be uploaded: each no bigger than it is said to be. */
export async function startUploads(files: FileDeps, way: WayIn, goodFor: string, chosen: { name: string; size: number }[], now: Date): Promise<PublicUploads> {
  const { minutes } = way;
  const uploads = chosen.map(({ name }) => ({ uploadId: randomUUID(), name }));
  const targets = await Promise.all(
    uploads.map(({ uploadId, name }, i) => files.store.uploadTarget(files.workspace.region, uploadKey(files, uploadId), { type: typeOf(name)!, maxBytes: chosen[i].size, minutes })),
  );
  const payload = Buffer.from(JSON.stringify({ goodFor, until: now.getTime() + minutes * 60_000, uploads } satisfies Pass)).toString("base64url");
  return { pass: `${payload}.${signatureOf(files, way, payload)}`, targets };
}

/** What this workspace signed for this way in, or null: not ours, or too old. */
export function openPass(files: FileDeps, way: WayIn, pass: string, now: Date): Pass | null {
  const [payload, signature = ""] = pass.split(".");
  const [ours, theirs] = [Buffer.from(signatureOf(files, way, payload)), Buffer.from(signature)];
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return null;
  const opened = JSON.parse(Buffer.from(payload, "base64url").toString()) as Pass;
  return opened.until > now.getTime() ? opened : null;
}

/**
 * Puts what was uploaded in the folder it is kept in and saves what it came with: save gets the files, to record them, and says which it
 * used, or null when it saved nothing. Those it didn't use are removed. When one is missing or breaks a rule nothing is saved. The uploads go
 * either way: another try brings its own. keyOf: a file's place in that folder, by its ID. refused: which files broke a rule, by their place among
 * those sent; none when they only weren't there.
 */
export async function keepUploads(
  files: FileDeps,
  way: WayIn,
  { uploads }: Pass,
  keyOf: (id: string) => string,
  save: (kept: KeptFile[]) => Promise<KeptFile[] | null>,
): Promise<{ ok: true } | { ok: false; errors: string[]; refused: number[] }> {
  const { store, workspace } = files;
  const lost = (names: string[]) => ({ ok: false as const, errors: way.notUploaded(names), refused: [] });
  const copies = uploads.map(({ uploadId, name }) => ({ id: randomUUID(), name, type: typeOf(name)!, from: uploadKey(files, uploadId) }));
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
    if (found.length < copies.length) return lost(copies.filter((_, i) => !looks[i]).map(({ name }) => name));
    const kept = found.map(({ file }) => file);
    const isUntrue = ({ file, look }: (typeof found)[number]) => file.size > 0 && !isReally(file.type, look);
    const errors = [...way.errorsOf(kept), ...found.filter(isUntrue).map(({ file }) => way.typeRefused(file.name))];
    if (errors.length > 0) return { ok: false, errors, refused: found.flatMap((one, i) => (isUntrue(one) || way.errorsOf([one.file]).length > 0 ? [i] : [])) };
    // After the limits, which count what was sent: a JPEG can be bigger than its HEIC (#200).
    const converted = await Promise.allSettled(kept.map(async (file) => ({ id: file.id, ...(await storedAsJpeg(files, keyOf(file.id), file)) })));
    const usable = converted.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    if (usable.length < kept.length) return lost(kept.filter((_, i) => converted[i].status === "rejected").map(({ name }) => name));
    used = (await save(usable)) ?? [];
    return { ok: true };
  } finally {
    await tidy(files, [...copies.map(({ from }) => from), ...copies.filter(({ id }) => !used.some((one) => one.id === id)).map(({ id }) => keyOf(id))]);
  }
}
