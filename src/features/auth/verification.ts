// Finishing email verification, and telling which browser signed up.
// The sign-up browser holds a random secret in a cookie; we keep only its hash. A link signs a browser
// in only when that browser's secret matches the user named in the (already verified) link.
import { isAPIError } from "better-auth/api";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { pendingVerification, user, verificationEmail } from "@/db/schema";
import { VERIFICATION_LINK_SECONDS, type Auth } from "@/lib/auth";

export const PENDING_COOKIE = "helpdesk_pending_verification";

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/**
 * Remember the signing-up browser. Returns the secret for its cookie. existingAccount: it signed up with an email
 * that already had an account, so it gets the holding page but no link ever signs it in.
 */
export async function startPendingVerification(
  db: Db,
  userId: string,
  { existingAccount = false }: { existingAccount?: boolean } = {},
): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  await db.insert(pendingVerification).values({
    id: randomUUID(),
    userId,
    secretHash: hash(secret),
    existingAccount,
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

/** email: the address the holding page shows, which a change may have set to another account's address (#42). */
export type PendingUser = { id: string; email: string; existingAccount: boolean };

/**
 * Who this browser is waiting on: the unverified person who signed up here, or, when the email already had an
 * account, that account whether verified or not (so the holding page looks the same either way). Else null.
 */
export async function pendingUser(db: Db, secret: string | undefined): Promise<PendingUser | null> {
  if (!secret) return null;
  const [row] = await db
    .select({
      id: user.id,
      email: user.email,
      verified: user.emailVerified,
      existingAccount: pendingVerification.existingAccount,
      shownEmail: verificationEmail.shownEmail,
    })
    .from(pendingVerification)
    .innerJoin(user, eq(user.id, pendingVerification.userId))
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .where(and(eq(pendingVerification.secretHash, hash(secret)), gt(pendingVerification.expiresAt, new Date())));
  if (!row || (row.verified && !row.existingAccount)) return null;
  // A browser that typed a known email shows that email, whatever that account's own sign-up has done since.
  const email = row.existingAccount ? row.email : (row.shownEmail ?? row.email);
  return { id: row.id, email, existingAccount: row.existingAccount };
}

/** The email this browser is waiting on, or null. */
export async function pendingEmail(db: Db, secret: string | undefined): Promise<string | null> {
  return (await pendingUser(db, secret))?.email ?? null;
}

export type VerifyResult =
  | { status: "invalid" }
  | { status: "verified"; email: string }
  | { status: "signed-in"; email: string };

/**
 * Only where the browser is and what it is, for the sign-in audit row (#43). Not its cookies: a session it already has
 * (even someone else's, unverified) must not decide whether the link signs it in.
 */
function originOnly(headers: Headers | undefined): Headers | undefined {
  if (!headers) return undefined;
  const origin = new Headers();
  for (const name of ["x-forwarded-for", "user-agent"]) {
    const value = headers.get(name);
    if (value) origin.set(name, value);
  }
  return origin;
}

/** headers: the browser's request, so the session it opens notes where it signed in (#43). */
export async function verifyLink(
  deps: { auth: Auth; db: Db; headers?: Headers },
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

  // Only the owner's own sign-up browsers. A browser that signed up again with this email keeps its holding page
  // and is never signed in.
  const ownSignUp = and(eq(pendingVerification.userId, owner.id), eq(pendingVerification.existingAccount, false));
  const pending = await deps.db.select().from(pendingVerification).where(ownSignUp);
  await deps.db.delete(pendingVerification).where(ownSignUp);
  const now = new Date();
  const sameBrowser =
    !!input.secret && pending.some((p) => p.secretHash === hash(input.secret!) && p.expiresAt > now);
  if (!sameBrowser) return { status: "verified", email: owner.email };

  await deps.auth.api.openSession({ body: { userId: owner.id }, headers: originOnly(deps.headers) });
  return { status: "signed-in", email: owner.email };
}
