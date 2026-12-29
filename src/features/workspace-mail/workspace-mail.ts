// Workspace mail (#142, EML-03, baseline §1k): the one place that emails a workspace's customers and records what became
// of each email. A public reply's email is recorded with the reply (recordReplyEmail, in the same transaction), then
// sent after it is saved (sendReply), so a mail problem never loses a reply. Every email comes from the workspace's
// built-in address, and at most 100 emails that staff send go in a day (#143): replies, one for each person a reply goes
// to (#192), and "Ask for details" (#202). That protects the shared domain from someone who signs up to send spam. The web form's confirm email and the receipt (#144) go by themselves and have their own limits
// (#145): 200 a day together, and 3 confirm emails to one address in 24 hours. ChatNow's own emails (verification,
// reminders, those to staff about tickets, #154) don't go through here: they use the mailer directly.
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, notExists, or, sql, type SQL } from "drizzle-orm";
import { customer, heldMessage, message, outgoingEmail, settings, ticket, ticketCc, ticketFile, workspaceIdentity, type EMAIL_STATES, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { countEmails } from "@/features/email-counts/email-counts";
import { fileSize, goAsLinks, LINKS_WORK_FOR } from "@/features/files/file-rules";
import { fileLinksEnd, filesToSend, readFiles, sharedFilePath, type FileDeps } from "@/features/files/files";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { mailDomain, mailDomains } from "@/lib/mail-service";
import type { Attachment, Mail, Mailer } from "@/lib/mailer";
import { DAILY_EMAIL_LIMIT } from "./daily-limit";

/** What our own Message-IDs end in. Only a name for the email: a mail service may give it another when it sends it. */
const MESSAGE_ID_DOMAIN = "mail.chatnow.help";
const CHATNOW_URL = "https://chatnow.help";
/** How many confirm emails and receipts together go in a day (#145), apart from the replies. */
const AUTOMATIC_EMAIL_LIMIT = 200;
/** How many confirm emails one address is sent in any 24 hours (#145). */
const CONFIRM_EMAILS_PER_ADDRESS = 3;
const EMAIL_FONT = `-apple-system, "Segoe UI", Roboto, sans-serif`;

/** The waits between the three tries at handing an email to the mail service. */
const WAITS_MS = [500, 1500];
/** Past this, a "sending" email counts as failed: whatever was sending it has stopped. */
const SENDING_FOR_MS = 60_000;

/** The workspace's built-in address: its subdomain, at the mail domain that its data region has with the mail service in use (#188). */
export const builtInAddress = ({ slug, region }: Pick<MailingWorkspace, "slug" | "region">) => `${slug}@${mailDomain(region)}`;

/** The subdomain a built-in address belongs to, or null for an address that isn't one, or not one of this data region's. */
export function subdomainOfAddress(address: string, region?: string): string | null {
  const [, subdomain, domain] = address.trim().toLowerCase().match(/^([^@]+)@([^@]+)$/) ?? [];
  const domains = region === undefined ? mailDomains() : [mailDomain(region)];
  return domain && domains.includes(domain) ? subdomain : null;
}

/** The states "Send again" can start from; a "sending" one left too long shows as failed. */
const UNSENT: Delivery["state"][] = ["failed", "limit", "suspended"];

/** An email to send now. attempt: which send of it this is (Send reply, each Send again, the daily job's); only the latest one sends. */
export type EmailToSend = { id: string; attempt: number };

/**
 * What a public reply's mark says: its state, which send of it that is about (as in EmailToSend), the customer's address, the
 * CCs' (#192), and those it was delivered to (#250) or couldn't be. left: how many of the day's emails were left when that was
 * too few; null in any other state. asLinks: its files are too big to attach, so its email has links to them (#197).
 */
export type Delivery = { state: (typeof EMAIL_STATES)[number]; attempt: number; to: string; cc: string[]; left: number | null; delivered: string[]; failed: string[]; asLinks: boolean };

const sendingSince = (now: Date) => new Date(now.getTime() - SENDING_FOR_MS);

/** An email that can be sent again: refused, over the limit, to a customer who was suspended, or cut off while it was being sent. */
const unsent = (now: Date) =>
  or(inArray(outgoingEmail.state, UNSENT), and(eq(outgoingEmail.state, "sending"), lt(outgoingEmail.updatedAt, sendingSince(now))));

const newMailMessageId = () => `<${randomUUID()}@${MESSAGE_ID_DOMAIN}>`;

type EmailKind = (typeof outgoingEmail.$inferSelect)["kind"];
const AUTOMATIC: EmailKind[] = ["confirm", "receipt"];
/** Those a staff member sends, which share the day's 100. */
const BY_STAFF: EmailKind[] = ["reply", "details"];

/** An email being sent now. */
const going = (now: Date) => and(eq(outgoingEmail.state, "sending"), gt(outgoingEmail.updatedAt, sendingSince(now)));

/** An email that went, or is being sent now. One that then couldn't be delivered went too. */
const wentOrGoing = (now: Date) => or(inArray(outgoingEmail.state, ["sent", "bounced"]), going(now));

/** An email that went, is being sent, or failed and so waits for the daily job: any but those past a limit. */
const notPastLimit = () => ne(outgoingEmail.state, "limit");

/**
 * When a daily limit's day began: at midnight UTC, not the workspace's, so that a change of timezone in Settings can't start
 * the count again, and the same day as the mail service's own daily quota (owner, 25 Dec 2026).
 */
export function startOfDay(now: Date): Date {
  const midnight = new Date(now);
  midnight.setUTCHours(0, 0, 0, 0);
  return midnight;
}

/**
 * How many emails of these kinds, one for each person they are to, were set to be sent today, of those worth counting (wentOrGoing or
 * notPastLimit). One sent again counts once, on the day it went.
 */
async function countToday(db: Pick<WorkspaceDb, "select">, kinds: EmailKind[], counting: SQL | undefined, now: Date): Promise<number> {
  const [{ people }] = await db
    .select({ people: sql<number>`coalesce(sum(1 + cardinality(${outgoingEmail.cc})), 0)::int` })
    .from(outgoingEmail)
    .where(and(inArray(outgoingEmail.kind, kinds), gte(outgoingEmail.attemptedAt, startOfDay(now)), counting));
  return people;
}

/** How many of today's 100 emails (replies, and "Ask for details") are used up. One that couldn't be sent doesn't count. */
export async function emailsUsedToday(db: Pick<WorkspaceDb, "select">, now = new Date()): Promise<number> {
  return countToday(db, BY_STAFF, wentOrGoing(now), now);
}

/**
 * Locks the workspace's one identity row, used here only as a lock, until the transaction ends: emails recorded at the
 * same moment are counted one after another and can't pass a limit together. Take it after any other lock.
 */
async function lockCounts(tx: Pick<WorkspaceDb, "select">): Promise<void> {
  await tx.select().from(workspaceIdentity).for("update");
}

/** The state of an email by staff to this many people that is to be sent now: "limit" when fewer of today's emails are left, and then how many (#192). */
async function lockAndCheckRoom(tx: Pick<WorkspaceDb, "select">, people: number, now: Date): Promise<{ state: "sending" | "limit"; left: number | null }> {
  await lockCounts(tx);
  const left = Math.max(0, DAILY_EMAIL_LIMIT - (await emailsUsedToday(tx, now)));
  return left < people ? { state: "limit", left } : { state: "sending", left: null };
}

/**
 * Whether one more confirm email or receipt can go today and, for a confirm email, to this address (#145).
 * counting: which earlier ones count towards the limits. For a new request, those still
 * to go too (notPastLimit), as the daily job will send them; for the daily job, which is sending one of those, only
 * those that went (wentOrGoing).
 */
async function lockAndCheckAutomaticRoom(
  tx: Pick<WorkspaceDb, "select" | "$count">,
  email: { kind: EmailKind; to: string },
  counting: SQL | undefined,
  now: Date,
): Promise<boolean> {
  await lockCounts(tx);
  if ((await countToday(tx, AUTOMATIC, counting, now)) >= AUTOMATIC_EMAIL_LIMIT) return false;
  if (email.kind !== "confirm") return true;
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const toAddress = and(eq(outgoingEmail.kind, "confirm"), eq(outgoingEmail.to, email.to), gt(outgoingEmail.attemptedAt, dayAgo), counting);
  return (await tx.$count(outgoingEmail, toAddress)) < CONFIRM_EMAILS_PER_ADDRESS;
}

/** Someone copied on a ticket (#192). suspended: they are now, so they are emailed nothing. */
export type Cc = { id: string; name: string | null; email: string; suspended: boolean };

/** The people copied on a ticket, in the order they were added. */
export const ticketCcs = (db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<Cc[]> =>
  db
    .select({ id: customer.id, name: customer.name, email: customer.email, suspended: sql<boolean>`${customer.suspendedAt} is not null` })
    .from(ticketCc)
    .innerJoin(customer, eq(ticketCc.customerId, customer.id))
    .where(eq(ticketCc.ticketId, ticketId))
    .orderBy(asc(ticketCc.seq));

/** The addresses of the CCs a reply goes to now. */
const ccAddresses = async (db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<string[]> =>
  (await ticketCcs(db, ticketId)).filter(({ suspended }) => !suspended).map(({ email }) => email);

/**
 * Records a public reply's email, one to the customer and the ticket's CCs (#192), to be sent once the reply is saved. Null
 * when it isn't to be sent: more people than today's limit has room for, or to a suspended customer (#185), which its line says, with "Send again" (once the suspension is lifted); or
 * to the sample customer, who is never emailed: with no record, the reply says "Not emailed" for good.
 */
export async function recordReplyEmail(
  tx: Pick<WorkspaceDb, "insert" | "select">,
  { suspended, ...reply }: { ticketId: string; messageId: string; to: string; suspended: boolean },
  now: Date,
): Promise<EmailToSend | null> {
  if (isSampleCustomer(reply.to)) return null;
  const cc = suspended ? [] : await ccAddresses(tx, reply.ticketId);
  const room = suspended ? { state: "suspended" as const } : await lockAndCheckRoom(tx, 1 + cc.length, now);
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...reply, cc, ...room, mailMessageId: newMailMessageId(), attemptedAt: now, updatedAt: now })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return room.state === "sending" ? email : null;
}

/**
 * "Send again" on the public reply with this message ID: takes its unsent email back to "sending", for sendReply. It
 * goes to the address the ticket's customer has now (owner, 24 Dec 2026), and the CCs it has now (#192). Null when there is nothing to send: it was
 * sent, is being sent, was never to be emailed, its ticket is deleted, the ticket's customer is suspended (#185), or
 * too few of today's emails are left, which its line then says. Two presses at once give one email.
 */
export async function claimReplyAgain(db: WorkspaceDb, messageId: string, now = new Date()): Promise<EmailToSend | null> {
  if (!isId(messageId)) return null;
  return db.transaction(async (tx) => {
    const [reply] = await tx
      .select({ emailId: outgoingEmail.id, ticketId: ticket.id, to: customer.email, suspendedAt: customer.suspendedAt })
      .from(outgoingEmail)
      .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
      .innerJoin(customer, eq(ticket.customerId, customer.id))
      .where(and(eq(outgoingEmail.messageId, messageId), isNull(ticket.deletedAt)));
    if (!reply || reply.suspendedAt || isSampleCustomer(reply.to)) return null;
    const cc = await ccAddresses(tx, reply.ticketId);
    const room = await lockAndCheckRoom(tx, 1 + cc.length, now);
    const [email] = await tx
      .update(outgoingEmail)
      .set({ ...room, to: reply.to, cc, attempt: sql`${outgoingEmail.attempt} + 1`, attemptedAt: now, updatedAt: now })
      .where(
        and(eq(outgoingEmail.id, reply.emailId), unsent(now)),
      )
      .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
    return email && room.state === "sending" ? email : null;
  });
}

/** What became of the email of each public reply on a ticket, by message ID. A reply that isn't here was not emailed. */
export async function replyDeliveries(
  db: WorkspaceDb,
  of: { ticketId: string; customerEmail: string },
  now = new Date(),
): Promise<Map<string, Delivery>> {
  const emails = await db
    .select()
    .from(outgoingEmail)
    .where(and(eq(outgoingEmail.ticketId, of.ticketId), eq(outgoingEmail.kind, "reply")));
  const files = await db.select({ messageId: ticketFile.messageId, size: ticketFile.size }).from(ticketFile).where(eq(ticketFile.ticketId, of.ticketId));
  const found = new Map<string, Delivery>();
  for (const email of emails) {
    const lost = email.state === "sending" && email.updatedAt < sendingSince(now);
    const state = lost ? "failed" : email.state;
    // Moved to the sample customer since: it can't be sent again.
    if (UNSENT.includes(state) && isSampleCustomer(of.customerEmail)) continue;
    const { attempt, to, cc, left, failed } = email;
    found.set(email.messageId!, {
      state,
      attempt,
      to,
      cc,
      left,
      failed,
      delivered: email.delivered.filter((address) => !failed.includes(address)),
      asLinks: goAsLinks(files.filter(({ messageId }) => messageId === email.messageId)),
    });
  }
  return found;
}

/** The workspace an email comes from. region: its data region's code, where its email is sent from (#188). senderName: the owner's own, or null (senderNameOf). poweredByOnEmails: the switch in Settings, Email (#153). */
export type MailingWorkspace = { name: string; slug: string; region: string; senderName: string | null; poweredByOnEmails: boolean };

export type MailDeps = {
  /** The workspace's own database, and what its emails say and where they are sent from. */
  db: WorkspaceDb;
  workspace: MailingWorkspace;
  mailer: Mailer;
  /** Where files are: needed only for a reply (#197) or a web form request (#199) that has some. */
  files?: FileDeps;
  /** Waits between tries; tests don't. */
  pause?: (ms: number) => Promise<void>;
};


const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Still this send's to make: not sent already, nor taken over by a later one ("Send again"). */
const stillToSend = ({ id, attempt }: EmailToSend) =>
  and(eq(outgoingEmail.id, id), eq(outgoingEmail.attempt, attempt), eq(outgoingEmail.state, "sending"));

/**
 * Hands a recorded email to the mail service, with at most three tries within a few seconds, and records whether it was
 * taken, which it also returns. Never throws for a mail problem.
 */
async function deliver(deps: MailDeps, email: EmailToSend, kind: EmailKind, write: () => Mail | Promise<Mail>): Promise<boolean> {
  let taken: { id: string | null } | null = null;
  let people = 0;
  try {
    const mail = await write();
    people = 1 + (mail.cc?.length ?? 0);
    taken = await handOver(deps, { ...mail, idempotencyKey: `${kind}/${email.id}/${email.attempt}` });
  } catch (error) {
    console.error(`Email to a customer not sent (${kind}):`, email.id, String(error));
  }
  await deps.db
    .update(outgoingEmail)
    .set({ state: taken ? "sent" : "failed", serviceId: taken?.id ?? null, updatedAt: sql`clock_timestamp()` })
    .where(stillToSend(email));
  if (taken) await countEmails(deps.db, kind, people);
  return taken !== null;
}

/**
 * Sends a public reply's email, as an answer to the latest email on the ticket, if there is one, and to the customer's own latest when
 * that one is a CC's (#193), which the customer may never have had: their next reply then names an email we know, even if the mail service gives ours another Message-ID (#149). When it isn't taken,
 * the reply says "Not sent", with "Send again". A customer suspended since the reply was saved isn't sent it (#185), nor is anyone
 * else then; a CC suspended since is left off (#192). Its files go with it (#197): attached, or as links that work from now when they
 * are too big together.
 */
export async function sendReply(deps: MailDeps, email: EmailToSend, now = new Date()): Promise<void> {
  const [reply] = await deps.db
    .select({
      to: outgoingEmail.to,
      cc: outgoingEmail.cc,
      mailMessageId: outgoingEmail.mailMessageId,
      messageId: message.id,
      body: message.body,
      addedBy: message.addedBy,
      number: ticket.number,
      subject: ticket.subject,
      ticketId: ticket.id,
      customerId: ticket.customerId,
      suspendedAt: customer.suspendedAt,
    })
    .from(outgoingEmail)
    .innerJoin(message, eq(outgoingEmail.messageId, message.id))
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(stillToSend(email));
  if (!reply) return;
  if (reply.suspendedAt) {
    await deps.db.update(outgoingEmail).set({ state: "suspended", updatedAt: sql`clock_timestamp()` }).where(stillToSend(email));
    return;
  }
  const suspended = (await ticketCcs(deps.db, reply.ticketId)).filter((copied) => copied.suspended).map((copied) => copied.email);
  const cc = reply.cc.filter((address) => !suspended.includes(address));
  if (cc.length < reply.cc.length) await deps.db.update(outgoingEmail).set({ cc }).where(stillToSend(email));
  await deliver(deps, email, "reply", async () => {
    const latestEmail = async (from?: SQL) => {
      const [latest] = await deps.db
        .select({ mailMessageId: message.mailMessageId })
        .from(message)
        .where(and(eq(message.ticketId, reply.ticketId), isNotNull(message.mailMessageId), from))
        .orderBy(desc(message.createdAt))
        .limit(1);
      return latest?.mailMessageId ?? null;
    };
    const answers = [await latestEmail(eq(message.customerId, reply.customerId)), await latestEmail()];
    const [author] = await deps.db.select({ firstName: user.firstName }).from(user).where(eq(user.id, reply.addedBy ?? ""));
    return replyEmail(deps.workspace, { ...reply, cc, firstName: author?.firstName ?? null, answers, ...(await replyFiles(deps, reply.messageId, now)) });
  });
}

/** How a reply's files go with its email: attached, or as links with the last day they work. Nothing for one without files. */
async function replyFiles({ db, workspace, files: deps }: MailDeps, messageId: string, now: Date): Promise<{ attachments?: Attachment[]; links?: FileLinks }> {
  const files = await filesToSend(db, messageId);
  if (files.length === 0) return {};
  if (!deps) throw new Error("A reply with files needs the file store.");
  if (!goAsLinks(files)) return { attachments: await readFiles(deps, files) };
  const until = fileLinksEnd(now);
  const [{ timezone }] = await db.select({ timezone: settings.timezone }).from(settings);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: timezone ?? "UTC", day: "numeric", month: "short", year: "numeric" }).format(until);
  const origin = workspaceOrigin(workspace.slug, deployment());
  return {
    links: { files: files.map(({ id, name, size }) => ({ name, size: fileSize(size), link: `${origin}${sharedFilePath(deps.workspace, id, until)}` })), until: `${LINKS_WORK_FOR}, until ${date}.` },
  };
}

