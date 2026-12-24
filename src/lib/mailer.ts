// The email seam. Production sends through Resend (one HTTPS call, no SDK).
// Locally, in CI and in tests every email is captured as a JSON file under .data/emails.
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Who it comes from, "Acme Support <acme@mail.chatnow.help>". ChatNow's own emails leave it out: EMAIL_FROM. */
  from?: string;
  /** Where an answer goes: the sender, unless this says otherwise. */
  replyTo?: string;
  headers?: Record<string, string>;
  /** The same for every try at one email. A mail service that knows such keys delivers it once; nothing relies on it. */
  idempotencyKey?: string;
};

/** Hands an email to the mail service, or throws. id: the service's own ID for it, when it gave one. */
export type Mailer = { send(mail: Mail): Promise<{ id: string | null }> };

/** How long one try may take, so that three tries fit well inside a minute. */
const TIMEOUT_MS = 10_000;

export const EMAIL_DIR = path.join(process.cwd(), ".data", "emails");

export function fileMailer(dir: string = EMAIL_DIR): Mailer {
  return {
    async send(mail) {
      await mkdir(dir, { recursive: true });
      const id = randomUUID();
      const name = `${Date.now()}-${id}.json`;
      await writeFile(path.join(dir, name), JSON.stringify({ ...mail, sentAt: new Date().toISOString() }, null, 2));
      return { id };
    },
  };
}

export function resendMailer(opts: { apiKey: string; from: string; fetch?: typeof fetch }): Mailer {
  const doFetch = opts.fetch ?? fetch;
  return {
    async send(mail) {
      const response = await doFetch("https://api.resend.com/emails", {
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
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Resend refused the email (${response.status})`);
      const answer = (await response.json().catch(() => null)) as { id?: string } | null;
      return { id: answer?.id ?? null };
    },
  };
}

export function createMailer(env: Record<string, string | undefined> = process.env): Mailer {
  if (!env.VERCEL) return fileMailer();
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = env;
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY and EMAIL_FROM must both be set. Add them in Vercel > Settings > Environment Variables.");
  }
  return resendMailer({ apiKey, from });
}
