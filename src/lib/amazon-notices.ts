// The receiving half of the mail service's adapter under Amazon (#189, baseline §1l); mail-service.ts is the rest. Amazon
// keeps each incoming email, raw, in its region's private store for 7 days, and calls our webhook with a notice that names
// it. It tells us the same way, by a topic of its own, of an email of ours that bounced (#190). Anyone with an Amazon
// account can have Amazon sign a notice to us, so only our own account's topics count, and only for the store beside each.
// The names below are those that docs/runbooks/189-amazon-receiving.yaml gives them.
import { createPublicKey, verify } from "node:crypto";
import { GetObjectCommand, S3Client, type S3ClientConfig } from "@aws-sdk/client-s3";
import { z } from "zod";
import { amazonStoreName } from "./amazon-file-store";
import { listedAddresses, parseSender } from "./email-address";
import type { DeliveredEmail, UndeliveredEmail, Verdict } from "./mailer";
import { REGIONS } from "./regions";

/** What each topic tells us of. */
const INCOMING = "chatnow-incoming-email";
/** Bounces, and since #250 deliveries: Amazon can't rename a topic. */
const OUTCOMES = "chatnow-bounces";

/** Amazon gives a call 15 seconds to be answered. An email can be 40 MB, files and all. */
const STORE_TIMEOUT_MS = 8_000;
const SNS_TIMEOUT_MS = 3_000;
/** Amazon tries a call again for an hour or a little more, always with the time of the first try. */
const OLDEST_MS = 2 * 60 * 60_000;
const NEWEST_MS = 5 * 60_000;

/** What a call comes to. stored: an incoming email. to: the addresses it was delivered for. id: Amazon's own for it. */
export type Notice =
  | { state: "refused" }
  | { state: "ignored" }
  | { state: "undelivered"; email: UndeliveredEmail }
  | { state: "undelivered-now"; email: UndeliveredEmail }
  | { state: "delivered"; email: DeliveredEmail }
  | { state: "stored"; id: string; to: string[]; verdict: Verdict | null; raw: Uint8Array };

export type NoticeDeps = {
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  now: Date;
  /** The network under the store's client, for tests. */
  requestHandler?: S3ClientConfig["requestHandler"];
};

const call = z.object({
  Type: z.string(),
  MessageId: z.string(),
  TopicArn: z.string(),
  Message: z.string(),
  Timestamp: z.string(),
  SignatureVersion: z.string(),
  Signature: z.string(),
  SigningCertURL: z.string(),
  Subject: z.string().nullish(),
  Token: z.string().optional(),
  SubscribeURL: z.string().optional(),
});
type Call = z.infer<typeof call>;

/** "FAIL" is the only one of its answers that says it is spam, or has a virus: the others are no, not sure and not checked. */
const verdict = z.object({ status: z.string() }).optional();
const stored = z.object({
  notificationType: z.literal("Received"),
  receipt: z.object({
    recipients: z.array(z.string()),
    spamVerdict: verdict,
    virusVerdict: verdict,
    action: z.object({ type: z.literal("S3"), bucketName: z.string(), objectKey: z.string().min(1) }),
  }),
  mail: z.object({ messageId: z.string().min(1) }),
});

/** An email of ours: Amazon's ID for it, and who it was from. */
const sentEmail = z.object({ messageId: z.string().min(1), source: z.string() });

/**
 * An email of ours that bounced for good, which includes one that Amazon didn't send, as its address bounced before.
 * "Transient" (a full mailbox, try later) and "Undetermined" (Amazon can't tell) aren't: see bouncedNow.
 */
const bounced = z.object({
  eventType: z.literal("Bounce"),
  bounce: z.object({ bounceType: z.literal("Permanent"), bouncedRecipients: z.array(z.object({ emailAddress: z.string() })) }),
  mail: sentEmail,
});

/**
 * One that bounced, though not for good (#274): "Transient", or "Undetermined" when Amazon can't tell, and the mail server's own report says it
 * failed. An out-of-office answer, which Amazon also calls a transient bounce, has no such report.
 */
const bouncedNow = z.object({
  eventType: z.literal("Bounce"),
  bounce: z.object({ bouncedRecipients: z.array(z.object({ emailAddress: z.string(), action: z.string().nullish() })) }),
  mail: sentEmail,
});

/** An email of ours that the mail servers of these addresses took. */
const delivered = z.object({
  eventType: z.literal("Delivery"),
  delivery: z.object({ recipients: z.array(z.string()) }),
  mail: sentEmail,
});

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Reads a call, and fetches the email that came in, if it is about one. Throws when that can't be done now: answer with an error, and Amazon calls again. */
export async function readNotice(body: string, deps: NoticeDeps): Promise<Notice> {
  const account = deps.env.AMAZON_ACCOUNT_ID;
  if (!account) {
    console.error("AMAZON_ACCOUNT_ID is not set, so received email is refused. Add it in Vercel > Settings > Environment Variables.");
    return { state: "refused" };
  }
  const parsed = call.safeParse(json(body));
  if (!parsed.success) return { state: "refused" };
  const notice = parsed.data;
  const from = (topic: string) => REGIONS.map(({ mail }) => mail.place).find((name) => notice.TopicArn === `arn:aws:sns:${name}:${account}:${topic}`);
  const outcomesAt = from(OUTCOMES);
  const place = outcomesAt ?? from(INCOMING);
  if (!place || !isRecent(notice.Timestamp, deps.now) || !(await isSigned(notice, place, deps.fetch))) return { state: "refused" };

  if (notice.Type === "SubscriptionConfirmation") {
    await confirmSubscription(notice, place, deps.fetch);
    return { state: "ignored" };
  }
  if (notice.Type !== "Notification") return { state: "ignored" };
  if (outcomesAt) return outcomeIn(notice.Message);
  const about = stored.safeParse(json(notice.Message));
  if (!about.success) return { state: "ignored" };
  const { receipt, mail } = about.data;
  const store = amazonStoreName(account, place);
  if (receipt.action.bucketName !== store) return { state: "refused" };
  return {
    state: "stored",
    id: mail.messageId,
    to: receipt.recipients,
    verdict: receipt.virusVerdict?.status === "FAIL" ? "virus" : receipt.spamVerdict?.status === "FAIL" ? "spam" : null,
    raw: await rawEmail({ place, account, store, key: receipt.action.objectKey }, deps),
  };
}

