// The workspace's timezone (D74): an IANA name such as Europe/Berlin, asked on sign-up.
// Shared by the sign-up form (the list) and the server (the check), so both go by the same rules.

export const TIMEZONE_INVALID = "Choose a timezone from the list";

/** Every IANA timezone this runtime knows that is a place, A to Z. Never UTC: a workspace is somewhere. */
export function timezoneList(): string[] {
  return Intl.supportedValuesOf("timeZone").filter(isTimezone).sort();
}

/**
 * What sign-up selects before the owner picks: the browser's own timezone, else the guess from the visitor's
 * internet address (Vercel's x-vercel-ip-timezone header), else nothing, so the owner has to choose. A browser
 * that says only UTC counts as none, since privacy modes report UTC whatever the real timezone is.
 */
export function preselectTimezone(browser: string | null, fromAddress: string | null): string | null {
  if (browser && isTimezone(browser)) return browser;
  if (fromAddress && isTimezone(fromAddress)) return fromAddress;
  return null;
}

export type TimezoneOption = { value: string; label: string };
export type TimezoneGroup = { label: string; options: TimezoneOption[] };

/**
 * names grouped by region (America, Europe…), each labelled with its place and its offset on the day `now`,
 * e.g. "New York (UTC-05:00)", or with its place alone when now is null. names are places (see isTimezone).
 */
export function timezoneGroups(names: string[], now: Date | null = new Date()): TimezoneGroup[] {
  const groups = new Map<string, TimezoneOption[]>();
  for (const tz of [...names].sort()) {
    const slash = tz.indexOf("/");
    const region = tz.slice(0, slash);
    const place = tz.slice(slash + 1).replaceAll("_", " ").replaceAll("/", " / ");
    const options = groups.get(region) ?? [];
    options.push({ value: tz, label: now ? `${place} (${utcOffset(tz, now)})` : place });
    groups.set(region, options);
  }
  return [...groups].map(([label, options]) => ({ label, options }));
}

/** e.g. "UTC+05:30". Intl says "GMT" for no offset at all. */
function utcOffset(tz: string, now: Date): string {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(now)
    .find((part) => part.type === "timeZoneName")?.value;
  return !name || name === "GMT" ? "UTC+00:00" : name.replace("GMT", "UTC");
}

// A name, not an offset such as "+01:00", which Intl also accepts.
const NAME = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/;
// A place: a region of the world, then somewhere in it. Leaves out UTC, GMT, Etc/GMT+5, EST5EDT and the like.
const PLACE = /^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//;

/**
 * tz as Intl spells it (europe/berlin as Europe/Berlin), or null if it is not an IANA timezone that is a place.
 * Not only the names timezoneList() shows: runtimes disagree on old and new names (Asia/Calcutta and
 * Asia/Kolkata), and a browser's own name must be accepted.
 */
export function placeTimezone(tz: string): string | null {
  if (!NAME.test(tz)) return null;
  try {
    const resolved = new Intl.DateTimeFormat("en-US", { timeZone: tz }).resolvedOptions().timeZone;
    return PLACE.test(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

export const isTimezone = (tz: string) => placeTimezone(tz) !== null;
