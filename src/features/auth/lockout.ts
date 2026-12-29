// Lockout (#11), of one login in its workspace's own database (#215): 5 wrong passwords in a row lock the account for 15 minutes, with an email at each lock.
// While locked, nothing changes: every attempt is refused, the 15 minutes don't restart and nothing is counted.
// When a lock ends, the count starts again at 0. A successful sign-in restarts the count; a reset ends the lock.
// The auth factory calls these before and after every email-and-password sign-in, so Better Auth's own
// /api/auth/sign-in/email can't skip them.
import { and, eq, gt, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { user } from "@/db/workspace-schema";
import type { RegionDbs } from "@/db/client";
import type { WorkspaceDb } from "@/db/workspaces";
import { countStaffEmail } from "@/features/email-counts/staff-emails";
import type { Mailer } from "@/lib/mailer";

export const WRONG_PASSWORDS_TO_LOCK = 5;
export const LOCK_MINUTES = 15;

export const LOCKED_CODE = "ACCOUNT_LOCKED";

/** Whether the account for this email is locked now. Also clears a lock that has ended, so the count restarts. */
export async function isLocked(db: WorkspaceDb, email: string): Promise<boolean> {
  const now = new Date();
  await db
    .update(user)
    .set({ failedSignIns: 0, lockedUntil: null })
    .where(and(eq(user.email, email), isNotNull(user.lockedUntil), lte(user.lockedUntil, now)));
  const [found] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.email, email), gt(user.lockedUntil, now)));
  return Boolean(found);
}

/**
 * Counts one wrong password. Returns true if it locked the account, and then sends the lock email.
 * regionDbs, workspace: for counting that email (#287); it goes from the workspace's data region. The count and the lock are one atomic update, so two attempts at once can't both lock or both slip past.
 */
export async function countWrongPassword(
  deps: { db: WorkspaceDb; regionDbs: RegionDbs; workspace: { id: string; region: string }; mailer: Mailer; resetPageLink: string },
  email: string,
): Promise<boolean> {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60 * 1000);
  const [row] = await deps.db
    .update(user)
    .set({
      failedSignIns: sql`${user.failedSignIns} + 1`,
      lockedUntil: sql`case when ${user.failedSignIns} + 1 >= ${WRONG_PASSWORDS_TO_LOCK} then ${lockedUntil.toISOString()}::timestamptz else null end`,
    })
    // Not while locked: attempts during a lock are not counted. (The clock is the app's, not the database's.)
    .where(and(eq(user.email, email), or(isNull(user.lockedUntil), lte(user.lockedUntil, now))))
    .returning({ lockedUntil: user.lockedUntil });
  if (!row?.lockedUntil) return false;
  const { id } = await deps.mailer.send({
    to: email,
    region: deps.workspace.region,
    subject: "Your account was locked",
    text: `Someone entered the wrong password for your account ${WRONG_PASSWORDS_TO_LOCK} times, so we locked it for ${LOCK_MINUTES} minutes. If this wasn't you, reset your password:\n\n${deps.resetPageLink}`,
    html: `<p>Someone entered the wrong password for your account ${WRONG_PASSWORDS_TO_LOCK} times, so we locked it for ${LOCK_MINUTES} minutes. If this wasn't you, reset your password:</p><p><a href="${deps.resetPageLink}">Reset your password</a></p>`,
  });
  await countStaffEmail(deps, "account", id);
  return true;
}

/** A successful sign-in or a password reset: the count restarts and any lock ends. */
export async function clearWrongPasswords(db: WorkspaceDb, where: { email: string } | { userId: string }): Promise<void> {
  await db
    .update(user)
    .set({ failedSignIns: 0, lockedUntil: null })
    .where("email" in where ? eq(user.email, where.email) : eq(user.id, where.userId));
}
