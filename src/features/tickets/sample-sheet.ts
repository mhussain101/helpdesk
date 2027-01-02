// "Reply to a sample ticket" opens once, straight after the owner's onboarding (#90). Finishing onboarding leaves a
// short-lived cookie naming the sample ticket; the inbox draws the sheet while the cookie is there, and the browser
// takes the cookie as the sheet opens. So a refresh, a later sign-in, or a copy of the inbox the browser kept doesn't
// open it again. Kept apart from sample-to-reply.ts so the browser's sheet can use it without the database code.

export const SAMPLE_SHEET_COOKIE = "sample-sheet";

// For every path: the sheet can appear while the address is still onboarding's, just before it becomes the inbox's.
const path = "/";

/** How the server sets it: readable by the page, which takes it; gone by itself after ten minutes. */
export const sampleSheetCookie = { path, maxAge: 600, sameSite: "lax", httpOnly: false } as const;

/** In the browser: whether this sample ticket's sheet is still to open. Asking takes the cookie: the next answer is no. */
export function takeSampleSheet(id: string): boolean {
  const asked = document.cookie.split("; ").includes(`${SAMPLE_SHEET_COOKIE}=${id}`);
  document.cookie = `${SAMPLE_SHEET_COOKIE}=; path=${path}; max-age=0`;
  return asked;
}
