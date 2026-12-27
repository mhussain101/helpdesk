// Brings every database up to date: the main one (drizzle-main/, DATABASE_URL), then the shared one (drizzle/, on the first
// region's server), then every workspace's own (drizzle-workspace/, #75) in each data region. Vercel runs this before
// every build (see "vercel-build" in package.json), so each deployment's databases are up to date. A workspace database
// that can't be migrated fails the build, by name.
// On a laptop or CI (neither DATABASE_URL nor Vercel) it does nothing: PGlite databases migrate themselves on first use.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { MainDb } from "../src/db/client.ts";
import * as mainSchema from "../src/db/main-schema.ts";
import { createWorkspaceDirectory, serversFromEnv } from "../src/db/workspaces.ts";
import { SHARED_CONNECTION } from "../src/lib/regions.ts";

if (!process.env.DATABASE_URL && !process.env.VERCEL) {
  console.log("DATABASE_URL not set: skipping (local PGlite migrates on first use).");
  process.exit(0);
}

// Before anything is migrated: throws, and so stops the deploy, when a connection is missing (#94) or the main database is on
// a region's server (#218).
const servers = serversFromEnv(process.env);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let failed = 0;
try {
  const main = drizzle({ client: pool, schema: mainSchema });
  await migrate(main, { migrationsFolder: "drizzle-main" });
  console.log("Main database migrations applied.");

  const sharedPool = new pg.Pool({ connectionString: process.env[SHARED_CONNECTION.url] });
  try {
    await migrate(drizzle({ client: sharedPool }), { migrationsFolder: "drizzle" });
  } finally {
    await sharedPool.end();
  }
  console.log("Shared database migrations applied.");

  const workspaces = createWorkspaceDirectory({ main: main as unknown as MainDb, servers });
  const result = await workspaces.migrateAll();
  console.log(`Workspace database migrations applied to ${result.migrated.length} workspace(s).`);
  for (const f of result.failed) console.error(`Workspace ${f.workspaceId} (database ${f.databaseName}) could not be migrated: ${f.error}`);
  failed = result.failed.length;
} finally {
  await pool.end();
}
if (failed > 0) {
  console.error(`${failed} workspace database(s) could not be migrated. Fix them, then deploy again.`);
  process.exit(1);
}
