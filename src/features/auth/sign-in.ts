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
import type { MainDb, RegionDbs } from "@/db/client";
import { at } from "@/db/workspace-list";
import type { Auth } from "@/lib/auth";
import { requestIp } from "@/lib/auth-parts";
import { TOO_MANY_TRIES_CODE, failedSignIns } from "./ip-limit";
import { LOCKED_CODE } from "./lockout";
import { checkSignUpPassword, rememberBrowser } from "./unfinished-sign-ups";

/** verified: false at an unfinished sign-up, where no session opens; pendingCookie is the value of the browser's holding page cookie. */
export type SignInResult = { ok: true; verified: true } | { ok: true; verified: false; pendingCookie: string } | { ok: false; error: "wrong" | "locked" | "too-many" };

/** regionDbs: for an unfinished sign-up, which is in its data region's. main: the main database. staffAuth: the logins of the workspace at this subdomain, or null when it has no database. */
type Deps = { regionDbs: RegionDbs; main: MainDb; staffAuth: Auth | null; subdomain: string; headers?: Headers };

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
  { regionDbs, main, subdomain, headers }: Deps,
  body: { email: string; password: string },
): Promise<SignInResult> {
  const ip = headers ? requestIp(headers) : null;
  const held = (await at(main, subdomain))?.held;
  // Nothing is held here (it was let go while the page was open): the same answer, with no region to count it in.
  if (!held) {
    await checkSignUpPassword(null, null, body);
    return { ok: false, error: "wrong" };
  }
  const { id, region } = held;
  const db = await regionDbs(region);
  if (ip && (await failedSignIns.isUsedUp(db, ip, new Date()))) return { ok: false, error: "too-many" };
  if (await checkSignUpPassword(db, id, body)) return { ok: true, verified: false, pendingCookie: await rememberBrowser({ db, region }, id) };
  if (ip) await failedSignIns.count(db, ip, new Date());
  return { ok: false, error: "wrong" };
}
