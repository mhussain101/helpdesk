// How long an upload link works, how much can be sent by it, and the words that say so to staff and in the email (#505,
// docs/requirements/later/portal.md "The upload link"). Apart from upload-links.ts, as the reply box runs in the browser.
import { FILE_MAX_BYTES, FILES_MAX, typeCantBeSent, typeOf } from "@/features/files/file-rules";

export const UPLOAD_LINK_DAYS = 4;

/** Under the tick box while it is ticked. customer: what they are called. */
export const uploadLinkHelp = (customer: string) =>
  `${customer} gets a button to send up to ${FILES_MAX} files of 50 MB each. It works for ${UPLOAD_LINK_DAYS} days, until they send files or you reply again.`;

/** Under the email's button. lastDay: as "4 Jan 2027". */
export const uploadLinkLimits = (lastDay: string) =>
  `Up to ${FILES_MAX} files, 50 MB each. The link works for ${UPLOAD_LINK_DAYS} days, until ${lastDay}, or until you've sent your files.`;

/** Under "Choose files" on the page. */
export const UPLOAD_LINK_FILES_HELP = `Up to ${FILES_MAX} files, 50 MB each. Photos, videos, PDFs and documents.`;

/** Why these files can't be sent by an upload link (#506): a line for each that is refused, then the one about how many there are. */
export function uploadLinkFileErrors(files: { name: string; size: number }[]): string[] {
  const errors = files.flatMap(({ name, size }) => {
    if (typeOf(name) === null || size === 0) return [typeCantBeSent(name)];
    return size > FILE_MAX_BYTES ? [`${name} can't be sent: it's over 50 MB`] : [];
  });
  if (files.length > FILES_MAX) errors.push(`You can send at most ${FILES_MAX} files`);
  return errors;
}

/** "1 file", "2 files": in their message on the ticket, "Sent 2 files", and its history line. */
export const fileCount = (count: number) => (count === 1 ? "1 file" : `${count} files`);