/** Whether an email is being sent at this moment: the mail service may have it, though its ID isn't saved yet. */
export const isSendingNow = async (db: WorkspaceDb, now = new Date()): Promise<boolean> => (await db.$count(outgoingEmail, going(now))) > 0;

/**
 * Records, in a transaction, that an email the mail service took couldn't be delivered (#151), and to which addresses
 * (#190): the one it was for, when the service names none. The service can tell of each address on its own, so one it names
 * later is still added. first: it wasn't known to have bounced. added: how many of the addresses are new.
 */
export async function markBounced(tx: Pick<WorkspaceDb, "select" | "update">, id: string, failed: string[]): Promise<{ first: boolean; added: number }> {
  const [email] = await tx.select().from(outgoingEmail).where(eq(outgoingEmail.id, id)).for("update");
  if (email?.state !== "sent" && email?.state !== "bounced") return { first: false, added: 0 };
  const all = [...new Set([...email.failed, ...(failed.length > 0 ? failed : [email.to])])];
  const added = all.length - email.failed.length;
  if (email.state === "bounced" && added === 0) return { first: false, added };
  await tx.update(outgoingEmail).set({ state: "bounced", failed: all, updatedAt: sql`clock_timestamp()` }).where(eq(outgoingEmail.id, id));
  return { first: email.state === "sent", added };
}

