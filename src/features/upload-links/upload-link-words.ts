// How long an upload link works, how much can be sent by it, and the words that say so to staff and in the email (#505,
// docs/requirements/later/portal.md "The upload link"). Apart from upload-links.ts, as the reply box runs in the browser.
import { FILES_MAX } from "@/features/files/file-rules";

export const UPLOAD_LINK_DAYS = 4;

/** Under the tick box while it is ticked. customer: what they are called. */
export const uploadLinkHelp = (customer: string) =>
  `${customer} gets a button to send up to ${FILES_MAX} files of 50 MB each. It works for ${UPLOAD_LINK_DAYS} days, until they send files or you reply again.`;

/** Under the email's button. lastDay: as "4 Jan 2027". */
export const uploadLinkLimits = (lastDay: string) =>
  `Up to ${FILES_MAX} files, 50 MB each. The link works for ${UPLOAD_LINK_DAYS} days, until ${lastDay}, or until you've sent your files.`;
