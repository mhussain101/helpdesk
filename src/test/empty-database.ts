// Runs once before all the tests (vitest.config.mts). Starting a new Postgres takes PGlite about ten times as long as a
// workspace's migrations do, and most tests need three. So one empty one is made here and saved to a file, and every in-memory
// database starts as a copy of it (close-databases.ts). It has no tables: each test's databases still run their own migrations.
import { PGlite } from "@electric-sql/pglite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    emptyDatabase: string;
  }
}

export default async function setup(project: TestProject) {
  // If PGlite got stuck here with nothing left to wait for, Vitest would end as if all was well, with no test run.
  const stuck = setTimeout(() => {
    throw new Error("The tests' empty database wasn't made within a minute.");
  }, 60_000);
  const folder = mkdtempSync(path.join(tmpdir(), "helpdesk-tests-"));
  const file = path.join(folder, "empty-database.tar");
  const db = new PGlite("memory://");
  await db.waitReady;
  // Not compressed: unpacking would take longer than reading the bigger file.
  writeFileSync(file, Buffer.from(await (await db.dumpDataDir("none")).arrayBuffer()));
  await db.close();
  clearTimeout(stuck);
  project.provide("emptyDatabase", file);
  return () => rmSync(folder, { recursive: true, force: true });
}
