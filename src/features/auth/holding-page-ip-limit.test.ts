// Holding-page limit per IP (#45, D87): at most 5 presses an hour from one IP address, across "Send the email again"
// and submitting a new address. Only presses that would send an email count; refused ones don't. The hour starts at
// the first counted press. Over the limit: refused, and no email goes. Other IPs are unaffected, and no row for an IP
// is kept past its hour. Real Postgres (PGlite, in memory), the file-capturing mailer, a real auth instance and a
// fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { holdingPagePressByIp, user } from "@/db/schema";
import { createSignUpAuth, type SignUpAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { changeEmail, changeEmailOffer, resendFromHoldingPage } from "./change-email";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: SignUpAuth;
let mailer: Mailer;
let emailDir: string;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createSignUpAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const HOME = "203.0.113.7";
const OTHER = "198.51.100.20";
const TOO_MANY = { status: "too-many" };

let signUps = 0;
async function signUp() {
  signUps++;
  const email = `owner-${signUps}@example.com`;
  const result = await signUpOwner(
    { auth, db, mailer },
    { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: `acme-${signUps}`, timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!result.ok) throw new Error("sign-up failed");
  return { userId: result.userId, email };
}

const deps = (ip: string | null) => ({ auth, db, mailer, ip });
const resend = (ip: string, userId: string) => resendFromHoldingPage(deps(ip), { userId, existingAccount: false });
const change = (ip: string, userId: string, email: string) => changeEmail(deps(ip), { userId, existingAccount: false }, { email });
const emailCount = async () => (await readCapturedEmails(emailDir)).length;
const emailOf = async (userId: string) => (await db.select({ email: user.email }).from(user).where(eq(user.id, userId)))[0].email;

/** Five counted presses from this IP, starting at the given time: resends and changes, across three sign-ups. */
async function fivePresses(ip: string, from = 0) {
  const a = await signUp();
  const b = await signUp();
  at(from + MINUTE);
  expect((await resend(ip, a.userId)).status).toBe("sent"); // 1
  expect((await resend(ip, b.userId)).status).toBe("sent"); // 2
  at(from + 2 * MINUTE);
  expect((await change(ip, a.userId, `a-new-${from}@example.com`)).ok).toBe(true); // 3
  expect((await resend(ip, b.userId)).status).toBe("sent"); // 4
  at(from + 3 * MINUTE);
  expect((await change(ip, b.userId, `b-new-${from}@example.com`)).ok).toBe(true); // 5
}

describe("from one IP address", () => {
  it("refuses a 6th 'Send the email again' within the hour, and sends nothing", async () => {
    await fivePresses(HOME);
    const c = await signUp();
    at(59 * MINUTE);
    const sent = await emailCount();
    expect(await resend(HOME, c.userId)).toEqual(TOO_MANY);
    expect(await emailCount()).toBe(sent);
  });

  it("refuses a 6th new address within the hour: nothing changes and nothing is sent", async () => {
    await fivePresses(HOME);
    const c = await signUp();
    at(10 * MINUTE);
    const sent = await emailCount();
    expect(await change(HOME, c.userId, "c-new@example.com")).toEqual({ ok: false, reason: "too-many" });
    expect(await emailOf(c.userId)).toBe(c.email);
    expect(await emailCount()).toBe(sent);
    // The refused change doesn't use one of the sign-up's 3.
    at(HOUR + MINUTE);
    for (const [i, email] of ["c1@example.com", "c2@example.com", "c3@example.com"].entries()) {
      at(HOUR + (i + 2) * MINUTE);
      expect((await change(HOME, c.userId, email)).ok).toBe(true);
    }
    expect(await changeEmailOffer(db, { userId: c.userId, existingAccount: false })).toEqual({ state: "used-up" });
  });

  it("counts a 'Send the email again' to an address that has an account (#6) like any other", async () => {
    const known = await signUp();
    // Someone types the known address at sign-up: their browser waits on "You already have an account" emails.
    const again = await signUpOwner(
      { auth, db, mailer },
      { email: known.email, password: "another-horse-2", workspaceName: "Other", workspaceAddress: "other", timezone: "Europe/London", dataRegion: "eu" },
    );
    if (!again.ok) throw new Error("sign-up failed");
    const kept = { userId: known.userId, existingAccount: true };
    await fivePresses(HOME, 0);
    // Press 6, to the known address: refused.
    at(5 * MINUTE);
    expect(await resendFromHoldingPage(deps(HOME), kept)).toEqual(TOO_MANY);
    // From elsewhere, it would have gone.
    expect((await resendFromHoldingPage(deps(OTHER), kept)).status).toBe("sent");
  });

  it("doesn't count presses refused for other reasons", async () => {
    const a = await signUp();
    // Refused by the one-minute wait.
    at(10 * SECOND);
    for (let i = 0; i < 3; i++) expect((await resend(HOME, a.userId)).status).toBe("wait");
    // Refused as invalid, or as the address it already has.
    expect(await change(HOME, a.userId, "not-an-email")).toMatchObject({ ok: false, fieldErrors: {} });
    expect(await change(HOME, a.userId, a.email)).toMatchObject({ ok: false, fieldErrors: {} });
    // Refused by the daily limit: a has 3 emails, then more presses.
    at(MINUTE);
    expect((await resend(HOME, a.userId)).status).toBe("sent"); // 1
    at(2 * MINUTE);
    expect((await resend(HOME, a.userId)).status).toBe("sent"); // 2
    at(3 * MINUTE);
    for (let i = 0; i < 3; i++) expect(await resend(HOME, a.userId)).toEqual({ status: "limit" });
    // Refused by the 3-change limit.
    const b = await signUp();
    for (const [i, email] of ["b1@example.com", "b2@example.com", "b3@example.com"].entries()) {
      at((4 + i) * MINUTE);
      expect((await change(HOME, b.userId, email)).ok).toBe(true); // 3, 4, 5
    }
    // Three counted presses for b, so the IP is now at 5: a 4th change is refused as used up, not as too many.
    expect(await change(HOME, b.userId, "b4@example.com")).toEqual({ ok: false, reason: "used-up" });
    // And the 6th counted press is the first refused as too many.
    const c = await signUp();
    at(10 * MINUTE);
    expect(await resend(HOME, c.userId)).toEqual(TOO_MANY);
  });

  it("allows 5 presses, then more once an hour has passed since the first", async () => {
    await fivePresses(HOME);
    const c = await signUp();
    // The hour runs from the first counted press, at 1 minute.
    at(HOUR + MINUTE - SECOND);
    expect(await resend(HOME, c.userId)).toEqual(TOO_MANY);
    // After it, a fresh count of 5.
    const from = HOUR + MINUTE - SECOND;
    await fivePresses(HOME, from);
    const d = await signUp();
    at(from + 5 * MINUTE);
    expect(await resend(HOME, d.userId)).toEqual(TOO_MANY);
  });

  it("doesn't affect another IP address", async () => {
    await fivePresses(HOME);
    const c = await signUp();
    at(5 * MINUTE);
    expect((await resend(OTHER, c.userId)).status).toBe("sent");
    at(6 * MINUTE);
    expect(await change(OTHER, c.userId, "c-new@example.com")).toEqual({ ok: true, email: "c-new@example.com" });
  });

  it("isn't limited when the address is unknown", async () => {
    const a = await signUp();
    const b = await signUp();
    for (let i = 1; i <= 2; i++) {
      at(i * MINUTE);
      expect((await resendFromHoldingPage(deps(null), { userId: a.userId, existingAccount: false })).status).toBe("sent");
      expect((await resendFromHoldingPage(deps(null), { userId: b.userId, existingAccount: false })).status).toBe("sent");
    }
    at(3 * MINUTE);
    expect((await changeEmail(deps(null), { userId: a.userId, existingAccount: false }, { email: "a2@example.com" })).ok).toBe(true);
    expect((await changeEmail(deps(null), { userId: b.userId, existingAccount: false }, { email: "b2@example.com" })).ok).toBe(true);
    expect(await db.select().from(holdingPagePressByIp)).toEqual([]);
  });
});

describe("what is kept", () => {
  it("is no row for an IP address past its hour", async () => {
    await fivePresses(HOME);
    expect((await db.select().from(holdingPagePressByIp)).map((r) => r.ip)).toEqual([HOME]);
    const c = await signUp();
    at(HOUR + MINUTE);
    expect((await resend(OTHER, c.userId)).status).toBe("sent");
    expect((await db.select().from(holdingPagePressByIp)).map((r) => r.ip)).toEqual([OTHER]);
  });
});
