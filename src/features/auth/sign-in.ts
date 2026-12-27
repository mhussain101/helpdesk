// Signing in with email and password (#11). Any wrong email or password gets one answer; a locked account gets
// another, which offers a password reset; an IP address with too many failures gets a third (#12). The lock and the
// per-IP limit are kept by the auth factory's hooks (see ./lockout and ./ip-limit).
// At a workspace's subdomain only its own staff can sign in (#78): their logins are in its own database (#215), so anyone
// else gets the wrong-password answer, even with the right password of another workspace's login, and in the same time:
// Better Auth hashes the password for an unknown email too. It counts as a failed sign-in from their IP address.
// A subdomain held by an unfinished sign-up has no database. That sign-up's email and password give the browser the
// holding page, as the browser that signed up has (#216); everyone else gets the same answer, as slowly (#104). It has no
// lockout, lock email or sign-in history: failures count for the IP address only (baseline §1m).
import { isAPIError } from "better-auth/api";
import type { Db, MainDb } from "@/db/client";
import { requestIp, type Auth } from "@/lib/auth";
import { TOO_MANY_TRIES_CODE, countFailedSignIn, isIpBlocked } from "./ip-limit";
import { LOCKED_CODE } from "./lockout";
import { rememberBrowser, signUpFor } from "./unfinished-sign-ups";

/** verified: false at an unfinished sign-up, where no session opens; pendingSecret is for the browser's holding page cookie. */
export type SignInResult = { ok: true; verified: true } | { ok: true; verified: false; pendingSecret: string } | { ok: false; error: "wrong" | "locked" | "too-many" };

/** accounts: the shared database. main: the main one. staffAuth: the logins of the workspace at this subdomain, or null when it has no database. */
type Deps = { accounts: Db; main: MainDb; staffAuth: Auth | null; subdomain: string; headers?: Headers };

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
  { accounts, main, subdomain, headers }: Deps,
  body: { email: string; password: string },
): Promise<SignInResult> {
  const ip = headers ? requestIp(headers) : null;
  if (ip && (await isIpBlocked(accounts, ip))) return { ok: false, error: "too-many" };
  const signUp = await signUpFor({ db: accounts, main }, subdomain, body);
  if (signUp) return { ok: true, verified: false, pendingSecret: await rememberBrowser(accounts, signUp.id) };
  if (ip) await countFailedSignIn(accounts, ip);
  return { ok: false, error: "wrong" };
}
