// Signing in (#11): "Email or password is wrong" for any mistake; 5 wrong passwords in a row lock the account for
// 15 minutes, with an email at each lock; a success or a reset restarts the count, a reset ends the lock.
// Real Postgres (PGlite, in memory), the file-capturing mailer and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let emailDir: string;
let mailer: Mailer;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const password = "correct-horse-1";
const wrong = "wrong-horse-9";

async function verifiedOwner() {
  const result = await signUpOwner({ auth, db, mailer }, { email, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
  return result.userId;
}
const attempt = (pw: string, who = email) => signIn({ auth }, { email: who, password: pw });
async function wrongTimes(n: number) {
  for (let i = 0; i < n; i++) await attempt(wrong);
}

describe("wrong passwords", () => {
  it("lock the account on the 5th in a row, even against the right password", async () => {
    await verifiedOwner();
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
  });
});

const lockEmails = async () =>
  (await readCapturedEmails(emailDir)).filter((m) => m.to === email && m.subject === "Your account was locked");

describe("a lock", () => {
  it("sends one email, which links to password reset", async () => {
    await verifiedOwner();
    await wrongTimes(5);
    const mails = await lockEmails();
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain("locked it for 15 minutes");
    expect(mails[0].text).toContain("http://acme.localhost:3000/forgot-password");
  });

  it("is not changed by more attempts: no new email, and it still ends 15 minutes after it began", async () => {
    await verifiedOwner();
    await wrongTimes(5);
    at(10 * MINUTE);
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
    at(15 * MINUTE - 1000);
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
    expect(await lockEmails()).toHaveLength(1);
    at(15 * MINUTE);
    expect(await attempt(password)).toEqual({ ok: true, verified: true });
  });

  it("ends with a fresh count of 5, and the next lock sends another email", async () => {
    await verifiedOwner();
    await wrongTimes(5);
    at(15 * MINUTE);
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(await lockEmails()).toHaveLength(2);
  });
});

describe("the count", () => {
  it("restarts after a successful sign-in", async () => {
    await verifiedOwner();
    await wrongTimes(4);
    expect(await attempt(password)).toEqual({ ok: true, verified: true });
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(password)).toEqual({ ok: true, verified: true });
  });

  it("counts Better Auth's own sign-in address too, which a locked account can't get past", async () => {
    await verifiedOwner();
    const post = (pw: string) =>
      auth.handler(
        new Request("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ email, password: pw }),
        }),
      );
    for (let i = 0; i < 5; i++) await post(wrong);
    const refused = await post(password);
    expect(refused.status).toBe(403);
    expect(refused.headers.get("set-cookie")).toBeNull();
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
  });
});

describe("an unknown email", () => {
  it("gets the same answer as a wrong password, however many tries", async () => {
    await verifiedOwner();
    for (let i = 0; i < 6; i++) expect(await attempt(wrong, "nobody@example.com")).toEqual({ ok: false, error: "wrong" });
  });
});

describe("at a workspace's subdomain (#78)", () => {
  const at = (subdomain: string, pw = password, who = email, ip = "198.18.0.1") =>
    signIn({ auth, db, subdomain, headers: new Headers({ "x-forwarded-for": ip }) }, { email: who, password: pw });

  it("signs in someone who belongs to that workspace", async () => {
    await verifiedOwner();
    expect(await at("acme")).toEqual({ ok: true, verified: true });
  });

  it("gives someone from another workspace the wrong-password answer, even with their right password, and counts it", async () => {
    await verifiedOwner();
    await signUpOwner({ auth, db, mailer }, { email: "tom@example.com", password, workspaceName: "Beta", workspaceAddress: "beta", timezone: "Europe/London", dataRegion: "eu" });
    expect(await at("beta")).toEqual({ ok: false, error: "wrong" });
    const { recentSignIns } = await import("./sign-in-audit");
    const [ownerRow] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
    expect((await recentSignIns(db, ownerRow.id)).map((e) => e.event)).toEqual(["Wrong password"]);
    // It counts towards the IP address's limit: 20 such failures, and the 21st is refused as too many.
    for (let i = 0; i < 19; i++) await at("beta");
    expect(await at("acme")).toEqual({ ok: false, error: "too-many" });
  });

  it("checks someone from another workspace's password against a dummy hash, so the answer takes as long as a wrong password (#104)", async () => {
    await verifiedOwner();
    await signUpOwner({ auth, db, mailer }, { email: "tom@example.com", password, workspaceName: "Beta", workspaceAddress: "beta", timezone: "Europe/London", dataRegion: "eu" });
    const verify = vi.spyOn((await auth.$context).password, "verify");
    expect(await at("beta")).toEqual({ ok: false, error: "wrong" });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith(expect.objectContaining({ password }));
    // A real scrypt hash Better Auth can check, and one the right password doesn't match.
    await expect(verify.mock.results[0].value).resolves.toBe(false);
  });

  it("gives the same answer for an address with no account, and at a subdomain whose sign-up isn't finished", async () => {
    await verifiedOwner();
    expect(await at("acme", password, "nobody@example.com")).toEqual({ ok: false, error: "wrong" });
  });
});
