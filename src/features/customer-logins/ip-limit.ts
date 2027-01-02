// The limit per IP address on customers' sign-in (#484, docs/requirements/later/portal.md "Sign-in protection"): at most 20 failed ones
// in 15 minutes, as for staff (src/features/auth/ip-limit.ts), but counted in the workspace's own database, so for each workspace by
// itself (ADR 0007). signIn (./customer-logins) asks isUsedUp before it looks at the password, and counts a wrong email or password.
import { customerSignInFailureByIp } from "@/db/workspace-schema";
import { ipLimit } from "@/lib/ip-limit";

export const failedCustomerSignIns = ipLimit(customerSignInFailureByIp, { countColumn: "failures", atMost: 20, withinMs: 15 * 60_000 });
