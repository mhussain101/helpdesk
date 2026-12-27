// The email seam. On Vercel email goes through the mail service (mail-service.ts, the only file that knows which it is).
// Locally, in CI and in tests every email is captured as a JSON file under .data/emails.
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AutomaticKind } from "./automatic-mail";
import { createServiceMailer } from "./mail-service";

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
  /** The data region it is sent from (#188), by its code: that of the workspace, the staff login or the sign-up it is about. */
  region: string;
  /** The same for every try at one email. A mail service that knows such keys delivers it once; nothing relies on it. */
  idempotencyKey?: string;
};

/** An email that was sent to us, in our own plain values, whichever mail service it came through (#148). */
export type IncomingEmail = {
  /** Its own Message-ID header, or the mail service's ID for it when it has none. */
  messageId: string;
  /** Every address it was sent to, copied to or forwarded for. */
  to: string[];
  /** name: the display name, or null when there is none. */
  from: { name: string | null; address: string };
  subject: string;
  /** Its plain-text version and its formatted one: either can be empty. */
  text: string;
  html: string;
  /** The Message-IDs its reply headers name (#149), the email it answers first, then that one's own thread, latest first. */
  answers: string[];
  /** What it is when a machine sent it (#150), or null. */
  automatic: AutomaticKind | null;
};

/** An email of ours that couldn't be delivered (#151): the mail service's ID for it, and the address it came from. */
export type UndeliveredEmail = { serviceId: string; from: string };

/** Hands an email to the mail service, or throws. id: the service's own ID for it, when it gave one. */
export type Mailer = { send(mail: Mail): Promise<{ id: string | null }> };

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

export function createMailer(env: Record<string, string | undefined> = process.env): Mailer {
  return env.VERCEL ? createServiceMailer(env) : fileMailer();
}
