// The web form's limit per IP (#145, baseline §1k): one internet address may send at most 10 requests a minute, to all
// the forms of one data region's workspaces together. The minute starts at its first, as the other per-IP limits do (features/auth/ip-limit). Only sends
// whose fields are all right count. Stored in that region's database (#219), so the limit holds across serverless instances.
import { lte, sql } from "drizzle-orm";
import type { RegionDb } from "@/db/client";
import { webFormSendByIp } from "@/db/schema";

const SENDS_PER_IP = 10;
const WINDOW_MS = 60_000;

/** Counts one send from this IP, and says whether it is within the limit. One atomic upsert, so sends at once all count. */
export async function countSend(db: RegionDb, ip: string, now: Date): Promise<boolean> {
  const windowOpenSince = new Date(now.getTime() - WINDOW_MS);
  const expired = sql`${webFormSendByIp.windowStartedAt} <= ${windowOpenSince.toISOString()}::timestamptz`;
  const [row] = await db
    .insert(webFormSendByIp)
    .values({ ip, sends: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: webFormSendByIp.ip,
      set: {
        sends: sql`case when ${expired} then 1 else ${webFormSendByIp.sends} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${webFormSendByIp.windowStartedAt} end`,
      },
    })
    .returning({ sends: webFormSendByIp.sends });
  // IP addresses are personal data: keep none past its minute.
  await db.delete(webFormSendByIp).where(lte(webFormSendByIp.windowStartedAt, windowOpenSince));
  return row.sends <= SENDS_PER_IP;
}
