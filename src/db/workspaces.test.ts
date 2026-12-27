// The workspace directory (#75, ADR-0002) against real Postgres: PGlite in memory for the main database and
// for each workspace database, plus a PGlite folder as on a laptop.
import { eq, isNotNull, sql } from "drizzle-orm";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteMainDb, type MainDb } from "./client";
import { workspaceList } from "./main-schema";
import { settings, workspaceIdentity } from "./workspace-schema";
import {
  createWorkspaceDirectory,
  databaseNameFor,
  memoryServer,
  pgliteFolderServer,
  postgresServer,
  serversFromEnv,
  workspaceDatabaseUrl,
  type DatabaseServer,
  type WorkspaceDb,
} from "./workspaces";

let main: MainDb;
let eu: ReturnType<typeof memoryServer>;
let uk: ReturnType<typeof memoryServer>;

beforeEach(async () => {
  main = await createPgliteMainDb("memory://");
  eu = memoryServer();
  uk = memoryServer();
});

async function aWorkspace(dataRegion: "eu" | "uk" = "eu"): Promise<string> {
  const id = crypto.randomUUID();
  await main.insert(workspaceList).values({ id, slug: `acme-${id.slice(0, 8)}`, dataRegion });
  return id;
}

/** What was typed at sign-up. */
const acme = { name: "Acme", timezone: "Europe/London" };

const directory = (servers: Record<string, DatabaseServer> = { eu }, migrationsFolder?: string) =>
  createWorkspaceDirectory({ main, servers, migrationsFolder });

/** What the main database says of every workspace that has a database. */
const mapRows = () =>
  main
    .select({ workspaceId: workspaceList.id, region: workspaceList.dataRegion, databaseName: workspaceList.databaseName })
    .from(workspaceList)
    .where(isNotNull(workspaceList.databaseName));

async function identityOf(db: WorkspaceDb) {
  const [row] = await db.select().from(workspaceIdentity);
  return row?.workspaceId;
}

