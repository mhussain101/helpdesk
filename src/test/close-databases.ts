// Every test file loads this (vitest.config.mts). It closes the in-memory databases a test and its beforeEach made, once the
// test ends; those made in beforeAll stay for the whole file. Left open, they pile up in memory, and one that saw a test's
// clock put back from weeks ahead never rests again: PGlite's timers take the difference, which is too long for Node, so
// they go off every millisecond. That starved CI's machine until it stopped (#218).
import { afterEach, beforeEach, vi } from "vitest";

const opened = vi.hoisted(() => ({ inTest: false, databases: [] as { closed: boolean; close(): Promise<void> }[] }));

vi.mock("@electric-sql/pglite", async (importOriginal) => {
  const original = await importOriginal<typeof import("@electric-sql/pglite")>();
  class PGlite extends original.PGlite {
    constructor(...args: ConstructorParameters<typeof original.PGlite>) {
      super(...args);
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
