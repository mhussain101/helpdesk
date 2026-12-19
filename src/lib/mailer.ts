// The email seam. Production sends through Resend (one HTTPS call, no SDK).
// Locally, in CI and in tests every email is captured as a JSON file under .data/emails.
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export type Mail = { to: string; subject: string; text: string; html: string };
export type Mailer = { send(mail: Mail): Promise<void> };

export const EMAIL_DIR = path.join(process.cwd(), ".data", "emails");

export function fileMailer(dir: string = EMAIL_DIR): Mailer {
  return {
    async send(mail) {
      await mkdir(dir, { recursive: true });
      const name = `${Date.now()}-${randomUUID()}.json`;
      await writeFile(path.join(dir, name), JSON.stringify({ ...mail, sentAt: new Date().toISOString() }, null, 2));
    },
  };
}

export function resendMailer(opts: { apiKey: string; from: string; fetch?: typeof fetch }): Mailer {
  const doFetch = opts.fetch ?? fetch;
  return {
    async send(mail) {
      const response = await doFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: opts.from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
      });
      if (!response.ok) throw new Error(`Resend refused the email (${response.status})`);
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
