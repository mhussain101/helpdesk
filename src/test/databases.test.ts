// The databases that tests are given (#308): that the app opens them when told to, that nothing of them is left
// for it after the test, and that servers and databases can be passed in.
import { expect, it, vi } from "vitest";
import { getMainDb, getRegionDb } from "@/db/client";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { testDatabases } from "./databases";
import { makeWorkspace } from "./workspaces";

vi.mock("server-only", () => ({}));

const names = () => Object.keys(globalThis);
const atFirst = names();
/** What the app has been given to keep open: its main database, its region databases and its workspaces. */
const opened = () => names().filter((name) => name.startsWith("helpdesk") && !atFirst.includes(name));

it("puts a test's databases in the app's place", async () => {
  const dbs = await testDatabases();
  expect(opened()).toEqual([]);
  await dbs.asTheApps();
  expect(opened()).toHaveLength(3);
  expect(await getMainDb()).toBe(dbs.main);
  expect(await getRegionDb("uk")).toBe(await dbs.regionDbs("uk"));
  expect(await getWorkspaceDirectory()).toBe(dbs.workspaces);
});

it("leaves none of them there for the test after", () => {
  expect(opened()).toEqual([]);
});

it("finds the same workspaces through a server used in place of its own", async () => {
  const { main, workspaces, servers } = await testDatabases();
  await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" });
  const { workspaces: same } = await testDatabases({ main, servers });
  expect(await same.open("w-acme")).toBeDefined();
  const { workspaces: broken } = await testDatabases({ main, servers: { eu: { ...servers.eu, open: () => Promise.reject(new Error("Neon is down")) } } });
  await expect(broken.open("w-acme")).rejects.toThrow("Neon is down");
});
