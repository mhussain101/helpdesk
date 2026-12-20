// Signing in with email and password (#11). Any wrong email or password gets one answer; a locked account gets
// another, which offers a password reset; an IP address with too many failures gets a third (#12). The lock and the
// per-IP limit are kept by the auth factory's hooks (see ./lockout and ./ip-limit).
import { isAPIError } from "better-auth/api";
import type { Auth } from "@/lib/auth";
import { TOO_MANY_TRIES_CODE } from "./ip-limit";
import { LOCKED_CODE } from "./lockout";

export type SignInResult = { ok: true; verified: boolean } | { ok: false; error: "wrong" | "locked" | "too-many" };

export async function signIn(
  deps: { auth: Auth; headers?: Headers },
  input: { email: string; password: string },
): Promise<SignInResult> {
  try {
    const result = await deps.auth.api.signInEmail({
      body: { email: input.email.trim().toLowerCase(), password: input.password },
      headers: deps.headers,
    });
    return { ok: true, verified: result.user.emailVerified };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    const code = error.body?.code;
    return { ok: false, error: code === LOCKED_CODE ? "locked" : code === TOO_MANY_TRIES_CODE ? "too-many" : "wrong" };
  }
}
