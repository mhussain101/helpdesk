import { describe, expect, it } from "vitest";
import { DATA_REGIONS, preselectDataRegion } from "./data-region";

describe("the data region on sign-up (#94)", () => {
  it("offers EU and UK, and nothing else", () => {
    expect(DATA_REGIONS.map((r) => r.label)).toEqual(["EU (Frankfurt)", "UK (London)"]);
  });

  it.each([
    ["Europe/London", "uk"],
    ["Europe/Berlin", "eu"],
    ["Europe/Dublin", "eu"],
    ["America/New_York", "eu"],
    ["UTC", "eu"],
    [null, "eu"],
  ])("starts a browser in %s on %s", (timezone, region) => {
    expect(preselectDataRegion(timezone)).toBe(region);
  });
});
