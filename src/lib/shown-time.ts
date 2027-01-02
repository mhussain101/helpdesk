/** A date and time as the app shows them everywhere, in this time zone: "20 Dec 2026, 09:05". Without database code, so the browser can use it. */
export function shownTime(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}
