// At most N from one IP address in a window of time (#309): the one counter behind every such limit. Each limit has a small
// table of its own (an IP address, a count, when its window started) and is one declaration, next to the feature it guards:
//
//   const signIns = ipLimit(signInFailureByIp, { countColumn: "failures", atMost: 20, withinMs: 15 * 60_000 });
//
// - The window starts at an address's first count, and a new one starts once it has passed.
// - The counts are in a database, so a limit holds across serverless instances.
// - IP addresses are personal data: every count deletes the rows whose window has passed.
// - now is the app's clock, always passed in.
import { and, eq, gt, gte, lte, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { MainDb, RegionDb } from "@/db/client";
import type * as mainSchema from "@/db/main-schema";
import type * as workspaceSchema from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

type IpTable = PgTable & { ip: PgColumn; windowStartedAt: PgColumn };
type TablesOf<Schema> = Schema[keyof Schema];
/** The database the table is in, so that a limit can't be counted in another one. */
type DbOf<T> = T extends TablesOf<typeof mainSchema> ? MainDb : T extends TablesOf<typeof workspaceSchema> ? WorkspaceDb : RegionDb;

export function ipLimit<T extends IpTable>(
  table: T,
  { countColumn, atMost, withinMs }: { countColumn: Exclude<keyof T["$inferSelect"] & string, "ip" | "windowStartedAt">; atMost: number; withinMs: number },
) {
  const columns: IpTable = table;
  const counted = (table as unknown as Record<string, PgColumn>)[countColumn];
  // The queries are the same in each.
  const open = (db: DbOf<T>) => db as RegionDb;
  /** A window that started then, or before, has passed. */
  const windowOpenSince = (now: Date) => new Date(now.getTime() - withinMs);

  /** Deletes the rows whose window has passed. Every count does; for a daily job, which takes what the last count left. */
  async function forgetOld(db: DbOf<T>, now: Date): Promise<void> {
    await open(db).delete(columns).where(lte(columns.windowStartedAt, windowOpenSince(now)));
  }

  return {
    /** Whether this address has used up its count for the current window. Counts nothing. */
    async isUsedUp(db: DbOf<T>, ip: string, now: Date): Promise<boolean> {
      const [found] = await open(db)
        .select({ ip: columns.ip })
        .from(columns)
        .where(and(eq(columns.ip, ip), gt(columns.windowStartedAt, windowOpenSince(now)), gte(counted, atMost)));
      return Boolean(found);
    },

    /** Counts one from this address, and says whether it is within the limit. One statement, so those at the same instant all count. */
    async count(db: DbOf<T>, ip: string, now: Date): Promise<boolean> {
      const passed = sql`${columns.windowStartedAt} <= ${windowOpenSince(now).toISOString()}::timestamptz`;
      const [row] = await open(db)
        .insert(columns)
        .values({ ip, [countColumn]: 1, windowStartedAt: now })
        .onConflictDoUpdate({
          target: columns.ip,
          set: {
            [countColumn]: sql`case when ${passed} then 1 else ${counted} + 1 end`,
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
