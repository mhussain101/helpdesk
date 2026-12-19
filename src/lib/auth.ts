import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins/organization";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

const DEV_SECRET = "dev-only-secret-change-me-in-production-0123456789";

/** Where the app is served. Vercel gives each deployment its own address. */
function appUrl(): string {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : (process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL);
  return host ? `https://${host}` : "http://localhost:3000";
}

function trustedOrigins(): string[] {
  const hosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((h): h is string => Boolean(h));
  return [appUrl(), ...hosts.map((h) => `https://${h}`)];
}

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  if (process.env.VERCEL) {
    throw new Error("BETTER_AUTH_SECRET is not set. Add it in Vercel > Settings > Environment Variables.");
  }
  return DEV_SECRET;
}

/** nextjs: false for tests that call the auth API outside a Next.js request. */
export function createAuth(db: Db, { nextjs = true }: { nextjs?: boolean } = {}) {
  return betterAuth({
    baseURL: appUrl(),
    secret: secret(),
    trustedOrigins: trustedOrigins(),
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true },
    plugins: [
      // Workspaces. Only the sign-up flow creates them (as a server action), never the browser.
      organization({ allowUserToCreateOrganization: false }),
      // Must stay last: lets server actions set the sign-in cookie.
      ...(nextjs ? [nextCookies()] : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { helpdeskAuth?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  if (!globalForAuth.helpdeskAuth) {
    globalForAuth.helpdeskAuth = import("@/db/client").then(async ({ getDb }) => createAuth(await getDb()));
  }
  return globalForAuth.helpdeskAuth;
}
