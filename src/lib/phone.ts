// Phone numbers (#77, baseline §1j), for staff and customers alike: a country and a number checked against that
// country's own format, stored in one international form (E.164, e.g. +442079460000).
// Uses libphonenumber-js with its full ("max") metadata, which knows each country's number ranges, not only their
// lengths. Server code only: the phone field gets its country list as props, so the library (some 145 kB) stays out
// of the browser bundle. The check runs in the form's server action, so its message shows as soon as it is submitted.
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import metadata from "libphonenumber-js/metadata.max.json";

export const INVALID_PHONE = "Enter a valid phone number";

/** Where we pre-select when the visitor's country isn't known. */
export const DEFAULT_COUNTRY: CountryCode = "GB";

const COUNTRIES = new Set<string>(getCountries());

function isCountry(code: string): code is CountryCode {
  return COUNTRIES.has(code);
}

export type PhoneResult = { ok: true; phone: string | null } | { ok: false; error: string };

/**
 * The number as stored, or null for an empty number. The chosen country's code may be typed with it; any other
 * country's is refused. A number of a territory that shares a calling code (Guernsey's on +44) is accepted for the
 * country that code belongs to (the United Kingdom), but not the other way round.
 */
export function parsePhone(country: string, number: string): PhoneResult {
  if (!number.trim()) return { ok: true, phone: null };
  if (!isCountry(country)) return { ok: false, error: INVALID_PHONE };
  const parsed = parsePhoneNumberFromString(number, country);
  if (!parsed || !parsed.isValid()) return { ok: false, error: INVALID_PHONE };
  const sameCountry = parsed.country === country;
  const ownsTheCode =
    parsed.countryCallingCode === getCountryCallingCode(country) &&
    metadata.country_calling_codes[parsed.countryCallingCode]?.[0] === country;
  if (!sameCountry && !ownsTheCode) return { ok: false, error: INVALID_PHONE };
  return { ok: true, phone: parsed.number };
}

/**
 * A saved number as the field shows it again: its country, whose flag and code sit beside the number, and the number
 * as that country writes it, "020 7946 0000". One of no single country keeps its code.
 */
export function shownPhone(phone: string): { country: CountryCode; number: string } {
  const parsed = parsePhoneNumberFromString(phone);
  if (!parsed?.country) return { country: DEFAULT_COUNTRY, number: fullPhone(phone) };
  return { country: parsed.country, number: parsed.formatNational() };
}

/** A saved number with its code, "+44 20 7946 0000", for where no country is beside it. */
export function fullPhone(phone: string): string {
  return parsePhoneNumberFromString(phone)?.formatInternational() ?? phone;
}

/** code: the calling code, "+44". A country's flag is public/flags/<value>.svg. */
export type CountryOption = { value: string; label: string; code: string };

/** Every country with its calling code, named with it too, e.g. "United Kingdom (+44)", in alphabetical order. */
export function phoneCountries(): CountryOption[] {
  const names = new Intl.DisplayNames(["en-GB"], { type: "region" });
  return getCountries()
    .map((country) => {
      const code = `+${getCountryCallingCode(country)}`;
      return { value: country, label: `${names.of(country) ?? country} (${code})`, code };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "en-GB"));
}

/** The country the visitor's IP address comes from (Vercel's x-vercel-ip-country), or the United Kingdom. */
export function countryFromHeaders(headers: Headers): CountryCode {
  const code = headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  return isCountry(code) ? code : DEFAULT_COUNTRY;
}
