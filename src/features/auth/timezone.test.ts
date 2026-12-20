import { describe, expect, it } from "vitest";
import { timezoneGroups } from "./timezone";

// Mid-January, so offsets are winter ones wherever daylight saving applies.
const winter = new Date("2026-01-15T12:00:00Z");

describe("timezoneGroups", () => {
  it("groups names by region, A to Z, with UTC on its own first", () => {
    const groups = timezoneGroups(["UTC", "Europe/London", "America/New_York", "Asia/Kolkata", "America/Chicago"], winter);
    expect(groups.map((group) => group.label)).toEqual(["UTC", "America", "Asia", "Europe"]);
    expect(groups[1].options.map((option) => option.value)).toEqual(["America/Chicago", "America/New_York"]);
  });

  it("labels each name with its place, spaces for underscores, and its offset from UTC", () => {
    const groups = timezoneGroups(["UTC", "America/New_York", "Asia/Kolkata", "America/Argentina/Buenos_Aires"], winter);
    expect(groups.flatMap((group) => group.options)).toEqual([
      { value: "UTC", label: "UTC (UTC+00:00)" },
      { value: "America/Argentina/Buenos_Aires", label: "Argentina / Buenos Aires (UTC-03:00)" },
      { value: "America/New_York", label: "New York (UTC-05:00)" },
      { value: "Asia/Kolkata", label: "Kolkata (UTC+05:30)" },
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
