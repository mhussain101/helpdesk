// Receiving email (#148, EML-01, baseline §1k): the one function that decides what an email sent to us becomes. Its
// workspace is the one whose built-in address it was sent to; there it becomes a new ticket from its sender. One to an
// address no workspace has is dropped with no answer, so nobody can use ChatNow to send mail to forged senders.
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { message, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { NAME_MAX } from "@/features/customers/customers";
import { emailOf, SUBJECT_MAX, ticketFromEmail } from "@/features/tickets/tickets";
import { recordAutomaticEmail, subdomainOfAddress, type EmailToSend } from "@/features/workspace-mail/workspace-mail";
import { findPublicWorkspace, type PublicWorkspace } from "@/features/workspaces/workspaces";
import type { IncomingEmail } from "@/lib/mailer";
import { textOfHtml } from "./html-text";

const NO_SUBJECT = "(No subject)";
const NO_MESSAGE = "(No message)";
const TEXT_MAX = 100_000;
const TEXT_CUT = "This email was cut at 100,000 characters.";
/** The round number, as the forms' error says (NAME_MAX is one more, for the web form's two names joined). */
const SENDER_NAME_MAX = NAME_MAX - 1;

/** The longest an email address can be (RFC 5321). */
const ADDRESS_MAX = 254;
/** The longest a header's line can be (RFC 5322). */
const MESSAGE_ID_MAX = 998;

/** accounts: the accounts database, which knows whose address is whose. */
export type ReceivingDeps = { accounts: Db; workspaces: WorkspaceDirectory };

/**
 * What an email became in one workspace: ticket #number. again: it was delivered before, and made that ticket then.
 * receipt: to send now (sendReceipt), or null when none goes: past the day's limit (#145), or delivered again.
 */
export type Received = {
  workspace: PublicWorkspace["workspace"];
  db: WorkspaceDb;
  number: number;
  again: boolean;
  receipt: EmailToSend | null;
};

/** Makes the email a ticket in each workspace it was sent to, nearly always one. None: it is dropped. */
export async function receiveEmail(deps: ReceivingDeps, email: IncomingEmail, now = new Date()): Promise<Received[]> {
  const written = asWritten(email);
  if (!written) return [];
  const received: Received[] = [];
  for (const subdomain of new Set(email.to.map(subdomainOfAddress))) {
    const found = subdomain && (await findPublicWorkspace({ db: deps.accounts, workspaces: deps.workspaces }, subdomain));
    if (!found) continue;
    const db = await found.openDb();
    received.push({ workspace: found.workspace, db, ...(await makeTicket(db, written, now)) });
  }
  return received;
}

/** The email's ticket and its receipt, saved together. Mail services deliver an email again when unsure it arrived: it makes one ticket. */
async function makeTicket(db: WorkspaceDb, email: Written, now: Date): Promise<Pick<Received, "number" | "again" | "receipt">> {
  return db.transaction(async (tx) => {
    // Two deliveries at once take turns until the first one's ticket is saved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${email.mailMessageId}, 0))`);
    const [before] = await tx
      .select({ number: ticket.number })
      .from(message)
      .innerJoin(ticket, eq(message.ticketId, ticket.id))
      .where(eq(message.mailMessageId, email.mailMessageId));
    if (before) return { number: before.number, again: true, receipt: null };
    const { id: ticketId, number } = await ticketFromEmail(tx, email);
    return { number, again: false, receipt: await recordAutomaticEmail(tx, { ticketId, to: email.address }, now) };
  });
}

type Written = { address: string; name: string; subject: string; body: string; mailMessageId: string };

/**
 * The email as its ticket has it, its gaps filled. A subject or sender's name that is too long is cut, and the whole of
 * it starts the message (owner, 25 Dec 2026). Null without a sender's address, as there is no one to make a customer of.
 */
function asWritten({ messageId, from, subject, text, html }: IncomingEmail): Written | null {
  const address = emailOf(clean(from.address));
  if (address.length > ADDRESS_MAX || !/^[^\s@]+@[^\s@]+$/.test(address)) return null;
  const wholeName = oneLine(from.name ?? "") || address.split("@")[0];
  const wholeSubject = oneLine(subject) || NO_SUBJECT;
  const whole = [
    ...(wholeSubject.length > SUBJECT_MAX ? [wholeSubject] : []),
    ...(wholeName.length > SENDER_NAME_MAX ? [wholeName] : []),
  ];
  const message = clean(text).replace(/\r\n?/g, "\n").trim() || clean(textOfHtml(html)) || NO_MESSAGE;
  const body = whole.length > 0 ? `${whole.join("\n")}\n\n${message}` : message;
  return {
    address,
    name: shortened(wholeName, SENDER_NAME_MAX),
    subject: shortened(wholeSubject, SUBJECT_MAX),
    body: body.length > TEXT_MAX ? `${firstOf(body, TEXT_MAX)}\n\n${TEXT_CUT}` : body,
    // One too long to be real, and for Postgres to index, is known by its fingerprint.
    mailMessageId: messageId.length > MESSAGE_ID_MAX ? `sha256:${createHash("sha256").update(messageId).digest("hex")}` : clean(messageId),
  };
}

/** Without the one character Postgres can't store. */
const clean = (text: string) => text.replaceAll("\u0000", "");
const oneLine = (text: string) => clean(text).replace(/\s+/g, " ").trim();

/** The first `max` characters, less one that would be half an emoji. */
const firstOf = (text: string, max: number) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
const shortened = (text: string, max: number) => (text.length > max ? `${firstOf(text, max - 1)}…` : text);
