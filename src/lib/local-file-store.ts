// The file store on a laptop, in CI and in tests: a folder, with a folder in it for each data region. As Amazon's does, it takes an
// upload, and gives a file, only at an address it has signed, until that expires. /api/file-store answers there.
import { timingSafeEqual } from "node:crypto";
import { copyFile, mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { contentDisposition, END_BYTES, LINK_MINUTES, START_BYTES, UPLOAD_MINUTES, type FileStore } from "./file-store";
import { scramble } from "./secret";

export type LocalFileStore = FileStore & { folder: string };

const ADDRESS = "/api/file-store";

/** These fields with a signature that is only right for exactly them. */
const signed = (fields: Record<string, string>) => ({ ...fields, signature: signatureOf(fields) });
const signatureOf = (fields: Record<string, string>) => scramble("local file store", JSON.stringify(Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1))));

/** What was signed, or null when it wasn't, or has expired. */
function checked(given: Iterable<[string, FormDataEntryValue]>, now: Date): Record<string, string> | null {
  const { signature = "", ...fields } = Object.fromEntries([...given].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const [ours, theirs] = [Buffer.from(signatureOf(fields)), Buffer.from(signature)];
  if (ours.length !== theirs.length || !timingSafeEqual(ours, theirs)) return null;
  return Number(fields.expires) > now.getTime() ? fields : null;
}

const inMinutes = (minutes: number) => String(Date.now() + minutes * 60_000);

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

export function localFileStore(folder: string): LocalFileStore {
  const at = (region: string, key: string) => path.join(folder, region, key);
  return {
    folder,
    async uploadTarget(region, key, { type, maxBytes, minutes = UPLOAD_MINUTES }) {
      return { url: ADDRESS, fields: signed({ action: "upload", region, key, type, maxBytes: String(maxBytes), expires: inMinutes(minutes) }) };
    },
    async put(region, key, { content }) {
      await mkdir(path.dirname(at(region, key)), { recursive: true });
      await writeFile(at(region, key), content);
    },
    async look(region, key) {
      const file = await open(at(region, key)).catch((error) => (isMissing(error) ? null : Promise.reject(error)));
      if (!file) return null;
      try {
        const { size } = await file.stat();
        const read = async (from: number, length: number) => (await file.read(Buffer.alloc(length), 0, length, from)).buffer;
        return { size, start: await read(0, Math.min(size, START_BYTES)), end: await read(Math.max(0, size - END_BYTES), Math.min(size, END_BYTES)) };
      } finally {
        await file.close();
      }
    },
    async read(region, key) {
      return readFile(at(region, key)).catch((error) => (isMissing(error) ? null : Promise.reject(error)));
    },
    async copy(region, from, to) {
      if (!(await stat(at(region, from)).catch(() => null))) return false;
      await mkdir(path.dirname(at(region, to)), { recursive: true });
      await copyFile(at(region, from), at(region, to));
      return true;
    },
    async remove(region, keys) {
      for (const key of keys) await rm(at(region, key), { force: true });
    },
    async link(region, key, { name, type, inline }) {
      return `${ADDRESS}?${new URLSearchParams(signed({ action: "open", region, key, type, disposition: contentDisposition({ name, inline }), expires: inMinutes(LINK_MINUTES) }))}`;
    },
  };
}

/** The browser's upload, as Amazon answers it: 204 once stored, 400 when it is too big, 403 when it isn't one we asked for. */
export async function receiveLocalUpload({ folder }: LocalFileStore, request: Request, now = new Date()): Promise<Response> {
  const form = await request.formData();
  const file = form.get("file");
  const fields = checked(form.entries(), now);
  if (fields?.action !== "upload" || !(file instanceof File)) return new Response("Forbidden", { status: 403 });
  if (file.size > Number(fields.maxBytes)) return new Response("Too big", { status: 400 });
  const place = path.join(folder, fields.region, fields.key);
  await mkdir(path.dirname(place), { recursive: true });
  await writeFile(place, Buffer.from(await file.arrayBuffer()));
  return new Response(null, { status: 204 });
}

/** The file at a link's address. */
export async function readLocalFile({ folder }: LocalFileStore, request: Request, now = new Date()): Promise<Response> {
  const fields = checked(new URL(request.url).searchParams.entries(), now);
  if (fields?.action !== "open") return new Response("Forbidden", { status: 403 });
  try {
    const file = await readFile(path.join(folder, fields.region, fields.key));
    return new Response(new Uint8Array(file), { headers: { "content-type": fields.type, "content-disposition": fields.disposition } });
  } catch (error) {
    if (isMissing(error)) return new Response("Not found", { status: 404 });
    throw error;
  }
}
