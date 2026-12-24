// Applies the SQL files in drizzle/ to the accounts database (DATABASE_URL), then those in drizzle-workspace/ to every
// workspace database (#75), in each data region. Vercel runs this before every build (see "vercel-build" in
// package.json), so each deployment's databases are up to date. A workspace database that can't be migrated fails the
// build, by name.
// Without DATABASE_URL it does nothing: local PGlite databases migrate themselves on first use.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { Db } from "../src/db/client.ts";
import * as schema from "../src/db/schema.ts";
import { createWorkspaceDirectory, serversFromEnv } from "../src/db/workspaces.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL not set: skipping (local PGlite migrates on first use).");
  process.exit(0);
}

// Before anything is migrated: throws, and so stops the deploy, when a region's connection is missing (#94).
const servers = serversFromEnv(process.env);

const pool = new pg.Pool({ connectionString: url });
let failed = 0;
try {
  const accounts = drizzle({ client: pool, schema });
  await migrate(accounts, { migrationsFolder: "drizzle" });
  console.log("Accounts database migrations applied.");

  const workspaces = createWorkspaceDirectory({ accounts: accounts as unknown as Db, servers });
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