/** Records the addresses that an email the mail service took was delivered to (#250): the one it was for, when the service names none. */
export async function markDelivered(db: Pick<WorkspaceDb, "transaction">, id: string, delivered: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const [email] = await tx.select().from(outgoingEmail).where(eq(outgoingEmail.id, id)).for("update");
    if (!email) return;
    const all = [...new Set([...email.delivered, ...(delivered.length > 0 ? delivered : [email.to])])];
    if (all.length > email.delivered.length) await tx.update(outgoingEmail).set({ delivered: all }).where(eq(outgoingEmail.id, id));
  });
}

type Automatic = { to: string } & ({ heldMessageId: string } | { ticketId: string });

/**
 * Records an email that goes by itself (#144), to be sent once what it is about is saved: a held request's confirm
 * email, or a ticket's receipt. Null when it is past a limit (#145): then it never goes. One that failed counts
 * towards the limits too, since the daily job will send it.
 */
export async function recordAutomaticEmail(
  tx: Pick<WorkspaceDb, "insert" | "select" | "$count">,
  about: Automatic,
  now: Date,
): Promise<EmailToSend | null> {
  const kind = "ticketId" in about ? "receipt" : "confirm";
  const state = (await lockAndCheckAutomaticRoom(tx, { kind, to: about.to }, notPastLimit(), now)) ? "sending" : "limit";
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...about, kind, state, mailMessageId: newMailMessageId(), attemptedAt: now, updatedAt: now })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return state === "sending" ? email : null;
}

