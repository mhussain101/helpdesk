// At most N from one IP address in a window of time (#309): the one counter behind every such limit. Each limit has a small
// table of its own (an IP address, a count, when its window started) and is one declaration, next to the feature it guards:
//
//   const signIns = ipLimit(signInFailureByIp, { counts: "failures", atMost: 20, withinMs: 15 * 60_000 });
//
// - The window starts at an address's first count, and a new one starts once it has passed.
// - The counts are in a database, so a limit holds across serverless instances.
// - IP addresses are personal data: every count deletes the rows whose window has passed.
// - now is the app's clock, always passed in.
import { and, eq, gt, gte, lte, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { MainDb, RegionDb } from "@/db/client";

type IpTable = PgTable & { ip: PgColumn; windowStartedAt: PgColumn };
/** The database the limit's table is in. */
type Db = RegionDb | MainDb;

/** counts: the table's column with the count. */
export function ipLimit<T extends IpTable>(
  table: T,
  { counts, atMost, withinMs }: { counts: Exclude<keyof T["$inferSelect"] & string, "ip" | "windowStartedAt">; atMost: number; withinMs: number },
) {
  const columns: IpTable = table;
  const counted = (table as unknown as Record<string, PgColumn>)[counts];
  /** A window that started then, or before, has passed. */
  const passedSince = (now: Date) => new Date(now.getTime() - withinMs);

  /** Deletes the rows whose window has passed. Every count does; for a daily job, which takes what the last count left. */
  async function forgetOld(db: Db, now: Date): Promise<void> {
    await (db as RegionDb).delete(columns).where(lte(columns.windowStartedAt, passedSince(now)));
  }

  return {
    /** Whether this address has used up its count for the current window. Counts nothing. */
    async isUsedUp(db: Db, ip: string, now: Date): Promise<boolean> {
      const [found] = await (db as RegionDb)
        .select({ ip: columns.ip })
        .from(columns)
        .where(and(eq(columns.ip, ip), gt(columns.windowStartedAt, passedSince(now)), gte(counted, atMost)));
      return Boolean(found);
    },

    /** Counts one from this address, and says whether it is within the limit. One statement, so those at the same instant all count. */
    async count(db: Db, ip: string, now: Date): Promise<boolean> {
      const passed = sql`${columns.windowStartedAt} <= ${passedSince(now).toISOString()}::timestamptz`;
      const [row] = await (db as RegionDb)
        .insert(columns)
        .values({ ip, [counts]: 1, windowStartedAt: now })
        .onConflictDoUpdate({
          target: columns.ip,
          set: {
            [counts]: sql`case when ${passed} then 1 else ${counted} + 1 end`,
            windowStartedAt: sql`case when ${passed} then ${now.toISOString()}::timestamptz else ${columns.windowStartedAt} end`,
          },
        })
        .returning({ count: counted });
      await forgetOld(db, now);
      return (row.count as number) <= atMost;
    },

    forgetOld,
  };
}
