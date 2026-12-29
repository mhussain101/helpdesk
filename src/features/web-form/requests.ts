// Web form requests (#144, WEB-01, baseline §1g, §1k): what a customer sends from a business's own page. A request is
// held until its sender opens the link emailed to them, which makes the ticket, or the owner lets it through (#147). Nothing here tells the sender whether
// their address is already a customer's, or that a limit (#145) kept their email from going. Every function takes the
// workspace of the subdomain the page is at (requirePublicWorkspace), so a link works only there.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { MainDb, RegionDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { customer, heldMessage, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { rememberAddress, suspendedSender } from "@/features/customers/customers";
import { FORM_FILES_NOT_UPLOADED, formFileErrors } from "@/features/files/file-rules";
import type { FileDeps, KeptFile } from "@/features/files/files";
import { formFileName, keepFormFiles, openPass, startFormUploads, type FormUploads } from "@/features/files/form-files";
import { recordHeldFiles, storingFiles } from "@/features/files/incoming-files";
import { whatFits } from "@/features/files/storage";
import { lockHeld, ticketFromHeld } from "@/features/held-messages/held-messages";
import { parseNames } from "@/features/onboarding/onboarding";
import { HELD_FOR_MS } from "@/features/receiving/receiving";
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
/**
 * What the form sends: botCheck is the token of the bot check's box; trap, a field people don't see, so only a bot fills it in.
 * files: what the sender chose (#199), by name and size: nothing is uploaded yet.
 */
export type Submission = RequestInput & { botCheck: string; trap: string; files?: { name: string; size: number }[] };
/** files: a line for each thing wrong with them. */
export type RequestErrors = Partial<Record<keyof RequestInput | "botCheck", string>> & { files?: string[] };

/** files: the workspace's file store, for a request with files. regionDb: of the workspace's data region, for the limit per IP. ip: the sender's, or null if unknown: then that limit doesn't apply. */
export type RequestDeps = MailDeps & { regionDb: RegionDb; ip: string | null; botCheck: BotCheck };

const NOT_TICKED = "Tick the box to show you're not a robot";
const NOT_CHECKED = "We couldn't check you're not a robot. Try again in a moment.";
const TOO_MANY_SENDS = "There are too many people trying to send us a message from your location. Try again in a minute.";

export type SendResult =
  /** delayed: the mail service couldn't be reached, so the daily job sends the link (owner, 25 Dec 2026). */
  | { ok: true; email: string; delayed: boolean }
  | { ok: false; fieldErrors: RequestErrors }
  /** A refusal that isn't about one field. */
  | { ok: false; problem: string };
/** Nothing is held yet: the bot check has passed, and the files are to be uploaded for sendUploadedRequest (#199). */
export type FirstSendResult = SendResult | { ok: false; uploads: FormUploads };

const newToken = () => randomBytes(32).toString("base64url");
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const confirmLink = (slug: string, token: string) => `${workspaceOrigin(slug, deployment())}/contact/confirm?token=${token}`;

/** What holds a suspended customer's request (#186), for as long as their email, from now. */
const heldAsSuspended = (suspendedCustomerId: string, now: Date) => ({
  reason: "suspended_customer" as const,
  suspendedCustomerId,
  expiresAt: new Date(now.getTime() + HELD_FOR_MS),
});

type Request = { senderName: string; senderEmail: string; subject: string; body: string };

/** The request's fields as they are kept, or what each bad one says. */
function checkFields(raw: RequestInput): { ok: true; request: Request } | { ok: false; fieldErrors: RequestErrors } {
  const names = parseNames(raw);
  const email = emailInput.safeParse(emailOf(raw.email));
  const subject = subjectInput.safeParse(raw.subject.trim());
  // A form sends each line break as two characters.
  const message = messageInput("Enter a message").safeParse(raw.message.replace(/\r\n?/g, "\n").trim());
  if (names.ok && email.success && subject.success && message.success) {
    return { ok: true, request: { senderName: `${names.firstName} ${names.surname}`, senderEmail: email.data, subject: subject.data, body: message.data } };
  }
  const fieldErrors: RequestErrors = names.ok ? {} : { ...names.fieldErrors };
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!subject.success) fieldErrors.subject = subject.error.issues[0].message;
  if (!message.success) fieldErrors.message = message.error.issues[0].message;
  return { ok: false, fieldErrors };
}