/**
 * Sends the receipt of a ticket the customer sent themselves (#144): its reference, and that they can reply to it. That
 * of an email's ticket (#148) is an answer to the email, and shows under it in their email app.
 */
export async function sendReceipt(deps: MailDeps, email: EmailToSend): Promise<void> {
  const [about] = await deps.db
    .select({
      to: outgoingEmail.to,
      mailMessageId: outgoingEmail.mailMessageId,
      number: ticket.number,
      subject: ticket.subject,
      source: ticket.source,
      answers: message.mailMessageId,
    })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .leftJoin(message, and(eq(message.ticketId, ticket.id), isNotNull(message.mailMessageId)))
    .where(stillToSend(email))
    .orderBy(asc(message.createdAt))
    .limit(1);
  if (about) await deliver(deps, email, "receipt", () => receiptEmail(deps.workspace, about));
}

/** Sends the email that confirms a held web form request (#144). link: the one that sends the request. Returns whether it went. */
export async function sendConfirmEmail(deps: MailDeps, email: EmailToSend, link: string): Promise<boolean> {
  const [about] = await deps.db
    .select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId, subject: heldMessage.subject })
    .from(outgoingEmail)
    .innerJoin(heldMessage, eq(outgoingEmail.heldMessageId, heldMessage.id))
    .where(stillToSend(email));
  return about ? deliver(deps, email, "confirm", () => confirmEmail(deps.workspace, about, link)) : false;
}

