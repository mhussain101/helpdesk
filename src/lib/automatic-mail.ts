// Which email a machine sent (#150, EML-04, baseline §1k), by the marks that mail systems put on it: its headers, the
// type of report it is, and the sender every mail server uses for its own notices. Never by its wording.

/** A delivery failure notice, or anything else sent automatically: an out-of-office reply, a system's notification, bulk mail. */
export type AutomaticKind = "delivery_failure" | "automatic_reply";

type Headers = Record<string, unknown>;

/** The values of one header, whose name may be in any case: none, one, or several when it was given more than once. */
export const headerValues = (headers: Headers, name: string): string[] =>
  Object.entries(headers)
    .filter(([key]) => key.toLowerCase() === name)
    .flatMap(([, value]) => value)
    .filter((value) => typeof value === "string");

/** attachmentTypes: the content types of its parts that aren't its text. Null for an email a person sent. */
export function automaticKind(email: { headers: Headers; address: string; attachmentTypes: string[] }): AutomaticKind | null {
  const first = (name: string) => (headerValues(email.headers, name)[0] ?? "").trim().toLowerCase();
  const has = (name: string) => !["", "no"].includes(first(name).split(/[\s;(]/)[0]);

  const type = first("content-type");
  // A person passing a notice on sends its report too, so that counts only when the email's own type isn't known.
  const isReport = type
    ? /^multipart\/report\b/.test(type) && /\breport-type\s*=\s*"?delivery-status\b/.test(type)
    : email.attachmentTypes.some((part) => /^message\/delivery-status\b/i.test(part));
  if (isReport || has("x-failed-recipients") || /^mailer-daemon@/i.test(email.address)) return "delivery_failure";

  // Auto-Submitted is the standard mark (RFC 3834); the others are from before it. Not "Precedence: list": Google Groups
  // puts it on every email it passes on, and a business may forward its support address through one (owner, 25 Dec 2026).
  if (has("auto-submitted") || has("x-autoreply") || has("x-autorespond")) return "automatic_reply";
  return ["bulk", "junk", "auto_reply"].includes(first("precedence")) ? "automatic_reply" : null;
}
