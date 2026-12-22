// The hand-over after email verification (#78): the verification link opens on the root site, where the browser
// that signed up is recognised, but the session must belong to the workspace's subdomain (cookies are per host).
// So the root site makes a one-time link to the subdomain, which opens the session there. The link works once, for
// 60 seconds, in the same browser (user agent), and only at that person's own subdomain; a copied link does nothing.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { signInHandover } from "@/db/schema";
import { userWorkspace } from "@/features/workspaces/workspaces";
import type { Auth } from "@/lib/auth";

export const HANDOVER_SECONDS = 60;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Only where the browser is and what it is, for the sign-in audit row (#43). Not its cookies: a session it already has
 * (even someone else's, unverified) must not decide whether a link signs it in.
 */
export function originOnly(headers: Headers | undefined): Headers | undefined {
  if (!headers) return undefined;
  const origin = new Headers();
  for (const name of ["x-forwarded-for", "user-agent"]) {
    const value = headers.get(name);
    if (value) origin.set(name, value);
  }
  return origin;
}

/** Makes the one-time link's token for this person and browser. Old hand-overs are cleared out on the way. */
export async function startHandover(db: Db, input: { userId: string; userAgent: string | null }): Promise<string> {
  const now = new Date();
  await db.delete(signInHandover).where(lt(signInHandover.expiresAt, now));
  const token = randomBytes(32).toString("base64url");
  await db.insert(signInHandover).values({
    tokenHash: hash(token),
    userId: input.userId,
    userAgent: input.userAgent,
    expiresAt: new Date(now.getTime() + HANDOVER_SECONDS * 1000),
  });
  return token;
}

/**
 * At the subdomain: uses up the token and, if it is this browser's and this workspace's, opens the session (the
 * cookie is set for this host alone). False for anything else: used, expired, made-up, another browser, another
 * workspace.
 */
export async function takeHandover(
  deps: { auth: Auth; db: Db; headers?: Headers },
  input: { token: string; subdomain: string },
): Promise<boolean> {
  const now = new Date();
  const [row] = await deps.db
    .update(signInHandover)
    .set({ usedAt: now })
    .where(and(eq(signInHandover.tokenHash, hash(input.token)), isNull(signInHandover.usedAt), gt(signInHandover.expiresAt, now)))
    .returning();
  if (!row) return false;
  if ((row.userAgent ?? "") !== (deps.headers?.get("user-agent") ?? "")) return false;
  if ((await userWorkspace(deps.db, row.userId))?.slug !== input.subdomain) return false;
  await deps.auth.api.openSession({ body: { userId: row.userId }, headers: originOnly(deps.headers) });
  return true;
}