/** The last time, after `since`, that this customer was sent "Ask for details" (#202), or is being sent it now; null when they weren't. One that failed doesn't count. */
export async function detailsAskedAt(db: Pick<WorkspaceDb, "select">, customerId: string, since: Date, now: Date): Promise<Date | null> {
  const [last] = await db
    .select({ at: outgoingEmail.attemptedAt })
    .from(outgoingEmail)
    .where(and(eq(outgoingEmail.kind, "details"), eq(outgoingEmail.customerId, customerId), gt(outgoingEmail.attemptedAt, since), wentOrGoing(now)))
    .orderBy(desc(outgoingEmail.attemptedAt))
    .limit(1);
  return last?.at ?? null;
}

/** Records an "Ask for details" email (#202), to be sent once this is saved (sendDetailsEmail). Null, with nothing recorded, when today's emails are used up. */
export async function recordDetailsEmail(
  tx: Pick<WorkspaceDb, "insert" | "select">,
  about: { customerId: string; to: string; detailsTokenHash: string },
  now: Date,
): Promise<EmailToSend | null> {
  if ((await lockAndCheckRoom(tx, 1, now)).state === "limit") return null;
  const [email] = await tx
    .insert(outgoingEmail)
    .values({ ...about, kind: "details", mailMessageId: newMailMessageId(), attemptedAt: now, updatedAt: now })
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email;
}

