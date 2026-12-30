// Forgot password (#10, IAM-01). Asking always gets the same answer, so it never reveals who has an account.
// It is about one login, the one at this subdomain's workspace (#215): the same email's login elsewhere is untouched.
// The emailed link works once, for 60 minutes, until a newer one is sent. The new password follows the sign-up rule, leaked-password check included (#9). A reset signs out every
// session (Better Auth's revokeSessionsOnPasswordReset), ends a lockout (#11) and then signs this browser in.
import { isAPIError } from "better-auth/api";
import { and, eq, isNull, like, lte, or } from "drizzle-orm";
import { user, verification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { Auth } from "@/lib/auth";
import { emailInput } from "./email-input";
import { clearWrongPasswords } from "./lockout";
import { leakedPasswordError, newPassword } from "./password-rule";

/** At least this long between two reset emails to one login (#343). */
const RESET_EMAIL_WAIT_MS = 60 * 1000;

export type RequestResetResult = { ok: true } | { ok: false; fieldErrors: { email: string } };

/**
 * workspace: null at a subdomain with no staff yet, an unfinished sign-up's. There, for an email with no login, and within
 * a minute of the last email, the answer is the same and nothing is sent.
 */
export async function requestPasswordReset(
  { workspace }: { workspace: { auth: Auth; db: WorkspaceDb } | null },
  input: { email: string },
): Promise<RequestResetResult> {
  const parsed = emailInput.safeParse(input.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;
  if (!workspace) return { ok: true };
  const { auth, db } = workspace;
  const userId = await claimResetEmail(db, email);
  if (!userId) return { ok: true };
  // Only the newest link works.
  await db.delete(verification).where(and(eq(verification.value, userId), like(verification.identifier, resetId("%"))));
  await auth.api.requestPasswordReset({ body: { email } });
  return { ok: true };
}

/** The login that may be emailed a reset link now, or null. One statement, so two presses at once can't both get one. */
async function claimResetEmail(db: WorkspaceDb, email: string): Promise<string | null> {
  const now = new Date();
  const waited = lte(user.resetEmailSentAt, new Date(now.getTime() - RESET_EMAIL_WAIT_MS));
  const [claimed] = await db
    .update(user)
    .set({ resetEmailSentAt: now })
    .where(and(eq(user.email, email), or(isNull(user.resetEmailSentAt), waited)))
    .returning({ id: user.id });
  return claimed?.id ?? null;
}

/** How Better Auth names a reset link's row. */
const resetId = (token: string) => `reset-password:${token}`;

/** The account a reset link is for, while the link works (unused and under 60 minutes old). */
async function userIdForLink(auth: Auth, token: string): Promise<string | null> {
  if (!token) return null;
  const found = await (await auth.$context).internalAdapter.findVerificationValue(resetId(token));
  return found && found.expiresAt >= new Date() ? found.value : null;
}

export async function resetLinkWorks(deps: { auth: Auth }, token: string): Promise<boolean> {
  return (await userIdForLink(deps.auth, token)) !== null;
}

export type ResetResult =
  | { ok: true }
  | { ok: false; reason: "invalid-link" }
  | { ok: false; fieldErrors: { password: string } };

export async function resetPassword(
  deps: { auth: Auth; db: WorkspaceDb; headers?: Headers },
  input: { token: string; password: string },
): Promise<ResetResult> {
  const userId = await userIdForLink(deps.auth, input.token);
  if (!userId) return { ok: false, reason: "invalid-link" };
  const parsed = newPassword.safeParse(input.password);
  if (!parsed.success) return { ok: false, fieldErrors: { password: parsed.error.issues[0].message } };
  const isLeaked = async (password: string) => (await deps.auth.api.isLeakedPassword({ body: { password } })).leaked;
  const leaked = await leakedPasswordError({ isLeaked }, parsed.data);
  if (leaked) return { ok: false, fieldErrors: { password: leaked } };

  const [person] = await deps.db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  if (!person) return { ok: false, reason: "invalid-link" };
  try {
    // Uses the link up and signs out every session, in one transaction.
    await deps.auth.api.resetPassword({ body: { token: input.token, newPassword: parsed.data } });
  } catch (error) {
    // Used or expired in the moment since the check above.
    if (isAPIError(error)) return { ok: false, reason: "invalid-link" };
    throw error;
  }
  // A reset ends any lock and restarts the wrong-password count (#11), so the sign-in below works.
  await clearWrongPasswords(deps.db, { userId });
  // Sign this browser in.
  await deps.auth.api.signInEmail({
    body: { email: person.email, password: parsed.data },
    headers: deps.headers,
  });
  return { ok: true };
}
