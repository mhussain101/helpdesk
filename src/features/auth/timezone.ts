// The workspace's timezone (D74): an IANA name such as Europe/Berlin, asked on sign-up.
// Shared by the sign-up form (the list) and the server (the check), so both go by the same rules.

export const TIMEZONE_INVALID = "Choose a timezone from the list";

/** What sign-up offers before the browser's own timezone is known, and what earlier workspaces got. */
export const DEFAULT_TIMEZONE = "UTC";

/** Every IANA timezone this runtime knows, A to Z, with UTC first. */
export function timezoneList(): string[] {
  return [DEFAULT_TIMEZONE, ...Intl.supportedValuesOf("timeZone").filter((tz) => tz !== DEFAULT_TIMEZONE)];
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
