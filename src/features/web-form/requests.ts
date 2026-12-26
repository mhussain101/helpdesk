// Web form requests (#144, WEB-01, baseline §1g, §1k): what a customer sends from a business's own page. A request is
// held until its sender opens the link emailed to them, which makes the ticket, or the owner lets it through (#147). Nothing here tells the sender whether
// their address is already a customer's, or that a limit (#145) kept their email from going. Every function takes the
// workspace of the subdomain the page is at (requirePublicWorkspace), so a link works only there.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { workspaceList } from "@/db/schema";
import { customer, heldMessage, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { ticketFromHeld } from "@/features/held-messages/held-messages";
import { parseNames } from "@/features/onboarding/onboarding";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { emailInput, emailOf, messageInput, subjectInput } from "@/features/tickets/tickets";
import {
  claimConfirmEmail,
  recordAutomaticEmail,
  sendConfirmEmail,
  unsentConfirmEmails,
  type EmailToSend,
  type MailDeps,
} from "@/features/workspace-mail/workspace-mail";
import { settingsOf } from "@/features/workspaces/workspaces";
import { INVALID_PHONE, parsePhone } from "@/lib/phone";
import type { BotCheck } from "./bot-check";
import { countSend } from "./ip-limit";

/** How long a request waits for its sender, and so how long its link works. */
const REQUEST_FOR_MS = 7 * 24 * 60 * 60 * 1000;

export type RequestInput = { firstName: string; surname: string; email: string; subject: string; message: string };
/** What the form sends: botCheck is the token of the bot check's box; trap, a field people don't see, so only a bot fills it in. */
export type Submission = RequestInput & { botCheck: string; trap: string };
export type RequestErrors = Partial<Record<keyof RequestInput | "botCheck", string>>;

/** accounts: the accounts database, for the limit per IP. ip: the sender's, or null if unknown: then that limit doesn't apply. */
export type RequestDeps = MailDeps & { accounts: Db; ip: string | null; botCheck: BotCheck };

const NOT_TICKED = "Tick the box to show you're not a robot";
const NOT_CHECKED = "We couldn't check you're not a robot. Try again in a moment.";
const TOO_MANY_SENDS = "There are too many people trying to send us a message from your location. Try again in a minute.";

export type SendResult =
  /** delayed: the mail service couldn't be reached, so the daily job sends the link (owner, 25 Dec 2026). */
  | { ok: true; email: string; delayed: boolean }
  | { ok: false; fieldErrors: RequestErrors }
  /** A refusal that isn't about one field. */
  | { ok: false; problem: string };

const newToken = () => randomBytes(32).toString("base64url");
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const confirmLink = (slug: string, token: string) => `${workspaceOrigin(slug, deployment())}/contact/confirm?token=${token}`;

/**
 * Holds a request and emails its sender the link that sends it. Every bad field gets its message, and then nothing is
 * kept; nor is it past the limit per IP, or without a passed bot check (#145). When the email can't go, the request is
 * kept all the same, for sendLateConfirmEmails; past an email limit it is kept with no email, which its sender isn't told.
 */
export async function sendRequest(deps: RequestDeps, raw: Submission, now = new Date()): Promise<SendResult> {
  const names = parseNames(raw);
  const email = emailInput.safeParse(emailOf(raw.email));
  const subject = subjectInput.safeParse(raw.subject.trim());
  // A form sends each line break as two characters.
  const message = messageInput("Enter a message").safeParse(raw.message.replace(/\r\n?/g, "\n").trim());
  const fieldsRight = names.ok && email.success && subject.success && message.success;
  // A bot: it is shown the page a person sees, so it learns nothing.
  if (fieldsRight && raw.trap) return { ok: true, email: email.data, delayed: false };
  if (!fieldsRight || !raw.botCheck) {
    const fieldErrors: RequestErrors = names.ok ? {} : { ...names.fieldErrors };
    if (!email.success) fieldErrors.email = email.error.issues[0].message;
    if (!subject.success) fieldErrors.subject = subject.error.issues[0].message;
    if (!message.success) fieldErrors.message = message.error.issues[0].message;
    if (!raw.botCheck) fieldErrors.botCheck = NOT_TICKED;
    return { ok: false, fieldErrors };
  }

  if (deps.ip && !(await countSend(deps.accounts, deps.ip, now))) return { ok: false, problem: TOO_MANY_SENDS };
  const checked = await deps.botCheck(raw.botCheck, deps.ip);
  if (checked === "refused") return { ok: false, fieldErrors: { botCheck: NOT_TICKED } };
  if (checked === "unreachable") return { ok: false, problem: NOT_CHECKED };

  const token = newToken();
  const confirm = await deps.db.transaction(async (tx) => {
    const [held] = await tx
      .insert(heldMessage)
      .values({
        reason: "unconfirmed",
        senderName: `${names.firstName} ${names.surname}`,
        senderEmail: email.data,
        subject: subject.data,
        body: message.data,
        tokenHash: hashOf(token),
        receivedAt: now,
        expiresAt: new Date(now.getTime() + REQUEST_FOR_MS),
      })
      .returning({ id: heldMessage.id });
    return recordAutomaticEmail(tx, { heldMessageId: held.id, to: email.data }, now);
  });
  const sent = confirm === null || (await sendConfirmEmail(deps, confirm, confirmLink(deps.workspace.slug, token)));
  return { ok: true, email: email.data, delayed: !sent };
}

export type ConfirmResult =
  /** The request is now ticket #number. email: the sender's address. receipt: to be sent now (sendReceipt), or null past the day's limit. news: to email staff now (sendTicketNews, #154). */
  | { state: "sent"; number: number; email: string; receipt: EmailToSend | null; news: TicketNews }
  | { state: "already"; number: number }
  /** An old or unknown link. */
  | { state: "gone" };

/** The request this emailed link is for, while the link works. */
const linkedTo = (token: string, now: Date) => {
  const hash = hashOf(token);
  return and(or(eq(heldMessage.tokenHash, hash), eq(heldMessage.lateTokenHash, hash)), gt(heldMessage.expiresAt, now));
};

/** Opening the emailed link: the first time makes the ticket, and its receipt; after that it only says which ticket. */
export async function confirmRequest(db: WorkspaceDb, token: string, now = new Date()): Promise<ConfirmResult> {
  return db.transaction(async (tx) => {
    // Locked, so of two openings at once the second waits and finds the ticket made.
    const [held] = await tx
      .select()
      .from(heldMessage)
      .where(linkedTo(token, now))
      .for("update");
    if (!held) return { state: "gone" as const };
    if (held.ticketId) {
      const [{ number }] = await tx.select({ number: ticket.number }).from(ticket).where(eq(ticket.id, held.ticketId));
      return { state: "already" as const, number };
    }
    const { number, receipt, news } = await ticketFromHeld(tx, held, now);
    return { state: "sent" as const, number, email: held.senderEmail, receipt, news };
  });
}

/** The address that sent this link's request, once it is a ticket: null before that, and for an old or unknown link. */
async function senderOf(db: WorkspaceDb, token: string, now: Date): Promise<string | null> {
  const [found] = await db
    .select({ email: heldMessage.senderEmail })
    .from(heldMessage)
    .where(and(linkedTo(token, now), isNotNull(heldMessage.ticketId)));
  return found?.email ?? null;
}

/** The customer with the sender's address, while they have no phone number: by address, as staff may move the ticket to someone else. */
const withoutPhone = (email: string) => and(eq(sql`lower(${customer.email})`, email), isNull(customer.phone));

/** Whether the opened link's page shows "One more thing" (#146): on every opening, until its sender has a phone number. */
export async function asksForPhone(db: WorkspaceDb, token: string, now = new Date()): Promise<boolean> {
  const email = await senderOf(db, token, now);
  return email !== null && (await db.$count(customer, withoutPhone(email))) > 0;
}

export type PhoneResult =
  | { state: "saved" }
  | { state: "invalid"; error: string }
  /** They have a number by now, which stays (owner, 25 Dec 2026). */
  | { state: "kept" }
  /** An old or unknown link, or a request not confirmed yet. */
  | { state: "gone" };

/**
 * "Save number" (#146): saves the phone number of the person who sent the link's request. An empty one is refused as an
 * invalid one is (owner, 25 Dec 2026). It never replaces a saved number, so a link can't be used to change one.
 */
export async function saveRequestPhone(
  db: WorkspaceDb,
  token: string,
  raw: { country: string; number: string },
  now = new Date(),
): Promise<PhoneResult> {
  const email = await senderOf(db, token, now);
  if (email === null) return { state: "gone" };
  const parsed = parsePhone(raw.country, raw.number);
  if (!parsed.ok || !parsed.phone) return { state: "invalid", error: INVALID_PHONE };
  const saved = await db
    .update(customer)
    .set({ phone: parsed.phone, updatedAt: now })
    .where(withoutPhone(email))
    .returning({ id: customer.id });
  return { state: saved.length > 0 ? "saved" : "kept" };
}

/** How long the daily job may spend on late confirm emails: with the mail service still down, each takes a while to fail. */
const LATE_EMAILS_FOR_MS = 60_000;

/**
 * The daily job: sends the confirm emails that couldn't go when their request was sent, in every workspace, and returns
 * how many went. Only a link's hash is kept, so each gets a new link, whose 7 days count from now. One that fails again
 * waits for the next day's job, until its request's own 7 days are up.
 */
export async function sendLateConfirmEmails(
  deps: Pick<MailDeps, "mailer" | "pause"> & { accounts: Db; workspaces: WorkspaceDirectory },
  now = new Date(),
  forMs = LATE_EMAILS_FOR_MS,
): Promise<number> {
  const until = performance.now() + forMs;
  let sent = 0;
  const ids = (await deps.workspaces.all()).map(({ workspaceId }) => workspaceId);
  if (ids.length === 0) return 0;
  const found = await deps.accounts
    .select({ id: workspaceList.id, slug: workspaceList.slug })
    .from(workspaceList)
    .where(inArray(workspaceList.id, ids));
  for (const { id: workspaceId, slug } of found) {
    try {
      const db = await deps.workspaces.open(workspaceId);
      const unsent = await unsentConfirmEmails(db, now);
      if (unsent.length === 0) continue;
      const workspace = { ...(await settingsOf(db)), slug };
      for (const late of unsent) {
        if (performance.now() >= until) {
          console.error("Late confirm emails: out of time; tomorrow's job sends the rest. Sent:", sent);
          return sent;
        }
        const token = newToken();
        const waiting = and(eq(heldMessage.id, late.heldMessageId), isNull(heldMessage.ticketId));
        const email = await db.transaction(async (tx) => {
          // Locked first, as opening its link does. None: its sender has just opened a first link that did arrive.
          const [held] = await tx.select({ id: heldMessage.id }).from(heldMessage).where(waiting).for("update");
          const claimed = held ? await claimConfirmEmail(tx, late, now) : null;
          if (claimed) await tx.update(heldMessage).set({ lateTokenHash: hashOf(token) }).where(waiting);
          return claimed;
        });
        if (!email || !(await sendConfirmEmail({ ...deps, db, workspace }, email, confirmLink(slug, token)))) continue;
        await db.update(heldMessage).set({ expiresAt: new Date(now.getTime() + REQUEST_FOR_MS) }).where(waiting);
        sent += 1;
      }
    } catch (error) {
      console.error("Late confirm emails not sent; tomorrow's job tries again. Workspace:", workspaceId, String(error));
    }
  }
  return sent;
}
