// The one password rule, for sign-up and password reset alike (#9, baseline §1a): at least 10 characters,
// with no rules about capitals, numbers or symbols. Leaked passwords are refused too: see leakedPasswordError.
import { z } from "zod";
import type { Auth, SignUpAuth } from "@/lib/auth";

export const MIN_PASSWORD_LENGTH = 10;

/** Listed under the password box on sign-up and reset, each ticked as the person types. The leaked-password check
 * is not listed: it is extra protection we add, and its message explains itself when it refuses. */
export const PASSWORD_RULES: readonly { label: string; met: (password: string) => boolean }[] = [
  { label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: (password) => password.length >= MIN_PASSWORD_LENGTH },
];

export const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, { error: `Use at least ${MIN_PASSWORD_LENGTH} characters` })
  .max(128);

export const LEAKED_PASSWORD = "This password has appeared in a data breach. Choose a different password";

/** The message for a password found in a data breach, or null. Asks the auth factory's leaked-password seam. */
export async function leakedPasswordError(auth: Auth | SignUpAuth, password: string): Promise<string | null> {
  const { leaked } = await auth.api.isLeakedPassword({ body: { password } });
  return leaked ? LEAKED_PASSWORD : null;
}
