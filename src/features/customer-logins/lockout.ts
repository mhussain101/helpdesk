// A customer's login locks for 15 minutes after 5 wrong passwords in a row (#485, docs/requirements/later/portal.md "Sign-in protection"). It
// is the staff rule (src/features/auth/lockout.ts) written for customers, and shares nothing with it (ADR 0015). While a login is locked nothing
// changes: every try is refused, none is counted, and the 15 minutes don't start again.
import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { customer, customerLogin } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { recordLoginLocked, send, type Sender } from "@/features/customer-email/customer-email";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { customerToEmail } from "./may-be-emailed";

const WRONG_PASSWORDS_TO_LOCK = 5;
const LOCK_MS = 15 * 60 * 1000;

const notLocked = (now: Date) => or(isNull(customerLogin.lockedUntil), lte(customerLogin.lockedUntil, now));

/** email: in lower case, here and below. False too for an address without a login. */
export async function isLocked(db: WorkspaceDb, email: string): Promise<boolean> {
  return (await db.$count(customerLogin, and(eq(customerLogin.email, email), gt(customerLogin.lockedUntil, new Date())))) > 0;
}

/**
 * Counts a wrong password for the login with this address, if there is one and it isn't locked. One statement, so that of several tries at
 * once only one locks it. A lock that has ended starts the count again.
 * login: whether there is one. locked: whether it is locked now. newLock: the login's ID when this try locked it, for emailLocked; else null.
 */
export async function countWrongPassword(db: WorkspaceDb, email: string): Promise<{ login: boolean; locked: boolean; newLock: string | null }> {
  const now = new Date();
  const until = new Date(now.getTime() + LOCK_MS);
  const count = sql`case when ${customerLogin.lockedUntil} is null then ${customerLogin.wrongPasswords} + 1 else 1 end`;
  const [counted] = await db
    .update(customerLogin)
    .set({
      wrongPasswords: count,
      lockedUntil: sql`case when ${count} >= ${WRONG_PASSWORDS_TO_LOCK} then ${until.toISOString()}::timestamptz end`,
    })
    .where(and(eq(customerLogin.email, email), notLocked(now)))
    .returning({ id: customerLogin.id, lockedUntil: customerLogin.lockedUntil });
  // No login, or other tries at this moment locked it. Then this one says so too: answered "wrong", it would tell the right password apart.
  if (!counted) {
    const locked = await isLocked(db, email);
    return { login: locked, locked, newLock: null };
  }
  return counted.lockedUntil ? { login: true, locked: true, newLock: counted.id } : { login: true, locked: false, newLock: null };
}

/** The right password: the count starts again. False when the login was locked while the password was being checked: then it doesn't count. */
export async function clearWrongPasswords(db: WorkspaceDb, email: string): Promise<boolean> {
  const cleared = await db
    .update(customerLogin)
    .set({ wrongPasswords: 0, lockedUntil: null })
    .where(and(eq(customerLogin.email, email), notLocked(new Date())))
    .returning({ id: customerLogin.id });
  return cleared.length > 0;
}

/** A new password was chosen by the emailed link: a lock ends and the count starts again. */
export async function endLock(db: Pick<WorkspaceDb, "update">, loginId: string): Promise<void> {
  await db.update(customerLogin).set({ wrongPasswords: 0, lockedUntil: null }).where(eq(customerLogin.id, loginId));
}

/**
 * Emails a customer that their login was locked. Nothing goes past the day's limit (#481), nor to who may not be emailed. loginId: what
 * signIn gives as newLock. Call it once the page has answered: the lock stands whether or not this can be sent, and its time would tell.
 */
export async function emailLocked(by: Sender, loginId: string): Promise<void> {
  const email = await by.db.transaction(async (tx) => {
    const [login] = await tx.select({ email: customerLogin.email }).from(customerLogin).innerJoin(customer, customerToEmail).where(eq(customerLogin.id, loginId));
    return login ? recordLoginLocked(tx, login.email, new Date()) : null;
  });
  if (email) await send(by, email, { link: `${workspaceOrigin(by.workspace.slug, deployment())}/portal/forgot-password` });
}
