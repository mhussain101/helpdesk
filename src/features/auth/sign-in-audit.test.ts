// Sign-in audit rows (#43, D8, D9, baseline §1b): every sign-in, failed sign-in and sign-out of a staff member, with
// its time, IP address and browser, through the real sign-in, sign-out, verification-link and password-reset paths.
// Real Postgres (PGlite, in memory), the file-capturing mailer and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { signInEvent, user } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { signIn } from "./sign-in";
import { recentSignIns, signInTime } from "./sign-in-audit";
import { signUpOwner } from "./sign-up";
import { takeHandover } from "./handover";
import { verifyLink } from "./verification";

let db: Db;
let auth: Auth;
let workspaces: WorkspaceDirectory;
let mailer: Mailer;
let emailDir: string;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const password = "correct-horse-1";
const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FIREFOX_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";

/** A browser's request headers: where it is and what it is. */
const browserAt = (ip: string, userAgent = CHROME_MAC) => new Headers({ "x-forwarded-for": ip, "user-agent": userAgent });

/** Every audit row of everyone: to show that a refusal wrote nothing anywhere. */
const allRows = () => db.select().from(signInEvent);

async function verifiedOwner(who = email): Promise<string> {
  const result = await signUpOwner(
    { auth, db, mailer },
    { email: who, password, workspaceName: "Acme", workspaceAddress: who.split("@")[0], timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!result.ok) throw new Error("sign-up failed");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
  return result.userId;
}

describe("signing in with the right password", () => {
  it("writes Signed in with its time, IP address and browser", async () => {
    const userId = await verifiedOwner();
    at(5 * MINUTE);
    expect(await signIn({ auth, headers: browserAt("203.0.113.7") }, { email, password })).toEqual({ ok: true, verified: true });

    expect(await recentSignIns(db, userId)).toEqual([
      { at: new Date(start.getTime() + 5 * MINUTE), event: "Signed in", ipAddress: "203.0.113.7", browser: "Chrome on macOS" },
    ]);
  });
});

describe("a failed sign-in", () => {
  it("writes Wrong password for a wrong password, with its time, IP address and browser", async () => {
    const userId = await verifiedOwner();
    at(MINUTE);
    const browser = browserAt("198.51.100.4", FIREFOX_WINDOWS);
    expect(await signIn({ auth, headers: browser }, { email: "Priya@Example.com", password: "wrong-horse-9" })).toEqual({
      ok: false,
      error: "wrong",
    });

    expect(await recentSignIns(db, userId)).toEqual([
      { at: new Date(start.getTime() + MINUTE), event: "Wrong password", ipAddress: "198.51.100.4", browser: "Firefox on Windows" },
    ]);
  });

  it("writes no row for an email that has no account", async () => {
    const userId = await verifiedOwner();
    await signIn({ auth, headers: browserAt("198.51.100.4") }, { email: "nobody@example.com", password: "wrong-horse-9" });
    expect(await recentSignIns(db, userId)).toEqual([]);
    expect(await allRows()).toEqual([]);
  });

  it("writes Wrong password for each of the 5 that lock the account, then Sign-in refused: account locked", async () => {
    const userId = await verifiedOwner();
    const browser = browserAt("198.51.100.4");
    for (let i = 1; i <= 5; i++) {
      at(i * MINUTE);
      await signIn({ auth, headers: browser }, { email, password: "wrong-horse-9" });
    }
    at(6 * MINUTE);
    // Even the right password is refused while locked.
    expect(await signIn({ auth, headers: browser }, { email, password })).toEqual({ ok: false, error: "locked" });

    const events = await recentSignIns(db, userId);
    expect(events.map((e) => e.event)).toEqual([
      "Sign-in refused: account locked",
      "Wrong password",
      "Wrong password",
      "Wrong password",
      "Wrong password",
      "Wrong password",
    ]);
    expect(events[0]).toEqual({
      at: new Date(start.getTime() + 6 * MINUTE),
      event: "Sign-in refused: account locked",
      ipAddress: "198.51.100.4",
      browser: "Chrome on macOS",
    });
  });
});

/** Signs in through the real API from this browser: its headers now carry the session cookie too. */
async function signedInBrowser(browser: Headers): Promise<Headers> {
  const { headers } = await auth.api.signInEmail({ body: { email, password }, headers: browser, returnHeaders: true });
  const token = headers.getSetCookie().find((c) => c.includes("session_token="));
  if (!token) throw new Error("no session cookie");
  const withCookie = new Headers(browser);
  withCookie.set("cookie", token.split(";")[0]);
  return withCookie;
}

describe("pressing Sign out", () => {
  it("writes Signed out with its time, IP address and browser", async () => {
    const userId = await verifiedOwner();
    const browser = await signedInBrowser(browserAt("203.0.113.7"));
    at(30 * MINUTE);
    browser.set("x-forwarded-for", "203.0.113.99");
    await auth.api.signOut({ headers: browser });

    expect((await recentSignIns(db, userId))[0]).toEqual({
      at: new Date(start.getTime() + 30 * MINUTE),
      event: "Signed out",
      ipAddress: "203.0.113.99",
      browser: "Chrome on macOS",
    });
    expect((await recentSignIns(db, userId)).map((e) => e.event)).toEqual(["Signed out", "Signed in"]);
  });
});

describe("a password reset", () => {
  it("writes Signed out: password reset for each other session it ends, then Signed in for the new one", async () => {
    const userId = await verifiedOwner();
    await signedInBrowser(browserAt("203.0.113.7", CHROME_MAC));
    at(MINUTE);
    await signedInBrowser(browserAt("198.51.100.4", FIREFOX_WINDOWS));

    at(10 * MINUTE);
    await requestPasswordReset({ auth }, { email });
    const mail = (await readCapturedEmails(emailDir)).filter((m) => m.subject === "Reset your password").at(-1)!;
    const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    at(12 * MINUTE);
    const result = await resetPassword({ auth, db, headers: browserAt("192.0.2.50", FIREFOX_WINDOWS) }, { token, password: "brand-new-horse-2" });
    expect(result).toMatchObject({ ok: true });

    const resetAt = new Date(start.getTime() + 12 * MINUTE);
    const events = await recentSignIns(db, userId);
    expect(events.slice(0, 3)).toEqual([
      { at: resetAt, event: "Signed in", ipAddress: "192.0.2.50", browser: "Firefox on Windows" },
      expect.objectContaining({ at: resetAt, event: "Signed out: password reset" }),
      expect.objectContaining({ at: resetAt, event: "Signed out: password reset" }),
    ]);
    // Each ended session's own place and browser.
    expect(events.slice(1, 3).map((e) => `${e.ipAddress} ${e.browser}`).sort()).toEqual([
      "198.51.100.4 Firefox on Windows",
      "203.0.113.7 Chrome on macOS",
    ]);
  });
});

describe("the verification link", () => {
  it("writes Signed in when it signs in the browser that signed up, with that browser's IP address", async () => {
    const result = await signUpOwner(
      { auth, db, mailer },
      { email, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" },
    );
    if (!result.ok) throw new Error("sign-up failed");
    const mail = (await readCapturedEmails(emailDir)).at(-1)!;
    const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    at(3 * MINUTE);
    const verified = await verifyLink(
      { auth, db, workspaces, headers: browserAt("203.0.113.7") },
      { token, secret: result.pendingSecret },
    );
    expect(verified.status).toBe("hand-over");
    // The session opens at the subdomain, through the hand-over (#78).
    const handover = verified.status === "hand-over" ? verified.handover : "";
    expect(await takeHandover({ auth, db, headers: browserAt("203.0.113.7") }, { token: handover, subdomain: "acme" })).toBe(true);

    expect(await recentSignIns(db, result.userId)).toEqual([
      { at: new Date(start.getTime() + 3 * MINUTE), event: "Signed in", ipAddress: "203.0.113.7", browser: "Chrome on macOS" },
    ]);
  });
});

describe("a session that expired after 12 hours idle", () => {
  it("gets one Signed out after 12 hours idle, timed at its expiry, when the person next signs in", async () => {
    const userId = await verifiedOwner();
    await signedInBrowser(browserAt("203.0.113.7", CHROME_MAC));

    at(13 * HOUR);
    await signIn({ auth, headers: browserAt("198.51.100.4", FIREFOX_WINDOWS) }, { email, password });
    expect(await recentSignIns(db, userId)).toEqual([
      { at: new Date(start.getTime() + 13 * HOUR), event: "Signed in", ipAddress: "198.51.100.4", browser: "Firefox on Windows" },
      { at: new Date(start.getTime() + 12 * HOUR), event: "Signed out after 12 hours idle", ipAddress: "203.0.113.7", browser: "Chrome on macOS" },
      { at: start, event: "Signed in", ipAddress: "203.0.113.7", browser: "Chrome on macOS" },
    ]);

    // Signing in again doesn't write it twice.
    at(14 * HOUR);
    await signIn({ auth, headers: browserAt("198.51.100.4", FIREFOX_WINDOWS) }, { email, password });
    expect((await recentSignIns(db, userId)).filter((e) => e.event === "Signed out after 12 hours idle")).toHaveLength(1);
  });

  it("gets it once, timed at its expiry, when that browser comes back first, and not again at the next sign-in", async () => {
    const userId = await verifiedOwner();
    const browser = await signedInBrowser(browserAt("203.0.113.7"));

    at(13 * HOUR);
    expect(await auth.api.getSession({ headers: browser })).toBeNull();
    at(13 * HOUR + MINUTE);
    await signIn({ auth, headers: browserAt("203.0.113.7") }, { email, password });

    expect((await recentSignIns(db, userId)).map((e) => [e.event, e.at])).toEqual([
      ["Signed in", new Date(start.getTime() + 13 * HOUR + MINUTE)],
      ["Signed out after 12 hours idle", new Date(start.getTime() + 12 * HOUR)],
      ["Signed in", start],
    ]);
  });
});

describe("Your recent sign-ins", () => {
  it("lists the person's own last 10 events, newest first, and never another person's", async () => {
    const userId = await verifiedOwner();
    const otherId = await verifiedOwner("sam@example.com");
    for (let i = 1; i <= 12; i++) {
      at(i * MINUTE);
      await signIn({ auth, headers: browserAt(`203.0.113.${i}`) }, { email, password: "wrong-horse-9" });
      // A success restarts the wrong-password count, so the account never locks.
      if (i % 4 === 0) await signIn({ auth, headers: browserAt("203.0.113.100") }, { email, password });
    }
    at(13 * MINUTE);
    await signIn({ auth, headers: browserAt("192.0.2.1") }, { email: "sam@example.com", password });

    const mine = await recentSignIns(db, userId);
    expect(mine).toHaveLength(10);
    expect(mine.map((e) => `${e.at.getTime() - start.getTime()} ${e.event} ${e.ipAddress}`)).toEqual([
      `${12 * MINUTE} Signed in 203.0.113.100`,
      `${12 * MINUTE} Wrong password 203.0.113.12`,
      `${11 * MINUTE} Wrong password 203.0.113.11`,
      `${10 * MINUTE} Wrong password 203.0.113.10`,
      `${9 * MINUTE} Wrong password 203.0.113.9`,
      `${8 * MINUTE} Signed in 203.0.113.100`,
      `${8 * MINUTE} Wrong password 203.0.113.8`,
      `${7 * MINUTE} Wrong password 203.0.113.7`,
      `${6 * MINUTE} Wrong password 203.0.113.6`,
      `${5 * MINUTE} Wrong password 203.0.113.5`,
    ]);
    expect(await recentSignIns(db, otherId)).toEqual([
      { at: new Date(start.getTime() + 13 * MINUTE), event: "Signed in", ipAddress: "192.0.2.1", browser: "Chrome on macOS" },
    ]);
  });
});

describe("signInTime", () => {
  const moment = new Date("2026-12-20T09:05:00Z");
  it.each([
    ["Europe/London", "20 Dec 2026, 09:05"],
    ["Asia/Kolkata", "20 Dec 2026, 14:35"],
    ["America/New_York", "20 Dec 2026, 04:05"],
    ["Pacific/Auckland", "20 Dec 2026, 22:05"],
  ])("writes the date and time in the workspace timezone (%s)", (timezone, expected) => {
    expect(signInTime(moment, timezone)).toBe(expected);
  });
});
