// Per-IP sign-in limit (#12, baseline §1a): one IP address may make at most 20 failed sign-ins in 15 minutes.
// The window starts at the IP's first failure; once it has 20, every sign-in from it is refused, even with the right
// password, until the window passes. A success doesn't restart the count. Refused attempts aren't counted.
// Counted in the region database of the workspace, or unfinished sign-up, being signed in to: one count across that
// region's workspaces (#219, baseline §1m). The auth factory asks isUsedUp before every email-and-password sign-in and
// counts after a failed one, next to the per-account lock (./lockout).
import { signInFailureByIp } from "@/db/schema";
import { ipLimit } from "@/lib/ip-limit";

export const FAILED_SIGN_INS_PER_IP = 20;
export const IP_WINDOW_MINUTES = 15;

export const TOO_MANY_TRIES_CODE = "TOO_MANY_TRIES";

export const failedSignIns = ipLimit(signInFailureByIp, {
  countColumn: "failures",
  atMost: FAILED_SIGN_INS_PER_IP,
  withinMs: IP_WINDOW_MINUTES * 60_000,
});
