// Signing in with email and password (#11). Any wrong email or password gets one answer; a locked account gets
// another, which offers a password reset; an IP address with too many failures gets a third (#12). The lock and the
// per-IP limit are kept by the auth factory's hooks (see ./lockout and ./ip-limit).
// At a workspace's subdomain only its own staff can sign in (#78): their logins are in its own database (#215), so anyone
// else gets the wrong-password answer, even with the right password of another workspace's login, and in the same time:
// Better Auth hashes the password for an unknown email too. It counts as a failed sign-in from their IP address.
// A subdomain held by an unfinished sign-up has no database. Only that sign-up's email and password open a session
// there, a restricted one that reaches only the holding page; everyone else gets the same answer, as slowly (#104).
import { isAPIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user, workspaceList } from "@/db/schema";
import { requestIp, type Auth, type SignUpAuth } from "@/lib/auth";
import { TOO_MANY_TRIES_CODE, countFailedSignIn, isIpBlocked } from "./ip-limit";
import { LOCKED_CODE } from "./lockout";

/** verified: false for an unfinished sign-up's restricted session. */
export type SignInResult = { ok: true; verified: boolean } | { ok: false; error: "wrong" | "locked" | "too-many" };

/** accounts: the shared database. staffAuth: the logins of the workspace at this subdomain, or null when it has no database. */
type Deps = { accounts: Db; signUpAuth: SignUpAuth; staffAuth: Auth | null; subdomain: string; headers?: Headers };

export async function signIn(deps: Deps, input: { email: string; password: string }): Promise<SignInResult> {
  const { staffAuth, headers } = deps;
  const body = { email: input.email.trim().toLowerCase(), password: input.password };
  if (!staffAuth) return signInUnfinished(deps, body);
  try {
    await staffAuth.api.signInEmail({ body, headers });
    return { ok: true, verified: true };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    const code = error.body?.code;
    return { ok: false, error: code === LOCKED_CODE ? "locked" : code === TOO_MANY_TRIES_CODE ? "too-many" : "wrong" };
  }
}

async function signInUnfinished(
  { accounts, signUpAuth, subdomain, headers }: Deps,
  body: { email: string; password: string },
): Promise<SignInResult> {
  const ip = headers ? requestIp(headers) : null;
  if (ip && (await isIpBlocked(accounts, ip))) return { ok: false, error: "too-many" };
  const [waiting] = await accounts
    .select({ id: user.id })
    .from(user)
    .innerJoin(workspaceList, eq(workspaceList.id, user.workspaceId))
    .where(and(eq(user.email, body.email), eq(user.emailVerified, false), eq(workspaceList.slug, subdomain)));
  if (waiting) {
    try {
      await signUpAuth.api.signInEmail({ body, headers });
      return { ok: true, verified: false };
    } catch (error) {
      if (!isAPIError(error)) throw error;
    }
  } else {
    await (await signUpAuth.$context).password.hash(body.password);
  }
  if (ip) await countFailedSignIn(accounts, ip);
  return { ok: false, error: "wrong" };
}
