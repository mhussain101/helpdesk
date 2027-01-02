// Signing in (#11): "Email or password is wrong" for any mistake; 5 wrong passwords in a row lock the account for
// 15 minutes, with an email at each lock; a success or a reset restarts the count, a reset ends the lock.
// Real Postgres (PGlite, in memory), the file-capturing mailer and a fake clock.
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import type { WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { requestPasswordReset } from "./password-reset";
import { signIn } from "./sign-in";
import { recentSignIns } from "./sign-in-audit";
import { signUpOwner, type SignUpInput } from "./sign-up";
import { signUpOfBrowser } from "./unfinished-sign-ups";

// Only watched: the real hashing still runs.
vi.mock("better-auth/crypto", { spy: true });

let regionDbs: RegionDbs;
let main: MainDb;
/** The staff logins of Acme, once its owner has verified. */
let auth: Auth;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;
let chatNow: ChatNowMail;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  ({ main, regionDbs, workspaces } = await testDatabases());
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const email = "priya@example.com";
const password = "correct-horse-1";
const wrong = "wrong-horse-9";

async function acmeOwner(): Promise<VerifiedOwner> {
  const acme = await verifiedOwner({ regionDbs, main, workspaces, mailer }, { email, password, workspaceAddress: "acme" });
  auth = acme.auth;
  return acme;
}
const attempt = (pw: string, who = email) => signIn({ regionDbs, main, staffAuth: auth, subdomain: "acme" }, { email: who, password: pw });
async function wrongTimes(n: number) {
  for (let i = 0; i < n; i++) await attempt(wrong);
}

describe("wrong passwords", () => {
  it("lock the account on the 5th in a row, even against the right password", async () => {
    await acmeOwner();
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
  });
});

const lockEmails = async () =>
  (await readCapturedEmails(emailDir)).filter((m) => m.to === email && m.subject === "Your account was locked");

describe("a lock", () => {
  it("sends one email, which links to password reset", async () => {
    await acmeOwner();
    await wrongTimes(5);
    const mails = await lockEmails();
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain("locked it for 15 minutes");
    expect(mails[0].text).toContain("http://acme.localhost:3000/forgot-password");
    expect(mails[0].headers).toEqual({ "Auto-Submitted": "auto-generated" });
  });

  it("is not changed by more attempts: no new email, and it still ends 15 minutes after it began", async () => {
    await acmeOwner();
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
    await acmeOwner();
    await wrongTimes(5);
    at(15 * MINUTE);
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(await lockEmails()).toHaveLength(2);
  });

  it("is told even when its email can't be sent, which is tried three times under one key and logged without an address (#463)", async () => {
    const { chat, workspaceId } = await acmeOwner();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await wrongTimes(4);
    chat.failNext(Infinity);
    expect(await attempt(wrong)).toEqual({ ok: false, error: "locked" });
    expect(chat.tries).toHaveLength(3);
    const [key, ...others] = new Set(chat.tries.map(({ idempotencyKey }) => idempotencyKey));
    expect(others).toEqual([]);
    expect(key).toMatch(/./);
    expect(key).not.toContain("@");
    expect(log.mock.calls.flat().join(" ")).toContain(`ChatNow email not sent (account). Workspace: ${workspaceId}`);
    expect(log.mock.calls.flat().join(" ")).not.toContain(email);

    // The lock is kept, and no more tries are made at its email.
    expect(await attempt(password)).toEqual({ ok: false, error: "locked" });
    expect(chat.tries).toHaveLength(3);
  });
});

describe("the count", () => {
  it("restarts after a successful sign-in", async () => {
    await acmeOwner();
    await wrongTimes(4);
    expect(await attempt(password)).toEqual({ ok: true, verified: true });
    for (let i = 0; i < 4; i++) expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await attempt(password)).toEqual({ ok: true, verified: true });
  });

  it("counts Better Auth's own sign-in address too, which a locked account can't get past", async () => {
    await acmeOwner();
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
    await acmeOwner();
    for (let i = 0; i < 6; i++) expect(await attempt(wrong, "nobody@example.com")).toEqual({ ok: false, error: "wrong" });
  });
});

