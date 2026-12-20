// The workspace's timezone (D74): an IANA name such as Europe/Berlin, asked on sign-up.
// Shared by the sign-up form (the list) and the server (the check), so both go by the same rules.

export const TIMEZONE_INVALID = "Choose a timezone from the list";

/** What sign-up offers before the browser's own timezone is known, and what earlier workspaces got. */
export const DEFAULT_TIMEZONE = "UTC";

/** Every IANA timezone this runtime knows, A to Z, with UTC first. */
export function timezoneList(): string[] {
  return [DEFAULT_TIMEZONE, ...Intl.supportedValuesOf("timeZone").filter((tz) => tz !== DEFAULT_TIMEZONE)];
}

/**
 * What sign-up selects before the owner picks: the browser's own timezone, else the guess from the visitor's
 * internet address (Vercel's x-vercel-ip-timezone header), else UTC. A browser that says only UTC counts as
 * none, since privacy modes report UTC whatever the real timezone is.
 */
export function preselectTimezone(browser: string | null, fromAddress: string | null): string {
  if (browser && !isUtc(browser)) return browser;
  if (fromAddress && isTimezone(fromAddress)) return fromAddress;
  return browser || DEFAULT_TIMEZONE;
}

const isUtc = (tz: string) => tz === "UTC" || tz === "Etc/UTC";

export type TimezoneOption = { value: string; label: string };
export type TimezoneGroup = { label: string; options: TimezoneOption[] };

/**
 * names grouped by region (America, Europe…), each labelled with its place and its offset on the day `now`,
 * e.g. "New York (UTC-05:00)", or with its place alone when now is null. UTC, and any name without a region,
 * comes first in a group of its own.
 */
export function timezoneGroups(names: string[], now: Date | null = new Date()): TimezoneGroup[] {
  const groups = new Map<string, TimezoneOption[]>();
  for (const tz of [...names].sort()) {
    const slash = tz.indexOf("/");
    const region = slash === -1 ? DEFAULT_TIMEZONE : tz.slice(0, slash);
    const place = (slash === -1 ? tz : tz.slice(slash + 1)).replaceAll("_", " ").replaceAll("/", " / ");
    const options = groups.get(region) ?? [];
    options.push({ value: tz, label: now ? `${place} (${utcOffset(tz, now)})` : place });
    groups.set(region, options);
  }
  const regions = [...groups.keys()].sort((a, b) => (a === DEFAULT_TIMEZONE ? -1 : b === DEFAULT_TIMEZONE ? 1 : a.localeCompare(b)));
  return regions.map((label) => ({ label, options: groups.get(label)! }));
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

/**
 * Whether tz is an IANA timezone name. Not only the names timezoneList() shows: runtimes disagree on
 * old and new names (Asia/Calcutta and Asia/Kolkata), and a browser's own name must be accepted.
 */
export function isTimezone(tz: string): boolean {
  if (!NAME.test(tz)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
