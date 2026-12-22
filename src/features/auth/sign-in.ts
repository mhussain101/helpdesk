// Signing in with email and password (#11). Any wrong email or password gets one answer; a locked account gets
// another, which offers a password reset; an IP address with too many failures gets a third (#12). The lock and the
// per-IP limit are kept by the auth factory's hooks (see ./lockout and ./ip-limit).
// At a workspace's subdomain (#78) only its own staff can sign in: anyone else gets the wrong-password answer, which
// counts as a failed sign-in, even with their right password, so a subdomain never tells who has an account elsewhere.
// That answer still checks the password, against a dummy hash (#104), so it takes as long as a real wrong password.
import { isAPIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { requestIp, type Auth } from "@/lib/auth";
import { TOO_MANY_TRIES_CODE, countFailedSignIn, isIpBlocked } from "./ip-limit";
import { LOCKED_CODE } from "./lockout";
import { recordFailedSignIn } from "./sign-in-audit";

// A scrypt hash, made with Better Auth's own hashPassword, of a random password nobody knows (#104).
const DUMMY_PASSWORD_HASH =
  "3eafbff1bf18a78df905d57b3c344aed:7524ab7402ac841090a208dbc32068ae2ce21497b67ed8652b0caf7c98aa2014a076914f1ca69b7928d6af70be9f30d0e1a43567a26f2dc395cc966f4f287060";

export type SignInResult = { ok: true; verified: boolean } | { ok: false; error: "wrong" | "locked" | "too-many" };

/** Whether this email belongs to staff of the workspace at this subdomain. */
async function belongsTo(db: Db, email: string, subdomain: string): Promise<boolean> {
  const rows = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(user.email, email), eq(organization.slug, subdomain)))
    .limit(1);
  return rows.length > 0;
}

/** subdomain and db: signing in at a workspace's subdomain. */
export async function signIn(
  deps: { auth: Auth; headers?: Headers; db?: Db; subdomain?: string },
  input: { email: string; password: string },
): Promise<SignInResult> {
  const email = input.email.trim().toLowerCase();
  if (deps.db && deps.subdomain && !(await belongsTo(deps.db, email, deps.subdomain))) {
    const ip = deps.headers ? requestIp(deps.auth, deps.headers) : null;
    if (ip && (await isIpBlocked(deps.db, ip))) return { ok: false, error: "too-many" };
    // As long as checking a real password: the timing must not show who is staff here (#104).
    await (await deps.auth.$context).password.verify({ hash: DUMMY_PASSWORD_HASH, password: input.password });
    if (ip) await countFailedSignIn(deps.db, ip);
    await recordFailedSignIn(deps.db, { email, event: "wrong-password", ipAddress: ip, userAgent: deps.headers?.get("user-agent") || null });
    return { ok: false, error: "wrong" };
  }
  try {
    const result = await deps.auth.api.signInEmail({ body: { email, password: input.password }, headers: deps.headers });
    return { ok: true, verified: result.user.emailVerified };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    const code = error.body?.code;
    return { ok: false, error: code === LOCKED_CODE ? "locked" : code === TOO_MANY_TRIES_CODE ? "too-many" : "wrong" };
  }
}
