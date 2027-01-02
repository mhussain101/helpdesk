// The one counter behind every "at most N from one IP address in a window" (#309), on a real in-memory database: a region
// table, which is counted after the check, the main database's, whose column for the address has another name, and a workspace's (#484).
import { beforeEach, describe, expect, it } from "vitest";
import type { MainDb, RegionDb } from "@/db/client";
import { reminderPressByIp } from "@/db/main-schema";
import { signInFailureByIp } from "@/db/schema";
import { customerSignInFailureByIp } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { ipLimit } from "./ip-limit";

const HOME = "192.0.2.1";
const OTHER = "192.0.2.2";
const START = new Date("2026-12-29T10:00:00.000Z");
const MINUTE = 60_000;
const after = (ms: number) => new Date(START.getTime() + ms);

const limit = ipLimit(signInFailureByIp, { countColumn: "failures", atMost: 3, withinMs: 10 * MINUTE });

let db: RegionDb;
beforeEach(async () => {
  db = await (await testDatabases()).regionDbs("eu");
});

const rows = () => db.select().from(signInFailureByIp).orderBy(signInFailureByIp.ip);

describe("counting", () => {
  it("says whether each one is still within the limit", async () => {
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push(await limit.count(db, HOME, after(i)));
    expect(answers).toEqual([true, true, true, false, false]);
    expect(await rows()).toEqual([{ ip: HOME, failures: 5, windowStartedAt: START }]);
  });

  it("counts each address apart", async () => {
    for (let i = 0; i < 3; i++) await limit.count(db, HOME, START);
    expect(await limit.count(db, OTHER, START)).toBe(true);
    expect(await limit.count(db, HOME, START)).toBe(false);
  });

  it("counts all that arrive at the same instant", async () => {
    const answers = await Promise.all(Array.from({ length: 5 }, () => limit.count(db, HOME, START)));
    expect(answers.filter(Boolean)).toHaveLength(3);
    expect((await rows())[0].failures).toBe(5);
  });
});

describe("the window", () => {
  it("starts at the first count, and a later one doesn't move it", async () => {
    await limit.count(db, HOME, START);
    await limit.count(db, HOME, after(9 * MINUTE));
    expect(await rows()).toEqual([{ ip: HOME, failures: 2, windowStartedAt: START }]);
  });

  it("is still open just before its end, and a new one starts at its end", async () => {
    for (let i = 0; i < 3; i++) await limit.count(db, HOME, START);
    expect(await limit.count(db, HOME, after(10 * MINUTE - 1))).toBe(false);
    expect(await limit.count(db, HOME, after(10 * MINUTE))).toBe(true);
    expect(await rows()).toEqual([{ ip: HOME, failures: 1, windowStartedAt: after(10 * MINUTE) }]);
  });
});

describe("asking without counting", () => {
  it("says used up from the last one allowed until the window ends, and counts nothing", async () => {
    expect(await limit.isUsedUp(db, HOME, START)).toBe(false);
    expect(await rows()).toEqual([]);
    for (let i = 0; i < 2; i++) await limit.count(db, HOME, START);
    expect(await limit.isUsedUp(db, HOME, START)).toBe(false);
    await limit.count(db, HOME, START);
    expect(await limit.isUsedUp(db, HOME, START)).toBe(true);
    expect(await limit.isUsedUp(db, OTHER, START)).toBe(false);
    expect(await limit.isUsedUp(db, HOME, after(10 * MINUTE - 1))).toBe(true);
    expect(await limit.isUsedUp(db, HOME, after(10 * MINUTE))).toBe(false);
    expect((await rows())[0].failures).toBe(3);
  });
});

describe("what is kept", () => {
  it("is no address past its window: every count deletes those", async () => {
    await limit.count(db, HOME, START);
    await limit.count(db, OTHER, after(10 * MINUTE - 1));
    expect((await rows()).map((row) => row.ip)).toEqual([HOME, OTHER]);
    await limit.count(db, OTHER, after(10 * MINUTE));
    expect((await rows()).map((row) => row.ip)).toEqual([OTHER]);
  });

  it("nor after the daily job, which keeps those still in theirs", async () => {
    await limit.count(db, HOME, START);
    await limit.count(db, OTHER, after(MINUTE));
    await limit.forgetOld(db, after(10 * MINUTE));
    expect((await rows()).map((row) => row.ip)).toEqual([OTHER]);
  });
});

it("works on the main database's table too, where the address's column has another name", async () => {
  const { main } = await testDatabases();
  const presses = ipLimit(reminderPressByIp, { countColumn: "presses", atMost: 1, withinMs: MINUTE });
  expect(await presses.count(main, "scrambled", START)).toBe(true);
  expect(await presses.isUsedUp(main, "scrambled", START)).toBe(true);
  expect(await presses.count(main, "scrambled", START)).toBe(false);
  expect(await main.select().from(reminderPressByIp)).toEqual([{ ip: "scrambled", presses: 2, windowStartedAt: START }]);
});

describe("in a workspace's own database", () => {
  const perWorkspace = ipLimit(customerSignInFailureByIp, { countColumn: "failures", atMost: 2, withinMs: 10 * MINUTE });

  it("counts, answers and forgets as in the others, and each workspace by itself", async () => {
    const dbs = await testDatabases();
    const acme = await makeWorkspace(dbs, { id: "w-acme", name: "Acme", slug: "acme" });
    const beta = await makeWorkspace(dbs, { id: "w-beta", name: "Beta", slug: "beta" });
    const answers = [];
    for (let i = 0; i < 3; i++) answers.push(await perWorkspace.count(acme, HOME, after(i)));
    expect(answers).toEqual([true, true, false]);
    expect(await perWorkspace.isUsedUp(acme, HOME, START)).toBe(true);
    expect(await perWorkspace.isUsedUp(beta, HOME, START)).toBe(false);
    expect(await beta.select().from(customerSignInFailureByIp)).toEqual([]);

    expect(await perWorkspace.isUsedUp(acme, HOME, after(10 * MINUTE))).toBe(false);
    await perWorkspace.count(acme, OTHER, after(10 * MINUTE));
    expect(await acme.select().from(customerSignInFailureByIp)).toEqual([{ ip: OTHER, failures: 1, windowStartedAt: after(10 * MINUTE) }]);
  });
});

// Checked by the typecheck: a line that stops being refused fails it. Never run.
export function aLimitIsOnlyCountedInTheDatabaseItsTableIsIn(main: MainDb, region: RegionDb, workspace: WorkspaceDb) {
  const inMain = ipLimit(reminderPressByIp, { countColumn: "presses", atMost: 1, withinMs: MINUTE });
  const inWorkspace = ipLimit(customerSignInFailureByIp, { countColumn: "failures", atMost: 1, withinMs: MINUTE });
  void [inMain.count(main, HOME, START), limit.count(region, HOME, START), inWorkspace.count(workspace, HOME, START)];
  // @ts-expect-error a main table's limit, in a region database
  void inMain.count(region, HOME, START);
  // @ts-expect-error a main table's limit, in a workspace database
  void inMain.count(workspace, HOME, START);
  // @ts-expect-error a region table's limit, in the main database
  void limit.count(main, HOME, START);
  // @ts-expect-error a region table's limit, in a workspace database
  void limit.count(workspace, HOME, START);
  // @ts-expect-error a workspace table's limit, in the main database
  void inWorkspace.count(main, HOME, START);
  // @ts-expect-error a workspace table's limit, in a region database
  void inWorkspace.count(region, HOME, START);
}
