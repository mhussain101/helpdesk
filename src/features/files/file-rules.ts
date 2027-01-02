// The rules for a file on a ticket (TKT-04, baseline §1h, §1l) and their words. Kept apart from files.ts, so that the browser
// can refuse a file before it uploads it. The server checks everything again.
//
// scripts/email-totals.mts loads this file with plain Node (#292), so what it imports as it runs must carry its .ts extension.

import type { LeftOut } from "@/db/workspace-schema";

export const FILE_MAX_BYTES = 50 * 1024 * 1024;
/** What all of a workspace's files may add up to, until go-live (#201). */
export const STORAGE_MAX_BYTES = 1024 * 1024 * 1024;
/** How many files a note, a reply or a new ticket's message can have. */
export const FILES_MAX = 10;

/** A reply's files travel as attachments up to this many bytes together; over it, the email has a link to each (#197). */
const ATTACHMENTS_MAX_BYTES = 20 * 1024 * 1024;
/** How long those links work, from when the email is sent. */
export const FILE_LINK_DAYS = 30;

export const goAsLinks = (files: { size: number }[]) => files.reduce((total, { size }) => total + size, 0) > ATTACHMENTS_MAX_BYTES;

/** Under the reply box, when its files will go as links. ccs: how many people copied in get them too. */
export function linksNotice(customer: string, ccs: number): string {
  const who = ccs === 0 ? `${customer} gets` : `${customer} and ${ccs} ${ccs === 1 ? "CC" : "CCs"} get`;
  return `These files are over 20 MB together, so ${who} links to them, not attachments. ${LINKS_WORK_FOR}.`;
}
export const LINKS_WORK_FOR = `The links work for ${FILE_LINK_DAYS} days`;

