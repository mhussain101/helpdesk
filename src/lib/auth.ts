import { betterAuth } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware, getIP, isAPIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { verifyJWT } from "better-auth/crypto";
import * as z from "zod";
import { createMailer, type Mailer } from "@/lib/mailer";
import { deployment } from "@/features/tenancy/site";
import { workspaceLink } from "@/features/tenancy/links";
import { createLeakedPasswords, fixedLeakedPasswords, LOCAL_LEAKED_PASSWORDS, type LeakedPasswords } from "@/lib/leaked-passwords";
import { rememberNewestLink } from "@/features/auth/verification-email";
import { IDLE_SIGN_OUT_SECONDS, SIGN_UP_COOKIE_PREFIX } from "@/features/auth/session-cookie";
import { clearWrongPasswords, countWrongPassword, isLocked, LOCKED_CODE } from "@/features/auth/lockout";
import { countFailedSignIn, isIpBlocked, TOO_MANY_TRIES_CODE } from "@/features/auth/ip-limit";
import { closeExpiredSessions, recordFailedSignIn, recordSessionEnd, recordSignIn, type RequestOrigin } from "@/features/auth/sign-in-audit";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import * as workspaceSchema from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

const DEV_SECRET = "dev-only-secret-change-me-in-production-0123456789";

/** Where the app is served: its root site (chatnow.help). Vercel gives each deployment its own address. */
function appUrl(): string {
  return deployment().rootUrl;
}

function trustedOrigins(): string[] {
  const hosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((h): h is string => Boolean(h));
  // Each workspace's subdomain too (#78).
  const root = new URL(appUrl());
  return [appUrl(), `${root.protocol}//*.${root.host}`, ...hosts.map((h) => `https://${h}`)];
}

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  if (process.env.VERCEL) {
    throw new Error("BETTER_AUTH_SECRET is not set. Add it in Vercel > Settings > Environment Variables.");
  }
  return DEV_SECRET;
}

export const VERIFICATION_LINK_SECONDS = 24 * 60 * 60;

export const RESET_LINK_SECONDS = 60 * 60;

const SESSION_REFRESH_SECONDS = 5 * 60;

/** A full web address of one of our pages on the root site, for links in emails. */
export function appLink(pathAndQuery: string): string {
  return `${appUrl()}${pathAndQuery}`;
}

