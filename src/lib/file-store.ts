// The file store's seam (#195, ADR-0008). On Vercel files are in Amazon's two private stores (amazon-file-store.ts), each
// workspace's in its own data region. Locally, in CI and in tests they are in a folder (local-file-store.ts).
import path from "node:path";
import { amazonFileStore } from "./amazon-file-store";
import { localFileStore } from "./local-file-store";

/** Where the browser posts a file: a form with these fields, then the file itself in a field named "file". */
export type UploadTarget = { url: string; fields: Record<string, string> };

/** A stored file's size, and its first and last bytes: enough to tell what it is. */
export type StoredFile = { size: number; start: Buffer; end: Buffer };

/** region: a data region's code. key: a file's place in that region's store. */
export type FileStore = {
  /** Lets a browser put one file at this key, of this content type and at most this big, for this long: UPLOAD_MINUTES unless it says otherwise. */
  uploadTarget(region: string, key: string, limits: { type: string; maxBytes: number; minutes?: number }): Promise<UploadTarget>;
  /** Stores a file the app itself has, such as one on an email (#198). */
  put(region: string, key: string, file: { type: string; content: Buffer }): Promise<void>;
  /** Null when there is no such file. */
  look(region: string, key: string): Promise<StoredFile | null>;
  /** All of it, to attach to an email (#197). Null when there is no such file. */
  read(region: string, key: string): Promise<Buffer | null>;
  /** False when there is no such file to copy. */
  copy(region: string, from: string, to: string): Promise<boolean>;
  /** Keys with no file are no error. */
  remove(region: string, keys: string[]): Promise<void>;
  /** An address that opens the file for LINK_MINUTES, for anyone who has it. */
  link(region: string, key: string, as: { name: string; type: string; inline: boolean }): Promise<string>;
};

export const UPLOAD_MINUTES = 15;
export const LINK_MINUTES = 5;
export const START_BYTES = 4 * 1024;
/** Room for the list of parts at the end of a Word, Excel or PowerPoint file. */
export const END_BYTES = 256 * 1024;

/** Shown in the browser, or downloaded, under its own name: one in ASCII for old browsers, then the real one. */
export function contentDisposition({ name, inline }: { name: string; inline: boolean }): string {
  const ascii = name.replace(/[^ -~]|["\\%]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export const LOCAL_FILES = path.join(process.cwd(), ".data", "files");

export function createFileStore(env: Record<string, string | undefined> = process.env): FileStore {
  return env.VERCEL ? amazonFileStore({ env }) : localFileStore(LOCAL_FILES);
}
