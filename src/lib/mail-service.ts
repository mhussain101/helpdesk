// The mail service's adapter (baseline §1k): Resend, for sending and for receiving, with plain HTTPS calls and no SDK.
// Only this file knows which service it is, its settings and its formats, so that another can take its place. The rest
// of the app has a Mailer, an IncomingEmail for each email that was sent to us (#148), and an UndeliveredEmail for each of
// ours that couldn't be delivered (#151).
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { automaticKind, headerValues } from "./automatic-mail";
import { parseSender } from "./email-address";
import type { IncomingEmail, Mailer, UndeliveredEmail } from "./mailer";

const API = "https://api.resend.com";
type Env = Record<string, string | undefined>;

/** How long one try may take, so that three tries fit well inside a minute. */
const SEND_TIMEOUT_MS = 10_000;

export function serviceMailer(opts: { apiKey: string; from: string; fetch?: typeof fetch }): Mailer {
  const doFetch = opts.fetch ?? fetch;
  return {
    async send(mail) {
      const response = await doFetch(`${API}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
          ...(mail.idempotencyKey && { "Idempotency-Key": mail.idempotencyKey }),
        },
        // JSON leaves out what is undefined.
        body: JSON.stringify({
          from: mail.from ?? opts.from,
          to: [mail.to],
          reply_to: mail.replyTo,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          headers: mail.headers,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Resend refused the email (${response.status})`);
      const answer = (await response.json().catch(() => null)) as { id?: string } | null;
      return { id: answer?.id ?? null };
    },
  };
}

export function createServiceMailer({ RESEND_API_KEY: apiKey, EMAIL_FROM: from }: Env): Mailer {
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY and EMAIL_FROM must both be set. Add them in Vercel > Settings > Environment Variables.");
  }
  return serviceMailer({ apiKey, from });
}

/** A ticket must be there within 10 seconds of the service's call, and the content is fetched first. */
const FETCH_TIMEOUT_MS = 5_000;
/** How far the time a call was signed at may be from now: an older one may be a copy someone kept. */
const SIGNED_WITHIN_MS = 5 * 60_000;

/**
 * What a call to our webhook is: refused, when the service didn't sign it, or not lately; an email that was sent to us;
 * one of ours that couldn't be delivered; or something else, to ignore.
 */
export type WebhookCall =
  | { state: "refused" }
  | { state: "ignored" }
  | { state: "received"; email: IncomingEmail }
  | { state: "undelivered"; email: UndeliveredEmail };

/** What may be missing or null is taken as empty. */
const text = z.string().nullish().transform((value) => value ?? "");
const addresses = z.array(z.string()).nullish().transform((value) => value ?? []);
const sentTo = { to: addresses, cc: addresses, bcc: addresses, received_for: addresses };

const receivedEvent = z.object({ type: z.literal("email.received"), data: z.object({ email_id: z.string().min(1), ...sentTo }) });
/**
 * bounced: the customer's mail server refused it for good. suppressed: the service didn't send it, as it no longer sends to an
 * address that bounced before (owner, 25 Dec 2026: the same to us).
 */
const undeliveredEvent = z.object({
  type: z.enum(["email.bounced", "email.suppressed"]),
  data: z.object({ email_id: z.string().min(1), from: z.string() }),
});
const receivedContent = z.object({
  from: z.string(),
  subject: text,
  text,
  html: text,
  message_id: text,
  headers: z.record(z.string(), z.unknown()).nullish().transform((value) => value ?? {}),
  attachments: z.array(z.object({ content_type: text })).nullish().transform((value) => value ?? []),
  ...sentTo,
});

/**
 * Reads a call to our webhook. One about a received email names it only, so its content is fetched, which throws when it
 * can't be: answer with an error then, and the service calls again later.
 */
export async function readWebhook(
  request: Request,
  { env = process.env, fetch: doFetch = fetch, now = new Date() }: { env?: Env; fetch?: typeof fetch; now?: Date } = {},
): Promise<WebhookCall> {
  const body = await request.text();
  if (!isSigned(request.headers, body, env.RESEND_WEBHOOK_SECRET, now)) return { state: "refused" };
  const call: unknown = JSON.parse(body);
  const undelivered = undeliveredEvent.safeParse(call);
  if (undelivered.success) {
    const { email_id: serviceId, from } = undelivered.data.data;
    return { state: "undelivered", email: { serviceId, from: parseSender(from).address } };
  }
  const event = receivedEvent.safeParse(call);
  if (!event.success) return { state: "ignored" };
  const { email_id: id, ...delivery } = event.data.data;

  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY must be set to receive email.");
  // cid: pictures inside the text stay out of it.
  const response = await doFetch(`${API}/emails/receiving/${encodeURIComponent(id)}?html_format=cid`, {
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Resend didn't give a received email's content (${response.status}). RESEND_API_KEY needs full access.`);
  }
  const content = receivedContent.parse(await response.json());
  const all = [delivery, content].flatMap(({ to, cc, bcc, received_for }) => [...to, ...cc, ...bcc, ...received_for]);
  // Only the header has the sender's name.
  const [header] = headerValues(content.headers, "from");
  const { address } = parseSender(content.from);
  return {
    state: "received",
    email: {
      messageId: content.message_id.trim() || id,
      to: [...new Set(all.map((address) => parseSender(address).address))],
      from: { name: header === undefined ? null : parseSender(header).name, address },
      subject: content.subject,
      text: content.text,
      html: content.html,
      answers: answeredBy(content.headers),
      automatic: automaticKind({ headers: content.headers, address, attachmentTypes: content.attachments.map((part) => part.content_type) }),
    },
  };
}

/** The Message-IDs in an email's reply headers: In-Reply-To's, then References', which lists a thread oldest first. */
function answeredBy(headers: Record<string, unknown>): string[] {
  const idsIn = (name: string) => headerValues(headers, name).flatMap((value) => value.match(/<[^<>\s]+>/g) ?? []);
  return [...new Set([...idsIn("in-reply-to"), ...idsIn("references").reverse()])];
}

/** Whether the service signed this call (the Svix scheme): an HMAC of its ID, time and body, with our shared secret. */
function isSigned(headers: Headers, body: string, secret: string | undefined, now: Date): boolean {
  const key = Buffer.from((secret ?? "").replace(/^whsec_/, ""), "base64");
  if (key.length === 0) {
    console.error("RESEND_WEBHOOK_SECRET is not set, so received email is refused. Add it in Vercel > Settings > Environment Variables.");
    return false;
  }
  const [id, timestamp, signatures] = ["svix-id", "svix-timestamp", "svix-signature"].map((name) => headers.get(name) ?? "");
  if (!id || !/^\d{1,12}$/.test(timestamp) || Math.abs(now.getTime() - Number(timestamp) * 1000) > SIGNED_WITHIN_MS) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((signature) => {
    const [version, value = ""] = signature.split(",");
    const given = Buffer.from(value, "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