/**
 * Holds a request and emails its sender the link that sends it. Every bad field gets its message, and then nothing is
 * kept; nor is it past the limit per IP, or without a passed bot check (#145). When the email can't go, the request is
 * kept all the same, for sendLateConfirmEmails; past an email limit it is kept with no email, which its sender isn't told.
 * Nor is a suspended customer told that theirs is held for that, with no email and no link (#186). One with files isn't
 * held yet: its answer says where they may be uploaded (#199).
 */
export async function sendRequest(deps: RequestDeps, raw: Submission, now = new Date()): Promise<FirstSendResult> {
  const fields = checkFields(raw);
  const chosen = (raw.files ?? []).map(({ name, size }) => ({ name: formFileName(name), size }));
  const wrongFiles = formFileErrors(chosen);
  const right = fields.ok && wrongFiles.length === 0;
  // A bot: it is shown the page a person sees, so it learns nothing.
  if (right && raw.trap) return { ok: true, email: fields.request.senderEmail, delayed: false };
  if (!right || !raw.botCheck) {
    const fieldErrors: RequestErrors = fields.ok ? {} : fields.fieldErrors;
    if (wrongFiles.length > 0) fieldErrors.files = wrongFiles;
    if (!raw.botCheck) fieldErrors.botCheck = NOT_TICKED;
    return { ok: false, fieldErrors };
  }

  if (deps.ip && !(await countSend(deps.regionDb, deps.ip, now))) return { ok: false, problem: TOO_MANY_SENDS };
  const checked = await deps.botCheck(raw.botCheck, deps.ip);
  if (checked === "refused") return { ok: false, fieldErrors: { botCheck: NOT_TICKED } };
  if (checked === "unreachable") return { ok: false, problem: NOT_CHECKED };

  if (chosen.length > 0) {
    try {
      return { ok: false, uploads: await startFormUploads(fileStoreOf(deps), chosen, now) };
    } catch (error) {
      console.error("The file store failed:", deps.workspace.slug, String(error));
      return { ok: false, fieldErrors: { files: [FORM_FILES_NOT_UPLOADED] } };
    }
  }
  const token = newToken();
  const held = await holdRequest(deps.db, fields.request, { id: randomUUID(), token, kept: [] }, now);
  return emailLink(deps, fields.request, held, token);
}

/**
 * The second send of a request with files, once they are uploaded (#199): checks what was really stored, then holds the request
 * with them as sendRequest does one without. pass: from the first send, whose bot check it stands for. It holds one request
 * at most: used again while that is held, it answers as it did the first time.
 */
export async function sendUploadedRequest(deps: RequestDeps, raw: RequestInput & { pass: string }, now = new Date()): Promise<SendResult> {
  const fields = checkFields(raw);
  if (!fields.ok) return fields;
  const files = fileStoreOf(deps);
  const pass = openPass(files, raw.pass, now);
  if (!pass) return { ok: false, fieldErrors: { files: [FORM_FILES_NOT_UPLOADED] } };
  const sentAlready: SendResult = { ok: true, email: fields.request.senderEmail, delayed: false };
  if ((await deps.db.$count(heldMessage, eq(heldMessage.id, pass.heldId))) > 0) return sentAlready;

  const token = newToken();
  let held: HeldRequest | null = null;
  const result = await keepFormFiles(files, pass, async (kept) => {
    held = await holdRequest(deps.db, fields.request, { id: pass.heldId, token, kept }, now);
    return held?.kept ?? null;
  });
  if (!result.ok) return { ok: false, fieldErrors: { files: result.errors } };
  return emailLink(deps, fields.request, held, token);
}

function fileStoreOf({ files }: RequestDeps): FileDeps {
  if (!files) throw new Error("A request with files needs the file store.");
  return files;
}

/** confirm: the email to send its sender, or null when none goes. kept: which of its files are held with it. */
type HeldRequest = { confirm: EmailToSend | null; kept: KeptFile[] };

/** Saves the request, with those of its files that fit in the workspace's storage (#201). Null when one with this ID is held already. */
async function holdRequest(db: WorkspaceDb, request: Request, { id, token, kept: sent }: { id: string; token: string; kept: KeptFile[] }, now: Date): Promise<HeldRequest | null> {
  return db.transaction(async (tx) => {
    const { kept, leftOut } = await whatFits(tx, sent, now);
    const suspendedCustomerId = await suspendedSender(tx, request.senderEmail);
    const why = suspendedCustomerId
      ? heldAsSuspended(suspendedCustomerId, now)
      : { reason: "unconfirmed" as const, tokenHash: hashOf(token), expiresAt: new Date(now.getTime() + REQUEST_FOR_MS) };
    const held = await tx.insert(heldMessage).values({ id, ...request, receivedAt: now, leftOut: leftOut.length > 0 ? leftOut : null, ...why }).onConflictDoNothing({ target: heldMessage.id }).returning({ id: heldMessage.id });
    if (held.length === 0) return null;
    await recordHeldFiles(tx, id, kept);
    return { kept, confirm: suspendedCustomerId ? null : await recordAutomaticEmail(tx, { heldMessageId: id, to: request.senderEmail }, now) };
  });
}

