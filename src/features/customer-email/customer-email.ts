// Customer email (#142, #304, EML-03, baseline §1k; "Customer email" in CONTEXT.md): the one place that emails a workspace's
// customers, and an email's whole life: whether it may go, who it is from, its words, its tries, and what became of it. The
// kinds: a public reply's, a ticket's receipt, a web form request's confirm email, "Ask for details", and those about a customer's login.
//
// It takes two steps, so that a mail problem never loses what an email is about. Record it (recordReply and the others) in the
// transaction that saves that, after every other lock, as the count of the day's emails is locked last. Then send it (send) once that
// is saved: after the response, with sendAfterResponse (send-afterwards.ts), or while the caller waits.
//
// It refuses by itself to email a suspended customer (#185) or the sample customer. ChatNow's own emails, those to staff
// included, don't go through here but through ChatNow email (src/features/chatnow-email). Nothing else hands an email to the mail service: the
// lint refuses it (#465).
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, notExists, sql } from "drizzle-orm";
import { customer, heldMessage, LOGIN_EMAIL_KINDS, message, outgoingEmail, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { countEmails } from "@/features/email-counts/email-counts";
import { parseSender } from "@/lib/email-address";
import { handOver, UnverifiedSender } from "@/lib/hand-over";
import type { Mail } from "@/lib/mailer";
import { writeConfirm, writeDetails, writeLoginConfirm, writeLoginExists, writeLoginLocked, writeLoginReset, writeReceipt } from "./automatic-emails";
import { ccAddresses } from "./ccs";
import { lockAndCheckAutomaticRoom, lockAndCheckLoginRoom, lockAndCheckRoom } from "./limits";
import { writeReply } from "./reply-email";
import type { Sender, Written } from "./sender";
import { notPastLimit, stillToSend, unsent, wentOrGoing, type Kind, type ToSend } from "./states";

export { detailsAskedAt, replyDeliveries, type Delivery } from "./deliveries";
export { emailsToday } from "./limits";
export { lastSentReply, recordOutcome, type Outcome, type WhenFirstBounced } from "./outcome";
export type { MailService, Sender } from "./sender";

/**
 * Why an email doesn't go. limit: too few of the day's emails are left (#143, #145, #481). suspended, sample: who it is to. nothing: only
 * from recordAgain, when there is nothing to send again: it was sent, is being sent, was never recorded, its ticket is deleted, or another press won.
 */
export type Refusal = "limit" | "suspended" | "sample" | "nothing";

/**
 * An email that was recorded, for send, or why it won't go; never null, so a caller can pass it straight on. Send reply,
 * each Send again and the daily job's are attempts of their own.
 */
export type CustomerEmail<K extends Kind = Kind> = ({ kind: K; refused?: undefined } & ToSend) | { kind: K; refused: Refusal };

type Tx = Pick<WorkspaceDb, "insert" | "select" | "$count">;

/** What our own Message-IDs end in. Only a name for the email: a mail service may give it another when it sends it. */
const MESSAGE_ID_DOMAIN = "mail.chatnow.help";
const newMailMessageId = () => `<${randomUUID()}@${MESSAGE_ID_DOMAIN}>`;

/** Why this address is emailed nothing, or null when it can be. */
async function refusalOf(db: Pick<WorkspaceDb, "select">, address: string): Promise<"sample" | "suspended" | null> {
  if (isSampleCustomer(address)) return "sample";
  const [found] = await db.select({ suspendedAt: customer.suspendedAt }).from(customer).where(eq(sql`lower(${customer.email})`, address.toLowerCase()));
  return found?.suspendedAt ? "suspended" : null;
}

/** Writes the email's row, to be sent now unless its state says otherwise. */
async function insert(tx: Tx, values: Omit<typeof outgoingEmail.$inferInsert, "mailMessageId" | "attemptedAt" | "updatedAt">, now: Date): Promise<ToSend> {
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...values, mailMessageId: newMailMessageId(), attemptedAt: now, updatedAt: now })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email;
}

/**
 * Records the email of a public reply, one to the ticket's customer and its CCs (#192). One that is past the limit, or to a
 * suspended customer (#185), keeps a row, so that the reply says so, with "Send again". To the sample customer there is none: the
 * reply says "Not emailed" for good.
 */
