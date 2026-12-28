// Every test file loads this (vitest.config.mts). It closes the in-memory databases a test and its beforeEach made, once the
// test ends; those made in beforeAll stay for the whole file. Left open, they pile up in memory, and one that saw a test's
// clock put back from weeks ahead never rests again: PGlite's timers take the difference, which is too long for Node, so
// they go off every millisecond. That starved CI's machine until it stopped (#218).
//
// It also starts each in-memory database as a copy of one that database-snapshots.ts made, which is much faster: the app names
// the migrations a database is for after "memory://". Running them on the copy then finds nothing left to do.
import type { PGliteOptions } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, inject, vi } from "vitest";

const opened = vi.hoisted(() => ({ inTest: false, databases: [] as { closed: boolean; close(): Promise<void> }[] }));

vi.mock("@electric-sql/pglite", async (importOriginal) => {
  const original = await importOriginal<typeof import("@electric-sql/pglite")>();
  const snapshots = new Map<string, Blob>();
  /** The saved database for these migrations; the empty one when there is none. */
  function snapshotFor(migrationsFolder: string): Blob {
    const files = inject("databaseSnapshots");
    const file = files[migrationsFolder] ?? files[""];
    let snapshot = snapshots.get(file);
    if (!snapshot) snapshots.set(file, (snapshot = new Blob([readFileSync(file)])));
    return snapshot;
  }
  class PGlite extends original.PGlite {
    constructor(dataDir: string, options?: PGliteOptions) {
      if (dataDir.startsWith("memory://")) options = { loadDataDir: snapshotFor(dataDir.slice("memory://".length)), ...options };
      super(dataDir, options);
      if (opened.inTest) opened.databases.push(this);
    }
  }
  return { ...original, PGlite };
});

// Set-up files' hooks go round a test file's own: this beforeEach runs before them, this afterEach after them.
beforeEach(() => {
  opened.inTest = true;
});
afterEach(async () => {
  opened.inTest = false;
  await Promise.all(opened.databases.splice(0).map((db) => (db.closed ? undefined : db.close())));
});