describe("at a workspace's subdomain (#78, #215)", () => {
  const IP = "198.18.0.1";
  const at = (subdomain: string, staffAuth: Auth | null, pw = password, who = email) =>
    signIn({ regionDbs, main, staffAuth, subdomain, headers: new Headers({ "x-forwarded-for": IP }) }, { email: who, password: pw });
  const betaOwner = (values: Partial<SignUpInput> = {}) =>
    verifiedOwner({ regionDbs, main, workspaces, mailer }, { email: "tom@example.com", password, workspaceName: "Beta", workspaceAddress: "beta", ...values });

  it("signs in someone who belongs to that workspace", async () => {
    await acmeOwner();
    expect(await at("acme", auth)).toEqual({ ok: true, verified: true });
  });

  it("gives someone from another workspace the wrong-password answer, even with their right password, and counts it for their IP address", async () => {
    const acme = await acmeOwner();
    const beta = await betaOwner();
    expect(await at("beta", beta.auth)).toEqual({ ok: false, error: "wrong" });
    // Their own login knows nothing of it.
    expect(await recentSignIns(acme.db, acme.userId)).toEqual([]);
    // It counts towards the IP address's limit, at every workspace: 20 such failures, and the 21st is refused as too many.
    for (let i = 0; i < 19; i++) await at("beta", beta.auth);
    expect(await at("acme", auth)).toEqual({ ok: false, error: "too-many" });
  });

  it("does the same password work for a login elsewhere, an unknown email and a wrong password, so all take as long (#104)", async () => {
    await acmeOwner();
    const beta = await betaOwner();
    const { password: hashing } = await beta.auth.$context;
    const [hash, verify] = [vi.spyOn(hashing, "hash"), vi.spyOn(hashing, "verify")];
    for (const [who, pw] of [[email, password], ["nobody@example.com", password], ["tom@example.com", wrong]]) {
      hash.mockClear();
      verify.mockClear();
      expect(await at("beta", beta.auth, pw, who)).toEqual({ ok: false, error: "wrong" });
      expect(hash.mock.calls.length + verify.mock.calls.length).toBe(1);
    }
  });

  it("one email at two workspaces has a password at each, and a lock at one leaves the other alone", async () => {
    const acme = await acmeOwner();
    const beta = await betaOwner({ email, password: "battery-staple-2" });
    expect(beta.userId).not.toBe(acme.userId);
    expect(await at("beta", beta.auth, "battery-staple-2")).toEqual({ ok: true, verified: true });
    expect(await at("beta", beta.auth, password)).toEqual({ ok: false, error: "wrong" });

    for (let i = 0; i < 4; i++) await at("beta", beta.auth, wrong);
    expect(await at("beta", beta.auth, "battery-staple-2")).toEqual({ ok: false, error: "locked" });
    expect((await lockEmails()).map((m) => m.text.includes("http://beta.localhost:3000/forgot-password"))).toEqual([true]);
    expect(await at("acme", auth)).toEqual({ ok: true, verified: true });
    expect((await recentSignIns(acme.db, acme.userId)).map((e) => e.event)).toEqual(["Signed in"]);
  });
});

describe("at an unfinished sign-up's subdomain (#215)", () => {
  const at = (pw: string, who = email, headers = new Headers({ "x-forwarded-for": "198.18.0.2" })) =>
    signIn({ regionDbs, main, staffAuth: null, subdomain: "acme", headers }, { email: who, password: pw });
  beforeEach(async () => {
    const result = await signUpOwner(
      { regionDbs, main, chatNow },
      { email, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" },
    );
    if (!result.ok) throw new Error("sign-up failed");
  });

  it("gives the holding page only to that sign-up's email and password (#216)", async () => {
    const result = await at(password);
    expect(result).toEqual({ ok: true, verified: false, pendingCookie: expect.any(String) });
    // That browser gets the holding page, as the one that signed up has.
    expect(await signUpOfBrowser(regionDbs, result.ok && !result.verified ? result.pendingCookie : "")).toMatchObject({ email });
    expect(await at(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await at(password, "nobody@example.com")).toEqual({ ok: false, error: "wrong" });
  });

  it("gives another unfinished sign-up, with its right password, the same answer after the same password work", async () => {
    await signUpOwner(
      { regionDbs, main, chatNow },
      { email: "tom@example.com", password, workspaceName: "Beta", workspaceAddress: "beta", timezone: "Europe/London", dataRegion: "eu" },
    );
    for (const [pw, who] of [[password, "tom@example.com"], [password, "nobody@example.com"], [wrong, email]]) {
      vi.mocked(hashPassword).mockClear();
      vi.mocked(verifyPassword).mockClear();
      expect(await at(pw, who)).toEqual({ ok: false, error: "wrong" });
      expect(vi.mocked(hashPassword).mock.calls.length + vi.mocked(verifyPassword).mock.calls.length).toBe(1);
    }
  });

  it("never locks, and counts failures for the IP address", async () => {
    for (let i = 0; i < 20; i++) expect(await at(wrong)).toEqual({ ok: false, error: "wrong" });
    expect(await lockEmails()).toHaveLength(0);
    expect(await at(password)).toEqual({ ok: false, error: "too-many" });
    expect(await at(password, email, new Headers({ "x-forwarded-for": "198.18.0.3" }))).toMatchObject({ ok: true, verified: false });
  });

  it("sends nothing on a sixth wrong password, nor on \"Forgot password\" (#216)", async () => {
    const before = (await readCapturedEmails(emailDir)).length;
    for (let i = 0; i < 6; i++) expect(await at(wrong)).toEqual({ ok: false, error: "wrong" });
    // No workspace is open there, so there are no staff logins to reset.
    expect(await requestPasswordReset({ workspace: null }, { email })).toMatchObject({ ok: true });
    expect(await readCapturedEmails(emailDir)).toHaveLength(before);
    expect(await at(password)).toMatchObject({ ok: true, verified: false });
  });

  it("opens the sign-up at that subdomain, of two with one email (#216)", async () => {
    const beta = await signUpOwner(
      { regionDbs, main, chatNow },
      { email, password: "battery-staple-2", workspaceName: "Beta", workspaceAddress: "beta", timezone: "Europe/London", dataRegion: "eu" },
    );
    expect(await at("battery-staple-2")).toEqual({ ok: false, error: "wrong" });
    const result = await signIn({ regionDbs, main, staffAuth: null, subdomain: "beta" }, { email, password: "battery-staple-2" });
    expect(await signUpOfBrowser(regionDbs, result.ok && !result.verified ? result.pendingCookie : "")).toMatchObject({ id: beta.ok && beta.workspaceId });
  });
});
