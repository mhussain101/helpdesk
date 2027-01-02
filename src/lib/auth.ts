import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware, isAPIError } from "better-auth/api";
import * as z from "zod";
import { appUrl, isPasswordStill, openSessionPlugin, requestIp, trustedOrigins } from "@/lib/auth-parts";
import { appSecret } from "@/lib/secret";
import { workspaceLink } from "@/features/tenancy/links";
import { createLeakedPasswords, fixedLeakedPasswords, LOCAL_LEAKED_PASSWORDS, type LeakedPasswords } from "@/lib/leaked-passwords";
import { IDLE_SIGN_OUT_SECONDS } from "@/features/auth/session-cookie";
import { clearWrongPasswords, countWrongPassword, isLocked, LOCKED_CODE } from "@/features/auth/lockout";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { cancelEarlierLinks, giveBackResetEmail } from "@/features/auth/reset-emails";
import { failedSignIns, TOO_MANY_TRIES_CODE } from "@/features/auth/ip-limit";
import { closeExpiredSessions, endSessionsForReset, recordFailedSignIn, recordSessionEnd, recordSignIn, type RequestOrigin } from "@/features/auth/sign-in-audit";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import type { MainDb, RegionDb } from "@/db/client";
import * as workspaceSchema from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { OpenWorkspace } from "@/features/workspaces/workspaces";

export const RESET_LINK_SECONDS = 60 * 60;

const SESSION_REFRESH_SECONDS = 5 * 60;

// Whether a new password is in a data breach (#9). Server-only, like openSession: password reset asks it.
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

/** As Better Auth answers a wrong password. */
function wrongPasswordError() {
  return new APIError("UNAUTHORIZED", { message: "Invalid email or password", code: "INVALID_EMAIL_OR_PASSWORD" });
}

function tooManyTriesError() {
  return new APIError("TOO_MANY_REQUESTS", { message: "That's too many tries for now", code: TOO_MANY_TRIES_CODE });
}

/** Where a request came from, for the sign-in audit rows (#43). Server actions pass Next's request headers; tests may pass none. */
function requestOrigin(ctx: { request?: Request; headers?: Headers }): RequestOrigin {
  const headers = ctx.request?.headers ?? ctx.headers ?? new Headers();
  return { ipAddress: requestIp(headers), userAgent: headers.get("user-agent") || null };
}

/**
 * chatNow: what sends its emails, each tried three times and counted in the workspace's totals.
 * nextjs: false for tests that call the auth API outside a Next.js request.
 * leakedPasswords: defaults to the fixed local list; the app passes Have I Been Pwned on Vercel.
 */
type Options = { chatNow: ChatNowMail; nextjs?: boolean; leakedPasswords?: LeakedPasswords };

/**
 * The staff logins of one workspace, in its own database (#215, ADR-0010): sign-in, lockout, password reset, sessions and
 * their history. A login is only ever made by verifying a sign-up (features/auth/verification), never here.
 * region: its data region, for its emails. regionDb: that region's database, for the limit per IP. main: the main one, for the workspace's subdomain of the day.
 */
export function createAuth(
  db: WorkspaceDb,
  {
    regionDb,
    main,
    workspaceId,
    region,
    chatNow,
    nextjs = true,
    leakedPasswords = fixedLeakedPasswords(LOCAL_LEAKED_PASSWORDS),
  }: Options & { regionDb: RegionDb; main: MainDb; workspaceId: string; region: string },
) {
  /** Whose its emails are. */
  const whose = { db, workspace: { id: workspaceId, region } };
  return betterAuth({
    baseURL: appUrl(),
    secret: appSecret(),
    trustedOrigins: trustedOrigins(),
    // Idle sign-out (#13): each request at least 5 minutes after the last refresh restarts the 12 hours, so a
    // session ends between 11h55m and 12h after its last activity. src/proxy.ts rolls the browser's cookie too.
    session: { expiresIn: IDLE_SIGN_OUT_SECONDS, updateAge: SESSION_REFRESH_SECONDS },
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
        const link = await workspaceLink(main, workspaceId, `/reset-password?token=${encodeURIComponent(token)}`);
        const [{ taken }] = await chatNow.send([
          {
            to: user.email,
            subject: "Reset your password",
            text: `Choose a new password with this link:\n\n${link}\n\nThe link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same.`,
            html: `<p>Choose a new password with this link:</p><p><a href="${link}">Reset your password</a></p><p>The link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same.</p>`,
            kind: "account",
            // Never the token: that would let whoever reads the key set the password.
            key: `reset-password/${randomUUID()}`,
            whose,
          },
        ]);
        if (taken) await cancelEarlierLinks(db, { userId: user.id, token });
        else await giveBackResetEmail(db, user.id);
      },
    },
    // Closed to browsers. Password reset goes through features/auth/password-reset, which applies our password rule.
    // Signing up and verifying are the root site's, without Better Auth (features/auth/unfinished-sign-ups).
    disabledPaths: ["/sign-up/email", "/verify-email", "/send-verification-email", "/request-password-reset", "/reset-password"],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const origin = requestOrigin(ctx);
        // Per-IP limit (#12): an IP with 20 failures in its window is refused, whatever the account.
        if (origin.ipAddress && (await failedSignIns.isUsedUp(regionDb, origin.ipAddress, new Date()))) throw tooManyTriesError();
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
          // The password was reset at this moment: the old one mustn't stay signed in beside the new one (#554).
          const opened = ctx.context.newSession;
          if (!opened || (await isPasswordStill(ctx.context, opened.user.id, ctx.body.password))) {
            await clearWrongPasswords(db, { email });
            return;
          }
          await endSessionsForReset(db, { token: opened.session.token });
        }
        // A wrong email or password, or one that a reset has just replaced. (Attempts refused by the before hook never get here, so aren't counted.)
        const origin = requestOrigin(ctx);
        if (origin.ipAddress) await failedSignIns.count(regionDb, origin.ipAddress, new Date());
        await recordFailedSignIn(db, { email, event: "wrong-password", ...origin });
        // The 5th wrong password in a row locks the account, and already says so.
        const resetPageLink = await workspaceLink(main, workspaceId, "/forgot-password");
        if (await countWrongPassword({ ...whose, chatNow, resetPageLink }, email)) throw lockedError();
        if (!isAPIError(ctx.context.returned)) throw wrongPasswordError();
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

const globalForAuth = globalThis as unknown as { helpdeskStaffAuth?: WeakMap<WorkspaceDb, Auth> };

/** This workspace's staff logins: one instance per workspace, kept for as long as its open database is. */
export async function getStaffAuth(workspace: Pick<OpenWorkspace, "id" | "region" | "db">): Promise<Auth> {
  const kept = (globalForAuth.helpdeskStaffAuth ??= new WeakMap());
  let auth = kept.get(workspace.db);
  if (!auth) {
    const [{ getMainDb, getRegionDb }, { liveChatNowMail }] = await Promise.all([import("@/db/client"), import("@/features/chatnow-email/live")]);
    const { id: workspaceId, region } = workspace;
    const [regionDb, main] = await Promise.all([getRegionDb(region), getMainDb()]);
    auth = createAuth(workspace.db, { regionDb, main, workspaceId, region, chatNow: liveChatNowMail(), leakedPasswords: createLeakedPasswords() });
    kept.set(workspace.db, auth);
  }
  return auth;
}