export async function recordReply(tx: Tx, messageId: string, now: Date): Promise<CustomerEmail<"reply">> {
  const kind = "reply";
  const [{ ticketId, to }] = await tx
    .select({ ticketId: ticket.id, to: customer.email })
    .from(message)
    .innerJoin(ticket, eq(message.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(eq(message.id, messageId));
  const refused = await refusalOf(tx, to);
  if (refused === "sample") return { kind, refused };
  if (refused) {
    await insert(tx, { kind, ticketId, messageId, to, state: refused }, now);
    return { kind, refused };
  }
  const cc = await ccAddresses(tx, ticketId);
  const room = await lockAndCheckRoom(tx, 1 + cc.length, now);
  const email = await insert(tx, { kind, ticketId, messageId, to, cc, ...room }, now);
  return room.state === "limit" ? { kind, refused: "limit" } : { kind, ...email };
}

/**
 * Records an email that goes by itself (#144). One that is past a limit (#145) keeps a row and never goes. One that fails counts
 * towards the limits too, since the daily job will send it.
 */
async function recordAutomatic<K extends "receipt" | "confirm">(tx: Tx, kind: K, about: { ticketId: string } | { heldMessageId: string }, to: string, now: Date): Promise<CustomerEmail<K>> {
  const refused = await refusalOf(tx, to);
  if (refused) return { kind, refused };
  const state = (await lockAndCheckAutomaticRoom(tx, { kind, to }, notPastLimit(), now)) ? "sending" : "limit";
  const email = await insert(tx, { ...about, kind, to, state }, now);
  return state === "limit" ? { kind, refused: state } : { kind, ...email };
}

/** Records the receipt of a ticket that a customer sent themselves (#144). to: the address they wrote from (in lower case), which can differ in case from their saved one. */
export const recordReceipt = (tx: Tx, ticketId: string, to: string, now: Date): Promise<CustomerEmail<"receipt">> => recordAutomatic(tx, "receipt", { ticketId }, to, now);

/** Records the email that confirms a held web form request (#144), to its sender. */
export async function recordConfirm(tx: Tx, heldMessageId: string, now: Date): Promise<CustomerEmail<"confirm">> {
  const [{ to }] = await tx.select({ to: heldMessage.senderEmail }).from(heldMessage).where(eq(heldMessage.id, heldMessageId));
  return recordAutomatic(tx, "confirm", { heldMessageId }, to, now);
}

/** Records an "Ask for details" email (#202). tokenHash: of its link's token. One that is refused keeps no row. */
export async function recordDetails(tx: Tx, { customerId, tokenHash }: { customerId: string; tokenHash: string }, now: Date): Promise<CustomerEmail<"details">> {
  const kind = "details";
  const [{ email }] = await tx.select({ email: customer.email }).from(customer).where(eq(customer.id, customerId));
  const to = email.toLowerCase();
  const refused = (await refusalOf(tx, to)) ?? ((await lockAndCheckRoom(tx, 1, now)).state === "limit" ? "limit" : null);
  if (refused) return { kind, refused };
  return { kind, ...(await insert(tx, { kind, customerId, to, detailsTokenHash: tokenHash }, now)) };
}

/**
 * Records an email about a customer's login (#481). to: in lower case. One that is refused keeps no row. The daily job never sends it
 * again: nobody has its link by then, or the lock or the sign-up it tells of is over.
 */
async function recordLoginEmail<K extends (typeof LOGIN_EMAIL_KINDS)[number]>(tx: Tx, kind: K, to: string, now: Date): Promise<CustomerEmail<K>> {
  const refused = (await refusalOf(tx, to)) ?? ((await lockAndCheckLoginRoom(tx, now)) ? null : "limit");
  return refused ? { kind, refused } : { kind, ...(await insert(tx, { kind, to }, now)) };
}

/** Records the email that confirms the address of a customer's sign-up (#479), as recordLoginEmail does. */
export const recordLoginConfirm = (tx: Tx, to: string, now: Date): Promise<CustomerEmail<"login_confirm">> => recordLoginEmail(tx, "login_confirm", to, now);

/** Records the email that tells an address of a sign-up that it already has a login (#489), as recordLoginEmail does. */
export const recordLoginExists = (tx: Tx, to: string, now: Date): Promise<CustomerEmail<"login_exists">> => recordLoginEmail(tx, "login_exists", to, now);

/** Records the email with which a customer chooses a new password (#483), as recordLoginEmail does. */
export const recordLoginReset = (tx: Tx, to: string, now: Date): Promise<CustomerEmail<"login_reset">> => recordLoginEmail(tx, "login_reset", to, now);

/** Records the email that tells a customer their login was locked (#485), as recordLoginEmail does. */
export const recordLoginLocked = (tx: Tx, to: string, now: Date): Promise<CustomerEmail<"login_locked">> => recordLoginEmail(tx, "login_locked", to, now);

/**
 * Takes an unsent email back to be sent once more: a reply's ("Send again"), by its message, or a held request's confirm email (the
 * daily job), by that. Two at once give one email. In a transaction of its own, or as part of the caller's.
 */
export function recordAgain(db: Pick<WorkspaceDb, "transaction">, about: { reply: string }, now?: Date): Promise<CustomerEmail<"reply">>;
export function recordAgain(db: Pick<WorkspaceDb, "transaction">, about: { confirm: string }, now?: Date): Promise<CustomerEmail<"confirm">>;
export async function recordAgain(db: Pick<WorkspaceDb, "transaction">, about: { reply: string } | { confirm: string }, now = new Date()): Promise<CustomerEmail> {
  return db.transaction(async (tx): Promise<CustomerEmail> => ("reply" in about ? replyAgain(tx, about.reply, now) : confirmAgain(tx, about.confirm, now)));
}

type AgainTx = Pick<WorkspaceDb, "select" | "update" | "$count">;

/** It goes to the address the ticket's customer has now (owner, 24 Dec 2026), and the CCs it has now (#192). Past today's limit, its line then says that. */
async function replyAgain(tx: AgainTx, messageId: string, now: Date): Promise<CustomerEmail<"reply">> {
  const kind = "reply";
  if (!isId(messageId)) return { kind, refused: "nothing" };
  const [reply] = await tx
    .select({ emailId: outgoingEmail.id, ticketId: ticket.id, to: customer.email })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(outgoingEmail.messageId, messageId), isNull(ticket.deletedAt)));
  if (!reply) return { kind, refused: "nothing" };
  const refused = await refusalOf(tx, reply.to);
  if (refused) return { kind, refused };
  const cc = await ccAddresses(tx, reply.ticketId);
  const room = await lockAndCheckRoom(tx, 1 + cc.length, now);
  const email = await takeBack(tx, reply.emailId, { ...room, to: reply.to, cc }, now);
  if (!email) return { kind, refused: "nothing" };
  return room.state === "limit" ? { kind, refused: "limit" } : { kind, ...email };
}