/** Sends the email that asks a customer for their details (#202). link: the form's. asksName: for their name too. Returns whether it went. */
export async function sendDetailsEmail(deps: MailDeps, email: EmailToSend, { link, asksName }: { link: string; asksName: boolean }): Promise<boolean> {
  const [about] = await deps.db.select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId }).from(outgoingEmail).where(stillToSend(email));
  return about ? deliver(deps, email, "details", () => detailsEmail(deps.workspace, about, link, asksName)) : false;
}

/**
 * The held requests, still waiting and in time, whose confirm email couldn't be sent: the longest untried first. Not
 * those past a limit (#145), whose email never goes, nor a suspended customer's, until that is lifted (#186).
 */
export async function unsentConfirmEmails(db: WorkspaceDb, now: Date): Promise<{ id: string; heldMessageId: string; to: string }[]> {
  const suspended = db
    .select({ id: customer.id })
    .from(customer)
    .where(and(eq(sql`lower(${customer.email})`, outgoingEmail.to), isNotNull(customer.suspendedAt)));
  return db
    .select({ id: outgoingEmail.id, heldMessageId: heldMessage.id, to: outgoingEmail.to })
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
 * Takes an unsent confirm email back to "sending", for sendConfirmEmail. Null when another send of it got there first,
 * or when it is past a limit now (#145): then it stays unsent, for the next day's job.
 */
export async function claimConfirmEmail(
  tx: Pick<WorkspaceDb, "update" | "select" | "$count">,
  { id, to }: { id: string; to: string },
  now: Date,
): Promise<EmailToSend | null> {
  if (!(await lockAndCheckAutomaticRoom(tx, { kind: "confirm", to }, wentOrGoing(now), now))) return null;
  const [email] = await tx
    .update(outgoingEmail)
    .set({ state: "sending", attempt: sql`${outgoingEmail.attempt} + 1`, attemptedAt: now, updatedAt: now })
    .where(and(eq(outgoingEmail.id, id), eq(outgoingEmail.kind, "confirm"), unsent(now)))
    .returning({ id: outgoingEmail.id, attempt: outgoingEmail.attempt });
  return email ?? null;
}

/** Up to three tries; throws the last one's error. */
export async function handOver({ mailer, pause = wait }: Pick<MailDeps, "mailer" | "pause">, mail: Mail) {
  for (const ms of WAITS_MS) {
    try {
      return await mailer.send(mail);
    } catch {
      await pause(ms);
    }
  }
  return mailer.send(mail);
}

export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** "Acme Support <acme@mail.chatnow.help>", the name in quotes when it has a character that needs them (RFC 5322). */
function sender(name: string, address: string): string {
  const bare = /^[\p{L}\p{M}\p{N} !#$%&'*+\-/=?^_`{|}~]*$/u.test(name);
  return `${bare ? name : `"${name.replace(/["\\]/g, "\\$&")}"`} <${address}>`;
}

