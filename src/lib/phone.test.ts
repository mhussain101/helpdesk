// The phone field's rules (#77, baseline §1j): a country and a number checked against that country's format.
import { existsSync } from "node:fs";
import { getCountries, getExampleNumber } from "libphonenumber-js/max";
import examples from "libphonenumber-js/mobile/examples";
import { describe, expect, it } from "vitest";
import { INVALID_PHONE, countryFromHeaders, fullPhone, parsePhone, phoneCountries, shownPhone } from "./phone";

describe("parsePhone", () => {
  it("accepts a UK number typed with or without the country code, as the same number", () => {
    expect(parsePhone("GB", "020 7946 0000")).toEqual({ ok: true, phone: "+442079460000" });
    expect(parsePhone("GB", "+44 20 7946 0000")).toEqual({ ok: true, phone: "+442079460000" });
  });

  it("refuses a number that isn't valid for the country", () => {
    expect(parsePhone("GB", "12345")).toEqual({ ok: false, error: INVALID_PHONE });
    expect(INVALID_PHONE).toBe("Enter a valid phone number");
  });

  it("refuses a number valid only in Germany for the United Kingdom, and accepts it for Germany", () => {
    expect(parsePhone("GB", "030 1234567")).toEqual({ ok: false, error: INVALID_PHONE });
    expect(parsePhone("DE", "030 1234567")).toEqual({ ok: true, phone: "+49301234567" });
  });

  it("refuses another country's code typed with the number", () => {
    expect(parsePhone("GB", "+49 30 1234567")).toEqual({ ok: false, error: INVALID_PHONE });
  });

  it("saves no phone for an empty number, whatever the country", () => {
    expect(parsePhone("GB", "   ")).toEqual({ ok: true, phone: null });
    expect(parsePhone("", "")).toEqual({ ok: true, phone: null });
  });

  it("refuses a number with a country that isn't in the list", () => {
    expect(parsePhone("ZZ", "020 7946 0000")).toEqual({ ok: false, error: INVALID_PHONE });
    expect(parsePhone("", "020 7946 0000")).toEqual({ ok: false, error: INVALID_PHONE });
  });

  it("accepts a number of a territory that shares the chosen country's code, for the country that code belongs to", () => {
    // 07911 numbers are Guernsey's, on the UK's +44.
    expect(parsePhone("GB", "07911 123456")).toEqual({ ok: true, phone: "+447911123456" });
    // But a Canadian number is not accepted as a number in the United States' sense the other way round.
    expect(parsePhone("CA", "+1 212 736 1234")).toEqual({ ok: false, error: INVALID_PHONE });
  });
});

describe("shownPhone", () => {
  it("shows a saved number as it is written in its own country, with that country", () => {
    expect(shownPhone("+442079460000")).toEqual({ country: "GB", number: "020 7946 0000" });
    expect(shownPhone("+49301234567")).toEqual({ country: "DE", number: "030 1234567" });
  });

  it("shows a number that saves again unchanged, in every country", () => {
    const changed = getCountries().flatMap((country) => {
      const phone = getExampleNumber(country, examples)?.number;
      if (!phone) return [];
      const shown = shownPhone(phone);
      const saved = parsePhone(shown.country, shown.number);
      return saved.ok && saved.phone === phone ? [] : [{ country, phone, shown, saved }];
    });
    expect(changed).toEqual([]);
  });
});

describe("fullPhone", () => {
  it("shows a saved number with its country code, for where no country is beside it", () => {
    expect(fullPhone("+442079460000")).toBe("+44 20 7946 0000");
    expect(fullPhone("+49301234567")).toBe("+49 30 1234567");
  });
});

describe("phoneCountries", () => {
  it("names each country with its calling code, in alphabetical order", () => {
    const countries = phoneCountries();
    expect(countries).toContainEqual({ value: "GB", label: "United Kingdom (+44)", code: "+44" });
    expect(countries).toContainEqual({ value: "DE", label: "Germany (+49)", code: "+49" });
    const labels = countries.map((c) => c.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "en-GB")));
  });

  it("has a flag for every country", () => {
    expect(phoneCountries().filter(({ value }) => !existsSync(`public/flags/${value}.svg`))).toEqual([]);
  });
});

describe("countryFromHeaders", () => {
  it("is the visitor's country from Vercel's header, or the United Kingdom when it isn't known", () => {
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "DE" }))).toBe("DE");
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "fr" }))).toBe("FR");
    expect(countryFromHeaders(new Headers())).toBe("GB");
    expect(countryFromHeaders(new Headers({ "x-vercel-ip-country": "XX" }))).toBe("GB");
  });
});
