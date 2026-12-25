// Receiving email (#148, EML-01, baseline §1k): the one function that decides what an email sent to us becomes. Its
// workspace is the one whose built-in address it was sent to. There it joins the ticket it answers, when its sender is
// that ticket's customer (#149, EML-02), or else becomes a new ticket from its sender. One to an address no workspace has
// is dropped with no answer, so nobody can use ChatNow to send mail to forged senders.
import { createHash } from "node:crypto";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { message, outgoingEmail, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { NAME_MAX } from "@/features/customers/customers";
import { addCustomerReply, answeredTicket, emailOf, SUBJECT_MAX, ticketFromEmail, type Answering } from "@/features/tickets/tickets";
import { recordAutomaticEmail, subdomainOfAddress, type EmailToSend } from "@/features/workspace-mail/workspace-mail";
import { findPublicWorkspace, type PublicWorkspace } from "@/features/workspaces/workspaces";
import type { IncomingEmail } from "@/lib/mailer";
import { textOfHtml } from "./html-text";
import { withoutQuotes } from "./quotes";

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
/** How many of the emails, and of the ticket numbers, that an email names are looked up: far more than a real one needs. */
const NAMED_MAX = 100;

/** A ticket's number as our emails' subjects have it: "[#101]". Nine digits fit the database's integers. */
const TICKET_TAG = /\[#(\d{1,9})\]/g;
/** "Re:" at the start of a subject, once or more, in the languages whose email apps write their own. */
const RE = /^(?:(?:re|aw|sv|antw)\s*:\s*)+/i;
/** "Fwd:", likewise: what it quotes is what its sender wants to show. */
const FORWARD = /^(?:fwd?|wg|tr|rv|vb|doorst|enc)\s*:/i;

/** accounts: the accounts database, which knows whose address is whose. */
export type ReceivingDeps = { accounts: Db; workspaces: WorkspaceDirectory };

/**
 * What an email became in one workspace: ticket #number, or, when it joined, a reply on it. again: it was delivered
 * before, and became that then. receipt: to send now (sendReceipt), or null when none goes: past the day's limit (#145),
 * for a reply that joined its ticket, or delivered again.
 */
export type Received = {
  workspace: PublicWorkspace["workspace"];
  db: WorkspaceDb;
  number: number;
  joined: boolean;
  again: boolean;
  receipt: EmailToSend | null;
};

/** Makes the email a ticket, or a reply on one, in each workspace it was sent to, nearly always one. None: it is dropped. */
export async function receiveEmail(deps: ReceivingDeps, email: IncomingEmail, now = new Date()): Promise<Received[]> {
  const from = senderOf(email);
  if (!from) return [];
  const received: Received[] = [];
  for (const subdomain of new Set(email.to.map(subdomainOfAddress))) {
    const found = subdomain && (await findPublicWorkspace({ db: deps.accounts, workspaces: deps.workspaces }, subdomain));
    if (!found) continue;
    const db = await found.openDb();
    received.push({ workspace: found.workspace, db, ...(await take(db, email, from, now)) });
  }
  return received;
}

/** What the email becomes, and its receipt, saved together. Mail services deliver an email again when unsure it arrived: it counts once. */
async function take(db: WorkspaceDb, email: IncomingEmail, from: Sender, now: Date): Promise<Pick<Received, "number" | "joined" | "again" | "receipt">> {
  const mailMessageId = storedMessageId(email.messageId);
  return db.transaction(async (tx) => {
    // Two deliveries at once take turns until the first one is saved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${mailMessageId}, 0))`);
    const [before] = await tx
      .select({ number: ticket.number })
      .from(message)
      .innerJoin(ticket, eq(message.ticketId, ticket.id))
      .where(eq(message.mailMessageId, mailMessageId));
    if (before) return { number: before.number, joined: false, again: true, receipt: null };
    const answered = await answeredTicket(tx, from.address, namedIn(email), now);
    if (answered?.joins && (await addCustomerReply(tx, answered.id, { address: from.address, body: cut(newTextOf(email)), mailMessageId }))) {
      return { number: answered.number, joined: true, again: false, receipt: null };
    }
    const made = await ticketFromEmail(tx, { ...asTicket(email, from, answered !== null), mailMessageId }, answered?.number);
    const receipt = await recordAutomaticEmail(tx, { ticketId: made.id, to: from.address }, now);
    return { number: made.number, joined: false, again: false, receipt };
  });
}

/** The tickets the email may answer: by its reply headers, then by "[#101]" in its subject, the last one written first. */
function namedIn({ answers, subject }: IncomingEmail): Answering {
  return {
    mailMessageIds: [...new Set(answers.map(storedMessageId))].slice(0, NAMED_MAX),
    numbers: [...new Set([...subject.matchAll(TICKET_TAG)].map(([, number]) => Number(number)).reverse())].slice(0, NAMED_MAX),
  };
}

/**
 * For the test page (#149): the Message-ID of the last email on ticket #number, sent or received, in the workspaces these
 * addresses belong to; what a reply to it names. None when there is no such ticket, or no email on it.
 */
export async function lastEmailOf(deps: ReceivingDeps, to: string[], number: number): Promise<string[]> {
  const last: string[] = [];
  for (const subdomain of new Set(to.map(subdomainOfAddress))) {
    const found = subdomain && (await findPublicWorkspace({ db: deps.accounts, workspaces: deps.workspaces }, subdomain));
    if (!found) continue;
    const db = await found.openDb();
    const [received] = await db
      .select({ id: message.mailMessageId, at: message.createdAt })
      .from(message)
      .innerJoin(ticket, eq(message.ticketId, ticket.id))
      .where(and(eq(ticket.number, number), isNotNull(message.mailMessageId)))
      .orderBy(desc(message.createdAt))
      .limit(1);
    const [sent] = await db
      .select({ id: outgoingEmail.mailMessageId, at: outgoingEmail.createdAt })
      .from(outgoingEmail)
      .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
      .where(and(eq(ticket.number, number), eq(outgoingEmail.state, "sent")))
      .orderBy(desc(outgoingEmail.createdAt))
      .limit(1);
    const email = sent && (!received || sent.at >= received.at) ? sent : received;
    if (email?.id) last.push(email.id);
  }
  return last;
}

type Sender = { address: string; wholeName: string };

/** Null without an address, as there is no one to make a customer of. */
function senderOf({ from }: IncomingEmail): Sender | null {
  const address = emailOf(clean(from.address));
  if (address.length > ADDRESS_MAX || !/^[^\s@]+@[^\s@]+$/.test(address)) return null;
  return { address, wholeName: oneLine(from.name ?? "") || address.split("@")[0] };
}

/**
 * The email as its new ticket has it, its gaps filled. A subject or sender's name that is too long is cut, and the whole
 * of it starts the message (owner, 25 Dec 2026). isReply: it answers a ticket it can't join (#149), so the subject loses
 * its "Re:" and that ticket's number, and the message the emails it quotes.
 */
function asTicket(email: IncomingEmail, { address, wholeName }: Sender, isReply: boolean) {
  const subject = oneLine(email.subject);
  const wholeSubject = (isReply ? oneLine(subject.replace(TICKET_TAG, " ")).replace(RE, "") : subject) || NO_SUBJECT;
  const whole = [
    ...(wholeSubject.length > SUBJECT_MAX ? [wholeSubject] : []),
    ...(wholeName.length > SENDER_NAME_MAX ? [wholeName] : []),
  ];
  const text = isReply ? newTextOf(email) : textOf(email);
  return {
    address,
    name: shortened(wholeName, SENDER_NAME_MAX),
    subject: shortened(wholeSubject, SUBJECT_MAX),
    body: cut(whole.length > 0 ? `${whole.join("\n")}\n\n${text}` : text),
  };
}

const plainText = ({ text }: IncomingEmail) => clean(text).replace(/\r\n?/g, "\n").trim();
const textOf = (email: IncomingEmail) => plainText(email) || clean(textOfHtml(email.html)) || NO_MESSAGE;
/** A reply's text without the earlier messages it quotes (EML-02). A forward is kept whole (owner, 25 Dec 2026). */
function newTextOf(email: IncomingEmail): string {
  if (FORWARD.test(email.subject.trim())) return textOf(email);
  return withoutQuotes(plainText(email) || clean(textOfHtml(email.html, { markQuotes: true }))) || NO_MESSAGE;
}
const cut = (text: string) => (text.length > TEXT_MAX ? `${firstOf(text, TEXT_MAX)}\n\n${TEXT_CUT}` : text);

/** An email's Message-ID as it is stored. One too long to be real, and for Postgres to index, is known by its fingerprint. */
const storedMessageId = (messageId: string) =>
  messageId.length > MESSAGE_ID_MAX ? `sha256:${createHash("sha256").update(messageId).digest("hex")}` : clean(messageId);

/** Without the one character Postgres can't store. */
const clean = (text: string) => text.replaceAll("\u0000", "");
const oneLine = (text: string) => clean(text).replace(/\s+/g, " ").trim();

/** The first `max` characters, less one that would be half an emoji. */
const firstOf = (text: string, max: number) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
const shortened = (text: string, max: number) => (text.length > max ? `${firstOf(text, max - 1)}…` : text);
