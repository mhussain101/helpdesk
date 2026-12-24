// Workspace mail (#142, EML-03, baseline §1k): the one place that emails a workspace's customers and records what became
// of each email. A public reply's email is recorded with the reply (recordReplyEmail, in the same transaction), then
// sent after it is saved (sendReply), so a mail problem never loses a reply. Every email comes from the workspace's
// built-in address, and at most 100 replies are emailed a day (#143), which protects the shared domain from someone who
// signs up to send spam. ChatNow's own emails (verification, reminders) don't go through here: they use the mailer directly.
import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";
import { customer, message, outgoingEmail, ticket, workspaceIdentity, type EMAIL_STATES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import type { Mail, Mailer } from "@/lib/mailer";
import { DAILY_EMAIL_LIMIT } from "./daily-limit";

/** Where built-in addresses are: Acme's is acme@mail.chatnow.help. */
const MAIL_DOMAIN = "mail.chatnow.help";
const CHATNOW_URL = "https://chatnow.help";
const EMAIL_FONT = `-apple-system, "Segoe UI", Roboto, sans-serif`;

/** The waits between the three tries at handing an email to the mail service. */
const WAITS_MS = [500, 1500];
/** Past this, a "sending" email counts as failed: whatever was sending it has stopped. */
const SENDING_FOR_MS = 60_000;

/** The states "Send again" can start from; a "sending" one left too long shows as failed. */
const UNSENT: Delivery["state"][] = ["failed", "limit"];

/** An email to send now. attempt: which press of Send reply or Send again it is for; only the latest one sends. */
export type EmailToSend = { id: string; attempt: number };

/** What a public reply's delivery line says, and the address the email was for. */
export type Delivery = { state: (typeof EMAIL_STATES)[number]; to: string };

const sendingSince = (now: Date) => new Date(now.getTime() - SENDING_FOR_MS);

/** The longest a day gets, when the clocks go back, and an hour to spare. */
const LONGEST_DAY_MS = 26 * 60 * 60 * 1000;

/** The date where the workspace is; UTC's when it has no timezone, as on its screens. */
const dateIn = (timezone: string | null, at: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone || "UTC", dateStyle: "short" }).format(at);

/**
 * How many of today's 100 emails are used up: the replies emailed since midnight in the workspace's timezone, and those
 * being sent now. One that couldn't be sent doesn't count, and one sent again counts once, on the day it went.
 */
export async function emailsUsedToday(db: Pick<WorkspaceDb, "select">, timezone: string | null, now = new Date()): Promise<number> {
  const recent = await db
    .select({ at: outgoingEmail.attemptedAt })
    .from(outgoingEmail)
    .where(
      and(
        gt(outgoingEmail.attemptedAt, new Date(now.getTime() - LONGEST_DAY_MS)),
        or(eq(outgoingEmail.state, "sent"), and(eq(outgoingEmail.state, "sending"), gt(outgoingEmail.updatedAt, sendingSince(now)))),
      ),
    );
  // Compared as dates here, not in Postgres, which may not know every timezone name a browser gave at sign-up.
  const today = dateIn(timezone, now);
  return recent.filter(({ at }) => dateIn(timezone, at) === today).length;
}

/**
 * Whether one more reply can be emailed today. Locks the workspace's one identity row, used here only as a lock, until
 * the transaction ends: replies sent at the same moment are counted one after another and can't pass the limit together.
 */
async function lockAndCheckRoom(tx: Pick<WorkspaceDb, "select">, timezone: string | null, now: Date): Promise<boolean> {
  await tx.select().from(workspaceIdentity).for("update");
  return (await emailsUsedToday(tx, timezone, now)) < DAILY_EMAIL_LIMIT;
}

/**
 * Records a public reply's email, to be sent once the reply is saved. Null when it isn't to be sent: past today's
 * limit, which its line says, with "Send again"; or to the sample customer, who is never emailed: with no record, the
 * reply says "Not emailed" for good.
 */
export async function recordReplyEmail(
  tx: Pick<WorkspaceDb, "insert" | "select">,
  reply: { ticketId: string; messageId: string; to: string },
  timezone: string | null,
  now: Date,
): Promise<EmailToSend | null> {
  if (isSampleCustomer(reply.to)) return null;
  const state = (await lockAndCheckRoom(tx, timezone, now)) ? "sending" : "limit";
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...reply, state, mailMessageId: `<${randomUUID()}@${MAIL_DOMAIN}>`, attemptedAt: now, updatedAt: now })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return state === "sending" ? email : null;
}

/**
 * "Send again" on the public reply with this message ID: takes its unsent email back to "sending", for sendReply. It
 * goes to the address the ticket's customer has now (owner, 24 Dec 2026). Null when there is nothing to send: it was
 * sent, is being sent, was never to be emailed, its ticket is deleted, or today's limit is used up, which its line then
 * says. Two presses at once give one email.
 */
export async function claimReplyAgain(
  db: WorkspaceDb,
  messageId: string,
  timezone: string | null,
  now = new Date(),
): Promise<EmailToSend | null> {
  if (!isId(messageId)) return null;
  return db.transaction(async (tx) => {
    const [reply] = await tx
      .select({ emailId: outgoingEmail.id, to: customer.email })
      .from(outgoingEmail)
      .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
      .innerJoin(customer, eq(ticket.customerId, customer.id))
      .where(and(eq(outgoingEmail.messageId, messageId), isNull(ticket.deletedAt)));
    if (!reply || isSampleCustomer(reply.to)) return null;
    const state = (await lockAndCheckRoom(tx, timezone, now)) ? "sending" : "limit";
    const [email] = await tx
      .update(outgoingEmail)
      .set({ state, to: reply.to, attempt: sql`${outgoingEmail.attempt} + 1`, attemptedAt: now, updatedAt: now })
      .where(
        and(
          eq(outgoingEmail.id, reply.emailId),
          or(
            inArray(outgoingEmail.state, UNSENT),
            and(eq(outgoingEmail.state, "sending"), lt(outgoingEmail.updatedAt, sendingSince(now))),
          ),
        ),
      )
      .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
    return email && state === "sending" ? email : null;
  });
}

