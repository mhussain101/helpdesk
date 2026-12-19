import { describe, expect, it } from "vitest";
import { firstFreeSlug, slugFromName } from "./workspace-slug";

describe("slugFromName", () => {
  it("lowercases and joins words with hyphens", () => {
    expect(slugFromName("Acme Support Team")).toBe("acme-support-team");
  });

  it("drops accents and symbols", () => {
    expect(slugFromName("Café & Co!")).toBe("cafe-co");
  });

  it("pads names too short for an address", () => {
    expect(slugFromName("AB")).toBe("workspace-ab");
    expect(slugFromName("!!")).toBe("workspace");
  });

  it("keeps addresses to 40 characters without a trailing hyphen", () => {
    const slug = slugFromName("a".repeat(39) + " bcd");
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("firstFreeSlug", () => {
  it("adds -2, -3 when the address is taken", async () => {
    const taken = new Set(["acme", "acme-2"]);
    expect(await firstFreeSlug("acme", async (s) => taken.has(s))).toBe("acme-3");
  });
});
