import { describe, expect, it } from "vitest";
import { demoNoticeOn } from "./demo-notice";

describe("demoNoticeOn", () => {
  it("is on when DEMO_NOTICE is not set: the default until go-live", () => {
    expect(demoNoticeOn({})).toBe(true);
    expect(demoNoticeOn({ DEMO_NOTICE: "" })).toBe(true);
  });

  it("is on when DEMO_NOTICE says on", () => {
    for (const value of ["on", "true", "1", "yes"]) expect(demoNoticeOn({ DEMO_NOTICE: value })).toBe(true);
  });

  it("is off when DEMO_NOTICE says off, however it is written", () => {
    for (const value of ["off", "OFF", " Off ", "false", "0", "no"]) expect(demoNoticeOn({ DEMO_NOTICE: value })).toBe(false);
  });
});
