// How many files were just sent by an upload link (#506), for the page "Files sent". In a cookie, as the web form's "Check your email" has its
// own, so only the browser that sent them sees it.
import { FILES_MAX } from "@/features/files/file-rules";

export const FILES_SENT_COOKIE = "files-sent";

/** How many, or null when the cookie isn't there or isn't one of ours. */
export function readFilesSent(value: string | undefined): number | null {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= FILES_MAX ? count : null;
}
