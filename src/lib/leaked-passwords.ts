// The leaked-password seam (#9). Production asks Have I Been Pwned's range API; locally, in CI and in tests a
// fixed list stands in, so nothing leaves the machine.
//
// Only the first 5 characters of the password's SHA-1 hash are sent. The API answers with every leaked hash that
// starts with them (hundreds, padded to hide the real count), and the full hash is compared here, so the service
// never learns the password or which of those hashes was ours.
import { createHash } from "node:crypto";

export type LeakedPasswords = { isLeaked(password: string): Promise<boolean> };

const RANGE_API = "https://api.pwnedpasswords.com/range/";

export function pwnedPasswords(opts: { fetch?: typeof fetch; timeoutMs?: number } = {}): LeakedPasswords {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 3000;
  return {
    async isLeaked(password) {
      const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
      const prefix = hash.slice(0, 5);
      const suffix = hash.slice(5);
      try {
        const response = await doFetch(`${RANGE_API}${prefix}`, {
          headers: { "Add-Padding": "true" },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) return false;
        const body = await response.text();
        return body.split(/\r?\n/).some((line) => {
          const [lineSuffix, count] = line.split(":");
          // Padding lines have a count of 0: they are not real leaks.
          return lineSuffix?.trim().toUpperCase() === suffix && Number(count) > 0;
        });
      } catch {
        // Down or too slow: sign-up and reset still work, with the length rule only (#9).
        return false;
      }
    },
  };
}

/** Stands in for Have I Been Pwned locally, in CI and in tests. */
export function fixedLeakedPasswords(passwords: readonly string[]): LeakedPasswords {
  const leaked = new Set(passwords);
  return { isLeaked: async (password) => leaked.has(password) };
}

/** A few well-known leaked passwords, all long enough to pass the length rule, for tests and manual checks. */
export const LOCAL_LEAKED_PASSWORDS = ["password1234", "qwertyuiop", "1234567890", "iloveyou123"] as const;

export function createLeakedPasswords(env: Record<string, string | undefined> = process.env): LeakedPasswords {
  return env.VERCEL ? pwnedPasswords() : fixedLeakedPasswords(LOCAL_LEAKED_PASSWORDS);
}