describe("provisioning a workspace", () => {
  it("makes one migrated database in EU, records it in the main database, and marks it as that workspace's", async () => {
    const id = await aWorkspace();
    const record = await directory().provision(id, acme);

    expect(record).toMatchObject({ workspaceId: id, region: "eu", databaseName: databaseNameFor(id) });
    expect(await mapRows()).toEqual([record]);
    expect(eu.databaseNames()).toEqual([databaseNameFor(id)]);
    expect(await identityOf(await eu.open(record.databaseName))).toBe(id);
  });

  it("makes it on the UK connection for a UK workspace, and on the EU one for an EU workspace (#94)", async () => {
    const [british, european] = [await aWorkspace("uk"), await aWorkspace("eu")];
    const workspaces = directory({ eu, uk });

    expect(await workspaces.provision(british, acme)).toMatchObject({ workspaceId: british, region: "uk" });
    expect(uk.databaseNames()).toEqual([databaseNameFor(british)]);
    expect(eu.databaseNames()).toEqual([]);
    expect(await identityOf(await workspaces.open(british))).toBe(british);

    expect(await workspaces.provision(european, acme)).toMatchObject({ workspaceId: european, region: "eu" });
    expect(eu.databaseNames()).toEqual([databaseNameFor(european)]);
    expect(uk.databaseNames()).toEqual([databaseNameFor(british)]);
  });

  it("fails for a UK workspace where there is no UK connection, and makes nothing in EU instead (#94)", async () => {
    const id = await aWorkspace("uk");
    await expect(directory({ eu }).provision(id, acme)).rejects.toThrow('No database server for region "uk"');
    expect(eu.databaseNames()).toEqual([]);
    expect(await mapRows()).toEqual([]);
  });

  it("changes nothing when done again, or twice at once", async () => {
    const id = await aWorkspace();
    const workspaces = directory();
    const first = await workspaces.provision(id, acme);
    const [again, atOnce1, atOnce2] = await Promise.all([
      workspaces.provision(id, acme),
      directory().provision(id, acme),
      directory().provision(id, acme),
    ]);

    expect([again, atOnce1, atOnce2]).toEqual([first, first, first]);
    expect(await mapRows()).toHaveLength(1);
    expect(eu.databaseNames()).toEqual([first.databaseName]);
    expect(eu.created).toBe(1);
  });

  it("two workspaces asking at once each get their own database", async () => {
    const [a, b] = [await aWorkspace(), await aWorkspace()];
    await Promise.all([directory().provision(a, acme), directory().provision(b, acme)]);
    expect((await mapRows()).map((r) => r.workspaceId).sort()).toEqual([a, b].sort());
    expect(eu.databaseNames().sort()).toEqual([databaseNameFor(a), databaseNameFor(b)].sort());
  });

  it("records nothing when the database can't be made, and the next try starts again; it gets the name and timezone typed at sign-up", async () => {
    const id = await aWorkspace();
    const broken: DatabaseServer = { ...eu, createDatabase: async () => Promise.reject(new Error("Neon is down")) };
    await expect(directory({ eu: broken }).provision(id, acme)).rejects.toThrow("Neon is down");
    expect(await mapRows()).toEqual([]);

    const { databaseName } = await directory().provision(id, acme);
    expect(await mapRows()).toHaveLength(1);
    expect(await (await eu.open(databaseName)).select({ name: settings.name, timezone: settings.timezone }).from(settings)).toEqual([acme]);
  });

  it("fills a new database once, together with recording it: when that fails, nothing is recorded and the next try fills it (#215)", async () => {
    const id = await aWorkspace();
    const filled: string[] = [];
    const fill = async (db: WorkspaceDb) => {
      filled.push((await identityOf(db))!);
      if (filled.length === 1) throw new Error("The connection was lost");
    };
    await expect(directory().provision(id, acme, fill)).rejects.toThrow("The connection was lost");
    expect(await mapRows()).toEqual([]);

    await directory().provision(id, acme, fill);
    await directory().provision(id, acme, fill);
    expect(filled).toEqual([id, id]);
  });

  it("names databases so Postgres takes them as they are", () => {
    const name = databaseNameFor("Some-Better-Auth-ID_42");
    expect(name).toMatch(/^ws_[0-9a-f]{32}$/);
    expect(databaseNameFor("Some-Better-Auth-ID_42")).toBe(name);
    expect(databaseNameFor("some-better-auth-id_42")).not.toBe(name);
  });
});

describe("opening a workspace", () => {
  it("returns its own database", async () => {
    const [a, b] = [await aWorkspace(), await aWorkspace()];
    const workspaces = directory();
    await workspaces.provision(a, acme);
    await workspaces.provision(b, acme);

    expect(await identityOf(await workspaces.open(a))).toBe(a);
    expect(await identityOf(await workspaces.open(b))).toBe(b);
  });

  it("refuses one that has no database yet, an unfinished sign-up's, and makes it none (#215)", async () => {
    const id = await aWorkspace();
    await expect(directory().open(id)).rejects.toThrow(/has no database/);
    expect(await mapRows()).toEqual([]);
    expect(eu.databaseNames()).toEqual([]);
  });

  it("refuses a database that belongs to another workspace", async () => {
    const [a, b] = [await aWorkspace(), await aWorkspace()];
    await directory().provision(a, acme);
    await directory().provision(b, acme);
    // A row pointing at the wrong database, by mistake or by a bad restore.
    await main.update(workspaceList).set({ databaseName: "swap" }).where(eq(workspaceList.id, b));
    await main.update(workspaceList).set({ databaseName: databaseNameFor(b) }).where(eq(workspaceList.id, a));

    await expect(directory().open(a)).rejects.toThrow(/belongs to another workspace/);
  });

  it("refuses a workspace whose region has no database server here", async () => {
    const id = await aWorkspace();
    await directory().provision(id, acme);
    await main.update(workspaceList).set({ dataRegion: "uk" });
    await expect(directory().open(id)).rejects.toThrow(/region "uk"/);
  });
});

