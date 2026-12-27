// The two databases that every workspace shares (ADR-0010), whichever Postgres is behind them:
// - the main database, in London: the workspace list, and nobody's details (main-schema.ts, #218);
// - the shared database, in the first region: unfinished sign-ups, verified staff emails and limit counts (schema.ts).
// Each workspace's own database is reached through ./workspaces.
//
// With DATABASE_URL set (Vercel + Neon, or any Postgres) both are a normal connection pool: the main database at
// DATABASE_URL, the shared one at the first region's own setting (src/lib/regions.ts). Without it (your laptop, CI) both are
// PGlite, a real Postgres running inside Node: no Docker, no account. Data lives in .data, or in memory for tests.
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { SHARED_CONNECTION } from "@/lib/regions";
import * as mainSchema from "./main-schema";
import * as schema from "./schema";

/** The shared database. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
/** The main database. */
export type MainDb = PgDatabase<PgQueryResultHKT, typeof mainSchema>;

async function pglite<S extends Record<string, unknown>>(dataDir: string, schema: S, migrations: string) {
  if (!dataDir.startsWith("memory://")) mkdirSync(dataDir, { recursive: true });
  const db = drizzlePglite({ client: new PGlite(dataDir), schema });
  await migratePglite(db, { migrationsFolder: path.join(process.cwd(), migrations) });
  return db;
}

/** A shared database. dataDir: a folder path, or "memory://" for a throwaway one. */
export async function createPgliteDb(dataDir: string): Promise<Db> {
  return (await pglite(dataDir, schema, "drizzle")) as unknown as Db;
}

/** A main database, likewise. */
export async function createPgliteMainDb(dataDir: string): Promise<MainDb> {
  return (await pglite(dataDir, mainSchema, "drizzle-main")) as unknown as MainDb;
}

/** Null on a laptop or CI, which has no Postgres to connect to; as serversFromEnv() decides for the workspaces' databases. */
function connectionString(setting: string): string | null {
  if (!process.env.DATABASE_URL && !process.env.VERCEL) return null;
  const url = process.env[setting];
  if (!url) throw new Error(`${setting} is not set. Connect its Neon project to this Vercel project.`);
  return url;
}

const globalForDb = globalThis as unknown as { helpdeskDb?: Promise<Db>; helpdeskMainDb?: Promise<MainDb> };
const local = (folder: string) => path.join(process.cwd(), ".data", folder);

/** The app's shared database. Created on first use, so `next build` never opens one. */
export function getDb(): Promise<Db> {
  if (!globalForDb.helpdeskDb) {
    const url = connectionString(SHARED_CONNECTION.url);
    globalForDb.helpdeskDb = url
      ? Promise.resolve(drizzlePg({ client: new Pool({ connectionString: url }), schema }) as unknown as Db)
      : createPgliteDb(local("pglite"));
  }
  return globalForDb.helpdeskDb;
}

/** The app's main database. Created on first use, likewise. */
export function getMainDb(): Promise<MainDb> {
  if (!globalForDb.helpdeskMainDb) {
    const url = connectionString("DATABASE_URL");
    globalForDb.helpdeskMainDb = url
      ? Promise.resolve(drizzlePg({ client: new Pool({ connectionString: url }), schema: mainSchema }) as unknown as MainDb)
      : createPgliteMainDb(local("main"));
  }
  return globalForDb.helpdeskMainDb;
}
