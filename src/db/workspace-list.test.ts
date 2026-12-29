// The workspace list (#306) against real Postgres: PGlite in memory. Who has which subdomain, and what becomes of one that is
// left (#152). What each screen makes of it is in the tests of sign-up, sign-in, Settings and receiving.
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteMainDb, type MainDb } from "./client";
import { at, changeSubdomain, entry, heldBefore, hold, isFree, letGo, madeDatabase, noChangeUntil, releaseOldSubdomains, workspace, workspaces } from "./workspace-list";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-12-24T09:00:00Z");
const day = (days: number) => new Date(start.getTime() + days * DAY);
const often = { changes: 100, withinMs: DAY };

let main: MainDb;
beforeEach(async () => {
  main = await createPgliteMainDb("memory://");
});

/** A workspace at this subdomain, made on this day. Its ID is "w-" and that. */
async function made(subdomain: string, now = start, region = "eu") {
  const id = `w-${subdomain}`;
  expect(await hold(main, { id, subdomain, region }, now)).toBe("held");
  await madeDatabase(main, id, `ws_${subdomain}`);
  return { id, subdomain, region, databaseName: `ws_${subdomain}` };
}
const move = (id: string, to: string, now = start) => changeSubdomain(main, id, to, now, often);

describe("what is at a subdomain", () => {
  it("is nothing, a held subdomain, or a workspace once its database is made", async () => {
    expect(await at(main, "acme")).toBeNull();
    await hold(main, { id: "w-acme", subdomain: "acme", region: "uk" });
    expect(await at(main, "acme")).toEqual({ held: { id: "w-acme", region: "uk" } });
    await madeDatabase(main, "w-acme", "ws_acme");
    expect(await at(main, "acme")).toEqual({ workspace: { id: "w-acme", subdomain: "acme", region: "uk", databaseName: "ws_acme" } });
  });

  it("is, for 90 days, the workspace that left it, at its subdomain of the day; then nothing", async () => {
    const acme = await made("acme");
    await move(acme.id, "acme-help");
    await move(acme.id, "acme-3", day(20));
    const now = { ...acme, subdomain: "acme-3" };
    expect(await at(main, "acme", day(20))).toEqual({ workspace: now, movedFrom: "acme" });
    expect(await at(main, "acme-help", day(20))).toEqual({ workspace: now, movedFrom: "acme-help" });
    expect(await at(main, "acme-3", day(20))).toEqual({ workspace: now });

    expect(await at(main, "acme", new Date(day(90).getTime() - 1))).toMatchObject({ movedFrom: "acme" });
    expect(await at(main, "acme", day(90))).toBeNull();
    // Its own 90 days count from when it was left.
    expect(await at(main, "acme-help", day(90))).toMatchObject({ movedFrom: "acme-help" });
  });

  it("is the workspace itself after a switch back, and the one left behind leads there", async () => {
    const acme = await made("acme");
    await move(acme.id, "acme-help");
    await move(acme.id, "acme", day(1));
    expect(await at(main, "acme", day(1))).toEqual({ workspace: acme });
    expect(await at(main, "acme-help", day(1))).toEqual({ workspace: acme, movedFrom: "acme-help" });
  });

  it("is whoever took it after the 90 days", async () => {
    const acme = await made("acme");
    await move(acme.id, "acme-help");
    expect(await hold(main, { id: "w-new", subdomain: "acme", region: "eu" }, day(90))).toBe("held");
    expect(await at(main, "acme", day(90))).toEqual({ held: { id: "w-new", region: "eu" } });
  });
});

describe("a free subdomain", () => {
  it("is one that nobody has or holds", async () => {
    expect(await isFree(main, "acme")).toBe(true);
    await hold(main, { id: "w-acme", subdomain: "acme", region: "eu" });
    expect(await isFree(main, "acme")).toBe(false);
    await madeDatabase(main, "w-acme", "ws_acme");
    expect(await isFree(main, "acme")).toBe(false);
  });

  it("isn't one that was left in the last 90 days, except to the workspace that left it", async () => {
    const [acme, bolt] = [await made("acme"), await made("bolt")];
    await move(acme.id, "acme-help");
    const before = new Date(day(90).getTime() - 1);
    expect(await isFree(main, "acme", {}, before)).toBe(false);
    expect(await isFree(main, "acme", { for: bolt.id }, before)).toBe(false);
    expect(await isFree(main, "acme", { for: acme.id }, before)).toBe(true);
    expect(await isFree(main, "acme", {}, day(90))).toBe(true);
  });
});