describe("migrations", () => {
  /** A copy of the workspace migrations, to add one to as a later deploy would. */
  function migrationsCopy(): string {
    const folder = path.join(mkdtempSync(path.join(tmpdir(), "workspace-migrations-")), "drizzle-workspace");
    cpSync(path.join(process.cwd(), "drizzle-workspace"), folder, { recursive: true });
    return folder;
  }

  function addMigration(folder: string, tag: string, statements: string) {
    const journalPath = path.join(folder, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8"));
    const last = journal.entries.at(-1);
    journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1000, tag });
    writeFileSync(journalPath, JSON.stringify(journal));
    writeFileSync(path.join(folder, `${tag}.sql`), statements);
  }

  const tableExists = async (db: WorkspaceDb, table: string) => {
    const result = await db.execute(sql`select 1 from information_schema.tables where table_name = ${table}`);
    return (result as unknown as { rows: unknown[] }).rows.length > 0;
  };

  it("migrates a database that missed a deploy the first time it is opened after it", async () => {
    const folder = migrationsCopy();
    const id = await aWorkspace();
    await directory({ eu }, folder).provision(id, acme);

    addMigration(folder, "0001_later_ticket", `CREATE TABLE "note" ("id" text PRIMARY KEY);`);
    const afterDeploy = directory({ eu }, folder);
    expect(await tableExists(await afterDeploy.open(id), "note")).toBe(true);
  });

  it("refuses a database whose migration fails on first use, and leaves it as it was", async () => {
    const folder = migrationsCopy();
    const id = await aWorkspace();
    await directory({ eu }, folder).provision(id, acme);

    addMigration(
      folder,
      "0001_broken",
      `CREATE TABLE "note" ("id" text PRIMARY KEY);\n--> statement-breakpoint\nSELECT * FROM "no_such_table";`,
    );
    await expect(directory({ eu }, folder).open(id)).rejects.toThrow();
    expect(await tableExists(await eu.open(databaseNameFor(id)), "note")).toBe(false);
  });

  it("at deploy, migrates every workspace database and names any that failed", async () => {
    const folder = migrationsCopy();
    const [a, b] = [await aWorkspace(), await aWorkspace()];
    await directory({ eu }, folder).provision(a, acme);
    await directory({ eu }, folder).provision(b, acme);
    // b's database got a table in the way, so its migration can't run.
    await (await eu.open(databaseNameFor(b))).execute(sql`CREATE TABLE "note" ("id" text PRIMARY KEY)`);
    addMigration(folder, "0001_later_ticket", `CREATE TABLE "note" ("id" text PRIMARY KEY);`);

    const result = await directory({ eu }, folder).migrateAll();
    expect(result.migrated).toEqual([a]);
    expect(result.failed.map((f) => f.workspaceId)).toEqual([b]);
    expect(result.failed[0].error).toMatch(/note/);
    expect(await tableExists(await eu.open(databaseNameFor(a)), "note")).toBe(true);
  });

  it("lists every workspace that has a database", async () => {
    const [a, b] = [await aWorkspace(), await aWorkspace()];
    await aWorkspace(); // no database yet
    await directory().provision(a, acme);
    await directory().provision(b, acme);
    expect((await directory().all()).map((r) => r.workspaceId).sort()).toEqual([a, b].sort());
  });
});

