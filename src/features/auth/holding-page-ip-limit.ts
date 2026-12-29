// Holding-page limit per IP (#45, D87; baseline §1b): one IP address may make at most 5 presses an hour that send an
// email from the holding page: "Send the email again" and submitting a new address. The hour starts at the IP's first
// counted press. Refused presses aren't counted. Counted in the sign-up's region database (#219), one count across that
// region's sign-ups. ./change-email checks before each press and counts after it.
import { holdingPagePressByIp } from "@/db/schema";
import { ipLimit } from "@/lib/ip-limit";

export const HOLDING_PAGE_PRESSES_PER_IP = 5;

export const holdingPagePresses = ipLimit(holdingPagePressByIp, {
  countColumn: "presses",
  atMost: HOLDING_PAGE_PRESSES_PER_IP,
  withinMs: 60 * 60_000,
});
