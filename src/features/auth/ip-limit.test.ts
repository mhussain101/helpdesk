// Per-IP sign-in limit (#12): one IP address may make at most 20 failed sign-ins in 15 minutes. After that, every
// sign-in from it is refused, even with the right password, until 15 minutes after its first failure.
// A success doesn't restart the count. Other IPs are unaffected. Kept in the database, so it holds across instances.
// Real Postgres (PGlite, in memory), the file-capturing mailer and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let mailer: Mailer;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  mailer = fileMailer(await mkdtemp(path.join(tmpdir(), "mail-")));
  auth = createAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const password = "correct-horse-1";
const wrong = "wrong-horse-9";
const HOME = "203.0.113.7";
const OTHER = "198.51.100.20";

async function verifiedOwner() {
  const result = await signUpOwner({ auth, db, mailer }, { email, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
}

const from = (ip: string) => new Headers({ "x-forwarded-for": ip });
const attempt = (ip: string, pw: string, who = email) => signIn({ auth, headers: from(ip) }, { email: who, password: pw });
// Wrong passwords for addresses with no account, so the per-account lock (#11) never gets in the way.
async function failures(ip: string, n: number) {
  for (let i = 0; i < n; i++) expect(await attempt(ip, wrong, `nobody-${i}@example.com`)).toEqual({ ok: false, error: "wrong" });
}

describe("an IP address", () => {
  it("is refused on its 21st sign-in after 20 failures, even with the right password", async () => {
    await verifiedOwner();
    await failures(HOME, 20);
    expect(await attempt(HOME, password)).toEqual({ ok: false, error: "too-many" });
    expect(await attempt(HOME, wrong, "someone@example.com")).toEqual({ ok: false, error: "too-many" });
  });

  it("may still sign in after 19 failures", async () => {
    await verifiedOwner();
    await failures(HOME, 19);
    expect(await attempt(HOME, password)).toEqual({ ok: true, verified: true });
  });

  it("does not affect other IP addresses", async () => {
    await verifiedOwner();
    await failures(HOME, 20);
    expect(await attempt(OTHER, password)).toEqual({ ok: true, verified: true });
  });

  it("is let in again 15 minutes after its first failure, with a fresh count of 20", async () => {
    await verifiedOwner();
    await failures(HOME, 1);
    at(5 * MINUTE);
    await failures(HOME, 19);
    at(15 * MINUTE - 1000);
    expect(await attempt(HOME, password)).toEqual({ ok: false, error: "too-many" });
    at(15 * MINUTE);
    await failures(HOME, 20);
    expect(await attempt(HOME, password)).toEqual({ ok: false, error: "too-many" });
  });

  it("keeps its count after a successful sign-in", async () => {
    await verifiedOwner();
    await failures(HOME, 10);
    expect(await attempt(HOME, password)).toEqual({ ok: true, verified: true });
    await failures(HOME, 10);
    expect(await attempt(HOME, password)).toEqual({ ok: false, error: "too-many" });
  });

  it("refused by the limit doesn't count wrong passwords against the account", async () => {
    await verifiedOwner();
    await failures(HOME, 20);
    for (let i = 0; i < 5; i++) await attempt(HOME, wrong);
    expect(await attempt(OTHER, password)).toEqual({ ok: true, verified: true });
  });

  it("counts failures at Better Auth's own sign-in address too, which then answers 429", async () => {
    await verifiedOwner();
    // Better Auth's built-in limit (3 per 10 seconds per path) is in memory only; spread the posts out past it.
    const post = async (pw: string, who: string) => {
      at(Date.now() - start.getTime() + 11 * 1000);
      return auth.handler(
        new Request("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": HOME },
          body: JSON.stringify({ email: who, password: pw }),
        }),
      );
    };
    for (let i = 0; i < 20; i++) expect((await post(wrong, `nobody-${i}@example.com`)).status).toBe(401);
    const refused = await post(password, email);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("set-cookie")).toBeNull();
    expect(await attempt(HOME, password)).toEqual({ ok: false, error: "too-many" });
  });
});