describe("where workspace databases are", () => {
  it("on a laptop, keeps each one in its own PGlite folder that outlives the process", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "workspaces-"));
    const id = await aWorkspace();
    await createWorkspaceDirectory({ main, servers: { eu: pgliteFolderServer(dir) } }).provision(id, acme);
    expect(existsSync(path.join(dir, databaseNameFor(id)))).toBe(true);

    const reopened = createWorkspaceDirectory({ main, servers: { eu: pgliteFolderServer(dir) } });
    expect(await identityOf(await reopened.open(id))).toBe(id);
  });

  it("on Postgres, reaches a workspace database on the same server as the region's connection", () => {
    expect(workspaceDatabaseUrl("postgresql://app:secret@ep-1-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require", "ws_abc")).toBe(
      "postgresql://app:secret@ep-1-pooler.eu-central-1.aws.neon.tech/ws_abc?sslmode=require",
    );
  });

  it("refuses an unpooled connection to another server than the pooled one", () => {
    expect(() =>
      postgresServer({
        url: "postgresql://app:secret@ep-preview-pooler.eu-central-1.aws.neon.tech/neondb",
        adminUrl: "postgresql://app:secret@ep-production.eu-central-1.aws.neon.tech/neondb",
      }),
    ).toThrow(/same server/);
    expect(() =>
      postgresServer({
        url: "postgresql://app:secret@ep-preview-pooler.eu-central-1.aws.neon.tech/neondb",
        adminUrl: "postgresql://app:secret@ep-preview.eu-central-1.aws.neon.tech/neondb",
      }),
    ).not.toThrow();
  });

  const mainUrl = "postgresql://app:secret@ep-main-pooler.eu-west-2.aws.neon.tech/neondb";
  const euUrl = "postgresql://app:secret@ep-frankfurt-pooler.eu-central-1.aws.neon.tech/neondb";
  const ukUrl = "postgresql://app:secret@ep-london-pooler.eu-west-2.aws.neon.tech/neondb";

  const connected = { DATABASE_URL: mainUrl, EU_DATABASE_URL: euUrl, UK_DATABASE_URL: ukUrl };

  it("takes each region's server from its own setting (#94, #218)", () => {
    expect(Object.keys(serversFromEnv({ VERCEL: "1", ...connected })).sort()).toEqual(["eu", "uk"]);
  });

  it("refuses to start when the main database's or a region's connection isn't set, so a deploy fails, naming the setting", () => {
    expect(() => serversFromEnv({ VERCEL: "1" })).toThrow(/^DATABASE_URL is not set/);
    expect(() => serversFromEnv({ ...connected, VERCEL: "1", DATABASE_URL: "" })).toThrow(/^DATABASE_URL is not set/);
    expect(() => serversFromEnv({ ...connected, EU_DATABASE_URL: "" })).toThrow(/^EU_DATABASE_URL is not set/);
    expect(() => serversFromEnv({ ...connected, UK_DATABASE_URL: "" })).toThrow(/^UK_DATABASE_URL is not set/);
  });

  it("refuses two databases on one server, or an unpooled connection to another server", () => {
    const direct = (url: string) => url.replace("-pooler", "");
    expect(() => serversFromEnv({ ...connected, UK_DATABASE_URL: direct(euUrl) })).toThrow(/UK_DATABASE_URL.*EU/);
    expect(() => serversFromEnv({ ...connected, EU_DATABASE_URL: direct(mainUrl) })).toThrow(/^EU_DATABASE_URL is the main database's server/);
    expect(() => serversFromEnv({ ...connected, UK_DATABASE_URL: mainUrl })).toThrow(/^UK_DATABASE_URL is the main database's server/);
    expect(() => serversFromEnv({ ...connected, UK_DATABASE_URL_UNPOOLED: ukUrl.replace("ep-london-pooler", "ep-production") })).toThrow(/same server/);
  });

  it("on a laptop, keeps both regions in folders of their own and never uses a UK connection", async () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "laptop-"));
    const servers = serversFromEnv({ UK_DATABASE_URL: ukUrl }, cwd);
    const [european, british] = [await aWorkspace("eu"), await aWorkspace("uk")];
    await directory(servers).provision(european, acme);
    await directory(servers).provision(british, acme);
    expect(readdirSync(path.join(cwd, ".data", "workspaces"))).toEqual([databaseNameFor(european)]);
    expect(readdirSync(path.join(cwd, ".data", "workspaces-uk"))).toEqual([databaseNameFor(british)]);
  });
});
