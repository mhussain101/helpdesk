// The rules for a file on a ticket (TKT-04, baseline §1h, §1l) and their words. Kept apart from files.ts, so that the browser
// can refuse a file before it uploads it. The server checks everything again.

export const FILE_MAX_BYTES = 50 * 1024 * 1024;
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

/** Why a file of this name and size can't be attached, or null when it can. An empty one is no file of its type. */
export function refusal({ name, size }: { name: string; size: number }): string | null {
  if (typeOf(name) === null || size === 0) return typeRefused(name);
  return size > FILE_MAX_BYTES ? tooBig(name) : null;
}

/** "300 KB", "2.4 MB", "18 MB" (baseline §1l); never less than "1 KB". */
export function fileSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1024));
  if (kilobytes < 1024) return `${kilobytes} KB`;
  const megabytes = bytes / (1024 * 1024);
  // One decimal under 10 MB, but "2 MB", not "2.0 MB".
  return `${megabytes < 9.95 ? Number(megabytes.toFixed(1)) : Math.round(megabytes)} MB`;
}
