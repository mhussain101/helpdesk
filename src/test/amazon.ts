// Stands in for Amazon when an email comes in (#189), or one of ours bounces (#190): signs a notice as its notification service does, gives the
// certificate that checks it, and keeps the raw emails of its store.
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { vi } from "vitest";
import { REGIONS, regionOf } from "@/lib/regions";

export const ACCOUNT = "111122223333";
export const amazonEnv = {
  MAIL_SERVICE: "amazon",
  AMAZON_ACCESS_KEY_ID: "AKIDEXAMPLE",
  AMAZON_SECRET_ACCESS_KEY: "secret",
  AMAZON_ACCOUNT_ID: ACCOUNT,
  EMAIL_FROM: "ChatNow <accounts@chatnow.help>",
};

/** Acme's region, unless a test says otherwise. */
const LONDON = REGIONS.find(({ label }) => label.includes("London"))!;
const placeOf = (region: string) => regionOf(region).mail.place;
export const topicIn = (region: string, account = ACCOUNT) => `arn:aws:sns:${placeOf(region)}:${account}:chatnow-incoming-email`;
export const storeIn = (region: string) => `chatnow-store-${ACCOUNT}-${placeOf(region)}`;

/** An email app's whole email, as Amazon stores it (src/test/emails). */
export const sampleEmail = (name: "gmail" | "apple-mail" | "outlook") =>
  readFileSync(path.join(import.meta.dirname, "emails", `${name}.eml`), "utf8").replace(/\r?\n/g, "\r\n");

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });

/** What Amazon says about an email it stored: its documentation's example, for one to Acme. */
export function received({ region = LONDON.code, to = [`acme@${LONDON.mail.domain}`], spam = "PASS", virus = "PASS", store = storeIn(region) } = {}) {
  const verdict = (status: string) => ({ status });
  return {
    notificationType: "Received",
    receipt: {
      timestamp: "2026-12-27T09:00:01.936Z",
      processingTimeMillis: 406,
      recipients: to,
      spamVerdict: verdict(spam),
      virusVerdict: verdict(virus),
      spfVerdict: verdict("PASS"),
      dkimVerdict: verdict("PASS"),
      dmarcVerdict: verdict("GRAY"),
      action: { type: "S3", topicArn: topicIn(region), bucketName: store, objectKey: "incoming-email/d6iitobk75ur44p8kdnnp7g2n800" },
    },
    mail: { timestamp: "2026-12-27T09:00:01.936Z", source: "tom@example.com", messageId: "d6iitobk75ur44p8kdnnp7g2n800", destination: to, headersTruncated: false, headers: [] },
  };
}

/** Where it calls from about our emails that bounced. */
export const bounceTopicIn = (region: string) => topicIn(region).replace("chatnow-incoming-email", "chatnow-bounces");

/** What Amazon says about an email of ours that bounced: its documentation's example, for one from Acme to Tom. */
export function bounced({
  id = "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000",
  from = `Acme Support <acme@${LONDON.mail.domain}>`,
  failed = ["tom@example.com"],
  type = "Permanent",
  subType = "General",
  action = "failed",
}: { id?: string; from?: string; failed?: string[]; type?: string; subType?: string; action?: string | null } = {}) {
  return {
    eventType: "Bounce",
    bounce: {
      feedbackId: "0107018dc83bafd1-1a2b3c4d-0000-4000-8000-1a2b3c4d5e6f-000000",
      bounceType: type,
      bounceSubType: subType,
      bouncedRecipients: failed.map((emailAddress) => ({ emailAddress, action, status: "5.1.1", diagnosticCode: "smtp; 550 5.1.1 user unknown" })),
      timestamp: "2026-12-27T09:00:01.000Z",
      reportingMTA: "dsn; mta.example.com",
    },
    mail: { timestamp: "2026-12-27T09:00:00.000Z", source: from, sendingAccountId: ACCOUNT, messageId: id, destination: failed, headersTruncated: false, headers: [], tags: {} },
  };
}

/** What Amazon says once the customer's mail server took an email of ours (#250): its documentation's example, for one from Acme to Tom. */
export function delivered({ id = "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000", from = `Acme Support <acme@${LONDON.mail.domain}>`, to = ["tom@example.com"] } = {}) {
  return {
    eventType: "Delivery",
    mail: { timestamp: "2026-12-27T09:00:00.000Z", source: from, sendingAccountId: ACCOUNT, messageId: id, destination: to, headersTruncated: false, headers: [], tags: {} },
    delivery: { timestamp: "2026-12-27T09:00:01.000Z", processingTimeMillis: 1000, recipients: to, smtpResponse: "250 2.6.0 Message received", reportingMTA: "mta.example.com" },
  };
}

const SIGNED = { Notification: ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"], other: ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"] };

type Envelope = Record<string, string | undefined>;

/** The call that carries it. values: fields to sign otherwise. forged: signed by someone else. after: changed once signed. */
export function amazonCall(message: unknown, { region = LONDON.code, at = new Date(), values = {}, forged = false, after = {} }: { region?: string; at?: Date; values?: Envelope; forged?: boolean; after?: Envelope } = {}) {
  const envelope: Envelope = {
    Type: "Notification",
    MessageId: "22b80b92-fdea-4c2c-8f9d-bdfb0c7bf324",
    TopicArn: topicIn(region),
    Subject: "Amazon SES Email Receipt Notification",
    Message: typeof message === "string" ? message : JSON.stringify(message),
    Timestamp: at.toISOString(),
    SignatureVersion: "2",
    SigningCertURL: `https://sns.${placeOf(region)}.amazonaws.com/SimpleNotificationService-f3ecfb7224c7233fe7bb5f59f96de52f.pem`,
    ...values,
  };
  const fields = envelope.Type === "Notification" ? SIGNED.Notification : SIGNED.other;
  const text = fields.filter((name) => envelope[name] !== undefined).map((name) => `${name}\n${envelope[name]}\n`).join("");
  const Signature = sign("sha256", Buffer.from(text), (forged ? otherKeys : keys).privateKey).toString("base64");
  return new Request("http://localhost/api/email/webhook", {
    method: "POST",
    headers: { "content-type": "text/plain; charset=UTF-8", "x-amz-sns-message-type": String(envelope.Type) },
    body: JSON.stringify({ ...envelope, Signature, ...after }),
  });
}

/** Amazon's network: its certificate and its subscriptions by fetch, and its store, which gives this raw email, or this refusal. */
export function amazonNetwork(raw: string | { status: number }) {
  const fetched: string[] = [];
  const asked: { host: string; path: string; owner: string }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request) => {
    fetched.push(String(url));
    return new Response(String(url).endsWith(".pem") ? (keys.publicKey.export({ type: "spki", format: "pem" }) as string) : "<ConfirmSubscriptionResponse/>");
  });
  const requestHandler = {
    async handle({ hostname, path, headers }: { hostname: string; path: string; headers: Record<string, string> }) {
      asked.push({ host: hostname, path, owner: headers["x-amz-expected-bucket-owner"] });
      const [statusCode, body] = typeof raw === "string" ? [200, raw] : [raw.status, "<Error><Code>AccessDenied</Code></Error>"];
      return { response: { statusCode, headers: { "content-type": "application/xml" }, body: Readable.from([Buffer.from(body)]) } };
    },
  };
  return { fetched, asked, options: { env: amazonEnv as Record<string, string | undefined>, fetch: fetchMock as unknown as typeof fetch, requestHandler: requestHandler as never } };
}
