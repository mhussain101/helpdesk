import { describe, expect, it } from "vitest";
import { supportEmail } from "./support-email";

describe("supportEmail", () => {
  it("is support@chatnow.help when SUPPORT_EMAIL is not set", () => {
    expect(supportEmail({})).toBe("support@chatnow.help");
    expect(supportEmail({ SUPPORT_EMAIL: "" })).toBe("support@chatnow.help");
    expect(supportEmail({ SUPPORT_EMAIL: "   " })).toBe("support@chatnow.help");
  });

  it("is the address SUPPORT_EMAIL names, without stray spaces", () => {
    expect(supportEmail({ SUPPORT_EMAIL: " help@example.com " })).toBe("help@example.com");
  });
});
