// The mail service's adapter (baseline §1k, §1l). MAIL_SERVICE picks who sends: Resend, as now, or Amazon, each email from
// its own data region (#188). It picks who receives too (#189). Production stays on Resend until go-live; previews use Amazon (#191).
// Resend is called over plain HTTPS; Amazon through its own clients, which sign each call. Only this file,
// amazon-notices.ts, which checks and fetches what Amazon received, and domain-service.ts with its amazon-domains.ts, for own domains (#205),
// know which service it is, its settings and its formats, so that another can take its place; regions.ts holds the names of the places it is in. The rest of the app has a Mailer, an IncomingEmail for each email that was sent to us (#148), and an
// UndeliveredEmail for each of ours that couldn't be delivered (#151).
import { createHmac, timingSafeEqual } from "node:crypto";
import { SendEmailCommand, SESv2Client, type SESv2ClientConfig } from "@aws-sdk/client-sesv2";
import { z } from "zod";
import { readNotice, type NoticeDeps } from "./amazon-notices";
import { automaticKind, headerValues } from "./automatic-mail";
import { listedAddresses, parseSender } from "./email-address";
import { UnverifiedSender } from "./hand-over";
import type { DeliveredEmail, IncomingEmail, IncomingFile, Mail, Mailer, UndeliveredEmail } from "./mailer";
import { readRawEmail } from "./raw-email";
import { REGIONS, regionOf } from "./regions";

const API = "https://api.resend.com";
type Env = Record<string, string | undefined>;

/** How long one try may take, so that three tries fit well inside a minute. */
const SEND_TIMEOUT_MS = 10_000;
/** Longer with files (#197), up to 27 MB once encoded; three tries still fit. */
const SEND_FILES_TIMEOUT_MS = 15_000;
const sendTimeout = (mail: Mail) => AbortSignal.timeout(mail.attachments ? SEND_FILES_TIMEOUT_MS : SEND_TIMEOUT_MS);

export function resendMailer(opts: { apiKey: string; from: string; fetch?: typeof fetch }): Mailer {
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
          cc: mail.cc,
          reply_to: mail.replyTo,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          headers: mail.headers,
          // It tells each one's type by its name.
          attachments: mail.attachments?.map(({ name, content }) => ({ filename: name, content: content.toString("base64") })),
        }),
        signal: sendTimeout(mail),
      });
      if (!response.ok) throw new Error(`Resend refused the email (${response.status})`);
      const answer = (await response.json().catch(() => null)) as { id?: string } | null;
      return { id: answer?.id ?? null };
    },
  };
}

/** The longest an encoded word can be (RFC 2047) holds this many bytes of text. */
const ENCODED_WORD_BYTES = 45;
/** The longest a header can be, its name and its value together. */
const AMAZON_HEADER_MAX = 996;