export const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const htmlLines = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

/** Email apps know no design tokens: the light theme's accent (globals.css), as rgb. */
const BUTTON_STYLE =
  "display: inline-block; padding: 14px 24px; border-radius: 999px; background: rgb(109, 40, 217); color: rgb(255, 255, 255); font-weight: 600; text-decoration: none";

/** The light theme's muted, likewise. */
const SMALL_MUTED_STYLE = "font-size: 13px; color: rgb(75, 67, 99)";

/** Files as links (#197). until: the sentence that says how long they work. */
type FileLinks = { files: { name: string; size: string; link: string }[]; until: string };

/** A part of an email's body: a paragraph, a button, which the plain-text version writes as its bare link, or files as links. */
export type Part = string | { button: string; link: string } | FileLinks;

function partText(part: Part): string {
  if (typeof part === "string") return part;
  if ("button" in part) return part.link;
  return ["Files", ...part.files.map(({ name, size, link }) => `${name} (${size})\n${link}`), part.until].join("\n\n");
}

function partHtml(part: Part): string {
  const paragraph = (html: string) => `<p style="margin: 0 0 24px">${html}</p>`;
  if (typeof part === "string") return paragraph(htmlLines(part));
  if ("button" in part) return paragraph(`<a href="${escapeHtml(part.link)}" style="${BUTTON_STYLE}">${escapeHtml(part.button)}</a>`);
  const files = part.files.map(({ name, size, link }) => `<a href="${escapeHtml(link)}">${escapeHtml(name)}</a> (${size})`);
  return paragraph(['<span style="font-weight: 600">Files</span>', ...files].join("<br>")) + `<p style="margin: 0 0 24px; ${SMALL_MUTED_STYLE}">${escapeHtml(part.until)}</p>`;
}

/** An email's body in both its versions: its parts, then a small last line, if it has one. */
export function emailBody(parts: Part[], last: { text: string; html: string } | null = null): Pick<Mail, "text" | "html"> {
  return {
    text: [...parts.map(partText), ...(last ? [last.text] : [])].join("\n\n"),
    html:
      `<div style="font-family: ${escapeHtml(EMAIL_FONT)}; font-size: 16px; line-height: 1.5; max-width: 600px">` +
      parts.map(partHtml).join("") +
      (last ? `<p style="margin: 0; font-size: 12px">${last.html}</p>` : "") +
      `</div>`,
  };
}

/** The headers that put an email under those it answers, the latest last. A Message-ID is its sender's to write: only a real one is used. */
function answering(messageIds: (string | null)[]): Record<string, string> {
  const real = [...new Set(messageIds)].filter((id) => id !== null && /^<[!-;=?-~]+>$/.test(id));
  return real.length > 0 ? { "In-Reply-To": real.at(-1)!, References: real.join(" ") } : {};
}