function outcomeIn(message: string): Notice {
  const notice = json(message);
  const arrived = delivered.safeParse(notice);
  if (arrived.success) {
    const { delivery, mail } = arrived.data;
    return { state: "delivered", email: { serviceId: mail.messageId, from: parseSender(mail.source).address, delivered: listedAddresses(delivery.recipients) } };
  }
  const undelivered = ({ messageId, source }: z.infer<typeof sentEmail>, failed: { emailAddress: string }[]): UndeliveredEmail => ({
    serviceId: messageId,
    from: parseSender(source).address,
    failed: listedAddresses(failed.map(({ emailAddress }) => emailAddress)),
  });
  const forGood = bounced.safeParse(notice);
  if (forGood.success) return { state: "undelivered", email: undelivered(forGood.data.mail, forGood.data.bounce.bouncedRecipients) };
  const now = bouncedNow.safeParse(notice);
  const failed = now.data?.bounce.bouncedRecipients.filter(({ action }) => action === "failed") ?? [];
  if (!now.success || failed.length === 0) return { state: "ignored" };
  return { state: "undelivered-now", email: undelivered(now.data.mail, failed) };
}

function isRecent(timestamp: string, now: Date): boolean {
  const age = now.getTime() - Date.parse(timestamp);
  return age <= OLDEST_MS && age >= -NEWEST_MS;
}

/** The fields Amazon signs, in its order. A subject is only there when the notice has one. */
const SIGNED_NOTICE = ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"] as const;
const SIGNED_SUBSCRIPTION = ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"] as const;

/** Amazon's certificates by their address, which has a new name whenever it changes one. */
const certificates = new Map<string, string>();

/** Whether Amazon signed this call, with the certificate it publishes in that region. Version 1, its default, is the weaker SHA-1. */
async function isSigned(notice: Call, place: string, doFetch: typeof fetch): Promise<boolean> {
  const url = notice.SigningCertURL;
  const named = url.startsWith(`https://sns.${place}.amazonaws.com/`) && /\/SimpleNotificationService-[0-9a-f]+\.pem$/.test(url) && url.split("/").length === 4;
  if (notice.SignatureVersion !== "2" || !named) return false;
  let certificate = certificates.get(url);
  if (!certificate) {
    const response = await doFetch(url, { signal: AbortSignal.timeout(SNS_TIMEOUT_MS) });
    // A name it never gave one: the call isn't Amazon's.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) return false;
    if (!response.ok) throw new Error(`Amazon didn't give its certificate (${response.status}).`);
    certificate = await response.text();
    certificates.set(url, certificate);
  }
  const fields = notice.Type === "Notification" ? SIGNED_NOTICE : SIGNED_SUBSCRIPTION;
  const text = fields.flatMap((name) => (notice[name] == null ? [] : [`${name}\n${notice[name]}\n`])).join("");
  return verify("sha256", Buffer.from(text), createPublicKey(certificate), Buffer.from(notice.Signature, "base64"));
}

/** Says yes to a topic of ours that asks whether to call us. The address is made here, not taken from the call. */
async function confirmSubscription({ TopicArn, Token = "" }: Call, place: string, doFetch: typeof fetch): Promise<void> {
  const asked = new URLSearchParams({ Action: "ConfirmSubscription", TopicArn, Token });
  const response = await doFetch(`https://sns.${place}.amazonaws.com/?${asked}`, { signal: AbortSignal.timeout(SNS_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Amazon didn't take our yes to its notices (${response.status}).`);
}

type Stored = { place: string; account: string; store: string; key: string };

async function rawEmail({ place, account, store, key }: Stored, { env, requestHandler }: NoticeDeps): Promise<Uint8Array> {
  const { AMAZON_ACCESS_KEY_ID: accessKeyId, AMAZON_SECRET_ACCESS_KEY: secretAccessKey } = env;
  if (!accessKeyId || !secretAccessKey) throw new Error("AMAZON_ACCESS_KEY_ID and AMAZON_SECRET_ACCESS_KEY must both be set to receive email.");
  const client = new S3Client({ region: place, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 1, requestHandler });
  try {
    const found = await client.send(new GetObjectCommand({ Bucket: store, Key: key, ExpectedBucketOwner: account }), {
      abortSignal: AbortSignal.timeout(STORE_TIMEOUT_MS),
    });
    return await found.Body!.transformToByteArray();
  } catch (error) {
    throw new Error(`Amazon's store in ${place} didn't give a received email (${(error as Error).name}). The access key must be allowed to read it.`);
  }
}
