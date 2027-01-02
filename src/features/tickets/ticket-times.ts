// Times on tickets are in the workspace's time zone until personal time zones in Release 4 (baseline §1j).
import { signInTime } from "@/features/auth/sign-in-audit";

const formatted = (at: Date, timezone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone, ...options }).format(at);

/** "21 Dec", with the year when it isn't this year: the header's "created 21 Dec". */
export function ticketDate(at: Date, timezone: string, now = new Date()): string {
  const date = formatted(at, timezone, { day: "numeric", month: "short" });
  const year = formatted(at, timezone, { year: "numeric" });
  return year === formatted(now, timezone, { year: "numeric" }) ? date : `${date} ${year}`;
}

/** An inbox row's, a message's or a history line's time: "21 Dec 2026, 09:31", as "Your recent sign-ins" shows it (owner, 23 Dec 2026). */
export const ticketTime = signInTime;