/** Past a limit now (#145), it stays unsent, for the next day's job. */
async function confirmAgain(tx: AgainTx, heldMessageId: string, now: Date): Promise<CustomerEmail<"confirm">> {
  const kind = "confirm";
  const [late] = await tx
    .select({ id: outgoingEmail.id, to: outgoingEmail.to })
    .from(outgoingEmail)
    .where(and(eq(outgoingEmail.heldMessageId, heldMessageId), unsent(now), notPastLimit()));
  if (!late) return { kind, refused: "nothing" };
  const refused = await refusalOf(tx, late.to);
  if (refused) return { kind, refused };
  if (!(await lockAndCheckAutomaticRoom(tx, { kind, to: late.to }, wentOrGoing(now), now))) return { kind, refused: "limit" };
  const email = await takeBack(tx, late.id, { state: "sending" }, now);
  return email ? { kind, ...email } : { kind, refused: "nothing" };
}

/** Starts one more attempt at an email that is still unsent; undefined when another got there first. */
async function takeBack(tx: AgainTx, id: string, set: Partial<typeof outgoingEmail.$inferInsert>, now: Date): Promise<ToSend | undefined> {
  const [email] = await tx
    .update(outgoingEmail)
    .set({ ...set, attempt: sql`${outgoingEmail.attempt} + 1`, attemptedAt: now, updatedAt: now })
    .where(and(eq(outgoingEmail.id, id), unsent(now)))
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email;
}

/**
 * For the daily job: the held requests, still waiting and in time, whose confirm email couldn't be sent, the longest untried
 * first; each for recordAgain. Not those past a limit (#145), whose email never goes, nor a suspended customer's, until that is lifted (#186).
 */
