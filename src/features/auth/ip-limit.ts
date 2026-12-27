// Per-IP sign-in limit (#12, baseline §1a): one IP address may make at most 20 failed sign-ins in 15 minutes.
// The window starts at the IP's first failure; once it has 20, every sign-in from it is refused, even with the right
// password, until the window passes. A success doesn't restart the count. Refused attempts aren't counted.
// Counted in the region database of the workspace, or unfinished sign-up, being signed in to: one count across that
// region's workspaces (#219, baseline §1m). So the limit holds across serverless instances too. The auth factory calls these before and
// after every email-and-password sign-in, next to the per-account lock (./lockout).
import { and, eq, gt, gte, lte, sql } from "drizzle-orm";
import type { RegionDb } from "@/db/client";
import { signInFailureByIp } from "@/db/schema";

export const FAILED_SIGN_INS_PER_IP = 20;
export const IP_WINDOW_MINUTES = 15;

export const TOO_MANY_TRIES_CODE = "TOO_MANY_TRIES";

const windowMs = IP_WINDOW_MINUTES * 60 * 1000;

/** Whether this IP has used up its failed sign-ins for the current window. */
export async function isIpBlocked(db: RegionDb, ip: string): Promise<boolean> {
  const windowOpenSince = new Date(Date.now() - windowMs);
  const [found] = await db
    .select({ ip: signInFailureByIp.ip })
    .from(signInFailureByIp)
    .where(
      and(
        eq(signInFailureByIp.ip, ip),
        gt(signInFailureByIp.windowStartedAt, windowOpenSince),
        gte(signInFailureByIp.failures, FAILED_SIGN_INS_PER_IP),
      ),
    );
  return Boolean(found);
}

/**
 * Counts one failed sign-in from this IP, starting a new window if the last one has passed. One atomic upsert, so
 * failures arriving at once on different instances are all counted. (The clock is the app's, not the database's.)
 */
export async function countFailedSignIn(db: RegionDb, ip: string): Promise<void> {
  const now = new Date();
  const windowOpenSince = new Date(now.getTime() - windowMs);
  const expired = sql`${signInFailureByIp.windowStartedAt} <= ${windowOpenSince.toISOString()}::timestamptz`;
  await db
    .insert(signInFailureByIp)
    .values({ ip, failures: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: signInFailureByIp.ip,
      set: {
        failures: sql`case when ${expired} then 1 else ${signInFailureByIp.failures} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${signInFailureByIp.windowStartedAt} end`,
      },
    });
  // IP addresses are personal data: keep none past its window.
  await db.delete(signInFailureByIp).where(lte(signInFailureByIp.windowStartedAt, windowOpenSince));
}
