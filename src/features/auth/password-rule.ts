// The one password rule, for sign-up and password reset alike (#9, baseline §1a): at least 10 characters,
// with no rules about capitals, numbers or symbols. Leaked passwords are refused too: see leakedPasswordError.
import { z } from "zod";
import type { LeakedPasswords } from "@/lib/leaked-passwords";

export const MIN_PASSWORD_LENGTH = 10;
/** Better Auth's own limit. */
const MAX_PASSWORD_LENGTH = 128;

/** Listed under the password box on sign-up and reset, each ticked as the person types. The leaked-password check
 * is not listed: it is extra protection we add, and its message explains itself when it refuses. */
export const PASSWORD_RULES: readonly { label: string; met: (password: string) => boolean }[] = [
  { label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: (password) => password.length >= MIN_PASSWORD_LENGTH },
];

export const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, { error: `Use at least ${MIN_PASSWORD_LENGTH} characters` })
  .max(MAX_PASSWORD_LENGTH, { error: `Use ${MAX_PASSWORD_LENGTH} characters or fewer` });

export const LEAKED_PASSWORD = "This password has appeared in a data breach. Choose a different password";

/** The message for a password found in a data breach, or null. */
export async function leakedPasswordError(leakedPasswords: LeakedPasswords, password: string): Promise<string | null> {
  return (await leakedPasswords.isLeaked(password)) ? LEAKED_PASSWORD : null;
}
