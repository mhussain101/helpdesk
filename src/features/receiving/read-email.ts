// Reading an email (#148, #149, EML-01, EML-02): what its sender, subject and text say, as we store them, and the message that
// becomes a ticket (src/features/tickets/place.ts). Nothing here asks a database. An email reads the same on the day it
// comes and on the day it leaves the Held list.
import { createHash } from "node:crypto";
import type { HeldEmail } from "@/db/workspace-schema";
import { emailOf, NAME_MAX } from "@/features/customers/customers";
import type { EmailMessage, TicketText } from "@/features/tickets/place";
import type { Answering } from "@/features/tickets/email-answers";
import { SUBJECT_MAX } from "@/features/tickets/new-ticket";
import type { Person } from "@/lib/mailer";
import { textOfHtml } from "./html-text";
import { withoutQuotes } from "./quotes";

const NO_SUBJECT = "(No subject)";
const NO_MESSAGE = "(No message)";
const TEXT_MAX = 100_000;
const TEXT_CUT = "This email was cut at 100,000 characters.";
/** The round number, as the forms' error says (NAME_MAX is one more, for the web form's two names joined). */
export const SENDER_NAME_MAX = NAME_MAX - 1;

/** The longest an email address can be (RFC 5321). */
const ADDRESS_MAX = 254;
/** The longest a header's line can be (RFC 5322). */
const MESSAGE_ID_MAX = 998;
/** How many of the emails, of the ticket numbers, and of the people that an email names are looked up: far more than a real one needs. */
export const NAMED_MAX = 100;

/** A ticket's number as our emails' subjects have it: "[#101]". Nine digits fit the database's integers. */
const TICKET_TAG = /\[#(\d{1,9})\]/g;
/** "Re:" at the start of a subject, once or more, in the languages whose email apps write their own. */
const RE = /^(?:(?:re|aw|sv|antw)\s*:\s*)+/i;
/** "Fwd:", likewise: what it quotes is what its sender wants to show. */
const FORWARD = /^(?:fwd?|wg|tr|rv|vb|doorst|enc)\s*:/i;

/** The email as placing takes it. Only for one that senderOf finds a sender in. */
export function emailMessage(email: HeldEmail): EmailMessage {
  const sender = senderOf(email);
  if (!sender) throw new Error("The email has no sender's address.");
  const tickets = namedIn(email);
  const namesAny = tickets.mailMessageIds.length > 0 || tickets.numbers.length > 0;
  const newText = namesAny ? newTextOf(email) : null;
  return {
    by: "email",
    from: { address: sender.address, name: givenName(email.from) },
    mailMessageId: storedMessageId(email.messageId),
    writtenTo: email.writtenTo ?? null,
    copied: email.copied ?? [],
    asTicket: asTicket(email, sender),
    answers: newText === null ? null : { tickets, reply: cut(newText), asTicket: asTicket(email, sender, newText) },
  };
}

/** The tickets the email may answer: by its reply headers, then by "[#101]" in its subject, the last one written first. */
function namedIn({ answers, subject }: HeldEmail): Answering {
  return {
    mailMessageIds: [...new Set(answers.map(storedMessageId))].slice(0, NAMED_MAX),
    numbers: [...new Set([...subject.matchAll(TICKET_TAG)].map(([, number]) => Number(number)).reverse())].slice(0, NAMED_MAX),
  };
}

export type Sender = { address: string; wholeName: string };

/** The name an email gives someone, as a customer's is stored, or null when it gives none. */
export const givenName = ({ name }: Pick<Person, "name">) => shortened(oneLine(name ?? ""), SENDER_NAME_MAX).toWellFormed() || null;

/** An address in lower case, or null for what isn't one. */
export function addressOf(written: string): string | null {
  const address = emailOf(clean(written));
  return address.length <= ADDRESS_MAX && /^[^\s@]+@[^\s@]+$/.test(address) ? address : null;
}

/** Null without an address, as there is no one to make a customer of. */
export function senderOf({ from }: HeldEmail): Sender | null {
  const address = addressOf(from.address);
  if (!address) return null;
  return { address, wholeName: oneLine(from.name ?? "") || address.split("@")[0] };
}

/**
 * The email as its new ticket has it, its gaps filled. A subject or sender's name that is too long is cut, and the whole
 * of it starts the message (owner, 25 Dec 2026). newText: of one that answers a ticket it can't
 * join (#149), so the subject loses its "Re:" and that ticket's number too.
 */
export function asTicket(email: HeldEmail, { wholeName }: Sender, newText: string | null = null): TicketText {
  const subject = oneLine(email.subject);
  const wholeSubject = (newText !== null ? oneLine(subject.replace(TICKET_TAG, " ")).replace(RE, "") : subject) || NO_SUBJECT;
  const whole = [
    ...(wholeSubject.length > SUBJECT_MAX ? [wholeSubject] : []),
    ...(wholeName.length > SENDER_NAME_MAX ? [wholeName] : []),
  ];
  const text = newText ?? textOf(email);
  return {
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
export const storedMessageId = (messageId: string) =>
  messageId.length > MESSAGE_ID_MAX ? `sha256:${createHash("sha256").update(messageId).digest("hex")}` : clean(messageId);

/** Without the one character Postgres can't store. */
export const clean = (text: string) => text.replaceAll("\u0000", "");
export const oneLine = (text: string) => clean(text).replace(/\s+/g, " ").trim();

/** The first `max` characters, less one that would be half an emoji. */
const firstOf = (text: string, max: number) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
export const shortened = (text: string, max: number) => (text.length > max ? `${firstOf(text, max - 1)}…` : text);
