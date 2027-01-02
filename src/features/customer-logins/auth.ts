// Better Auth, set up a second time, for the customers' logins of one workspace (#479, ADR 0015): its own tables, cookie and secret.
// It shares nothing with the staff logins (src/lib/auth.ts), which this folder never imports: an open fault in Better Auth (#13577
// there) makes it unsafe to call one setup while the other is handling a call. It has no web address: no route hands it a request, so
// only ./customer-logins reaches it.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { customerAccount, customerLogin, customerSession, customerVerification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { appUrl, openSessionPlugin, trustedOrigins } from "@/lib/auth-parts";
import { scramble } from "@/lib/secret";
import { endLock } from "./lockout";
import { CUSTOMER_SESSION_SECONDS } from "./session-cookie";

const DAY_SECONDS = 24 * 60 * 60;

/** nextjs: false for tests, which call it outside a Next.js request. */
export function createCustomerAuth(db: WorkspaceDb, { nextjs = true }: { nextjs?: boolean } = {}) {
  return betterAuth({
    baseURL: appUrl(),
    secret: scramble("customer-logins", "better-auth"),
    trustedOrigins: trustedOrigins(),
    // Signed out after 30 days idle (§1g): a day's first use restarts the 30 days here, and the proxy renews the browser's cookie.
    session: { expiresIn: CUSTOMER_SESSION_SECONDS, updateAge: DAY_SECONDS },
    database: drizzleAdapter(db, {
      provider: "pg",
      // What Better Auth does in several steps is done whole or not at all: a reset that fails part way changes nothing (#453).
      transaction: true,
      schema: { user: customerLogin, session: customerSession, account: customerAccount, verification: customerVerification },
    }),
    advanced: { cookiePrefix: "portal", database: { generateId: "uuid" } },
    user: { additionalFields: { customerId: { type: "string", required: true, input: false } } },
    // A login is only ever made by opening a sign-up's link (./customer-logins), never here.
    // A reset signs every browser out (#483) and ends a lock (#485).
    emailAndPassword: { enabled: true, disableSignUp: true, revokeSessionsOnPasswordReset: true, onPasswordReset: ({ user }) => endLock(db, user.id) },
    // Only reset links are kept here (./password-reset): each as a hash of itself, so nobody who reads the table can open one.
    verification: { storeIdentifier: "hashed" },
    plugins: [
      openSessionPlugin,
      // Must stay last: lets server actions and the sign-up link set the cookie.
      ...(nextjs ? [nextCookies()] : []),
    ],
  });
}

export type CustomerAuth = ReturnType<typeof createCustomerAuth>;

const globalForAuth = globalThis as unknown as { helpdeskCustomerAuth?: WeakMap<WorkspaceDb, CustomerAuth> };

/** This workspace's customers' logins: one instance per workspace, kept for as long as its open database is. */
export function getCustomerAuth(db: WorkspaceDb): CustomerAuth {
  const kept = (globalForAuth.helpdeskCustomerAuth ??= new WeakMap());
  let auth = kept.get(db);
  if (!auth) kept.set(db, (auth = createCustomerAuth(db)));
  return auth;
}
