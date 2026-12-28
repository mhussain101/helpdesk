// The databases that workspaces share (ADR-0010), whichever Postgres is behind them:
// - the main database, in London: the workspace list, and nobody's details (main-schema.ts, #218);
// - a region database in each data region, for that region's workspaces: unfinished sign-ups, verified staff emails and
//   limit counts (schema.ts, #219).
// Each workspace's own database is reached through ./workspaces.
//
// With DATABASE_URL set (Vercel + Neon, or any Postgres) each is a normal connection pool: the main database at
// DATABASE_URL, a region's at its own setting (src/lib/regions.ts), where it is the server's default database. Without it
// (your laptop, CI) each is PGlite, a real Postgres running inside Node: no Docker, no account. Data lives in .data, or in
// memory for tests.
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { regionOf } from "@/lib/regions";
import * as mainSchema from "./main-schema";
import * as schema from "./schema";

/** One data region's database. */
export type RegionDb = PgDatabase<PgQueryResultHKT, typeof schema>;
/**
 * Opens the region database of a data region, by the region's code. What works in one region is given a RegionDb; what finds
 * the region out for itself, or goes through them all, is given this. Throws for a code that isn't on the list.
 */
export type RegionDbs = (region: string) => Promise<RegionDb>;
/** The main database. */
export type MainDb = PgDatabase<PgQueryResultHKT, typeof mainSchema>;

async function pglite<S extends Record<string, unknown>>(dataDir: string, schema: S, migrations: string) {
  if (!dataDir.startsWith("memory://")) mkdirSync(dataDir, { recursive: true });
  const migrationsFolder = path.join(process.cwd(), migrations);
  // PGlite ignores what follows "memory://"; tests read it, to start from a copy that has had these migrations.
  const client = new PGlite(dataDir === "memory://" ? `memory://${migrationsFolder}` : dataDir);
  const db = drizzlePglite({ client, schema });
  await migratePglite(db, { migrationsFolder });
  return db;
}

/** A region database. dataDir: a folder path, or "memory://" for a throwaway one. */
export async function createPgliteDb(dataDir: string): Promise<RegionDb> {
  return (await pglite(dataDir, schema, "drizzle")) as unknown as RegionDb;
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

const globalForDb = globalThis as unknown as { helpdeskRegionDbs?: Map<string, Promise<RegionDb>>; helpdeskMainDb?: Promise<MainDb> };
const local = (folder: string) => path.join(process.cwd(), ".data", folder);

/** The app's region databases. Each is created on first use, so `next build` never opens one. */
export const getRegionDb: RegionDbs = async (code) => {
  const region = regionOf(code);
  const opened = (globalForDb.helpdeskRegionDbs ??= new Map());
  let db = opened.get(code);
  if (!db) {
    const url = connectionString(region.connection.url);
    db = url
      ? Promise.resolve(drizzlePg({ client: new Pool({ connectionString: url }), schema }) as unknown as RegionDb)
      : createPgliteDb(local(`region-${code}`));
    opened.set(code, db);
  }
  return db;
};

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