/** "Zoë Support <…>" with the name in encoded words, as Amazon takes only ASCII there. One in ASCII stays as it is. */
function asciiSender(from: string): string {
  const { name, address } = parseSender(from);
  if (!name || /^[ -~]*$/.test(from)) return from;
  const words = [""];
  for (const letter of name) {
    if (Buffer.byteLength(words[words.length - 1] + letter) > ENCODED_WORD_BYTES) words.push("");
    words[words.length - 1] += letter;
  }
  return `${words.map((word) => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`).join(" ")} <${address}>`;
}

/**
 * Has Amazon tell us what became of an email (docs/runbooks/190-amazon-bounces.md). Our own mail domains name it themselves; a business's own
 * domain (#206) doesn't, so an email from one does.
 */
const CONFIGURATION_SET = "chatnow";

/**
 * Whether Amazon refused an email because the domain it is from isn't verified. Its guide doesn't say which of the two errors that gives.
 * MessageRejected has other causes, and names the addresses that failed: while an account is new, those can be the people it is to.
 */
function isUnverified(name: string, message: string, from: string): boolean {
  if (name === "MailFromDomainNotVerifiedException") return true;
  const domain = parseSender(from).address.split("@")[1];
  return name === "MessageRejected" && /not verified/i.test(message) && (!message.includes("@") || message.toLowerCase().includes(`@${domain}`));
}

/**
 * Sends each email from its own data region. Amazon gives every email a Message-ID of its own and refuses one that names
 * another, so ours is left out. It knows no idempotency keys. requestHandler: the network, for tests.
 */
export function amazonMailer(opts: {
  accessKeyId: string;
  secretAccessKey: string;
  from: string;
  requestHandler?: SESv2ClientConfig["requestHandler"];
}): Mailer {
  const { accessKeyId, secretAccessKey, requestHandler } = opts;
  const clients = new Map<string, SESv2Client>();
  const clientIn = (place: string) => {
    // One try: the three tries are the caller's.
    const client = clients.get(place) ?? new SESv2Client({ region: place, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 1, requestHandler });
    clients.set(place, client);
    return client;
  };
  const utf8 = (Data: string) => ({ Data, Charset: "UTF-8" });
  return {
    async send(mail) {
      const headers = Object.entries(mail.headers ?? {}).filter(
        ([name, value]) => name.toLowerCase() !== "message-id" && name.length + value.length <= AMAZON_HEADER_MAX,
      );
      const { place, domain } = regionOf(mail.region).mail;
      const fromOwnDomain = mail.from !== undefined && !parseSender(mail.from).address.endsWith(`@${domain}`);
      const command = new SendEmailCommand({
        ConfigurationSetName: fromOwnDomain ? CONFIGURATION_SET : undefined,
        FromEmailAddress: asciiSender(mail.from ?? opts.from),
        Destination: { ToAddresses: [mail.to], CcAddresses: mail.cc },
        ReplyToAddresses: mail.replyTo ? [mail.replyTo] : undefined,
        Content: {
          Simple: {
            Subject: utf8(mail.subject),
            Body: { Text: utf8(mail.text), Html: utf8(mail.html) },
            Headers: headers.map(([Name, Value]) => ({ Name, Value })),
            // Its default encoding is for plain ASCII only.
            Attachments: mail.attachments?.map(({ name, type, content }) => ({
              FileName: name,
              ContentType: type,
              RawContent: content,
              ContentDisposition: "ATTACHMENT",
              ContentTransferEncoding: "BASE64",
            })),
          },
        },
      });
      const client = clientIn(place);
      try {
        const { MessageId } = await client.send(command, { abortSignal: sendTimeout(mail) });
        return { id: MessageId ?? null };
      } catch (error) {
        // Its reason can name the customer's address, and the caller logs what we throw.
        const { name, message } = error as Error;
        const Refusal = fromOwnDomain && isUnverified(name, message, mail.from!) ? UnverifiedSender : Error;
        throw new Refusal(`Amazon didn't take the email (${name}): ${message.replace(/[^\s<>",]+@[^\s<>",]+/g, "(address)")}`);
      }
    },
  };
}

const IN_VERCEL = "Add them in Vercel > Settings > Environment Variables.";

/** Whether MAIL_SERVICE picks Amazon. Left empty, or "resend", it picks Resend; anything else is a mistake to stop at. */
export function usesAmazon({ MAIL_SERVICE: service }: Env): boolean {
  if (service && service !== "resend" && service !== "amazon") throw new Error('MAIL_SERVICE must be "resend" or "amazon".');
  return service === "amazon";
}

export function createServiceMailer(env: Env): Mailer {
  const { RESEND_API_KEY: apiKey, AMAZON_ACCESS_KEY_ID: accessKeyId, AMAZON_SECRET_ACCESS_KEY: secretAccessKey, EMAIL_FROM: from } = env;
  if (usesAmazon(env)) {
    if (!accessKeyId || !secretAccessKey || !from) {
      throw new Error(`AMAZON_ACCESS_KEY_ID, AMAZON_SECRET_ACCESS_KEY and EMAIL_FROM must all be set. ${IN_VERCEL}`);
    }
    return amazonMailer({ accessKeyId, secretAccessKey, from });
  }
  if (!apiKey || !from) throw new Error(`RESEND_API_KEY and EMAIL_FROM must both be set. ${IN_VERCEL}`);
  return resendMailer({ apiKey, from });
}

/** Where built-in addresses were before each region had a mail domain of its own, and are on Resend, so on the live site until go-live (#191). */
const ONE_MAIL_DOMAIN = "mail.chatnow.help";

/** The domain of a workspace's built-in address, by its data region: Acme's is acme@mail.chatnow.help, or acme@ its region's own under Amazon. */
export const mailDomain = (region: string, env: Env = process.env): string => (usesAmazon(env) ? regionOf(region).mail.domain : ONE_MAIL_DOMAIN);

/** Every domain built-in addresses are at. */
export const mailDomains = (env: Env = process.env): string[] => [...new Set(REGIONS.map(({ code }) => mailDomain(code, env)))];

/** A ticket must be there within 10 seconds of the service's call, and the content is fetched first. */
const FETCH_TIMEOUT_MS = 5_000;
/** How far the time a call was signed at may be from now: an older one may be a copy someone kept. */
const SIGNED_WITHIN_MS = 5 * 60_000;

/**
 * What a call to our webhook is: refused, when the service didn't sign it, or not lately; an email that was sent to us;
 * one of ours that couldn't be delivered, or that was; or something else, to ignore. undelivered-now: one that was refused though
 * not for good (#274), which Amazon tells apart: only a sign-up's holding page says so. domain: whether a business's own domain is
 * verified (#205). No service calls about that, as we ask (domain-service.ts): only the test page says it.
 */
