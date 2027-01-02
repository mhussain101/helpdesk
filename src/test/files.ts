// For tests: a file store in a folder of its own, and files as people attach them (#195).
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startUpload, type Chosen, type FileDeps } from "@/features/files/files";
import { localFileStore, receiveLocalUpload, type LocalFileStore } from "@/lib/local-file-store";
import { REGIONS } from "@/lib/regions";

export const testFileStore = (): LocalFileStore => localFileStore(mkdtempSync(path.join(tmpdir(), "files-")));

export type TestFiles = FileDeps & { store: LocalFileStore };

/** A workspace's files, in a store of their own unless one is given. */
export const testFiles = (id: string, { store = testFileStore(), region = REGIONS[0].code } = {}): TestFiles => ({ store, workspace: { id, region } });

/** Every file in the workspace's data region of the store, by its key. */
export function storedKeys({ store, workspace }: TestFiles): string[] {
  const root = path.join(store.folder, workspace.region);
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => (entry.isFile() ? [path.relative(root, path.join(entry.parentPath, entry.name))] : []));
}

/** A ZIP ends with the list of its parts, each name after 46 bytes about it. */
export const zipOf = (...names: string[]) => `PK\x03\x04 parts ${names.map((name) => `PK\x01\x02${"\0".repeat(42)}${name}`).join("")}PK\x05\x06`;
const mp4Of = (brand: string) => `\0\0\0\x18ftyp${brand}\0\0\0\0${brand}`;

/** The first bytes of a real file of each type, which is what tells them apart. */
export const CONTENT = {
  png: "\x89PNG\r\n\x1a\n picture",
  jpg: "\xff\xd8\xff\xe0 picture",
  gif: "GIF89a picture",
  webp: "RIFF\x10\0\0\0WEBPVP8 ",
  heic: mp4Of("heic"),
  pdf: "%PDF-1.7 paper",
  txt: "It was due on Monday.",
  csv: "order,date\n1042,Monday",
  docx: zipOf("[Content_Types].xml", "word/document.xml"),
  xlsx: zipOf("[Content_Types].xml", "xl/workbook.xml"),
  pptx: zipOf("[Content_Types].xml", "ppt/presentation.xml"),
  mp4: mp4Of("isom"),
  mov: mp4Of("qt  "),
  webm: "\x1a\x45\xdf\xa3\x42\x82\x84webm",
  zip: zipOf("order.txt"),
};

/**
 * A real HEIC picture (#200), in tiles and stored on its side as an iPhone's are, drawn for these tests and made by macOS: nobody's
 * photo. Upright it is 1536 × 2048: red and green over blue and yellow, a white lid in the middle. Its hidden details name a camera
 * from "Hidden Camera Co", and it has a colour profile.
 */
export const realHeic = (): Buffer => readFileSync(path.join(process.cwd(), "src/test/photo.heic"));

export const bytes = (content: string) => Buffer.from(content, "latin1");

/** Uploads this as the browser does: it asks where to, then posts the file there with the fields it was given. */
export async function upload(files: TestFiles, name: string, content: string | Buffer): Promise<Chosen> {
  const body = typeof content === "string" ? bytes(content) : content;
  const started = await startUpload(files, { name, size: body.length });
  if (!started.ok) throw new Error(started.error);
  const response = await post(files, started, body);
  if (!response.ok) throw new Error(`Not stored: ${response.status}`);
  return { uploadId: started.uploadId, name };
}

/** The browser's own post to the store. */
export function post(files: TestFiles, target: { url: string; fields: Record<string, string> }, body: Buffer): Promise<Response> {
  const form = new FormData();
  for (const [field, value] of Object.entries(target.fields)) form.set(field, value);
  form.set("file", new Blob([new Uint8Array(body)]));
  return receiveLocalUpload(files.store, new Request(new URL(target.url, "http://localhost"), { method: "POST", body: form }));
}
