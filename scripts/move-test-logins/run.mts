// The one-off move of today's test logins (#220). For the owner, once, following docs/runbooks/220-move-test-logins.md:
//   node --env-file=.env.move-test-logins scripts/move-test-logins/run.mts
// The file has DATABASE_URL (the main database) and each region's own setting (src/lib/regions.ts): every Neon project's
// direct (unpooled) connection.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { MainDb, RegionDb } from "../../src/db/client.ts";
import * as mainSchema from "../../src/db/main-schema.ts";
import * as schema from "../../src/db/schema.ts";
import { createWorkspaceDirectory, serversFromEnv } from "../../src/db/workspaces.ts";
import { REGIONS } from "../../src/lib/regions.ts";
import { moveTestLogins, reasonOf } from "./move.mts";

const pools: pg.Pool[] = [];
function connect(setting: string) {
  const url = process.env[setting]!;
  console.log(`${setting}: ${new URL(url).hostname}`);
  const pool = new pg.Pool({ connectionString: url });
  pools.push(pool);
  return pool;
}

try {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Nothing was changed.");
  // Throws when a region's connection is missing, or two are the same server.
  const servers = serversFromEnv(process.env);
  const main = drizzle({ client: connect("DATABASE_URL"), schema: mainSchema }) as unknown as MainDb;
  const regions = new Map(REGIONS.map(({ code, connection }) => [code, drizzle({ client: connect(connection.url), schema }) as unknown as RegionDb]));
  const { counts, unfinishedSignUps } = await moveTestLogins({
    main,
    regionDbs: async (code) => regions.get(code)!,
    workspaces: createWorkspaceDirectory({ main, servers }),
  });
  console.table(Object.fromEntries(counts.map(({ what, old, moved }) => [what, { "Old tables": old, "Moved": moved }])));
  console.log(`Unfinished sign-ups left behind: ${unfinishedSignUps}.`);
  const differ = counts.filter(({ old, moved }) => old !== moved);
  if (differ.length === 0) console.log("Moved. The counts are the same on both sides.");
  else {
    console.error(`THE COUNTS DIFFER: ${differ.map(({ what, old, moved }) => `${what}: ${old} in the old tables, ${moved} moved`).join("; ")}.`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`Not finished: ${reasonOf(error)}`);
  process.exitCode = 1;
} finally {
  await Promise.all(pools.map((pool) => pool.end()));
}
