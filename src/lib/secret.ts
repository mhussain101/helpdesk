import { createHmac } from "node:crypto";

const DEV_SECRET = "dev-only-secret-change-me-in-production-0123456789";

/** The app's one secret: signs sessions and links, and scrambles what must not be readable. */
export function appSecret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  if (process.env.VERCEL) {
    throw new Error("BETTER_AUTH_SECRET is not set. Add it in Vercel > Settings > Environment Variables.");
  }
  return DEV_SECRET;
}

/**
 * value, scrambled (HMAC-SHA-256): the same each time, so it can be counted, but nobody without the app's secret can tell what
 * it was, even by trying every IP address. purpose: gives each use a key of its own, apart from the secret's other uses.
 */
export function scramble(purpose: string, value: string): string {
  const key = createHmac("sha256", appSecret()).update(purpose).digest();
  return createHmac("sha256", key).update(value).digest("hex");
}
