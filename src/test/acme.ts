// For tests: a clean Acme workspace before each test (#472, spec #471), asked for in one line at the top of a test file. The only place where a test
// gets Acme, and the only one that empties tables: a list of tables written in a test file is refused by the lint (eslint.config.mjs). Which
// tables there are comes from the schemas, so a new one needs no edit here or in any test.
import { is, sql } from "drizzle-orm";
import { PgTable, type PgDatabase, type PgQueryResultHKT } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import * as regionSchema from "@/db/schema";
import * as workspaceSchema from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { workspaceStaff, type StaffMember } from "@/features/tickets/tickets";
import { REGIONS } from "@/lib/regions";
import { DEFAULT_REGION, testDatabases, type TestDatabases } from "./databases";
import { makeWorkspace, type Staff } from "./workspaces";

/** For makeWorkspace(), in a test whose databases are its own: one of the daily job, say. Every other gets Acme from cleanAcmeEachTest(). */
export const ACME = { id: "w-acme", name: "Acme", slug: "acme" };
/** Who works at Acme in most tests, one or the other. Each is its owner unless a role is added. */
export const PRIYA: Staff = { id: "u-priya", name: "Priya Shah", email: "priya@example.com" };
export const AISHA: Staff = { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" };
const BOLT = { id: "w-bolt", name: "Bolt", slug: "bolt" };

// What the test file stands on, from its first beforeAll on. bolt: only when asked for. staff: who works at Acme, as the app lists them.
export let dbs: TestDatabases;
export let main: MainDb;
export let regionDbs: RegionDbs;
export let workspaces: WorkspaceDirectory;
/** Of Acme's data region. */
export let regionDb: RegionDb;
export let acme: WorkspaceDb;
export let bolt: WorkspaceDb;
export let staff: StaffMember[];

type Scene = {
  /** Who works at Acme: Priya Shah, its owner, unless this says otherwise. [] is nobody. */
  staff?: Staff[];
  /** Acme's data region. */
  region?: string;
  /** Bolt, a second workspace, is there too: {} is with nobody working there, in the first data region. */
  bolt?: { staff?: Staff[]; region?: string };
  /** Tables, of a workspace or a region, whose rows stay from one test to the next. Postgres refuses one that points at a table that isn't kept. */
  keep?: PgTable[];
};

let cleaners: (() => Promise<void>)[] = [];

/**
 * Call at the top of a test file, or of a describe. Makes the databases once, with Acme in them, and before each test puts both workspaces back as they were
 * made and empties the region databases. The main database stays as it is: a test that moves a subdomain moves it back.
 */
export function cleanAcmeEachTest({ staff: atAcme = [PRIYA], region = DEFAULT_REGION, bolt: withBolt, keep = [] }: Scene = {}): void {
  beforeAll(async () => {
    dbs = await testDatabases({ regions: REGIONS.map(({ code }) => code) });
    ({ main, regionDbs, workspaces } = dbs);
    acme = await makeWorkspace(dbs, { ...ACME, dataRegion: region }, atAcme);
    if (withBolt) bolt = await makeWorkspace(dbs, { ...BOLT, dataRegion: withBolt.region }, withBolt.staff);
    staff = await workspaceStaff(acme);
    // All opened here, as one first opened in a test is closed after it (close-databases.ts).
    const regions = await Promise.all(REGIONS.map(({ code }) => regionDbs(code)));
    regionDb = await regionDbs(region);
    cleaners = await Promise.all([
      ...(withBolt ? [acme, bolt] : [acme]).map((db) => cleaner(db, workspaceSchema, keep)),
      ...regions.map((db) => cleaner(db, regionSchema, keep)),
    ]);
  });
  beforeEach(cleanAcme);
}

/** The same cleaning, in the middle of a test. */
export async function cleanAcme(): Promise<void> {
  for (const clean of cleaners) await clean();
}

/** What puts a database back as it is now: every table of its schema emptied, and the rows that are in them now put back. */
async function cleaner<S extends Record<string, unknown>>(db: PgDatabase<PgQueryResultHKT, S>, schema: S, keep: PgTable[]): Promise<() => Promise<void>> {
  const tables = Object.values(schema).filter((table): table is PgTable => is(table, PgTable) && !keep.includes(table));
  const first: { table: PgTable; rows: Record<string, unknown>[] }[] = [];
  for (const table of tables) {
    const rows = await db.select().from(table);
    if (rows.length > 0) first.push({ table, rows });
  }
  const emptyAll = sql`truncate ${sql.join(tables.map((table) => sql`${table}`), sql`, `)}`;
  return async () => {
    await db.execute(emptyAll);
    for (const { table, rows } of first) await db.insert(table).values(rows);
  };
}