/** The sender name of a workspace whose owner hasn't typed their own. */
export const defaultSenderName = (workspaceName: string) => oneLine(`${workspaceName} Support`);

/** The name customers see on a workspace's emails, and that signs them. */
export const senderNameOf = (workspace: Pick<MailingWorkspace, "name" | "senderName">) => workspace.senderName ?? defaultSenderName(workspace.name);

/**
 * Every email to a customer (baseline §1k "Wording for part 3a"): from the built-in address, its parts, then "Powered by
 * ChatNow" unless the owner switched it off (#153). automatic: for one that goes by itself, the mark that tells other systems not to answer it (#150, RFC 3834).
 */
function customerEmail(
  workspace: MailingWorkspace,
  email: { to: string; cc?: string[]; mailMessageId: string; subject: string; parts: Part[]; attachments?: Attachment[]; answers?: (string | null)[]; automatic?: "auto-replied" | "auto-generated" },
): Mail {
  const address = builtInAddress(workspace);
  const poweredBy = { text: `Powered by ChatNow: ${CHATNOW_URL}`, html: `Powered by <a href="${CHATNOW_URL}">ChatNow</a>` };
  return {
    to: email.to,
    ...(email.cc?.length && { cc: email.cc }),
    region: workspace.region,
    from: sender(senderNameOf(workspace), address),
    replyTo: address,
    subject: email.subject,
    headers: { "Message-ID": email.mailMessageId, ...answering(email.answers ?? []), ...(email.automatic && { "Auto-Submitted": email.automatic }) },
    ...(email.attachments && { attachments: email.attachments }),
    ...emailBody(email.parts, workspace.poweredByOnEmails ? poweredBy : null),
  };
}

/** The reply email: only the new reply, then who it is from, then the files that go as links. */
function replyEmail(
  workspace: MailingWorkspace,
  reply: { to: string; cc: string[]; mailMessageId: string; body: string; number: number; subject: string; firstName: string | null; answers: (string | null)[]; attachments?: Attachment[]; links?: FileLinks },
): Mail {
  return customerEmail(workspace, {
    ...reply,
    subject: `Re: ${oneLine(reply.subject)} [#${reply.number}]`,
    parts: [reply.body, [reply.firstName, senderNameOf(workspace)].filter(Boolean).join("\n"), ...(reply.links ? [reply.links] : [])],
  });
}

function confirmEmail(
  workspace: MailingWorkspace,
  request: { to: string; mailMessageId: string; subject: string },
  link: string,
): Mail {
  const name = senderNameOf(workspace);
  return customerEmail(workspace, {
    ...request,
    automatic: "auto-generated",
    subject: `Confirm your request to ${name}`,
    parts: [
      `You wrote to ${name} about "${oneLine(request.subject)}". Confirm your email address to send your request:`,
      { button: "Send my request", link },
      "The link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent.",
    ],
  });
}

/** A staff member asks for it, but its words are ours, so it is marked as one that goes by itself: no machine should answer it. */
function detailsEmail(workspace: MailingWorkspace, about: { to: string; mailMessageId: string }, link: string, asksName: boolean): Mail {
  const name = senderNameOf(workspace);
  return customerEmail(workspace, {
    ...about,
    automatic: "auto-generated",
    subject: `${name} would like your ${asksName ? "details" : "phone number"}`,
    parts: [
      asksName
        ? `So that ${name} knows who you are and can reach you if an email doesn't, please add your name and phone number:`
        : `So that ${name} can reach you if an email doesn't, please add your phone number:`,
      { button: "Add my details", link },
      "The link works for 7 days. If you'd rather not, ignore this email.",
    ],
  });
}

function receiptEmail(
  workspace: MailingWorkspace,
  about: { to: string; mailMessageId: string; number: number; subject: string; source: string; answers: string | null },
): Mail {
  return customerEmail(workspace, {
    ...about,
    answers: [about.answers],
    automatic: "auto-replied",
    subject: `${about.source === "email" ? "Re: " : ""}${oneLine(about.subject)} [#${about.number}]`,
    parts: [
      "We've got your request and we'll reply by email.",
      `Your reference is #${about.number}. To add anything, reply to this email.`,
      senderNameOf(workspace),
    ],
  });
}
