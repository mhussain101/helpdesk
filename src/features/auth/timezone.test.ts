import { describe, expect, it } from "vitest";
import { preselectTimezone, timezoneGroups, timezoneList } from "./timezone";

// Mid-January, so offsets are winter ones wherever daylight saving applies.
const winter = new Date("2026-01-15T12:00:00Z");

describe("timezoneList", () => {
  it("offers places only: no UTC or other names that are not a place", () => {
    const list = timezoneList();
    expect(list).toContain("Europe/London");
    expect(list.filter((tz) => !/^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//.test(tz))).toEqual([]);
  });
});

describe("timezoneGroups", () => {
  it("groups names by region, A to Z", () => {
    const groups = timezoneGroups(["Europe/London", "America/New_York", "Asia/Kolkata", "America/Chicago"], winter);
    expect(groups.map((group) => group.label)).toEqual(["America", "Asia", "Europe"]);
    expect(groups[0].options.map((option) => option.value)).toEqual(["America/Chicago", "America/New_York"]);
  });

  it("labels each name with its place, spaces for underscores, and its offset from UTC", () => {
    const groups = timezoneGroups(["Europe/London", "America/New_York", "Asia/Kolkata", "America/Argentina/Buenos_Aires"], winter);
    expect(groups.flatMap((group) => group.options)).toEqual([
      { value: "America/Argentina/Buenos_Aires", label: "Argentina / Buenos Aires (UTC-03:00)" },
      { value: "America/New_York", label: "New York (UTC-05:00)" },
      { value: "Asia/Kolkata", label: "Kolkata (UTC+05:30)" },
      { value: "Europe/London", label: "London (UTC+00:00)" },
    ]);
  });

  it("shows the offset in force on the day, so summer time moves it", () => {
    const [europe] = timezoneGroups(["Europe/London"], new Date("2026-07-15T12:00:00Z"));
    expect(europe.options).toEqual([{ value: "Europe/London", label: "London (UTC+01:00)" }]);
  });

  it("leaves offsets out when there is no day to take them from", () => {
    const [america] = timezoneGroups(["America/New_York"], null);
    expect(america.options).toEqual([{ value: "America/New_York", label: "New York" }]);
  });
});

describe("preselectTimezone", () => {
  it("picks the browser's own timezone over the guess from the internet address", () => {
    expect(preselectTimezone("Asia/Tokyo", "Europe/Berlin")).toBe("Asia/Tokyo");
  });

  it("falls back to the internet address's timezone when the browser gives none", () => {
    expect(preselectTimezone(null, "Europe/Berlin")).toBe("Europe/Berlin");
    expect(preselectTimezone("", "Europe/Berlin")).toBe("Europe/Berlin");
  });

  // Privacy modes (Firefox's, Tor) report UTC whatever the real timezone is.
  it.each(["UTC", "Etc/UTC", "Etc/GMT"])("falls back to it when the browser says only %s", (browser) => {
    expect(preselectTimezone(browser, "Europe/Berlin")).toBe("Europe/Berlin");
  });

  it.each([null, "", "UTC", "Mars/Olympus_Mons", "+01:00"])("selects nothing when there is no place to go by (guess %j)", (ip) => {
    expect(preselectTimezone("UTC", ip)).toBeNull();
    expect(preselectTimezone(null, ip)).toBeNull();
  });
});
