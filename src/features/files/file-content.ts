// What a stored file really is, from its bytes (TKT-04, D31): its name and what the browser says of it can be wrong.

const has = (bytes: Buffer, text: string, at = 0) => bytes.toString("latin1", at, at + text.length) === text;

/** The names of the parts in a ZIP, as far as the list at its end is in `end`: each comes after 46 bytes about it. */
function zipParts(end: Buffer): string[] {
  const names: string[] = [];
  for (let at = end.indexOf("PK\x01\x02", 0, "latin1"); at >= 0; at = end.indexOf("PK\x01\x02", at + 4, "latin1")) names.push(end.toString("latin1", at + 46, at + 46 + 64));
  return names;
}

/** Word, Excel and PowerPoint files are ZIPs, told apart by the folder their parts are in. */
const officeFile = (folder: string) => (start: Buffer, end: Buffer) => {
  if (!has(start, "PK\x03\x04")) return false;
  const parts = zipParts(end);
  return parts.some((name) => name.startsWith("[Content_Types].xml")) && parts.some((name) => name.startsWith(folder));
};

const HEIC_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"];
const isHeic = (start: Buffer) => has(start, "ftyp", 4) && HEIC_BRANDS.some((brand) => has(start, brand, 8));
/** An older one starts with another of its parts. */
const isQuickTime = (start: Buffer) => (has(start, "ftyp", 4) && has(start, "qt  ", 8)) || ["moov", "mdat", "wide", "free", "skip"].some((part) => has(start, part, 4));

const SIGNED: Record<string, (start: Buffer, end: Buffer) => boolean> = {
  "image/png": (start) => has(start, "\x89PNG\r\n\x1a\n"),
  "image/jpeg": (start) => has(start, "\xff\xd8\xff"),
  "image/gif": (start) => has(start, "GIF87a") || has(start, "GIF89a"),
  "image/webp": (start) => has(start, "RIFF") && has(start, "WEBP", 8),
  "image/heic": isHeic,
  "application/pdf": (start) => start.subarray(0, 1024).includes("%PDF-"),
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": officeFile("word/"),
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": officeFile("xl/"),
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": officeFile("ppt/"),
  "video/mp4": (start) => has(start, "ftyp", 4) && !isHeic(start) && !isQuickTime(start),
  "video/quicktime": isQuickTime,
  "video/webm": (start) => has(start, "\x1a\x45\xdf\xa3") && start.includes("webm"),
};

/**
 * Text has no signature: it is what has no other's, and no zero bytes, unless it says that it is UTF-16. Two of the others are
 * looser than words can bear ("The free trial" has an old video's "free" in its place): a video has zero bytes anyway.
 */
function isText(start: Buffer, end: Buffer): boolean {
  const others = Object.entries(SIGNED).filter(([type]) => type !== "video/quicktime" && type !== "application/pdf");
  if (has(start, "PK\x03\x04") || has(start, "%PDF-") || others.some(([, matches]) => matches(start, end))) return false;
  return has(start, "\xff\xfe") || has(start, "\xfe\xff") || !(start.includes(0) || end.includes(0));
}

/** Whether a file with these first and last bytes is of this content type, one of those allowed. */
export const isReally = (type: string, { start, end }: { start: Buffer; end: Buffer }): boolean => (SIGNED[type] ?? isText)(start, end);
