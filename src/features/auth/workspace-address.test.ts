import { describe, expect, it } from "vitest";
import { checkAddress, suggestAddress } from "./workspace-address";

describe("checkAddress", () => {
  it("accepts lowercase letters, numbers and hyphens, 3 to 30 characters", () => {
    expect(checkAddress("acme")).toBeNull();
    expect(checkAddress("acme-support-2")).toBeNull();
    expect(checkAddress("abc")).toBeNull();
    expect(checkAddress("a".repeat(30))).toBeNull();
  });

  it("refuses an address under 3 characters", () => {
    expect(checkAddress("ab")).toBe("Use at least 3 characters");
    expect(checkAddress("")).toBe("Use at least 3 characters");
  });

  it("refuses an address over 30 characters", () => {
    expect(checkAddress("a".repeat(31))).toBe("Use 30 characters or fewer");
  });

  it("refuses capitals, spaces, dots and other symbols", () => {
    for (const address of ["Acme", "acme support", "acme.help", "acme_co", "café"]) {
      expect(checkAddress(address)).toBe("Use only lowercase letters, numbers and hyphens");
    }
  });

  it("refuses a hyphen at either end", () => {
    expect(checkAddress("-acme")).toBe("Don't start or end with a hyphen");
    expect(checkAddress("acme-")).toBe("Don't start or end with a hyphen");
  });

  it("refuses the reserved addresses", () => {
    const reserved = ["admin", "api", "app", "dev", "help", "mail", "preview", "staging", "status", "support", "www"];
    for (const address of reserved) expect(checkAddress(address)).toBe("That subdomain is reserved");
  });
});

describe("suggestAddress", () => {
  it("lowercases the workspace name and joins its words with hyphens", () => {
    expect(suggestAddress("Acme Support Team")).toBe("acme-support-team");
  });

  it("drops accents and symbols", () => {
    expect(suggestAddress("Café & Co!")).toBe("cafe-co");
  });

  it("stops at 30 characters without a trailing hyphen", () => {
    expect(suggestAddress("Northern Lights Customer Care Team")).toBe("northern-lights-customer-care");
  });
});
