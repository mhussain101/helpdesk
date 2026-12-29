// Receiving email (#148, EML-01, baseline §1k): the one function that decides what an email sent to us becomes. Its
// workspace is the one whose built-in address it was sent to. There it joins the ticket it answers, when its sender is
// that ticket's customer (#149, EML-02) or one of its CCs (#193), or else becomes a new ticket from its sender. Whoever else
// it is to becomes a CC on that ticket (src/features/tickets/ccs.ts). One that the mail service judges
// to be spam or to carry a virus (#189), or that a machine, the business itself, a suspended customer (#186) or a loop
// sent, waits in the Held list instead (#150, EML-04), and nothing is ever sent in answer to it. Either way its files come
// along (#198). One to an address no
// workspace has is dropped with no answer, so nobody can use ChatNow to send mail to forged senders.
import { createHash } from "node:crypto";
import { and, count, desc, eq, gt, isNotNull, notExists, sql } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { customer, heldMessage, message, outgoingEmail, ticket, type HELD_REASONS, type HeldEmail, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { NAME_MAX, rememberAddress, suspendedSender } from "@/features/customers/customers";
import { countEmails } from "@/features/email-counts/email-counts";
import { asJpegs } from "@/features/files/heic-pictures";
import { recordLeftOut, sortIncoming, storeFiles, storeHeldFiles, storingFiles, type NewFile } from "@/features/files/incoming-files";
import type { FileDeps } from "@/features/files/files";
import { receiveForwardingTest, receiveGoogleConfirmation } from "@/features/settings/support-addresses";
import { whatFits } from "@/features/files/storage";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { copyIn } from "@/features/tickets/ccs";
import { addCustomerReply, answeredTicket, emailOf, fillName, SUBJECT_MAX, ticketFromEmail, type Answering } from "@/features/tickets/tickets";
import { builtInAddress, subdomainOfAddress } from "@/features/customer-email/built-in-address";
import { recordAutomaticEmail, type EmailToSend } from "@/features/customer-email/customer-email";
import { findPublicWorkspace, type PublicWorkspace } from "@/features/workspaces/workspaces";
import type { FileStore } from "@/lib/file-store";
import type { IncomingEmail, Person } from "@/lib/mailer";
import { textOfHtml } from "./html-text";
import { isOwnAddress, isStaffAddress, supportAddressesOf } from "./own-addresses";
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
/** How many of the emails, of the ticket numbers, and of the people that an email names are looked up: far more than a real one needs. */
const NAMED_MAX = 100;

const HOUR_MS = 60 * 60 * 1000;
/** How many emails one sender can send a workspace in any hour before the rest are held: more is a mail loop (EML-04). */
const EMAILS_PER_HOUR = 20;
/** How long an email, or anything from a suspended customer, is held (baseline §1k, §1l). */
export const HELD_FOR_MS = 14 * 24 * HOUR_MS;

/** A ticket's number as our emails' subjects have it: "[#101]". Nine digits fit the database's integers. */
const TICKET_TAG = /\[#(\d{1,9})\]/g;
/** "Re:" at the start of a subject, once or more, in the languages whose email apps write their own. */
const RE = /^(?:(?:re|aw|sv|antw)\s*:\s*)+/i;
/** "Fwd:", likewise: what it quotes is what its sender wants to show. */
const FORWARD = /^(?:fwd?|wg|tr|rv|vb|doorst|enc)\s*:/i;

/** main: the main database, which knows which workspace has a subdomain. */
export type ReceivingDeps = { main: MainDb; workspaces: WorkspaceDirectory };

export type EmailHeldReason = Exclude<(typeof HELD_REASONS)[number], "unconfirmed">;

/**
 * What an email became in one workspace. Held (#150), for this reason: no receipt ever goes. Or, with held null, ticket
 * #number, or, when it joined, a reply on it. again: it was delivered before, and became that then. receipt: to send now
 * (sendReceipt), or null when none goes: past the day's limit (#145), for a reply that joined its ticket, or delivered again.
 * news: to email staff now (sendTicketNews, #154), or null when held or delivered again.
 */
export type Received = { workspace: PublicWorkspace["workspace"]; db: WorkspaceDb } & Outcome;
type Outcome =
  | { held: EmailHeldReason; again: boolean; receipt: null; news: null }
  | { held: null; number: number; joined: boolean; again: boolean; receipt: EmailToSend | null; news: TicketNews | null };

/** An email at one of the workspaces it was sent to. copied: who else it is to, as that workspace sees it (copiedOn). writtenTo: which of its addresses it is to (#203). kept, leftOut: its files (sortIncoming). */
type Arrived = Omit<IncomingEmail, "files"> & { copied: Person[]; writtenTo: string; kept: NewFile[]; leftOut: LeftOut[] };

/** What a transaction on a workspace database gives, as far as receiving needs it. */
type Tx = Pick<WorkspaceDb, "select" | "insert" | "update" | "$count" | "execute">;

/**
 * The workspace with this built-in address, or null: nobody's, or one at another data region's mail domain (#189), such as
 * a UK workspace's subdomain at the EU's.
 */
export async function workspaceWithAddress(deps: ReceivingDeps, address: string, now = new Date()): Promise<PublicWorkspace | null> {
  const subdomain = subdomainOfAddress(address);
  const found = subdomain ? await findPublicWorkspace(deps, subdomain, now) : null;
  return found && subdomainOfAddress(address, found.workspace.region) ? found : null;
}

/** Makes the email a ticket, or a reply on one, or holds it, in each workspace it was sent to, nearly always one. None: it is dropped, or it was a forwarding test that the workspace sent (#203) or Google's code to confirm forwarding (#204), which are never anything else. store: for its files. */
export async function receiveEmail(deps: ReceivingDeps & { regionDbs: RegionDbs; store: FileStore }, email: IncomingEmail, now = new Date()): Promise<Received[]> {
  const from = senderOf(email);
  const received: Received[] = [];
  for (const address of new Set(email.to)) {
    const found = await workspaceWithAddress(deps, address, now);
    // One sent to a workspace's old and new address alike (#152) is one email.
    if (!found || received.some(({ workspace }) => workspace.id === found.workspace.id)) continue;
    const { db } = found;
    if ((await receiveForwardingTest(deps, found, email, now)) || (await receiveGoogleConfirmation(db, email, now))) continue;
    if (!from) continue;
    const support = await supportAddressesOf(db);
    const reason = await reasonOf(deps.main, found, support, email, from, now);
    const copied = await copiedOn(deps.main, found, support, email, now);
    const { files: sentFiles, ...rest } = email;
    // Before its pictures are converted, which can take longer than the 15 seconds after which Amazon delivers it again (#200).
    const before = await receivedBefore(db, storedMessageId(email.messageId));
    if (before) {
      received.push({ workspace: found.workspace, db, ...before });
      continue;
    }
    // Sorted for each workspace, as each keeps files of its own. Pictures are converted before the transaction, which would wait for them.
    const { kept, leftOut } = sortIncoming(sentFiles);
    const arrived = { ...rest, copied, writtenTo: writtenToOf(email, support) ?? builtInAddress(found.workspace), kept: await asJpegs(kept), leftOut };
    const outcome = await storingFiles({ store: deps.store, workspace: found.workspace }, (files) => take(db, files, arrived, from, reason, now));
    if (!outcome.again) await countEmails(db, "received", 1, now);
    received.push({ workspace: found.workspace, db, ...outcome });
  }
  return received;
}

/** The first of the workspace's support addresses that the email's To line names, then its Cc line (#203), or null. */
const writtenToOf = (email: IncomingEmail, support: Set<string>): string | null =>
  [...email.toList, ...email.ccList].map(({ address }) => emailOf(address)).find((address) => support.has(address)) ?? null;

/**
 * Who else the email is to (#193): everyone on its To and Cc lines, in the order written, once each, but the workspace's own
 * addresses. Which of them can be a CC is copyIn's to say, when the email reaches its ticket.
 */
async function copiedOn(main: MainDb, { workspace }: PublicWorkspace, support: Set<string>, email: IncomingEmail, now: Date): Promise<Person[]> {
  const copied = new Map<string, Person>();
  for (const { name, address: written } of [...email.toList, ...email.ccList]) {
    const address = addressOf(written);
    if (!address || copied.has(address) || copied.size === NAMED_MAX) continue;
    if (await isOwnAddress(main, workspace, support, address, now)) continue;
    copied.set(address, { name: givenName({ name }), address: address.toWellFormed() });
  }
  return [...copied.values()];
}

/** Why the email is held, the first reason that applies, but for the last two, which take() finds in its transaction: a suspended customer, and too many from its sender. */
async function reasonOf(
  main: MainDb,
  { workspace, db }: PublicWorkspace,
  support: Set<string>,
  email: IncomingEmail,
  from: Sender,
  now: Date,
): Promise<EmailHeldReason | null> {
  if (email.verdict ?? email.automatic) return email.verdict ?? email.automatic;
  if (await isOwnAddress(main, workspace, support, from.address, now)) return "own_address";
  return (await isStaffAddress(db, from.address)) ? "staff" : null;
}

/** What an email with this Message-ID became when it was first delivered, or null: this is the first time. */
async function receivedBefore(db: Pick<WorkspaceDb, "select">, mailMessageId: string): Promise<Outcome | null> {
  const [before] = await db
    .select({ number: ticket.number })
    .from(message)
    .innerJoin(ticket, eq(message.ticketId, ticket.id))
    .where(eq(message.mailMessageId, mailMessageId));
  if (before) return { held: null, number: before.number, joined: false, again: true, receipt: null, news: null };
  const [held] = await db.select({ reason: heldMessage.reason }).from(heldMessage).where(eq(heldMessage.mailMessageId, mailMessageId));
  return held ? { held: held.reason as EmailHeldReason, again: true, receipt: null, news: null } : null;
}

/** What the email becomes, its files and its receipt, saved together. Mail services deliver an email again when unsure it arrived: it counts once. */
async function take(db: WorkspaceDb, files: FileDeps, arrived: Arrived, from: Sender, reason: EmailHeldReason | null, now: Date): Promise<Outcome> {
  const mailMessageId = storedMessageId(arrived.messageId);
  return db.transaction(async (tx) => {
    // Two deliveries at once take turns until the first one is saved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${mailMessageId}, 0))`);
    const before = await receivedBefore(tx, mailMessageId);
    if (before) return before;

    const { kept, leftOut } = await whatFits(tx, arrived.kept, now);
    const email = { ...arrived, kept, leftOut: [...arrived.leftOut, ...leftOut] };

    // One sender's emails at once are counted one after another.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`sender:${from.address}`}, 0))`);
    const suspended = reason ? null : await suspendedSender(tx, from.address);
    const tooMany = async () => (await emailsInLastHour(tx, from.address, now)) >= EMAILS_PER_HOUR;
    const held = reason ?? (suspended ? "suspended_customer" : (await tooMany()) ? "too_many" : null);
    if (held) {
      const heldId = await hold(tx, email, from, held, suspended, now);
      await storeHeldFiles(tx, files, heldId, email.kept);
      return { held, again: false, receipt: null, news: null };
    }
    const placed = await place(tx, email, from, now);
    await storeFiles(tx, files, { ticketId: placed.id, messageId: placed.messageId }, email.kept);
    const receipt = placed.joined ? null : await recordAutomaticEmail(tx, { ticketId: placed.id, to: from.address }, now);
    return { held: null, number: placed.number, joined: placed.joined, again: false, receipt, news: placed.news };
  });
}

/** How many emails this address sent the workspace in the last hour, held or not. One let through from the Held list counts when it came. */
async function emailsInLastHour(tx: Tx, address: string, now: Date): Promise<number> {
  const hourAgo = new Date(now.getTime() - HOUR_MS);
  const wasHeld = tx.select({ id: heldMessage.id }).from(heldMessage).where(eq(heldMessage.mailMessageId, message.mailMessageId));
  const [taken] = await tx
    .select({ emails: count() })
    .from(message)
    .innerJoin(customer, eq(message.customerId, customer.id))
    .where(and(eq(sql`lower(${customer.email})`, address), isNotNull(message.mailMessageId), gt(message.createdAt, hourAgo), notExists(wasHeld)));
  const held = await tx.$count(
    heldMessage,
    and(eq(heldMessage.senderEmail, address), isNotNull(heldMessage.mailMessageId), gt(heldMessage.receivedAt, hourAgo)),
  );
  return taken.emails + held;
}

/** Keeps the email for the Held list, which shows it whole, as a new ticket would, and returns its ID there. */
async function hold(tx: Tx, email: Arrived, from: Sender, reason: EmailHeldReason, suspendedCustomerId: string | null, now: Date): Promise<string> {
  const { subject, body } = asTicket(email, from, false);
  const mailMessageId = storedMessageId(email.messageId);
  // JSON in Postgres takes neither the null character nor half an emoji.
  const kept = (value: string) => clean(value).toWellFormed();
  const text = kept(email.text);
  const [held] = await tx.insert(heldMessage).values({
    reason,
    senderName: shortened(oneLine(email.from.name ?? ""), SENDER_NAME_MAX),
    senderEmail: from.address,
    subject,
    body,
    email: {
      messageId: kept(mailMessageId),
      from: { name: email.from.name && kept(email.from.name), address: from.address },
      subject: kept(email.subject),
      text,
      // Only read when there is no plain text.
      html: text.trim() ? "" : kept(email.html),
      answers: email.answers.slice(0, NAMED_MAX).map(kept),
      copied: email.copied,
      leftOut: email.leftOut,
      writtenTo: email.writtenTo,
    },
    mailMessageId,
    suspendedCustomerId,
    receivedAt: now,
    expiresAt: new Date(now.getTime() + HELD_FOR_MS),
  }).returning({ id: heldMessage.id });
  return held.id;
}

/** messageId: the message it became there. */
type Placed = { id: string; number: number; messageId: string; joined: boolean; news: TicketNews };

/** The email's own ticket: the one it answers, which it joins, or a new one, with the people it copies in as CCs (#193). madeBy: who let it through from the Held list. */
async function place(tx: Tx, email: HeldEmail, from: Sender, now: Date, madeBy: string | null = null): Promise<Placed> {
  const placed = await placeMessage(tx, email, from, now, madeBy);
  await fillName(tx, from.address, givenName(email.from));
  await rememberAddress(tx, from.address);
  await copyIn(tx, placed.id, from.address, email.copied ?? []);
  await recordLeftOut(tx, placed.messageId, email.leftOut);
  return placed;
}

async function placeMessage(tx: Tx, email: HeldEmail, from: Sender, now: Date, madeBy: string | null): Promise<Placed> {
  const came = { mailMessageId: storedMessageId(email.messageId), writtenTo: email.writtenTo ?? null };
  const answered = await answeredTicket(tx, from.address, namedIn(email), now);
  const messageId = answered?.joins
    ? await addCustomerReply(tx, answered.id, { address: from.address, body: cut(newTextOf(email)), ...came })
    : null;
  if (answered && messageId) {
    const { id, number } = answered;
    return { id, number, messageId, joined: true, news: { kind: "customer_reply", ticketId: id, messageId, by: madeBy } };
  }
  const made = await ticketFromEmail(tx, { ...asTicket(email, from, answered !== null), ...came }, answered?.number, madeBy);
  return { ...made, joined: false, news: { kind: "new_ticket", ticketId: made.id, by: madeBy } };
}

/** "Make a ticket" on a held email (#150): what it would have become had it never been held. Call it in a transaction. */
export function placeHeldEmail(tx: Tx, email: HeldEmail, now: Date, madeBy: string | null): Promise<Placed> {
  const from = senderOf(email);
  if (!from) throw new Error("A held email has no sender's address.");
  return place(tx, email, from, now, madeBy);
}

/** The tickets the email may answer: by its reply headers, then by "[#101]" in its subject, the last one written first. */
function namedIn({ answers, subject }: HeldEmail): Answering {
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
  for (const address of new Set(to)) {
    const found = await workspaceWithAddress(deps, address);
    if (!found) continue;
    const { db } = found;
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

/** The name an email gives someone, as a customer's is stored, or null when it gives none. */
const givenName = ({ name }: Pick<Person, "name">) => shortened(oneLine(name ?? ""), SENDER_NAME_MAX).toWellFormed() || null;

/** An address in lower case, or null for what isn't one. */
function addressOf(written: string): string | null {
  const address = emailOf(clean(written));
  return address.length <= ADDRESS_MAX && /^[^\s@]+@[^\s@]+$/.test(address) ? address : null;
}

/** Null without an address, as there is no one to make a customer of. */
function senderOf({ from }: HeldEmail): Sender | null {
  const address = addressOf(from.address);
  if (!address) return null;
  return { address, wholeName: oneLine(from.name ?? "") || address.split("@")[0] };
}

/**
 * The email as its new ticket has it, its gaps filled. A subject or sender's name that is too long is cut, and the whole
 * of it starts the message (owner, 25 Dec 2026). isReply: it answers a ticket it can't join (#149), so the subject loses
 * its "Re:" and that ticket's number, and the message the emails it quotes.
 */
function asTicket(email: HeldEmail, { address, wholeName }: Sender, isReply: boolean) {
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

const plainText = ({ text }: HeldEmail) => clean(text).replace(/\r\n?/g, "\n").trim();
const textOf = (email: HeldEmail) => plainText(email) || clean(textOfHtml(email.html)) || NO_MESSAGE;
/** A reply's text without the earlier messages it quotes (EML-02). A forward is kept whole (owner, 25 Dec 2026). */
function newTextOf(email: HeldEmail): string {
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
