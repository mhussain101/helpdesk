import { describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type RegionDbs } from "@/db/client";
import { memoryRegionDbs } from "@/test/region-dbs";
import { appStatus } from "./status";

describe("the app's status", () => {
  it("names the version, and no database when they all answer", async () => {
    const main = await createPgliteMainDb("memory://");
    expect(await appStatus({ main: async () => main, regionDbs: memoryRegionDbs(), commit: "abc123" })).toEqual({ commit: "abc123", failed: [] });
  });

  it("names each database that fails or doesn't answer in time, and never says why", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const working = memoryRegionDbs();
    const regionDbs: RegionDbs = (region) => (region === "uk" ? new Promise(() => {}) : working(region));
    await working("eu"); // Made before the clock starts.
    const status = await appStatus({ main: () => Promise.reject(new Error("password is hunter2")), regionDbs, timeoutMs: 1_000 });
    expect(status).toEqual({ commit: null, failed: ["main", "uk"] });
    expect(log).toHaveBeenCalledTimes(2);
  });
});
