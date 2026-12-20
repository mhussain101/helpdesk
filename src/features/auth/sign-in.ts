// Signing in with email and password (#11). Any wrong email or password gets one answer; a locked account gets
// another, which offers a password reset. The lock itself is kept by the auth factory's hooks (see ./lockout).
import { isAPIError } from "better-auth/api";
import type { Auth } from "@/lib/auth";
import { LOCKED_CODE } from "./lockout";

export type SignInResult = { ok: true; verified: boolean } | { ok: false; error: "wrong" | "locked" };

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
    return { ok: false, error: error.body?.code === LOCKED_CODE ? "locked" : "wrong" };
  }
}
