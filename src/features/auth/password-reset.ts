// Forgot password (#10, IAM-01). Asking always gets the same answer, so it never reveals who has an account.
// The emailed link works once, for 60 minutes. The new password follows the sign-up rule, leaked-password check included (#9). A reset signs out every
// session (Better Auth's revokeSessionsOnPasswordReset), ends a lockout (#11) and then signs this browser in.
import { isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";
import type { Auth } from "@/lib/auth";
import { clearWrongPasswords } from "./lockout";
import { leakedPasswordError, newPassword } from "./password-rule";

const emailInput = z.email({ error: "Enter a valid email address" }).trim().toLowerCase();

export type RequestResetResult = { ok: true } | { ok: false; fieldErrors: { email: string } };

export async function requestPasswordReset(deps: { auth: Auth }, input: { email: string }): Promise<RequestResetResult> {
  const parsed = emailInput.safeParse(input.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  // Answers the same, and takes about as long, whether or not the email has an account.
  await deps.auth.api.requestPasswordReset({ body: { email: parsed.data } });
  return { ok: true };
}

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
  | { ok: true; email: string; verified: boolean }
  | { ok: false; reason: "invalid-link" }
  | { ok: false; fieldErrors: { password: string } };

export async function resetPassword(
  deps: { auth: Auth; db: Db; headers?: Headers },
  input: { token: string; password: string },
): Promise<ResetResult> {
  const userId = await userIdForLink(deps.auth, input.token);
  if (!userId) return { ok: false, reason: "invalid-link" };
  const parsed = newPassword.safeParse(input.password);
  if (!parsed.success) return { ok: false, fieldErrors: { password: parsed.error.issues[0].message } };
  const leaked = await leakedPasswordError(deps.auth, parsed.data);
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
  // Sign this browser in. An unverified account gets the restricted session that reaches only the holding page.
  const signedIn = await deps.auth.api.signInEmail({
    body: { email: person.email, password: parsed.data },
    headers: deps.headers,
  });
  return { ok: true, email: person.email, verified: signedIn.user.emailVerified };
}
