// Holding-page limit per IP (#45, D87; baseline §1b): one IP address may make at most 5 presses an hour that send an
// email from the holding page: "Send the email again" and submitting a new address. The hour starts at the IP's first
// counted press, as the per-IP sign-in limit (./ip-limit) does. Refused presses aren't counted. Stored in the sign-up's region
// database (#219), one count across that region's sign-ups, so the limit holds across serverless instances. ./change-email checks before each press and counts after it.
import { and, eq, gt, gte, lte, sql } from "drizzle-orm";
import type { RegionDb } from "@/db/client";
import { holdingPagePressByIp } from "@/db/schema";

export const HOLDING_PAGE_PRESSES_PER_IP = 5;
const windowMs = 60 * 60 * 1000;

/** Whether this IP has used up its presses for the current hour. */
export async function isHoldingPageIpBlocked(db: RegionDb, ip: string): Promise<boolean> {
  const windowOpenSince = new Date(Date.now() - windowMs);
  const [found] = await db
    .select({ ip: holdingPagePressByIp.ip })
    .from(holdingPagePressByIp)
    .where(
      and(
        eq(holdingPagePressByIp.ip, ip),
        gt(holdingPagePressByIp.windowStartedAt, windowOpenSince),
        gte(holdingPagePressByIp.presses, HOLDING_PAGE_PRESSES_PER_IP),
      ),
    );
  return Boolean(found);
}

/** Counts one press from this IP, starting a new hour if the last one has passed. One atomic upsert. */
export async function countHoldingPagePress(db: RegionDb, ip: string): Promise<void> {
  const now = new Date();
  const windowOpenSince = new Date(now.getTime() - windowMs);
  const expired = sql`${holdingPagePressByIp.windowStartedAt} <= ${windowOpenSince.toISOString()}::timestamptz`;
  await db
    .insert(holdingPagePressByIp)
    .values({ ip, presses: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: holdingPagePressByIp.ip,
      set: {
        presses: sql`case when ${expired} then 1 else ${holdingPagePressByIp.presses} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${holdingPagePressByIp.windowStartedAt} end`,
      },
    });
  // IP addresses are personal data: keep none past its hour.
  await db.delete(holdingPagePressByIp).where(lte(holdingPagePressByIp.windowStartedAt, windowOpenSince));
}
