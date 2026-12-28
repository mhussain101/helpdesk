// The email seam. On Vercel email goes through the mail service (mail-service.ts, the only file that knows which it is).
// Locally, in CI and in tests every email is captured as a JSON file under .data/emails.
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AutomaticKind } from "./automatic-mail";
import { createServiceMailer } from "./mail-service";

export type Attachment = { name: string; type: string; content: Buffer };

export type Mail = {
  to: string;
  /** The addresses on its Cc line (#192), when it has one. */
  cc?: string[];
  subject: string;
  text: string;
  html: string;
  /** Who it comes from, "Acme Support <acme@mail.chatnow.help>". ChatNow's own emails leave it out: EMAIL_FROM. */
  from?: string;
  /** Where an answer goes: the sender, unless this says otherwise. */
  replyTo?: string;
  headers?: Record<string, string>;
  /** The files it carries (#197), when it has any. */
  attachments?: Attachment[];
  /** The data region it is sent from (#188), by its code: that of the workspace, the staff login or the sign-up it is about. */
  region: string;
  /** The same for every try at one email. A mail service that knows such keys delivers it once; nothing relies on it. */
  idempotencyKey?: string;
};

/** An email as fileMailer keeps it: of an attachment, only what it is. */
export type CapturedMail = Omit<Mail, "attachments"> & { attachments?: (Omit<Attachment, "content"> & { size: number })[]; sentAt: string };

/** Someone an email names. name: the display name, or null when there is none. */
export type Person = { name: string | null; address: string };

/** What the mail service is sure an email is (#189): one that carries a virus, or spam. */
export type Verdict = "virus" | "spam";

/** A file on an email that was sent to us (#198). name: null when it has none. inline: it is shown in the text, not listed under it. */
export type IncomingFile = { name: string | null; type: string; content: Uint8Array; inline: boolean };

/** An email that was sent to us, in our own plain values, whichever mail service it came through (#148). */
export type IncomingEmail = {
  /** Its own Message-ID header, or the mail service's ID for it when it has none. */
  messageId: string;
  /** The addresses it was delivered for, which decide whose it is. */
  to: string[];
  /** Who its To and Cc lines name, as its sender wrote them (#189). */
  toList: Person[];
  ccList: Person[];
  from: Person;
  subject: string;
  /** Its plain-text version and its formatted one: either can be empty. */
  text: string;
  html: string;
  files: IncomingFile[];
  /** The Message-IDs its reply headers name (#149), the email it answers first, then that one's own thread, latest first. */
  answers: string[];
  /** What it is when a machine sent it (#150), or null. */
  automatic: AutomaticKind | null;
  /** The mail service's own judgement of it, or null: not sure, or a service that has none. */
  verdict: Verdict | null;
};

/**
 * An email of ours that couldn't be delivered (#151): the mail service's ID for it, the address it came from, and each
 * address that failed (#190), or none when the service doesn't say.
 */
export type UndeliveredEmail = { serviceId: string; from: string; failed: string[] };

/** An email of ours that was delivered (#250): the same, with each address whose mail server took it. That it was read, nobody can tell. */
export type DeliveredEmail = { serviceId: string; from: string; delivered: string[] };

/** Hands an email to the mail service, or throws. id: the service's own ID for it, when it gave one. */
export type Mailer = { send(mail: Mail): Promise<{ id: string | null }> };

export const EMAIL_DIR = path.join(process.cwd(), ".data", "emails");

export function fileMailer(dir: string = EMAIL_DIR): Mailer {
  return {
    async send(mail) {
      await mkdir(dir, { recursive: true });
      const id = randomUUID();
      const name = `${Date.now()}-${id}.json`;
      const attachments = mail.attachments?.map(({ name, type, content }) => ({ name, type, size: content.length }));
      const captured: CapturedMail = { ...mail, attachments, sentAt: new Date().toISOString() };
      await writeFile(path.join(dir, name), JSON.stringify(captured, null, 2));
      return { id };
    },
  };
}

export function createMailer(env: Record<string, string | undefined> = process.env): Mailer {
  return env.VERCEL ? createServiceMailer(env) : fileMailer();
}