/** Emails a request that was just held its link, if one goes, and says what its sender sees. */
async function emailLink(deps: RequestDeps, { senderEmail: email }: Request, held: HeldRequest | null, token: string): Promise<SendResult> {
  const sent = !held?.confirm || (await sendConfirmEmail(deps, held.confirm, confirmLink(deps.workspace.slug, token)));
  return { ok: true, email, delayed: !sent };
}

export type ConfirmResult =
  /** The request is now ticket #number. email: the sender's address. receipt: to be sent now (sendReceipt), or null past the day's limit. news: to email staff now (sendTicketNews, #154). */
  | { state: "sent"; number: number; email: string; receipt: EmailToSend | null; news: TicketNews }
  | { state: "already"; number: number }
  /** Its sender was suspended since (#186): it waits in the Held list, which nothing tells them (owner, 27 Dec 2026). */
  | { state: "held"; email: string }
  /** An old or unknown link. */
  | { state: "gone" };

/** The request this emailed link is for. The link works while the request's days last (expiresAt). */
const linkedTo = (token: string) => {
  const hash = hashOf(token);
  return or(eq(heldMessage.tokenHash, hash), eq(heldMessage.lateTokenHash, hash));
};

/** Opening the emailed link: the first time makes the ticket, with its files, and its receipt; after that it only says which ticket. A suspended customer's makes none (#186). */
export async function confirmRequest(db: WorkspaceDb, deps: FileDeps, token: string, now = new Date()): Promise<ConfirmResult> {
  return storingFiles(deps, (files) => db.transaction(async (tx) => {
    // Locked, so of two openings at once the second waits and finds the ticket made.
    const found = await lockHeld(tx, linkedTo(token), now);
    if (!found) return { state: "gone" as const };
    const { held, suspendedCustomerId } = found;
    if (held.ticketId) {
      await rememberAddress(tx, held.senderEmail);
      const [{ number }] = await tx.select({ number: ticket.number }).from(ticket).where(eq(ticket.id, held.ticketId));
      return { state: "already" as const, number };
    }
    if (suspendedCustomerId) {
      await rememberAddress(tx, held.senderEmail);
      // Its 14 days count from the first opening.
      if (held.reason === "unconfirmed") {
        await tx.update(heldMessage).set(heldAsSuspended(suspendedCustomerId, now)).where(eq(heldMessage.id, held.id));
      }
      return { state: "held" as const, email: held.senderEmail };
    }
    const { number, receipt, news } = await ticketFromHeld(tx, held, { files, now, suspended: false });
    await rememberAddress(tx, held.senderEmail);
    return { state: "sent" as const, number, email: held.senderEmail, receipt, news };
  }));
}

/** The address that sent this link's request, once it is a ticket: null before that, and for an old or unknown link. */
async function senderOf(db: WorkspaceDb, token: string, now: Date): Promise<string | null> {
  const [found] = await db
    .select({ email: heldMessage.senderEmail })
    .from(heldMessage)
    .where(and(linkedTo(token), gt(heldMessage.expiresAt, now), isNotNull(heldMessage.ticketId)));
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
  deps: Pick<MailDeps, "mailer" | "pause"> & { main: MainDb; workspaces: WorkspaceDirectory },
  now = new Date(),
  forMs = LATE_EMAILS_FOR_MS,
): Promise<number> {
  const until = performance.now() + forMs;
  let sent = 0;
  const ids = (await deps.workspaces.all()).map(({ workspaceId }) => workspaceId);
  if (ids.length === 0) return 0;
  const found = await deps.main
    .select({ id: workspaceList.id, slug: workspaceList.slug, region: workspaceList.dataRegion })
    .from(workspaceList)
    .where(inArray(workspaceList.id, ids));
  for (const { id: workspaceId, slug, region } of found) {
    try {
      const db = await deps.workspaces.open(workspaceId);
      const unsent = await unsentConfirmEmails(db, now);
      if (unsent.length === 0) continue;
      const workspace = { ...(await settingsOf(db)), slug, region };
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
