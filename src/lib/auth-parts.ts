// What the staff logins (./auth.ts) and the customers' logins (src/features/customer-logins/auth.ts) both need of Better Auth. They are two
// setups that share nothing else, and neither imports the other (ADR 0015).
import type { AuthContext } from "better-auth";
import { createAuthEndpoint, getIP } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { deployment } from "@/features/tenancy/site";

/** Where the app is served: its root site (chatnow.help). Vercel gives each deployment its own address. */
export function appUrl(): string {
  return deployment().rootUrl;
}

/** The addresses Better Auth takes requests from. */
export function trustedOrigins(): string[] {
  const hosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((h): h is string => Boolean(h));
  // Each workspace's subdomain too (#78).
  const root = new URL(appUrl());
  return [appUrl(), `${root.protocol}//*.${root.host}`, ...hosts.map((h) => `https://${h}`)];
}

// A server-only endpoint has no web address: only server code (auth.api.openSession) can call it.
// It opens a session for someone whose email link was just opened in the browser that signed up.
export const openSessionPlugin = {
  id: "open-session",
  endpoints: {
    openSession: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ userId: z.string() }) }, async (ctx) => {
      const found = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
      if (!found || !found.emailVerified) return ctx.json({ ok: false });
      const session = await ctx.context.internalAdapter.createSession(found.id);
      await setSessionCookie(ctx, { session, user: found });
      return ctx.json({ ok: true });
    }),
  },
};

/** What isPasswordStill needs of a setup's own context. */
type PasswordParts = { internalAdapter: Pick<AuthContext["internalAdapter"], "findCredentialAccount">; password: Pick<AuthContext["password"], "verify"> };

/**
 * Whether this is still the login's password. A sign-in asks once its session is added: Better Auth checks the password before that, and a
 * reset in between ends only the sessions there are (#554).
 */
export async function isPasswordStill({ internalAdapter, password }: PasswordParts, userId: string, typed: string): Promise<boolean> {
  const hash = (await internalAdapter.findCredentialAccount(userId))?.password;
  return hash ? password.verify({ hash, password: typed }) : false;
}

/**
 * The client's IP address, as Better Auth reads it (x-forwarded-for, which Vercel sets itself). Null if unknown:
 * then the per-IP limits don't apply.
 */
export function requestIp(headers: Headers): string | null {
  return getIP(headers, {});
}
