// Workspace mail (#142, EML-03, baseline §1k): the one place that emails a workspace's customers and records what became
// of each email. A public reply's email is recorded with the reply (recordReplyEmail, in the same transaction), then
// sent after it is saved (sendReply), so a mail problem never loses a reply. Every email comes from the workspace's
// built-in address. ChatNow's own emails (verification, reminders) don't go through here: they use the mailer directly.
import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";
import { customer, message, outgoingEmail, ticket, type EMAIL_STATES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import type { Mail, Mailer } from "@/lib/mailer";

/** Where built-in addresses are: Acme's is acme@mail.chatnow.help. */
const MAIL_DOMAIN = "mail.chatnow.help";
const CHATNOW_URL = "https://chatnow.help";
const EMAIL_FONT = `-apple-system, "Segoe UI", Roboto, sans-serif`;

/** The waits between the three tries at handing an email to the mail service. */
const WAITS_MS = [500, 1500];
/** Past this, a "sending" email counts as failed: whatever was sending it has stopped. */
const SENDING_FOR_MS = 60_000;

/** An email to send now. attempt: which press of Send reply or Send again it is for; only the latest one sends. */
export type EmailToSend = { id: string; attempt: number };

/** What a public reply's delivery line says, and the address the email was for. */
export type Delivery = { state: (typeof EMAIL_STATES)[number]; to: string };

/**
 * Records a public reply's email, to be sent once the reply is saved. Null for the sample customer, who is never
 * emailed: with no record, the reply says "Not emailed" for good.
 */
export async function recordReplyEmail(
  tx: Pick<WorkspaceDb, "insert">,
  reply: { ticketId: string; messageId: string; to: string },
): Promise<EmailToSend | null> {
  if (isSampleCustomer(reply.to)) return null;
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...reply, mailMessageId: `<${randomUUID()}@${MAIL_DOMAIN}>` })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email;
}

const sendingSince = (now: Date) => new Date(now.getTime() - SENDING_FOR_MS);

/**
 * "Send again" on the public reply with this message ID: takes its failed email back to "sending", for sendReply. It
 * goes to the address the ticket's customer has now (owner, 24 Dec 2026). Null when there is nothing to send again: it
 * was sent, is being sent, was never to be emailed, or its ticket is deleted. Two presses at once give one email.
 */
export async function claimReplyAgain(db: WorkspaceDb, messageId: string, now = new Date()): Promise<EmailToSend | null> {
  if (!isId(messageId)) return null;
  const [reply] = await db
    .select({ emailId: outgoingEmail.id, to: customer.email })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(and(eq(outgoingEmail.messageId, messageId), isNull(ticket.deletedAt)));
  if (!reply || isSampleCustomer(reply.to)) return null;
  const [email] = await db
    .update(outgoingEmail)
    .set({ state: "sending", to: reply.to, attempt: sql`${outgoingEmail.attempt} + 1`, updatedAt: now })
    .where(
      and(
        eq(outgoingEmail.id, reply.emailId),
        or(eq(outgoingEmail.state, "failed"), and(eq(outgoingEmail.state, "sending"), lt(outgoingEmail.updatedAt, sendingSince(now)))),
      ),
    )
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email ?? null;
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
    if (state === "failed" && isSampleCustomer(of.customerEmail)) continue;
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
