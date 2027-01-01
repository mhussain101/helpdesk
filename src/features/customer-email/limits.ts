// How many emails a workspace sends its customers in a day. At most 100 that staff send (#143): replies, one for each person a
// reply goes to (#192), and "Ask for details" (#202). That protects the shared domain from someone who signs up to send spam.
// From the workspace's own reply address it is 1,000 (#206).
// The web form's confirm email and the receipt (#144) go by themselves and have their own limits (#145): 200 a day together,
// and 3 confirm emails to one address in 24 hours.
// Those about customers' logins have 200 a day of their own (#481), so that neither flood stops the other's emails.
import { and, eq, gt, gte, inArray, sql, type SQL } from "drizzle-orm";
import { outgoingEmail, workspaceIdentity } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { startOfDay } from "@/lib/start-of-day";
import { DAILY_EMAIL_LIMIT, REPLY_ADDRESS_DAILY_LIMIT } from "./daily-limit";
import { replyAddressOf } from "./reply-address";
import { notPastLimit, wentOrGoing, type Kind } from "./states";

const AUTOMATIC: Kind[] = ["confirm", "receipt"];
/** Those a staff member sends, which share the day's limit. */
const BY_STAFF: Kind[] = ["reply", "details"];
/** Those about a customer's login, whoever caused them (decision 145), which share a limit. A new kind joins it here. */
const ABOUT_LOGINS: Kind[] = ["login_confirm"];

/** How many confirm emails and receipts together go in a day (#145), apart from the replies. */
const AUTOMATIC_EMAIL_LIMIT = 200;
/** How many emails about customers' logins go in a day (#481), apart from all others. */
const LOGIN_EMAIL_LIMIT = 200;
/** How many confirm emails one address is sent in any 24 hours (#145). */
const CONFIRM_EMAILS_PER_ADDRESS = 3;

/**
 * How many emails of these kinds, one for each person they are to, were set to be sent today, of those worth counting (wentOrGoing or
 * notPastLimit). One sent again counts once, on the day it went.
 */
async function countToday(db: Pick<WorkspaceDb, "select">, kinds: Kind[], counting: SQL | undefined, now: Date): Promise<number> {
  const [{ people }] = await db
    .select({ people: sql<number>`coalesce(sum(1 + cardinality(${outgoingEmail.cc})), 0)::int` })
    .from(outgoingEmail)
    .where(and(inArray(outgoingEmail.kind, kinds), gte(outgoingEmail.attemptedAt, startOfDay(now)), counting));
  return people;
}

/** How many of the day's emails by staff (replies, and "Ask for details") are used up, and how many there are. One that couldn't be sent doesn't count. */
export async function emailsToday(db: Pick<WorkspaceDb, "select">, now = new Date()): Promise<{ used: number; limit: number }> {
  const used = await countToday(db, BY_STAFF, wentOrGoing(now), now);
  return { used, limit: (await replyAddressOf(db)) ? REPLY_ADDRESS_DAILY_LIMIT : DAILY_EMAIL_LIMIT };
}

/**
 * Locks the workspace's one identity row, used here only as a lock, until the transaction ends: emails recorded at the
 * same moment are counted one after another and can't pass a limit together. Take it after any other lock.
 */
async function lockCounts(tx: Pick<WorkspaceDb, "select">): Promise<void> {
  await tx.select().from(workspaceIdentity).for("update");
}

/** The state of an email by staff to this many people that is to be sent now: "limit" when fewer of today's emails are left, and then how many (#192), of how many. */
export async function lockAndCheckRoom(tx: Pick<WorkspaceDb, "select">, people: number, now: Date): Promise<{ state: "sending" | "limit"; left: number | null; dayLimit: number | null }> {
  await lockCounts(tx);
  const { used, limit } = await emailsToday(tx, now);
  const left = Math.max(0, limit - used);
  return left < people ? { state: "limit", left, dayLimit: limit } : { state: "sending", left: null, dayLimit: null };
}

/**
 * Whether one more confirm email or receipt can go today and, for a confirm email, to this address (#145).
 * counting: which earlier ones count towards the limits. For a new request, those still
 * to go too (notPastLimit), as the daily job will send them; for the daily job, which is sending one of those, only
 * those that went (wentOrGoing).
 */
export async function lockAndCheckAutomaticRoom(
  tx: Pick<WorkspaceDb, "select" | "$count">,
  email: { kind: "confirm" | "receipt"; to: string },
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

/** Whether one more email about a customer's login can go today (#481). One that failed counts, as for a new automatic email. */
export async function lockAndCheckLoginRoom(tx: Pick<WorkspaceDb, "select">, now: Date): Promise<boolean> {
  await lockCounts(tx);
  return (await countToday(tx, ABOUT_LOGINS, notPastLimit(), now)) < LOGIN_EMAIL_LIMIT;
}
