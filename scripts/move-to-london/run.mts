// The one-off copy of the accounts database from Frankfurt to London (#184). For the owner, once, following
// docs/runbooks/184-move-to-london.md:
//   node --env-file=.env.move-to-london scripts/move-to-london/run.mts
// FRANKFURT_URL and LONDON_URL: each project's direct (unpooled) connection string, from Neon. Frankfurt is only read.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { Db } from "../../src/db/client.ts";
import * as schema from "../../src/db/schema.ts";
import { copyAccounts } from "./copy-accounts.mts";

function connect(name: "FRANKFURT_URL" | "LONDON_URL", awsRegion: string) {
  const url = process.env[name];
  if (!url) throw new Error(`${name} is not set.`);
  const { hostname } = new URL(url);
  if (!hostname.includes(`.${awsRegion}.`)) throw new Error(`${name} is ${hostname}, which isn't in ${awsRegion}.`);
  console.log(`${name}: ${hostname}`);
  return new pg.Pool({ connectionString: url });
}

const pools: pg.Pool[] = [];
try {
  const from = connect("FRANKFURT_URL", "eu-central-1");
  pools.push(from);
  const to = connect("LONDON_URL", "eu-west-2");
  pools.push(to);
  const london = drizzle({ client: to, schema });
  const counts = await copyAccounts({
    from: drizzle({ client: from, schema }) as unknown as Db,
    to: london as unknown as Db,
    migrateTo: () => migrate(london, { migrationsFolder: "drizzle" }),
  });
  console.table(counts.map(({ table, from, to }) => ({ table, Frankfurt: from, London: to })));
  console.log("Copied. Every table has the same number of rows on both sides.");
} catch (error) {
  // Drizzle's own message repeats the whole query, logins included: print only what Postgres said.
  const { message, cause } = error as Error & { cause?: Error };
  console.error(`Not copied: ${cause?.message ?? message}`);
  process.exitCode = 1;
} finally {
  await Promise.all(pools.map((pool) => pool.end()));
}