export async function lateConfirmEmails(db: WorkspaceDb, now: Date): Promise<{ confirm: string }[]> {
  const suspended = db
    .select({ id: customer.id })
    .from(customer)
    .where(and(eq(sql`lower(${customer.email})`, outgoingEmail.to), isNotNull(customer.suspendedAt)));
  return db
    .select({ confirm: heldMessage.id })
    .from(outgoingEmail)
    .innerJoin(heldMessage, eq(outgoingEmail.heldMessageId, heldMessage.id))
    .where(
      and(
        eq(heldMessage.reason, "unconfirmed"),
        isNull(heldMessage.ticketId),
        gt(heldMessage.expiresAt, now),
        unsent(now),
        notPastLimit(),
        notExists(suspended),
      ),
    )
    .orderBy(asc(outgoingEmail.updatedAt));
}

/**
 * Sends a recorded email, with at most three tries within a few seconds, and records whether the mail service took it, which it
 * also returns. Nothing goes for one that was refused, was sent already, or has a later attempt. Never throws for a mail problem.
 * now: from when the links to a reply's files work. link: the email's own, only known now, as its secret is never stored.
 * passwordLink: the second one of the email that says there is a login already. asksName: whether "Ask for details" asks for their name too.
 */
export function send(by: Sender, email: CustomerEmail<"reply" | "receipt">, told?: { now?: Date }): Promise<boolean>;
export function send(by: Sender, email: CustomerEmail<"confirm" | "login_confirm" | "login_reset" | "login_locked">, told: { link: string }): Promise<boolean>;
export function send(by: Sender, email: CustomerEmail<"login_exists">, told: { link: string; passwordLink: string }): Promise<boolean>;
export function send(by: Sender, email: CustomerEmail<"details">, told: { link: string; asksName: boolean }): Promise<boolean>;
export async function send(by: Sender, email: CustomerEmail, told: Told = {}): Promise<boolean> {
  if (email.refused) return false;
  const write = await writing(by, email, told);
  if (!write) return false;
  let taken: { id: string | null } | null = null;
  let sentFrom: string | null = null;
  let people = 0;
  /** What the owner is told once the customer's email has gone, or couldn't: that their domain broke (#207). */
  const forOwner: (() => Promise<void>)[] = [];
  try {
    const { mail, id } = await handOverFromEither(by, write, `${email.kind}/${email.id}/${email.attempt}`, forOwner);
    taken = { id };
    people = 1 + (mail.cc?.length ?? 0);
    sentFrom = mail.from ? parseSender(mail.from).address : null;
  } catch (error) {
    console.error(`Email to a customer not sent (${email.kind}):`, email.id, String(error));
  }
  await by.db
    .update(outgoingEmail)
    .set({ state: taken ? "sent" : "failed", serviceId: taken?.id ?? null, sentFrom, updatedAt: sql`clock_timestamp()` })
    .where(stillToSend(email));
  if (taken) await countEmails(by.db, email.kind, people);
  for (const tell of forOwner) await tell();
  return taken !== null;
}

/**
 * Hands the email over. When it is refused because the workspace's own domain isn't verified any more (#207), it is written again, now from the
 * built-in address, and goes in the same try, also past that address's limit for the day. What tells
 * the owner is added to forOwner. The email that went, and the mail service's ID for it.
 */
async function handOverFromEither(by: Sender, write: () => Promise<Mail>, key: string, forOwner: (() => Promise<void>)[]): Promise<{ mail: Mail; id: string | null }> {
  const mail = await write();
  try {
    return { mail, ...(await handOver(by, { ...mail, idempotencyKey: key })) };
  } catch (error) {
    if (!(error instanceof UnverifiedSender) || !mail.from) throw error;
    const tell = await by.domainRefused(by, parseSender(mail.from).address.split("@")[1]);
    if (tell) forOwner.push(tell);
    const again = await write();
    return { mail: again, ...(await handOver(by, { ...again, idempotencyKey: `${key}/built-in` })) };
  }
}

/** What any kind is told as it is sent: send's own types say which must be. */
type Told = { now?: Date; link?: string; passwordLink?: string; asksName?: boolean };

function writing(by: Sender, email: { kind: Kind } & ToSend, { now = new Date(), link = "", passwordLink = "", asksName = false }: Told): Written {
  switch (email.kind) {
    case "reply":
      return writeReply(by, email, now);
    case "receipt":
      return writeReceipt(by, email);
    case "confirm":
      return writeConfirm(by, email, { link });
    case "details":
      return writeDetails(by, email, { link, asksName });
    case "login_confirm":
      return writeLoginConfirm(by, email, { link });
    case "login_exists":
      return writeLoginExists(by, email, { link, passwordLink });
    case "login_reset":
      return writeLoginReset(by, email, { link });
    case "login_locked":
      return writeLoginLocked(by, email, { link });
  }
}
