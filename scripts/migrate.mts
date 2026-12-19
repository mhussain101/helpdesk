// Applies the SQL files in drizzle/ to DATABASE_URL. Vercel runs this before every build
// (see "vercel-build" in package.json), so each preview database is up to date.
// Without DATABASE_URL it does nothing: the local PGlite database migrates itself on first use.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL not set: skipping (local PGlite migrates on first use).");
  process.exit(0);
}

const pool = new pg.Pool({ connectionString: url });
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder: "drizzle" });
  console.log("Database migrations applied.");
} finally {
  await pool.end();
}