describe("by ID", () => {
  it("a workspace is found, and a held subdomain is never taken for one", async () => {
    const acme = await made("acme");
    await hold(main, { id: "w-new", subdomain: "newco", region: "uk" });
    expect(await workspace(main, acme.id)).toEqual(acme);
    expect(await workspace(main, "w-new")).toBeNull();
    expect(await workspace(main, "nobody")).toBeNull();
    expect(await entry(main, acme.id)).toEqual({ workspace: acme });
    expect(await entry(main, "w-new")).toEqual({ held: { id: "w-new", region: "uk" } });
    expect(await entry(main, "nobody")).toBeNull();
  });

  it("every workspace is listed, oldest first, or only those asked for", async () => {
    const newer = await made("newer", day(2));
    const older = await made("older", day(1), "uk");
    await hold(main, { id: "w-new", subdomain: "newco", region: "eu" });
    expect(await workspaces(main)).toEqual([older, newer]);
    expect(await workspaces(main, [newer.id, "w-new", "nobody"])).toEqual([newer]);
    expect(await workspaces(main, [])).toEqual([]);
  });
});

describe("holding a subdomain", () => {
  it("has one winner when two ask at once", async () => {
    const both = ["w-1", "w-2"].map((id) => hold(main, { id, subdomain: "acme", region: "eu" }));
    expect((await Promise.all(both)).sort()).toEqual(["held", "taken"]);
  });

  it("can be let go, which never touches a workspace", async () => {
    const acme = await made("acme");
    await hold(main, { id: "w-new", subdomain: "newco", region: "eu" });
    await letGo(main, [acme.id, "w-new"]);
    expect(await isFree(main, "newco")).toBe(true);
    expect(await at(main, "acme")).toEqual({ workspace: acme });
  });

  it("is listed by region once it is this old, a workspace never", async () => {
    await made("acme");
    await hold(main, { id: "w-old", subdomain: "old", region: "eu" }, start);
    await hold(main, { id: "w-later", subdomain: "later", region: "eu" }, day(1));
    await hold(main, { id: "w-uk", subdomain: "uk", region: "uk" }, start);
    expect(await heldBefore(main, "eu", start)).toEqual(["w-old"]);
  });
});

describe("a change of subdomain", () => {
  it("says which one was left", async () => {
    const acme = await made("acme");
    expect(await move(acme.id, "acme-help")).toEqual({ ok: true, from: "acme" });
    expect(await workspace(main, acme.id)).toEqual({ ...acme, subdomain: "acme-help" });
  });

  it("is refused to the one it has, one someone else has or holds, and one kept for another; and then changes nothing", async () => {
    const [acme, bolt] = [await made("acme"), await made("bolt")];
    await hold(main, { id: "w-new", subdomain: "newco", region: "eu" });
    await move(bolt.id, "bolt-help");
    expect(await move(acme.id, "acme")).toEqual({ ok: false, why: "same" });
    for (const taken of ["newco", "bolt-help", "bolt"]) expect(await move(acme.id, taken)).toEqual({ ok: false, why: "taken" });
    expect(await workspace(main, acme.id)).toEqual(acme);
    expect(await noChangeUntil(main, acme.id, { changes: 1, withinMs: DAY }, start)).toBeNull();
  });

  it("is only for a workspace", async () => {
    await hold(main, { id: "w-new", subdomain: "newco", region: "eu" });
    await expect(move("w-new", "other")).rejects.toThrow("No workspace w-new.");
    expect(await at(main, "newco")).toMatchObject({ held: { id: "w-new" } });
  });

  it("keeps to the caller's rule, and says until when", async () => {
    const acme = await made("acme");
    const rule = { changes: 2, withinMs: 30 * DAY };
    const change = (to: string, now: Date) => changeSubdomain(main, acme.id, to, now, rule);
    await change("acme-2", start);
    expect(await noChangeUntil(main, acme.id, rule, start)).toBeNull();
    await change("acme-3", day(10));
    expect(await noChangeUntil(main, acme.id, rule, day(10))).toEqual(day(30));
    expect(await change("acme-4", day(29))).toEqual({ ok: false, why: "too-many", until: day(30) });
    expect(await change("acme-4", day(30))).toEqual({ ok: true, from: "acme-3" });
    expect(await noChangeUntil(main, acme.id, rule, day(30))).toEqual(day(40));
  });

  it("of two at once counts the first against the second", async () => {
    const acme = await made("acme");
    const rule = { changes: 1, withinMs: DAY };
    const both = await Promise.all(["acme-2", "acme-3"].map((to) => changeSubdomain(main, acme.id, to, start, rule)));
    expect(both.filter(({ ok }) => ok)).toHaveLength(1);
    expect(both.find(({ ok }) => !ok)).toEqual({ ok: false, why: "too-many", until: day(1) });
  });
});

it("the daily job releases what was left 90 days ago, once", async () => {
  const acme = await made("acme");
  await move(acme.id, "acme-2");
  await move(acme.id, "acme-3", day(1));
  expect(await releaseOldSubdomains(main, new Date(day(90).getTime() - 1))).toBe(0);
  expect(await releaseOldSubdomains(main, day(90))).toBe(1);
  expect(await releaseOldSubdomains(main, day(90))).toBe(0);
  expect(await at(main, "acme-2", day(90))).toMatchObject({ movedFrom: "acme-2" });
});
