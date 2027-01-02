// A customer's forgotten password (#483, docs/requirements/later/portal.md "Forgot password"). It works as the staff reset does
// (src/features/auth/password-reset.ts) and shares nothing with it but the password rule (ADR 0015). Asking always gets the same answer, so
// it never tells who has a login. Better Auth keeps the links and does the reset; one email a minute, and only the newest link
// working, are ours.
import { isAPIError } from "better-auth/api";
import { and, eq, isNull, lte, ne, or } from "drizzle-orm";
import { customer, customerLogin, customerVerification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { loginEmail } from "@/features/auth/login-email";
import { leakedPasswordError, newPassword } from "@/features/auth/password-rule";
import { recordLoginReset, send, type Sender } from "@/features/customer-email/customer-email";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import type { LeakedPasswords } from "@/lib/leaked-passwords";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { newSecret } from "./customer-logins";
import { customerResetPresses } from "./ip-limit";
import { endLock } from "./lockout";
import { customerToEmail } from "./may-be-emailed";

/** How long the emailed link works. */
const RESET_LINK_MS = 60 * 60 * 1000;
/** How long a login waits for its next email. */
const RESET_EMAIL_WAIT_MS = 60 * 1000;

/** How Better Auth names a reset link, whose value is the login's ID. */
const resetId = (token: string) => `reset-password:${token}`;

export type RequestResetResult = { ok: true } | { ok: false; fieldErrors: { email: string } } | { ok: false; reason: "too-many" };

/**
 * Emails a login its link. For an email without a login, a suspended customer, the sample customer, within a minute of the last email
 * and past the day's limit (#481), the answer is the same and nothing is sent.
 * afterwards: runs the work once the answer has gone, so that the time it takes doesn't tell which.
 * ip: the browser's IP address, for the limit per address (#555). Without one, that limit doesn't apply.
 */
export async function requestPasswordReset(
  { by, auth, ip, afterwards = (work) => work() }: {
    by: Sender;
    auth: CustomerAuth;
    ip?: string | null;
    afterwards?: (work: () => Promise<void>) => void | Promise<void>;
  },
  input: { email: string },
): Promise<RequestResetResult> {
  const email = loginEmail.safeParse(input.email);
  if (!email.success) return { ok: false, fieldErrors: { email: email.error.issues[0].message } };
  if (ip && !(await customerResetPresses.count(by.db, ip, new Date()))) return { ok: false, reason: "too-many" };
  await afterwards(() => emailResetLink(by, auth, email.data));
  return { ok: true };
}

/** The newest email's link is the only one that works, from when that email has gone: one that couldn't be sent changes nothing. */
async function emailResetLink(by: Sender, auth: CustomerAuth, address: string): Promise<void> {
  const claimed = await claimResetEmail(by, address);
  if (!claimed) return;
  const { loginId, email } = claimed;
  const token = newSecret();
  const { internalAdapter } = await auth.$context;
  // Null only when a database hook refuses it, and there is none.
  const link = (await internalAdapter.createVerificationValue({ identifier: resetId(token), value: loginId, expiresAt: new Date(Date.now() + RESET_LINK_MS) }))!;
  const sent = await send(by, email, { link: `${workspaceOrigin(by.workspace.slug, deployment())}/portal/reset-password?token=${token}` });
  if (sent) {
    await by.db.delete(customerVerification).where(and(eq(customerVerification.value, loginId), ne(customerVerification.id, link.id)));
  } else {
    await by.db.delete(customerVerification).where(eq(customerVerification.id, link.id));
    await by.db.update(customerLogin).set({ resetEmailSentAt: null }).where(eq(customerLogin.id, loginId));
  }
}

/** The login with this address and its email, recorded, if one may go now. Two presses at once get one: the login's row is locked. */
async function claimResetEmail(by: Sender, address: string) {
  const now = new Date();
  const waited = lte(customerLogin.resetEmailSentAt, new Date(now.getTime() - RESET_EMAIL_WAIT_MS));
  return by.db.transaction(async (tx) => {
    const [login] = await tx
      .select({ id: customerLogin.id })
      .from(customerLogin)
      .innerJoin(customer, customerToEmail)
      .where(and(eq(customerLogin.email, address), or(isNull(customerLogin.resetEmailSentAt), waited)))
      .for("update", { of: customerLogin });
    if (!login) return null;
    const email = await recordLoginReset(tx, address, now);
    if (email.refused) return null;
    await tx.update(customerLogin).set({ resetEmailSentAt: now }).where(eq(customerLogin.id, login.id));
    return { loginId: login.id, email };
  });
}

/** The login that a reset link is for, while it works: not used, too old or replaced, nor of a login that has ended (./end-login). */
async function loginIdForLink(auth: CustomerAuth, token: string): Promise<string | null> {
  if (!token) return null;
  const { internalAdapter } = await auth.$context;
  const found = await internalAdapter.findVerificationValue(resetId(token));
  if (!found || found.expiresAt < new Date()) return null;
  // One that was asked for as the login ended can be kept after it.
  return (await internalAdapter.findUserById(found.value)) ? found.value : null;
}

export async function resetLinkWorks({ auth }: { auth: CustomerAuth }, token: string): Promise<boolean> {
  return (await loginIdForLink(auth, token)) !== null;
}

export type ResetResult = { ok: true } | { ok: false; reason: "invalid-link" } | { ok: false; fieldErrors: { password: string } };

/** Changes the login's password, ends its lock if it has one, signs out every browser it is signed in on, then signs this one in. A refused password leaves the link working. */
export async function resetPassword(
  { db, auth, headers, leakedPasswords }: { db: WorkspaceDb; auth: CustomerAuth; headers?: Headers; leakedPasswords: LeakedPasswords },
  input: { token: string; password: string },
): Promise<ResetResult> {
  const loginId = await loginIdForLink(auth, input.token);
  if (!loginId) return { ok: false, reason: "invalid-link" };
  const password = newPassword.safeParse(input.password);
  if (!password.success) return { ok: false, fieldErrors: { password: password.error.issues[0].message } };
  const leaked = await leakedPasswordError(leakedPasswords, password.data);
  if (leaked) return { ok: false, fieldErrors: { password: leaked } };
  try {
    // All of it or none: if any part fails, the old password still works with its sessions, and the link too (#453). Better Auth's own
    // transaction can't take the end of a lock in (#485), so it works inside ours here, as a setup for this one call.
    await db.transaction(async (tx) => {
      // A sign-in with the old password can't add its session until this is over, as a session refers to this row: then it finds the new
      // password (signIn). One added before is there to be signed out (#554).
      await tx.select({ id: customerLogin.id }).from(customerLogin).where(eq(customerLogin.id, loginId)).for("update");
      await createCustomerAuth(tx, { nextjs: false }).api.resetPassword({ body: { token: input.token, newPassword: password.data } });
      await endLock(tx, loginId);
    });
  } catch (error) {
    // Used, replaced or expired in the moment since the check above.
    if (isAPIError(error)) return { ok: false, reason: "invalid-link" };
    throw error;
  }
  await auth.api.openSession({ body: { userId: loginId }, headers });
  return { ok: true };
}
