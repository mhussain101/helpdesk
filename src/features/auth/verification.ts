// Finishing email verification, and telling which browser signed up.
// The sign-up browser holds a random secret in a cookie; we keep only its hash. A link signs a browser
// in only when that browser's secret matches the user named in the (already verified) link.
import { isAPIError } from "better-auth/api";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { pendingVerification, user } from "@/db/schema";
import { VERIFICATION_LINK_SECONDS, type Auth } from "@/lib/auth";

export const PENDING_COOKIE = "helpdesk_pending_verification";

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** Remember the signing-up browser. Returns the secret for its cookie. */
export async function startPendingVerification(db: Db, userId: string): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  await db.insert(pendingVerification).values({
    id: randomUUID(),
    userId,
    secretHash: hash(secret),
    expiresAt: new Date(Date.now() + VERIFICATION_LINK_SECONDS * 1000),
  });
  return secret;
}

/** Where a signed-in person must go instead of a protected page: the holding page until verified, else null. */
export function holdingPageFor(user: { email: string; emailVerified: boolean }): string | null {
  return user.emailVerified ? null : `/check-email?email=${encodeURIComponent(user.email)}`;
}

export type HoldingPageView =
  | { redirect: string }
  | { email: string; action: "sign-out" }
  | { email: string; action: "sign-in"; signInHref: string };

/**
 * What the "Check your email" page shows. A signed-in unverified person, or the browser that signed up, gets
 * "Sign out". Anyone else gets "Sign in to continue" with the email filled in (D84), or the sign-in page if
 * no email is known.
 */
export function holdingPageView(input: {
  user: { email: string; emailVerified: boolean } | null;
  pendingEmail: string | null;
  emailParam?: string;
}): HoldingPageView {
  if (input.user) return input.user.emailVerified ? { redirect: "/inbox" } : { email: input.user.email, action: "sign-out" };
  if (input.pendingEmail) return { email: input.pendingEmail, action: "sign-out" };
  const email = input.emailParam?.trim();
  if (!email) return { redirect: "/sign-in" };
  return { email, action: "sign-in", signInHref: `/sign-in?email=${encodeURIComponent(email)}` };
}

/** The unverified person who signed up in this browser, or null. */
export async function pendingUser(db: Db, secret: string | undefined): Promise<{ id: string; email: string } | null> {
  if (!secret) return null;
  const [row] = await db
    .select({ id: user.id, email: user.email, verified: user.emailVerified })
    .from(pendingVerification)
    .innerJoin(user, eq(user.id, pendingVerification.userId))
    .where(and(eq(pendingVerification.secretHash, hash(secret)), gt(pendingVerification.expiresAt, new Date())));
  return row && !row.verified ? { id: row.id, email: row.email } : null;
}

/** The unverified email this browser signed up with, or null. */
export async function pendingEmail(db: Db, secret: string | undefined): Promise<string | null> {
  return (await pendingUser(db, secret))?.email ?? null;
}

export type VerifyResult =
  | { status: "invalid" }
  | { status: "verified"; email: string }
  | { status: "signed-in"; email: string };

export async function verifyLink(
  deps: { auth: Auth; db: Db },
  input: { token: string; secret?: string },
): Promise<VerifyResult> {
  try {
    await deps.auth.api.verifyEmail({ query: { token: input.token } });
  } catch (error) {
    // Not instanceof: the auth instance is shared across Next.js server bundles, each with its own copy of
    // Better Auth's error class, so the error may come from another copy than the one imported here.
    if (isAPIError(error)) {
      // Say why in the server log (the reason code only, never the token or the email address).
      console.warn("Verification link refused:", error.body?.code ?? error.status);
      return { status: "invalid" };
    }
    throw error;
  }
  // verifyEmail has checked the signature and expiry, so the payload can be trusted.
  const payload = JSON.parse(Buffer.from(input.token.split(".")[1], "base64url").toString("utf8")) as {
    email?: string;
    userId?: string;
  };
  const [owner] = payload.userId
    ? await deps.db.select().from(user).where(eq(user.id, payload.userId))
    : await deps.db.select().from(user).where(eq(user.email, String(payload.email)));
  if (!owner) return { status: "invalid" };

  const pending = await deps.db.select().from(pendingVerification).where(eq(pendingVerification.userId, owner.id));
  await deps.db.delete(pendingVerification).where(eq(pendingVerification.userId, owner.id));
  const now = new Date();
  const sameBrowser =
    !!input.secret && pending.some((p) => p.secretHash === hash(input.secret!) && p.expiresAt > now);
  if (!sameBrowser) return { status: "verified", email: owner.email };

  await deps.auth.api.openSession({ body: { userId: owner.id } });
  return { status: "signed-in", email: owner.email };
}
