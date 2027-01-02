// The limits per IP address on customers' logins (docs/requirements/later/portal.md), the staff ones' numbers but counted in the workspace's own
// database, so for each workspace by itself (ADR 0007).
import { customerResendPressByIp, customerResetPressByIp, customerSignInFailureByIp } from "@/db/workspace-schema";
import { ipLimit } from "@/lib/ip-limit";

/**
 * "Sign-in protection" (#484): at most 20 failed sign-ins in 15 minutes, as for staff (src/features/auth/ip-limit.ts). signIn
 * (./customer-logins) asks isUsedUp before it looks at the password, and counts a wrong email or password, but not
 * that of an unfinished sign-up whose address has no login (#490).
 */
export const failedCustomerSignIns = ipLimit(customerSignInFailureByIp, { countColumn: "failures", atMost: 20, withinMs: 15 * 60_000 });

/** "Send the email again" (#486): at most 5 presses an hour that may send an email, as for staff (src/features/auth/holding-page-ip-limit.ts). */
export const customerResendPresses = ipLimit(customerResendPressByIp, { countColumn: "presses", atMost: 5, withinMs: 60 * 60_000 });

/** "Forgot password?" (#555): at most 5 presses an hour with a valid email, whether or not one goes, or the limit would tell who has a login. */
export const customerResetPresses = ipLimit(customerResetPressByIp, { countColumn: "presses", atMost: 5, withinMs: 60 * 60_000 });
