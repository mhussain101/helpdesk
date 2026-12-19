// One way to get a database, whichever Postgres is behind it:
// - DATABASE_URL set (Vercel + Neon, or any Postgres): a normal connection pool.
// - DATABASE_URL not set (your laptop, CI): PGlite, a real Postgres running inside Node.
//   No Docker, no account. Data lives in .data/pglite, or in memory for tests.
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

export function createPostgresDb(connectionString: string): Db {
  return drizzlePg({ client: new Pool({ connectionString }), schema }) as unknown as Db;
}

/** dataDir: a folder path, or "memory://" for a throwaway database. */
export async function createPgliteDb(dataDir: string): Promise<Db> {
  if (!dataDir.startsWith("memory://")) mkdirSync(dataDir, { recursive: true });
  const db = drizzlePglite({ client: new PGlite(dataDir), schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db as unknown as Db;
}

const globalForDb = globalThis as unknown as { helpdeskDb?: Promise<Db> };

/** The app's shared database. Created on first use, so `next build` never opens one. */
export function getDb(): Promise<Db> {
  if (!globalForDb.helpdeskDb) {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.VERCEL) {
      throw new Error("DATABASE_URL is not set. Connect Neon to this Vercel project.");
    }
    globalForDb.helpdeskDb = url
      ? Promise.resolve(createPostgresDb(url))
      : createPgliteDb(path.join(process.cwd(), ".data", "pglite"));
  }
  return globalForDb.helpdeskDb;
}