export type WebhookCall =
  | { state: "refused" }
  | { state: "ignored" }
  | { state: "received"; email: IncomingEmail }
  | { state: "undelivered"; email: UndeliveredEmail }
  | { state: "undelivered-now"; email: UndeliveredEmail }
  | { state: "delivered"; email: DeliveredEmail }
  | { state: "domain"; domain: string; verified: boolean };

/** What may be missing or null is taken as empty. */
const text = z.string().nullish().transform((value) => value ?? "");
const addresses = z.array(z.string()).nullish().transform((value) => value ?? []);
const sentTo = { to: addresses, cc: addresses, bcc: addresses, received_for: addresses };

const receivedEvent = z.object({ type: z.literal("email.received"), data: z.object({ email_id: z.string().min(1), ...sentTo }) });
/** An email of ours that a call tells what became of. */
const sentEmail = z.object({ email_id: z.string().min(1), from: z.string(), to: addresses });
/**
 * bounced: the customer's mail server refused it for good. suppressed: the service didn't send it, as it no longer sends to an
 * address that bounced before (owner, 25 Dec 2026: the same to us).
 */
const undeliveredEvent = z.object({ type: z.enum(["email.bounced", "email.suppressed"]), data: sentEmail });
const deliveredEvent = z.object({ type: z.literal("email.delivered"), data: sentEmail });
const receivedContent = z.object({
  from: z.string(),
  subject: text,
  text,
  html: text,
  message_id: text,
  headers: z.record(z.string(), z.unknown()).nullish().transform((value) => value ?? {}),
  /** The whole email as it was sent, at an address of its own that is open for an hour. */
  raw: z.object({ download_url: z.string() }).nullish(),
  attachments: z.array(z.object({ content_type: text })).nullish().transform((value) => value ?? []),
  ...sentTo,
});

/**
 * Reads a call to our webhook. One about a received email names it only, so its content is fetched, which throws when it
 * can't be: answer with an error then, and the service calls again later.
 */
export async function readWebhook(
  request: Request,
  { env = process.env, fetch: doFetch = fetch, now = new Date(), requestHandler }: Partial<NoticeDeps> = {},
): Promise<WebhookCall> {
  const body = await request.text();
  if (usesAmazon(env)) return readAmazonCall(body, { env, fetch: doFetch, now, requestHandler });
  if (!isSigned(request.headers, body, env.RESEND_WEBHOOK_SECRET, now)) return { state: "refused" };
  const call: unknown = JSON.parse(body);
  const undelivered = undeliveredEvent.safeParse(call);
  if (undelivered.success) {
    const { email_id: serviceId, from, to } = undelivered.data.data;
    return { state: "undelivered", email: { serviceId, from: parseSender(from).address, failed: listedAddresses(to) } };
  }
  const delivered = deliveredEvent.safeParse(call);
  if (delivered.success) {
    const { email_id: serviceId, from, to } = delivered.data.data;
    return { state: "delivered", email: { serviceId, from: parseSender(from).address, delivered: listedAddresses(to) } };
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
      toList: content.to.map(parseSender),
      ccList: content.cc.map(parseSender),
      from: { name: header === undefined ? null : parseSender(header).name, address },
      subject: content.subject,
      text: content.text,
      html: content.html,
      files: content.attachments.length > 0 ? await resendFiles(content.raw?.download_url, doFetch) : [],
      answers: answeredBy(content.headers),
      automatic: automaticKind({ headers: content.headers, address, attachmentTypes: content.attachments.map((part) => part.content_type) }),
      verdict: null,
    },
  };
}

/** The files on an email, read from the whole of it, as Amazon's are: its own list of them comes in pages, each file apart. */
async function resendFiles(rawAt: string | undefined, doFetch: typeof fetch): Promise<IncomingFile[]> {
  if (!rawAt) {
    console.error("Resend gave no raw email, so a received email's files are missing.");
    return [];
  }
  const response = await doFetch(rawAt, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Resend didn't give a received email's files (${response.status}).`);
  return (await readRawEmail(new Uint8Array(await response.arrayBuffer()))).files;
}

/** Amazon names an email it received and gives it raw, so it is read here. Of one that bounced, the notice says all. */
async function readAmazonCall(body: string, deps: NoticeDeps): Promise<WebhookCall> {
  const notice = await readNotice(body, deps);
  if (notice.state !== "stored") return notice;
  const { messageId, from, to, cc, subject, text, html, headers, attachmentTypes, files } = await readRawEmail(notice.raw);
  return {
    state: "received",
    email: {
      messageId: messageId || notice.id,
      to: notice.to,
      toList: to,
      ccList: cc,
      from,
      subject,
      text,
      html,
      files,
      answers: answeredBy(headers),
      automatic: automaticKind({ headers, address: from.address, attachmentTypes }),
      verdict: notice.verdict,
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
