// Google's confirmation email (#204, baseline §1l): when Gmail or Google Workspace is told to forward a support address here,
// Google first writes to the built-in address, with a code and a link that prove whoever set it up can read what comes in.
import type { IncomingEmail } from "@/lib/mailer";

/** Who Google sends it from: today's address, then the one it used before. */
const SENDERS = ["forwarding-noreply@google.com", "mail-noreply@google.com"];
/** "(#482913075) Gmail Forwarding Confirmation - Receive Mail from billing@acme.com": the same start in every language. */
const CODE = /^\s*\(#(\d{4,12})\)/;
const ADDRESS = /[^\s<>()[\]"',;:]+@[^\s<>()[\]"',;:]+/g;
const LINK = /https:\/\/[^\s<>"']+/g;
const LINK_MAX = 2000;

/** address: the one whose mail Google was told to forward, in lower case. */
export type GoogleConfirmation = { address: string; code: string; link: string };

/**
 * What a confirmation from Google says, or null for any other email, one from Google that isn't as we know it included. The
 * address is read from the subject only: the text also names the address it was sent to, which may be a support address itself.
 */
export function googleConfirmation({ from, subject, text, html }: Pick<IncomingEmail, "from" | "subject" | "text" | "html">): GoogleConfirmation | null {
  if (!SENDERS.includes(from.address.trim().toLowerCase())) return null;
  const code = subject.match(CODE)?.[1];
  const address = subject.match(ADDRESS)?.at(-1)?.replace(/\.+$/, "").toLowerCase();
  const link = [text, html].flatMap((part) => part.match(LINK) ?? []).find(isConfirmationLink);
  return code && address && link ? { address, code, link } : null;
}

/** Anyone can write as Google, so only a link to Gmail itself is ever shown; and the one that confirms ("vf-"), not the one that cancels ("uf-"). */
function isConfirmationLink(link: string): boolean {
  if (link.length > LINK_MAX || !URL.canParse(link)) return false;
  const { hostname, pathname, username, port } = new URL(link);
  return /^((isolated\.)?mail|mail-settings)\.google\.com$/.test(hostname) && !username && !port && pathname.startsWith("/mail/vf-");
}

/** Google's own words, from a real one, for the test page and the tests. to: the built-in address. */
export function googleConfirmationEmail(address: string, to: string, code: string): Pick<IncomingEmail, "from" | "subject" | "text" | "html"> {
  const link = (kind: "vf" | "uf") => `https://mail-settings.google.com/mail/${kind}-${code}-${encodeURIComponent(to)}-ZCrBKm329rqlkkSwdB7jbBUVGT8`;
  return {
    from: { name: "Gmail Team", address: SENDERS[0] },
    subject: `(#${code}) Gmail Forwarding Confirmation - Receive Mail from ${address}`,
    text: `${address} has requested to automatically forward mail to your email
address ${to}.
Confirmation code: ${code}

To allow ${address} to automatically forward mail to your address,
please click the link below to confirm the request:

${link("vf")}

If you click the link and it appears to be broken, please copy and paste it
into a new browser window. If you aren't able to access the link, you
can send the confirmation code
${code} to ${address}.

Thanks for using Gmail!

Sincerely,

The Gmail Team

If you do not approve of this request, no further action is required.
${address} cannot automatically forward messages to your email address
unless you confirm the request by clicking the link above. If you accidentally
clicked the link, but you do not want to allow ${address} to
automatically forward messages to your address, click this link to cancel this
verification:
${link("uf")}
`,
    html: "",
  };
}