/** Where the emailed link points. Our own route decides whether to sign the browser in. */
export function verificationLink(token: string): string {
  return `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
}

// A server-only endpoint has no web address: only server code (auth.api.openSession) can call it.
// It opens a session for a staff member whose email link was just verified in the browser that signed up.
const openSessionPlugin = {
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

// Whether a new password is in a data breach (#9). Server-only, like openSession: sign-up and password reset ask
// it before anything else, so the answer is the same whether or not the email has an account (#6).
function leakedPasswordPlugin(leakedPasswords: LeakedPasswords) {
  return {
    id: "leaked-password",
    endpoints: {
      isLeakedPassword: createAuthEndpoint.serverOnly(
        { method: "POST", body: z.object({ password: z.string() }) },
        async (ctx) => ctx.json({ leaked: await leakedPasswords.isLeaked(ctx.body.password) }),
      ),
    },
  };
}

function lockedError() {
  return new APIError("FORBIDDEN", { message: "This account is locked for now", code: LOCKED_CODE });
}

function tooManyTriesError() {
  return new APIError("TOO_MANY_REQUESTS", { message: "That's too many tries for now", code: TOO_MANY_TRIES_CODE });
}

/**
 * The client's IP address, as Better Auth reads it (x-forwarded-for, which Vercel sets itself). Null if unknown:
 * then the per-IP limits don't apply.
 */
export function requestIp(headers: Headers): string | null {
  return getIP(headers, {});
}

/** Where a request came from, for the sign-in audit rows (#43). Server actions pass Next's request headers; tests may pass none. */
function requestOrigin(ctx: { request?: Request; headers?: Headers }): RequestOrigin {
  const headers = ctx.request?.headers ?? ctx.headers ?? new Headers();
  return { ipAddress: requestIp(headers), userAgent: headers.get("user-agent") || null };
}

/**
 * nextjs: false for tests that call the auth API outside a Next.js request.
 * leakedPasswords: defaults to the fixed local list; the app passes Have I Been Pwned on Vercel.
 */
type Options = { mailer: Mailer; nextjs?: boolean; leakedPasswords?: LeakedPasswords };

/** What both kinds of login share. */
const common = () => ({
  baseURL: appUrl(),
  secret: secret(),
  trustedOrigins: trustedOrigins(),
  // Idle sign-out (#13): each request at least 5 minutes after the last refresh restarts the 12 hours, so a
  // session ends between 11h55m and 12h after its last activity. src/proxy.ts rolls the browser's cookie too.
  session: { expiresIn: IDLE_SIGN_OUT_SECONDS, updateAge: SESSION_REFRESH_SECONDS },
});

/**
 * The staff logins of one workspace, in its own database (#215, ADR-0010): sign-in, lockout, password reset, sessions and
 * their history. A login is only ever made by verifying a sign-up (features/auth/verification), never here.
 * accounts: the shared database, for the limit per IP and the workspace's subdomain of the day.
 */
export function createAuth(
  db: WorkspaceDb,
  {
    accounts,
    workspaceId,
    mailer,
    nextjs = true,
    leakedPasswords = fixedLeakedPasswords(LOCAL_LEAKED_PASSWORDS),
  }: Options & { accounts: Db; workspaceId: string },
) {
  return betterAuth({
    ...common(),
    database: drizzleAdapter(db, { provider: "pg", schema: workspaceSchema }),
    // Sign-in audit rows (#43): every session opened, however it was opened, and every session ended.
    databaseHooks: {
      session: {
        create: {
          // A sign-in first closes the person's sessions that expired unseen (12 hours idle).
          before: async (session) => {
            await closeExpiredSessions(db, session.userId);
          },
          after: async (session) => {
            await recordSignIn(db, session);
          },
        },
        // Every session ended: Sign out, a password reset, or an expired one found on its next request.
        delete: {
          after: async (session, ctx) => {
            await recordSessionEnd(db, session, {
              path: ctx?.path ?? null,
              request: ctx ? requestOrigin(ctx) : { ipAddress: null, userAgent: null },
            });
          },
        },
      },
    },
    // Better Auth never sets it: a login is given its role when it is made.
    user: { additionalFields: { role: { type: "string", required: true, input: false } } },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      // Forgot password (#10, IAM-01): a 60-minute single-use link; a reset signs out every session.
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, token }) {
        // At the workspace's own subdomain (#78).
        const link = await workspaceLink(accounts, workspaceId, `/reset-password?token=${encodeURIComponent(token)}`);
        await mailer.send({
          to: user.email,
          subject: "Reset your password",
          text: `Choose a new password with this link:\n\n${link}\n\nThe link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same.`,
          html: `<p>Choose a new password with this link:</p><p><a href="${link}">Reset your password</a></p><p>The link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same.</p>`,
        });
      },
    },
    // Closed to browsers. Password reset goes through features/auth/password-reset, which applies our password rule.
    // Signing up and verifying are the root site's (createSignUpAuth).
    disabledPaths: ["/sign-up/email", "/verify-email", "/send-verification-email", "/request-password-reset", "/reset-password"],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const origin = requestOrigin(ctx);
        // Per-IP limit (#12): an IP with 20 failures in its window is refused, whatever the account.
        if (origin.ipAddress && (await isIpBlocked(accounts, origin.ipAddress))) throw tooManyTriesError();
        // Lockout (#11): a locked account is refused before the password is even checked.
        if (typeof ctx.body?.email === "string" && (await isLocked(db, ctx.body.email.toLowerCase()))) {
          await recordFailedSignIn(db, { email: ctx.body.email.toLowerCase(), event: "locked", ...origin });
          throw lockedError();
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email" || typeof ctx.body?.email !== "string") return;
        const email = ctx.body.email.toLowerCase();
        if (!isAPIError(ctx.context.returned)) {
          await clearWrongPasswords(db, { email });
          return;
        }
        // A wrong email or password. (Attempts refused by the before hook never get here, so aren't counted.)
        const origin = requestOrigin(ctx);
        if (origin.ipAddress) await countFailedSignIn(accounts, origin.ipAddress);
        await recordFailedSignIn(db, { email, event: "wrong-password", ...origin });
        // The 5th wrong password in a row locks the account, and already says so.
        const resetPageLink = await workspaceLink(accounts, workspaceId, "/forgot-password");
        if (await countWrongPassword({ db, mailer, resetPageLink }, email)) throw lockedError();
      }),
    },
    plugins: [
      openSessionPlugin,
      leakedPasswordPlugin(leakedPasswords),
      // Must stay last: lets server actions set the sign-in cookie.
      ...(nextjs ? [nextCookies()] : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Unfinished sign-ups, in the shared database until #216 makes them stand alone: the sign-up itself, its verification
 * email, and the restricted session that signing in before verifying opens, which reaches only the holding page. It has
 * no lockout, password reset or sign-in history (baseline §1m). Only server code calls it: no web address leads here.
 */
export function createSignUpAuth(
  db: Db,
  { mailer, nextjs = true, leakedPasswords = fixedLeakedPasswords(LOCAL_LEAKED_PASSWORDS) }: Options,
) {
  return betterAuth({
    ...common(),
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Its own cookie, so a restricted session and a staff member's never take each other's place in a browser.
    advanced: { cookiePrefix: SIGN_UP_COOKIE_PREFIX },
    // Which workspace the sign-up holds (features/auth/sign-up).
    user: { additionalFields: { workspaceId: { type: "string", required: false } } },
    // Sign-up itself opens no session.
    emailAndPassword: { enabled: true, autoSignIn: false },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: VERIFICATION_LINK_SECONDS,
      async sendVerificationEmail({ user, token }) {
        await mailer.send({
          to: user.email,
          subject: "Confirm your email address",
          text: `Confirm your email address to open your helpdesk:\n\n${verificationLink(token)}\n\nThe link works for 24 hours.`,
          html: `<p>Confirm your email address to open your helpdesk:</p><p><a href="${verificationLink(token)}">Confirm your email address</a></p><p>The link works for 24 hours.</p>`,
        });
        await rememberNewestLink(db, user, token);
      },
    },
    plugins: [
      leakedPasswordPlugin(leakedPasswords),
      // Must stay last, as above.
      ...(nextjs ? [nextCookies()] : []),
    ],
  });
}

export type SignUpAuth = ReturnType<typeof createSignUpAuth>;

/** Who a verification link names, if we signed it and its 24 hours aren't over; else null. Using it up is verifyLink's. */
export async function readVerificationToken(token: string): Promise<{ userId: string; email: string } | null> {
  const payload = await verifyJWT<{ userId?: unknown; email?: unknown }>(token, secret());
  return typeof payload?.userId === "string" && typeof payload.email === "string" ? { userId: payload.userId, email: payload.email } : null;
}

const globalForAuth = globalThis as unknown as { helpdeskSignUpAuth?: Promise<SignUpAuth>; helpdeskStaffAuth?: WeakMap<WorkspaceDb, Auth> };

export function getSignUpAuth(): Promise<SignUpAuth> {
  globalForAuth.helpdeskSignUpAuth ??= import("@/db/client").then(async ({ getDb }) =>
    createSignUpAuth(await getDb(), { mailer: createMailer(), leakedPasswords: createLeakedPasswords() }),
  );
  return globalForAuth.helpdeskSignUpAuth;
}

/** This workspace's staff logins: one instance per workspace, kept for as long as its open database is. */
export async function getStaffAuth(workspace: { id: string; db: WorkspaceDb }): Promise<Auth> {
  const kept = (globalForAuth.helpdeskStaffAuth ??= new WeakMap());
  let auth = kept.get(workspace.db);
  if (!auth) {
    const accounts = await import("@/db/client").then(({ getDb }) => getDb());
    auth = createAuth(workspace.db, { accounts, workspaceId: workspace.id, mailer: createMailer(), leakedPasswords: createLeakedPasswords() });
    kept.set(workspace.db, auth);
  }
  return auth;
}
