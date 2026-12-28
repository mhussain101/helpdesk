// The workspace directory (ADR-0002, #75): every workspace's staff logins, customers, tickets, messages and history live in
// a Postgres database of its own. The main database's workspace list gives each workspace's region and database name (#218);
// this module makes those databases, migrates them and opens them.
//
// Nothing but src/features/workspaces may import this module (eslint.config.mjs): pages and actions reach a
// workspace database only through requireWorkspace(), which opens the signed-in person's own, or on a customer's page
// requirePublicWorkspace(), which gives the subdomain's (#141).
//
// Where the databases are, per environment (serversFromEnv):
// - Vercel, production and previews: on the region's Postgres, made with CREATE DATABASE. Each region is a Neon project
//   of its own, reached with the settings its entry in src/lib/regions.ts names (#94, #213). A preview's are its own
//   Neon branch in each, so it only ever reaches those branches' databases. No connection string is stored in the
//   list. A region without its connection stops the deploy: its data never goes to another region instead.
// - A laptop or CI: one PGlite folder per workspace, in the region's own folder under .data.
// - Tests: memoryServer(), PGlite in memory.
//
// scripts/migrate.mts loads this file with plain Node, so imports carry their .ts extension.
import { PGlite } from "@electric-sql/pglite";
import { asc, eq, isNotNull, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { REGIONS } from "../lib/regions.ts";
import type { MainDb } from "./client.ts";
import { workspaceList } from "./main-schema.ts";
import * as workspaceSchema from "./workspace-schema.ts";
import { settings, workspaceIdentity } from "./workspace-schema.ts";

export type WorkspaceDb = PgDatabase<PgQueryResultHKT, typeof workspaceSchema>;

/** Where a workspace's own database is. region: its code. */
export type WorkspaceRecord = { workspaceId: string; region: string; databaseName: string };

export const WORKSPACE_MIGRATIONS = path.join(process.cwd(), "drizzle-workspace");

/** One region's Postgres, which holds one database per workspace. */
export type DatabaseServer = {
  /** Makes the database unless it exists. Safe to call again, or twice at once. */
  createDatabase(name: string): Promise<void>;
  /** A connection to a database made with createDatabase. */
  open(name: string): Promise<WorkspaceDb>;
  /** Applies the migrations in the folder that the database hasn't had yet, all of them or none. */
  migrate(name: string, migrationsFolder: string): Promise<void>;
};

/** The database name for a workspace: the same every time, so a retry or a race can only ever make one. */
export function databaseNameFor(workspaceId: string): string {
  return `ws_${createHash("sha256").update(workspaceId).digest("hex").slice(0, 32)}`;
}

function assertSafeName(name: string) {
  if (!/^[a-z0-9_]{1,63}$/.test(name)) throw new Error(`Not a workspace database name: ${name}`);
}

/** The region's connection string, pointed at one workspace's database on the same server. */
export function workspaceDatabaseUrl(regionUrl: string, databaseName: string): string {
  const url = new URL(regionUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

const sameServer = (a: string, b: string) => new URL(a).hostname.replace("-pooler", "") === new URL(b).hostname.replace("-pooler", "");

/**
 * A region's Postgres. url: its connection for queries (Neon's pooled one). adminUrl: for CREATE DATABASE and
 * migrations (Neon's unpooled one), which must be the same server.
 */
export function postgresServer({ url, adminUrl = url }: { url: string; adminUrl?: string }): DatabaseServer {
  if (!sameServer(url, adminUrl)) throw new Error("The unpooled connection must be to the same server as the pooled one.");
  const pools = new Map<string, WorkspaceDb>();
  return {
    async createDatabase(name) {
      assertSafeName(name);
      const client = new pg.Client({ connectionString: adminUrl });
      await client.connect();
      try {
        // CREATE DATABASE can't run inside a transaction, so it runs on its own.
        await client.query(`CREATE DATABASE "${name}"`);
      } catch (error) {
        // 42P04: it exists already. 23505: another request made it at the same moment.
        const code = (error as { code?: string }).code;
        if (code !== "42P04" && code !== "23505") throw error;
      } finally {
        await client.end();
      }
    },
    async open(name) {
      let db = pools.get(name);
      if (!db) {
        const pool = new pg.Pool({ connectionString: workspaceDatabaseUrl(url, name), max: 3, idleTimeoutMillis: 10_000 });
        db = drizzlePg({ client: pool, schema: workspaceSchema }) as unknown as WorkspaceDb;
        pools.set(name, db);
      }
      return db;
    },
    async migrate(name, migrationsFolder) {
      const pool = new pg.Pool({ connectionString: workspaceDatabaseUrl(adminUrl, name), max: 1 });
      try {
        await migratePg(drizzlePg({ client: pool }), { migrationsFolder });
      } finally {
        await pool.end();
      }
    },
  };
}

const pgliteDb = (client: PGlite) => drizzlePglite({ client, schema: workspaceSchema });
const asWorkspaceDb = (db: PgliteDatabase<typeof workspaceSchema>) => db as unknown as WorkspaceDb;

// Kept across Next.js dev reloads: a PGlite folder must be opened only once per process.
const openFolders = ((globalThis as unknown as { helpdeskWorkspaceFolders?: Map<string, PgliteDatabase<typeof workspaceSchema>> })
  .helpdeskWorkspaceFolders ??= new Map());

/** A laptop's or CI's workspace databases: one PGlite folder each, under dir. */
export function pgliteFolderServer(dir: string): DatabaseServer {
  const openFolder = (name: string) => {
    assertSafeName(name);
    const folder = path.join(dir, name);
    let db = openFolders.get(folder);
    if (!db) {
      if (!existsSync(folder)) throw new Error(`No workspace database ${name} in ${dir}`);
      db = pgliteDb(new PGlite(folder));
      openFolders.set(folder, db);
    }
    return db;
  };
  return {
    async createDatabase(name) {
      assertSafeName(name);
      mkdirSync(path.join(dir, name), { recursive: true });
    },
    async open(name) {
      return asWorkspaceDb(openFolder(name));
    },
    async migrate(name, migrationsFolder) {
      await migratePglite(openFolder(name), { migrationsFolder });
    },
  };
}

/** Workspace databases in memory, for tests. databaseNames and created tell what was made. */
export function memoryServer() {
  // Null until first used, when it is known which migrations it is for: tests start it from a copy that has had them
  // (src/test/database-snapshots.ts).
  const databases = new Map<string, PgliteDatabase<typeof workspaceSchema> | null>();
  let created = 0;
  const get = (name: string, migrationsFolder = "") => {
    let db = databases.get(name);
    if (db === undefined) throw new Error(`No workspace database ${name}`);
    if (!db) databases.set(name, (db = pgliteDb(new PGlite(`memory://${migrationsFolder}`))));
    return db;
  };
  return {
    get created() {
      return created;
    },
    databaseNames: () => [...databases.keys()],
    async createDatabase(name: string) {
      if (databases.has(name)) return;
      created += 1;
      databases.set(name, null);
    },
    async open(name: string) {
      return asWorkspaceDb(get(name));
    },
    async migrate(name: string, migrationsFolder: string) {
      await migratePglite(get(name, migrationsFolder), { migrationsFolder });
    },
  } satisfies DatabaseServer & Record<string, unknown>;
}

/**
 * Each region's database server in this environment, by the region's code. On a real Postgres every region on the list
 * needs its own connection, and so does the main database, each to another server: a deploy without fails
 * (scripts/migrate.mts) rather than a sign-up later.
 */
export function serversFromEnv(env: Record<string, string | undefined>, cwd = process.cwd()): Record<string, DatabaseServer> {
  // As getMainDb() decides: without a main database to connect to, this is a laptop or CI.
  if (!env.DATABASE_URL && !env.VERCEL) {
    return Object.fromEntries(REGIONS.map(({ code, folder }) => [code, pgliteFolderServer(path.join(cwd, ".data", folder))]));
  }
  const mainUrl = env.DATABASE_URL;
  if (!mainUrl) throw new Error("DATABASE_URL is not set. Connect the main database's Neon project to this Vercel project.");
  const connected = REGIONS.map(({ code, label, connection }) => {
    const url = env[connection.url];
    if (!url) throw new Error(`${connection.url} is not set. Connect the ${label} Neon project to this Vercel project.`);
    return { code, label, setting: connection.url, url, adminUrl: env[connection.unpooled] || url };
  });
  connected.forEach(({ label, setting, url }, index) => {
    if (sameServer(mainUrl, url)) throw new Error(`${setting} is the main database's server (DATABASE_URL). It must be the ${label} Neon project.`);
    const same = connected.slice(0, index).find((other) => sameServer(other.url, url));
    if (same) throw new Error(`${setting} is the ${same.label} server (${same.setting}). It must be the ${label} Neon project.`);
  });
  return Object.fromEntries(connected.map(({ code, url, adminUrl }) => [code, postgresServer({ url, adminUrl })]));
}

export type WorkspaceDirectory = ReturnType<typeof createWorkspaceDirectory>;

/** A transaction on the main database. */
type Tx = Parameters<Parameters<MainDb["transaction"]>[0]>[0];

const errorText = (error: unknown) => {
  const e = error as { message?: string; cause?: { message?: string } };
  return [e.message, e.cause?.message].filter(Boolean).join(": ") || String(error);
};

export function createWorkspaceDirectory({
  main,
  servers,
  migrationsFolder = WORKSPACE_MIGRATIONS,
}: {
  main: MainDb;
  servers: Record<string, DatabaseServer>;
  migrationsFolder?: string;
}) {
  // Databases checked since this process started (so since the last deploy), by workspace, region and name.
  const ready = new Map<string, Promise<WorkspaceDb>>();
  let latestMigration: number | undefined;

  const serverFor = (region: string) => {
    const server = servers[region];
    if (!server) throw new Error(`No database server for region "${region}" in this environment.`);
    return server;
  };

  /** Runs fn while holding this workspace's lock, so only one request at a time makes or migrates its database. */
  const locked = <T>(workspaceId: string, fn: (tx: Tx) => Promise<T>) =>
    main.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-database:${workspaceId}`}, 0))`);
      return fn(tx);
    });

  const find = async (reader: Pick<Tx, "select">, workspaceId: string) => {
    const [row] = await reader
      .select({ region: workspaceList.dataRegion, databaseName: workspaceList.databaseName })
      .from(workspaceList)
      .where(eq(workspaceList.id, workspaceId));
    return row ?? null;
  };

  const findRecord = async (reader: Pick<Tx, "select">, workspaceId: string): Promise<WorkspaceRecord | null> => {
    const row = await find(reader, workspaceId);
    return row?.databaseName ? { workspaceId, region: row.region, databaseName: row.databaseName } : null;
  };

  async function checkIdentity(db: WorkspaceDb, workspaceId: string, databaseName: string) {
    const [row] = await db.select({ workspaceId: workspaceIdentity.workspaceId }).from(workspaceIdentity);
    if (row?.workspaceId === workspaceId) return;
    throw new Error(
      row
        ? `Database ${databaseName} belongs to another workspace, not ${workspaceId}.`
        : `Database ${databaseName} names no workspace.`,
    );
  }

  async function isUpToDate(db: WorkspaceDb): Promise<boolean> {
    latestMigration ??= readMigrationFiles({ migrationsFolder }).at(-1)?.folderMillis ?? 0;
    try {
      const result = await db.execute(sql`select max(created_at) as at from drizzle.__drizzle_migrations`);
      const at = (result as unknown as { rows: { at: string | number | null }[] }).rows[0]?.at;
      return at != null && Number(at) >= latestMigration;
    } catch {
      return false; // never migrated
    }
  }

  /**
   * Make, migrate and record the workspace's database in its data region, unless it has one. The name and timezone typed
   * at sign-up go into it (#214), and fill writes its first login (#215). Recorded last, in the main database, so nobody finds
   * a workspace that isn't all there. When anything fails nothing is recorded, but what fill wrote stays, so it must be able
   * to run again. fill must not use the main database: a transaction on it is open.
   */
  async function provision(
    workspaceId: string,
    { name, timezone }: { name: string; timezone: string | null },
    fill?: (db: WorkspaceDb) => Promise<void>,
  ): Promise<WorkspaceRecord> {
    return (
      (await findRecord(main, workspaceId)) ??
      locked(workspaceId, async (tx) => {
        const existing = await findRecord(tx, workspaceId);
        if (existing) return existing;
        const held = await find(tx, workspaceId);
        if (!held) throw new Error(`No workspace ${workspaceId}.`);
        const { region } = held;
        const databaseName = databaseNameFor(workspaceId);
        const server = serverFor(region);
        await server.createDatabase(databaseName);
        await server.migrate(databaseName, migrationsFolder);
        const db = await server.open(databaseName);
        await db.insert(workspaceIdentity).values({ workspaceId }).onConflictDoNothing();
        await checkIdentity(db, workspaceId, databaseName);
        await db.insert(settings).values({ name, timezone }).onConflictDoNothing();
        await fill?.(db);
        await tx.update(workspaceList).set({ databaseName }).where(eq(workspaceList.id, workspaceId));
        return { workspaceId, region, databaseName };
      })
    );
  }

  async function prepare(record: WorkspaceRecord): Promise<WorkspaceDb> {
    const server = serverFor(record.region);
    const db = await server.open(record.databaseName);
    // A deploy migrates every database; one that missed it (or failed) is migrated now, or refused if it still fails.
    if (!(await isUpToDate(db))) await locked(record.workspaceId, () => server.migrate(record.databaseName, migrationsFolder));
    await checkIdentity(db, record.workspaceId, record.databaseName);
    return db;
  }

  /** The workspace's own database, ready and migrated. Throws for a workspace with none: its email isn't verified yet. */
  async function open(workspaceId: string): Promise<WorkspaceDb> {
    const record = await findRecord(main, workspaceId);
    if (!record) throw new Error(`Workspace ${workspaceId} has no database.`);
    const key = `${record.workspaceId}/${record.region}/${record.databaseName}`;
    let opening = ready.get(key);
    if (!opening) {
      opening = prepare(record);
      ready.set(key, opening);
      opening.catch(() => ready.delete(key));
    }
    return opening;
  }

  /** Every workspace that has a database, oldest first. */
  async function all(): Promise<WorkspaceRecord[]> {
    const rows = await main
      .select({ workspaceId: workspaceList.id, region: workspaceList.dataRegion, databaseName: workspaceList.databaseName })
      .from(workspaceList)
      .where(isNotNull(workspaceList.databaseName))
      .orderBy(asc(workspaceList.createdAt));
    return rows.map((row) => ({ ...row, databaseName: row.databaseName! }));
  }

  /** At deploy: migrate every workspace database. Returns which were migrated and which failed, and why. */
  async function migrateAll() {
    const migrated: string[] = [];
    const failed: { workspaceId: string; databaseName: string; error: string }[] = [];
    for (const record of await all()) {
      try {
        await locked(record.workspaceId, () => serverFor(record.region).migrate(record.databaseName, migrationsFolder));
        migrated.push(record.workspaceId);
      } catch (error) {
        failed.push({ workspaceId: record.workspaceId, databaseName: record.databaseName, error: errorText(error) });
      }
    }
    return { migrated, failed };
  }

  return { provision, open, all, migrateAll };
}