/** Every type allowed, by the end of its name. picture: shown as a thumbnail, which every browser can do. */
export const FILE_TYPES: Record<string, { type: string; picture?: true }> = {
  png: { type: "image/png", picture: true },
  jpg: { type: "image/jpeg", picture: true },
  jpeg: { type: "image/jpeg", picture: true },
  gif: { type: "image/gif", picture: true },
  webp: { type: "image/webp", picture: true },
  heic: { type: "image/heic" },
  pdf: { type: "application/pdf" },
  txt: { type: "text/plain" },
  csv: { type: "text/csv" },
  docx: { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  xlsx: { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  pptx: { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
  mp4: { type: "video/mp4" },
  mov: { type: "video/quicktime" },
  webm: { type: "video/webm" },
};

/** The content type of a file with this name, or null when that type isn't allowed. */
export function typeOf(name: string): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";
  return Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension].type : null;
}

/** The usual ending of a name of this content type, or null when that type isn't allowed. */
export const extensionOf = (type: string): string | null => Object.keys(FILE_TYPES).find((extension) => FILE_TYPES[extension].type === type) ?? null;

export const isPicture = (type: string) => Object.values(FILE_TYPES).some((known) => known.type === type && known.picture);

/** How the Files sheet shows a file of this type (#196), or null: it can only be downloaded. A browser may still not play a video. */
export function shownAs(type: string | null): "picture" | "pdf" | "video" | null {
  if (type === null) return null;
  if (isPicture(type)) return "picture";
  if (type === "application/pdf") return "pdf";
  return type.startsWith("video/") ? "video" : null;
}

export const typeRefused = (name: string) => `${name} wasn't attached: that type of file isn't allowed.`;
export const tooBig = (name: string) => `${name} wasn't attached: it's over 50 MB.`;
export const notUploaded = (name: string) => `${name} couldn't be uploaded. Try again.`;
export const TOO_MANY_FILES = `You can attach at most ${FILES_MAX} files to one message.`;

/** Who reads about a message's files: staff in the app, or a customer in the portal. */
export type FilesAudience = "staff" | "customer";

/** What is said when no more files fit. A customer isn't told whose storage is full, or that it is (decision 173). */
export const STORAGE_FULL: Record<FilesAudience, string> = {
  staff: "Your helpdesk's 1 GB of file storage is full, so files can't be attached.",
  customer: "Files can't be attached right now.",
};

/** Why a file of this name and size can't be attached, or null when it can. An empty one is no file of its type. */
export function refusal({ name, size }: { name: string; size: number }): string | null {
  if (typeOf(name) === null || size === 0) return typeRefused(name);
  return size > FILE_MAX_BYTES ? tooBig(name) : null;
}

/** Which of these files can go on a message that has this many already, in order, and a line for each thing wrong with the others. */
export function sortChosen<T extends { name: string; size: number }>(chosen: T[], already = 0): { taken: T[]; errors: string[] } {
  const errors = chosen.flatMap((file) => refusal(file) ?? []);
  const allowed = chosen.filter((file) => refusal(file) === null);
  const taken = allowed.slice(0, Math.max(0, FILES_MAX - already));
  return { taken, errors: taken.length < allowed.length ? [...errors, TOO_MANY_FILES] : errors };
}

/** Under "Choose files" where a message's own limits hold: a new request in the portal (#523) and an upload link's page (#506). */
export const MESSAGE_FILES_HELP = `Up to ${FILES_MAX} files, 50 MB each. Photos, videos, PDFs and documents.`;

/** What the web form (#199) and the page of an upload link (#506) say of files that can't be sent. */
export const FILES_NOT_UPLOADED = "We couldn't upload your files. Try again.";
export const typeCantBeSent = (name: string) => `${name} can't be sent: that type of file isn't allowed`;

/** The web form's own limits (#199): anyone can send it, before confirming anything. */
const FORM_FILES_MAX = 5;
const FORM_FILES_MAX_BYTES = 20 * 1024 * 1024;
export const FORM_FILES_HELP = `Up to ${FORM_FILES_MAX} files, 20 MB in total. Photos, videos, PDFs and documents.`;

/** Why the web form can't be sent with these files: a line for each of a type that isn't allowed, then those about them all. */
export function formFileErrors(files: { name: string; size: number }[]): string[] {
  const errors = files.filter(({ name, size }) => typeOf(name) === null || size === 0).map(({ name }) => typeCantBeSent(name));
  if (files.length > FORM_FILES_MAX) errors.push(`You can attach at most ${FORM_FILES_MAX} files`);
  if (files.reduce((total, { size }) => total + size, 0) > FORM_FILES_MAX_BYTES) errors.push("Your files are over 20 MB in total. Remove one or more.");
  return errors;
}

const WHY_LEFT_OUT: Record<LeftOut["reason"], string> = { size: "over 50 MB", type: "that type of file isn't allowed", storage: "your file storage is full" };

/** In the portal (#519): a customer isn't told of the business's storage (decision 173). */
const WHY_LEFT_OUT_TO_CUSTOMER: typeof WHY_LEFT_OUT = { ...WHY_LEFT_OUT, storage: "it couldn't be attached" };

/** The line under a customer's message about its files that weren't kept (#198). */
export function leftOutLine(leftOut: LeftOut[], audience: FilesAudience = "staff"): string {
  const why = audience === "staff" ? WHY_LEFT_OUT : WHY_LEFT_OUT_TO_CUSTOMER;
  return `Left out: ${leftOut.map(({ name, reason }) => `${name} (${why[reason]})`).join(", ")}`;
}

/** "1 file", "2 files". */
export const fileCount = (count: number) => (count === 1 ? "1 file" : `${count} files`);

/** "2 files: lid.jpg (2 MB), invoice.pdf (300 KB). Open the ticket to see them." what: how to see one, less its last word. */
export function filesLine(files: { name: string; size: number }[], what: "Open the ticket to see" | "Make a ticket to open"): string {
  const one = files.length === 1;
  return `${fileCount(files.length)}: ${files.map(({ name, size }) => `${name} (${fileSize(size)})`).join(", ")}. ${what} ${one ? "it" : "them"}.`;
}

/**
 * How much of its 1 GB a workspace uses, as Settings says it (#201): "0.3 MB", "310 MB", "1 GB". Files that don't fit are refused,
 * so it hardly ever adds up to 1 GB exactly: with less than 1 MB left it is full.
 */
export function storageShown(bytes: number): { used: string; full: boolean } {
  const megabytes = bytes / (1024 * 1024);
  if (bytes > STORAGE_MAX_BYTES - 1024 * 1024) return { used: "1 GB", full: true };
  const shown = megabytes >= 10 ? Math.floor(megabytes) : bytes > 0 ? Math.max(0.1, Number(megabytes.toFixed(1))) : 0;
  return { used: `${shown} MB`, full: false };
}

/** "300 KB", "2.4 MB", "18 MB" (baseline §1l); never less than "1 KB". */
export function fileSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1024));
  if (kilobytes < 1024) return `${kilobytes} KB`;
  const megabytes = bytes / (1024 * 1024);
  // One decimal under 10 MB, but "2 MB", not "2.0 MB".
  return `${megabytes < 9.95 ? Number(megabytes.toFixed(1)) : Math.round(megabytes)} MB`;
}
