// Runs once before all the tests (vitest.config.mts). Starting a new Postgres takes PGlite about ten times as long as a
// workspace's migrations do, and most tests need three. So one of each is made here, migrated by the app's own migrations and
// saved to a file, and every in-memory database starts as a copy of the one for its migrations (close-databases.ts). One made
// for no migrations, or for a test's own folder of them, starts as a copy of the empty one.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    /** Each saved database's file, by the folder of the migrations it has had; "" for the empty one. */
    databaseSnapshots: Record<string, string>;
  }
}

const MIGRATIONS = ["drizzle-main", "drizzle", "drizzle-workspace"];

export default async function setup(project: TestProject) {
  // If PGlite got stuck here with nothing left to wait for, Vitest would end as if all was well, with no test run.
  const stuck = setTimeout(() => {
    throw new Error("The tests' database snapshots weren't made within a minute.");
  }, 60_000);
  const folder = mkdtempSync(path.join(tmpdir(), "helpdesk-tests-"));
  const save = async (db: PGlite, name: string) => {
    const file = path.join(folder, `${name}.tar`);
    await db.waitReady; // Asked for sooner, the copy never comes.
    // Not compressed: unpacking would take longer than reading the bigger file.
    const saved = await db.dumpDataDir("none");
    writeFileSync(file, Buffer.from(await saved.arrayBuffer()));
    await db.close();
    return { file, saved };
  };

  const empty = await save(new PGlite("memory://"), "empty");
  const snapshots: Record<string, string> = { "": empty.file };
  for (const name of MIGRATIONS) {
    const migrationsFolder = path.join(process.cwd(), name);
    const client = new PGlite("memory://", { loadDataDir: empty.saved });
    await migrate(drizzle({ client }), { migrationsFolder });
    snapshots[migrationsFolder] = (await save(client, name)).file;
  }
  clearTimeout(stuck);
  project.provide("databaseSnapshots", snapshots);
  return () => rmSync(folder, { recursive: true, force: true });
}
