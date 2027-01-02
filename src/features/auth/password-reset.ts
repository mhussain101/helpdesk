// Forgot password (#10, IAM-01). Asking always gets the same answer, so it never reveals who has an account.
// It is about one login, the one at this subdomain's workspace (#215): the same email's login elsewhere is untouched.
// The emailed link works once, for 60 minutes, until a newer one is sent. The new password follows the sign-up rule,
// leaked-password check included (#9). A reset signs out every session (Better Auth's revokeSessionsOnPasswordReset), ends a
// lockout (#11) and then signs this browser in.
import { isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { staffResetPressByIp, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { Auth } from "@/lib/auth";
import { ipLimit } from "@/lib/ip-limit";
import { loginEmail } from "./login-email";
import { clearWrongPasswords } from "./lockout";
import { leakedPasswordError, newPassword } from "./password-rule";
import { claimResetEmail, resetId } from "./reset-emails";
import { endSessionsForReset } from "./sign-in-audit";

/**
 * At most 5 presses an hour from one IP address with a valid email, whether or not one goes, or the limit would tell who has an account
 * (#555). Unlike the other staff limits it is counted in the workspace's own database, so for each workspace by itself.
 */
const resetPresses = ipLimit(staffResetPressByIp, { countColumn: "presses", atMost: 5, withinMs: 60 * 60_000 });

export type RequestResetResult = { ok: true } | { ok: false; fieldErrors: { email: string } } | { ok: false; reason: "too-many" };

/**
 * workspace: null at a subdomain with no staff yet, an unfinished sign-up's. There, for an email with no login, and within
 * a minute of the last email (./reset-emails), the answer is the same and nothing is sent.
 * afterwards: runs the work once the answer has gone, so that the time it takes doesn't tell who has an account.
 * ip: the browser's IP address, for the limit per address. Without one, that limit doesn't apply.
 */
export async function requestPasswordReset(
  { workspace, ip, afterwards = (work) => work() }: {
    workspace: { auth: Auth; db: WorkspaceDb } | null;
    ip?: string | null;
    afterwards?: (work: () => Promise<void>) => void | Promise<void>;
  },
  input: { email: string },
): Promise<RequestResetResult> {
  const parsed = loginEmail.safeParse(input.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;
  if (workspace) {
    if (ip && !(await resetPresses.count(workspace.db, ip, new Date()))) return { ok: false, reason: "too-many" };
    await afterwards(async () => {
      if (await claimResetEmail(workspace.db, email)) await workspace.auth.api.requestPasswordReset({ body: { email } });
    });
  }
  return { ok: true };
}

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
    // Uses the link up, signs out every session, then changes the password, in that order but not in one transaction (createAuth
    // doesn't turn the adapter's on). If the sign-out or the change fails, the old password still works and the person needs a new
    // link (#453). The "Signed out: password reset" lines are written last: if that fails, the reset is done all the same.
    await deps.auth.api.resetPassword({ body: { token: input.token, newPassword: parsed.data } });
  } catch (error) {
    // Used or expired in the moment since the check above.
    if (isAPIError(error)) return { ok: false, reason: "invalid-link" };
    throw error;
  }
  // Again, now that the new password is there: a sign-in with the old one may have added its session since the sign-outs above. One that
  // adds it later finds the new password, and is refused (src/lib/auth.ts) (#554). If this fails, the new password stands all the same.
  await endSessionsForReset(deps.db, { userId });
  // A reset ends any lock and restarts the wrong-password count (#11), so the sign-in below works.
  await clearWrongPasswords(deps.db, { userId });
  // Sign this browser in.
  await deps.auth.api.signInEmail({
    body: { email: person.email, password: parsed.data },
    headers: deps.headers,
  });
  return { ok: true };
}
