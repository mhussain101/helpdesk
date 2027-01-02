// When the customer sign-up page's emails may go (#486, docs/requirements/later/portal.md "Their limits"): "Send the email again" is there one
// minute after each email, and an address gets at most 3 in any 24 hours, whichever sign-up each was for. It is the staff rule
// (src/features/auth/verification-email.ts) written for customers, and shares nothing with it (ADR 0015).
//
// An email counts once it is asked for, before anything looks up whose address it is. So the page is the same for an address with a login,
// for one without, for a suspended customer's, and past the day's 200 emails, and what it says tells nobody which.
import { eq, sql } from "drizzle-orm";
import { customerSignUpEmails } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

/** How long an address waits for its next email from "Send the email again". */
export const SIGN_UP_EMAIL_WAIT_MS = 60 * 1000;
const EMAILS_PER_ADDRESS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** wait: for this many milliseconds more. They are counted from now, as a browser's clock can be wrong. */
export type NextSignUpEmail = { state: "ready" } | { state: "wait"; ms: number } | { state: "limit" };

const SENT_AT = sql.raw(`"customer_sign_up_emails"."sent_at"`);
const before = (now: Date, ms: number) => sql`${new Date(now.getTime() - ms).toISOString()}::timestamptz`;

/** Whether one more email may be asked for now. email: in lower case, here and below. */
export async function nextSignUpEmail(db: WorkspaceDb, email: string): Promise<NextSignUpEmail> {
  const [found] = await db.select({ sentAt: customerSignUpEmails.sentAt }).from(customerSignUpEmails).where(eq(customerSignUpEmails.email, email));
  const ages = (found?.sentAt ?? []).map((sentAt) => Date.now() - sentAt.getTime()).filter((age) => age < DAY_MS);
  if (ages.length >= EMAILS_PER_ADDRESS) return { state: "limit" };
  const ms = SIGN_UP_EMAIL_WAIT_MS - Math.min(...ages);
  return ms > 0 ? { state: "wait", ms } : { state: "ready" };
}

/**
 * Counts one more email to this address, if it may go now, and says whether it may. One statement, so that several at the same moment can't
 * pass the limit together; its conditions are nextSignUpEmail's.
 * wait: false for a sign-up's first email, which has the limit but no minute to wait.
 */
export async function countSignUpEmail(db: WorkspaceDb, email: string, { wait }: { wait: boolean }): Promise<boolean> {
  const now = new Date();
  const dayAgo = before(now, DAY_MS);
  // Only when it waits: a server whose clock is ahead may have counted one that is later than now.
  const waited = wait ? sql`and not (${before(now, SIGN_UP_EMAIL_WAIT_MS)} < any(${SENT_AT}))` : sql``;
  const counted = await db
    .insert(customerSignUpEmails)
    .values({ email, sentAt: [now] })
    .onConflictDoUpdate({
      target: customerSignUpEmails.email,
      set: { sentAt: sql`array(select t from unnest(${SENT_AT}) t where t > ${dayAgo}) || ${before(now, 0)}` },
      setWhere: sql`(select count(*) from unnest(${SENT_AT}) t where t > ${dayAgo}) < ${EMAILS_PER_ADDRESS} ${waited}`,
    })
    .returning({ email: customerSignUpEmails.email });
  await forgetQuietAddresses(db);
  return counted.length > 0;
}

/** Deletes the addresses with no email in the last 24 hours. Every count does; the daily job (./daily-cleanup) takes what the last one left. */
export async function forgetQuietAddresses(db: WorkspaceDb): Promise<void> {
  await db.delete(customerSignUpEmails).where(sql`not (${before(new Date(), DAY_MS)} < any(${SENT_AT}))`);
}
