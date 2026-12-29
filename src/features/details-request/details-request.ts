// "Ask for details" (#202, baseline §1k, §1l): a staff member emails a customer who has written, and has no phone number
// saved, a link to a form for it, and for their name when it is missing. The link works for 7 days, until their details
// are saved, so a mail scanner that opens it can't use it up. The form never shows, nor replaces, anything saved.
// The staff side takes the signed-in staff member's own workspace database (requireWorkspace), the customer's that of
// the subdomain the page is at (requirePublicWorkspace), so a link works only there.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { customer, outgoingEmail } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId, NAME_MAX, type Customer } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { DAILY_EMAIL_LIMIT } from "@/features/customer-email/daily-limit";
import { detailsAskedAt, recordDetailsEmail, sendDetailsEmail, type MailDeps } from "@/features/customer-email/customer-email";
import { INVALID_PHONE, parsePhone } from "@/lib/phone";

/** How long the link works, and how long until the customer can be asked again. */
const ASK_FOR_MS = 7 * 24 * 60 * 60 * 1000;
const lastAsksFrom = (now: Date) => new Date(now.getTime() - ASK_FOR_MS);

const NOT_SENT = "The email couldn't be sent. Try again.";
const LIMIT_USED_UP = `Today's limit of ${DAILY_EMAIL_LIMIT} emails is used up. Try again tomorrow.`;

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Whether a customer's name is missing: none, or the start of their address, which an email that gives no name is saved
 * with (#148). That is in lower case, so a "Tom" at tom@example.com gave his own.
 */
const isNameMissing = ({ name, email }: Pick<Customer, "name" | "email">) => !name || name === email.toLowerCase().split("@")[0];

/** Whether this customer can be asked: no number yet, not suspended, not the sample customer, and the address is known to be theirs. */
const canBeAsked = ({ phone, suspendedAt, email, knownEmail }: Customer) =>
  !phone && !suspendedAt && !isSampleCustomer(email) && knownEmail === email.toLowerCase();

/** What stands in the button's place on the customer's page and in the ticket's panel: the button with its help, or when they were asked. */
export type DetailsAsk = { help: string } | { asked: string };

/** Null when there is nothing to show: they can't be asked. */
export async function detailsAsk(db: WorkspaceDb, customerId: string, timezone: string, now = new Date()): Promise<DetailsAsk | null> {
  const [found] = await db.select().from(customer).where(eq(customer.id, customerId));
  if (!found || !canBeAsked(found)) return null;
  const askedAt = await detailsAskedAt(db, customerId, lastAsksFrom(now), now);
  if (askedAt) {
    const date = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", year: "numeric" }).format(askedAt);
    return { asked: `Asked for details on ${date}` };
  }
  return {
    help: isNameMissing(found)
      ? `Emails ${found.email} a link to add their name and phone number.`
      : `Emails ${found.name!.trim().split(/\s+/)[0]} a link to add their phone number.`,
  };
}

/**
 * "Ask for details", for any staff member: emails the customer their link. error: why it didn't go, and then they can be
 * asked again. Nothing is sent, with no error, to one who can't be asked or was asked in the last 7 days, by another tab
 * say: the page, drawn again, shows that. Two presses at once give one email.
 */
export async function askForDetails(deps: MailDeps, customerId: string, now = new Date()): Promise<{ error?: string }> {
  if (!isId(customerId)) return {};
  const token = randomBytes(32).toString("base64url");
  const recorded = await deps.db.transaction(async (tx) => {
    // Locked, so of two presses at once the second waits and finds the first one's email.
    const [found] = await tx.select().from(customer).where(eq(customer.id, customerId)).for("no key update");
    if (!found || !canBeAsked(found) || (await detailsAskedAt(tx, customerId, lastAsksFrom(now), now))) return null;
    const email = await recordDetailsEmail(tx, { customerId, to: found.email.toLowerCase(), detailsTokenHash: hashOf(token) }, now);
    return { email, asksName: isNameMissing(found) };
  });
  if (!recorded) return {};
  if (!recorded.email) return { error: LIMIT_USED_UP };
  const link = `${workspaceOrigin(deps.workspace.slug, deployment())}/details?token=${token}`;
  return (await sendDetailsEmail(deps, recorded.email, { link, asksName: recorded.asksName })) ? {} : { error: NOT_SENT };
}

/**
 * The customer this link asks, or null when it no longer works: old or unknown, their details were saved, by them or by
 * staff, or their address has changed since, as someone else may have the old mailbox (owner, 28 Dec 2026). A suspended
 * customer's still works, and doesn't tell them they are suspended (owner, 28 Dec 2026). Locked in saveDetails.
 */
async function askedBy(db: Pick<WorkspaceDb, "select">, token: string, now: Date, lock = false): Promise<Customer | null> {
  const query = db
    .select({ customer })
    .from(outgoingEmail)
    .innerJoin(customer, eq(outgoingEmail.customerId, customer.id))
    .where(
      and(
        eq(outgoingEmail.detailsTokenHash, hashOf(token)),
        gt(outgoingEmail.attemptedAt, lastAsksFrom(now)),
        eq(outgoingEmail.to, sql`lower(${customer.email})`),
        isNull(customer.phone),
      ),
    );
  const [found] = await (lock ? query.for("no key update", { of: customer }) : query);
  return found?.customer ?? null;
}

/** What the opened link's form asks for, or null when the link no longer works. Opening it changes nothing. */
export async function openDetailsLink(db: WorkspaceDb, token: string, now = new Date()): Promise<{ asksName: boolean } | null> {
  const found = await askedBy(db, token, now);
  return found && { asksName: isNameMissing(found) };
}

export type DetailsInput = { name: string; country: string; number: string };
export type DetailsErrors = { name?: string; number?: string };
export type SaveDetailsResult = { state: "saved" } | { state: "invalid"; fieldErrors: DetailsErrors } | { state: "gone" };

/**
 * "Save details": saves the phone number, and the name only while it is missing, then ends every link this customer was
 * sent. Every bad field gets its message, and then nothing is saved.
 */
export async function saveDetails(db: WorkspaceDb, token: string, raw: DetailsInput, now = new Date()): Promise<SaveDetailsResult> {
  return db.transaction(async (tx) => {
    const found = await askedBy(tx, token, now, true);
    if (!found) return { state: "gone" as const };
    const fieldErrors: DetailsErrors = {};
    const asksName = isNameMissing(found);
    const name = raw.name.trim();
    if (asksName && !name) fieldErrors.name = "Enter your name";
    else if (asksName && name.length > NAME_MAX) fieldErrors.name = "Use 100 characters or fewer";
    const phone = parsePhone(raw.country, raw.number);
    if (!phone.ok) fieldErrors.number = INVALID_PHONE;
    else if (!phone.phone) fieldErrors.number = "Enter a phone number";
    if (fieldErrors.name || !phone.ok || !phone.phone) return { state: "invalid" as const, fieldErrors };
    await tx
      .update(customer)
      .set({ phone: phone.phone, ...(asksName && { name }), updatedAt: now })
      .where(eq(customer.id, found.id));
    await tx.update(outgoingEmail).set({ detailsTokenHash: null }).where(eq(outgoingEmail.customerId, found.id));
    return { state: "saved" as const };
  });
}