/** What became of the email of each public reply on a ticket, by message ID. A reply that isn't here was not emailed. */
export async function replyDeliveries(
  db: WorkspaceDb,
  of: { ticketId: string; customerEmail: string },
  now = new Date(),
): Promise<Map<string, Delivery>> {
  const emails = await db.select().from(outgoingEmail).where(eq(outgoingEmail.ticketId, of.ticketId));
  const found = new Map<string, Delivery>();
  for (const email of emails) {
    const lost = email.state === "sending" && email.updatedAt < sendingSince(now);
    const state = lost ? "failed" : email.state;
    // Moved to the sample customer since: it can't be sent again.
    if (UNSENT.includes(state) && isSampleCustomer(of.customerEmail)) continue;
    found.set(email.messageId, { state, to: email.to });
  }
  return found;
}

export type ReplyMailDeps = {
  /** The accounts database, for the first name of whoever wrote the reply. */
  accounts: Db;
  /** The workspace's own database, and its name and subdomain. */
  db: WorkspaceDb;
  workspace: { name: string; slug: string };
  mailer: Mailer;
  /** Waits between tries; tests don't. */
  pause?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Sends a public reply's email and records whether the mail service took it, after at most three tries within a few
 * seconds. Never throws for a mail problem: the reply then says "Not sent", with "Send again".
 */
export async function sendReply(deps: ReplyMailDeps, { id, attempt }: EmailToSend): Promise<void> {
  // Still this press's to send: not sent already, nor taken over by a later "Send again".
  const mine = and(eq(outgoingEmail.id, id), eq(outgoingEmail.attempt, attempt), eq(outgoingEmail.state, "sending"));
  const [reply] = await deps.db
    .select({
      to: outgoingEmail.to,
      mailMessageId: outgoingEmail.mailMessageId,
      body: message.body,
      addedBy: message.addedBy,
      number: ticket.number,
      subject: ticket.subject,
    })
    .from(outgoingEmail)
    .innerJoin(message, eq(outgoingEmail.messageId, message.id))
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .where(mine);
  if (!reply) return;

  let taken: { id: string | null } | null = null;
  try {
    const [author] = await deps.accounts.select({ firstName: user.firstName }).from(user).where(eq(user.id, reply.addedBy ?? ""));
    const mail = replyEmail(deps.workspace, { ...reply, firstName: author?.firstName ?? null });
    taken = await handOver(deps, { ...mail, idempotencyKey: `reply/${id}/${attempt}` });
  } catch (error) {
    console.error("Reply not emailed; it can be sent again:", id, String(error));
  }
  await deps.db
    .update(outgoingEmail)
    .set({ state: taken ? "sent" : "failed", serviceId: taken?.id ?? null, updatedAt: sql`clock_timestamp()` })
    .where(mine);
}

/** Up to three tries; throws the last one's error. */
async function handOver({ mailer, pause = wait }: ReplyMailDeps, mail: Mail) {
  for (const ms of WAITS_MS) {
    try {
      return await mailer.send(mail);
    } catch {
      await pause(ms);
    }
  }
  return mailer.send(mail);
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** "Acme Support <acme@mail.chatnow.help>", the name in quotes when it has a character that needs them (RFC 5322). */
function sender(name: string, address: string): string {
  const bare = /^[\p{L}\p{M}\p{N} !#$%&'*+\-/=?^_`{|}~]*$/u.test(name);
  return `${bare ? name : `"${name.replace(/["\\]/g, "\\$&")}"`} <${address}>`;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const htmlLines = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

/** The reply email (baseline §1k "Wording for part 3a"): only the new reply, then who it is from. */
function replyEmail(
  workspace: { name: string; slug: string },
  reply: { to: string; mailMessageId: string; body: string; number: number; subject: string; firstName: string | null },
): Mail {
  const address = `${workspace.slug}@${MAIL_DOMAIN}`;
  // The sender name, until Settings can change it.
  const senderName = oneLine(`${workspace.name} Support`);
  const signOff = [reply.firstName, senderName].filter(Boolean).join("\n");
  return {
    to: reply.to,
    from: sender(senderName, address),
    replyTo: address,
    subject: `Re: ${oneLine(reply.subject)} [#${reply.number}]`,
    headers: { "Message-ID": reply.mailMessageId },
    text: `${reply.body}\n\n${signOff}\n\nPowered by ChatNow: ${CHATNOW_URL}`,
    html:
      `<div style="font-family: ${escapeHtml(EMAIL_FONT)}; font-size: 16px; line-height: 1.5; max-width: 600px">` +
      `<p style="margin: 0 0 24px">${htmlLines(reply.body)}</p>` +
      `<p style="margin: 0 0 24px">${htmlLines(signOff)}</p>` +
      `<p style="margin: 0; font-size: 12px">Powered by <a href="${CHATNOW_URL}">ChatNow</a></p>` +
      `</div>`,
  };
}
