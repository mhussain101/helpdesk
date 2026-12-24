// "Send the email again" (#5, D82): a one-minute wait, at most 3 emails in 24 hours, only the newest link works.
// Real Postgres (PGlite, in memory), the file-capturing mailer and fake clocks.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { emailsSentToAddress, user, verificationEmail } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { getResendStatus, resendVerificationEmail } from "./verification-email";
import { signUpOwner } from "./sign-up";
import { verifyLink } from "./verification";

let db: Db;
let auth: Auth;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;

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
  auth = createAuth(db, { mailer, nextjs: false });
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";

async function signUp() {
  const result = await signUpOwner({ auth, db, mailer }, { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  return result.userId;
}
const emailsTo = async (to: string) => (await readCapturedEmails(emailDir)).filter((m) => m.to === to);
const tokenIn = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const latestToken = async () => tokenIn((await emailsTo(email)).at(-1)!.text);
const resend = (userId: string) => resendVerificationEmail({ auth, db }, userId);
const isVerified = async (userId: string) => (await db.select().from(user).where(eq(user.id, userId)))[0].emailVerified;

describe("the one-minute wait", () => {
  it("refuses a resend within a minute of the last email, and sends one after", async () => {
    const userId = await signUp();
    expect(await getResendStatus(db, email)).toEqual({ state: "wait", until: new Date(start.getTime() + MINUTE) });

    at(59 * SECOND);
    expect(await resend(userId)).toEqual({ status: "wait", until: new Date(start.getTime() + MINUTE) });
    expect(await emailsTo(email)).toHaveLength(1);

    at(MINUTE);
    expect(await getResendStatus(db, email)).toEqual({ state: "ready" });
    expect(await resend(userId)).toEqual({ status: "sent", until: new Date(start.getTime() + 2 * MINUTE) });
    const mails = await emailsTo(email);
    expect(mails).toHaveLength(2);
    expect(mails[1].subject).toBe("Confirm your email address");
    expect(mails[1].text).toContain("The link works for 24 hours.");

    // The wait starts again from the new email.
    at(MINUTE + 30 * SECOND);
    expect((await resend(userId)).status).toBe("wait");
    expect(await emailsTo(email)).toHaveLength(2);
  });

  it("sends one email when the button is pressed twice at once", async () => {
    const userId = await signUp();
    at(MINUTE);
    const results = await Promise.all([resend(userId), resend(userId)]);
    expect(results.map((r) => r.status).sort()).toEqual(["sent", "wait"]);
    expect(await emailsTo(email)).toHaveLength(2);
  });
});

describe("the daily limit", () => {
  it("allows 3 emails in 24 hours counting the first, then refuses until the first is a day old", async () => {
    const userId = await signUp();
    at(HOUR);
    expect((await resend(userId)).status).toBe("sent");
    at(2 * HOUR);
    expect((await resend(userId)).status).toBe("sent");
    expect(await emailsTo(email)).toHaveLength(3);

    at(3 * HOUR);
    expect(await getResendStatus(db, email)).toEqual({ state: "limit" });
    expect(await resend(userId)).toEqual({ status: "limit" });
    at(24 * HOUR - SECOND);
    expect(await resend(userId)).toEqual({ status: "limit" });
    expect(await emailsTo(email)).toHaveLength(3);

    // 24 hours after the first email, it no longer counts: one more may go, and then the limit holds again.
    at(24 * HOUR);
    expect((await resend(userId)).status).toBe("sent");
    at(24 * HOUR + 30 * MINUTE);
    expect(await resend(userId)).toEqual({ status: "limit" });
    expect(await emailsTo(email)).toHaveLength(4);
  });
});

describe("only the newest link works", () => {
  it("refuses links from earlier emails, through our page and Better Auth's own address", async () => {
    const userId = await signUp();
    const first = await latestToken();
    at(MINUTE);
    await resend(userId);
    const second = await latestToken();
    at(2 * MINUTE);
    await resend(userId);
    const third = await latestToken();
    expect(new Set([first, second, third]).size).toBe(3);

    for (const old of [first, second]) {
      expect(await verifyLink({ auth, db, workspaces }, { token: old })).toEqual({ status: "invalid" });
      const response = await auth.handler(
        new Request(`http://localhost:3000/api/auth/verify-email?token=${encodeURIComponent(old)}`),
      );
      expect(response.status).not.toBe(200);
    }
    expect(await isVerified(userId)).toBe(false);

    expect(await verifyLink({ auth, db, workspaces }, { token: third })).toMatchObject({ status: "verified", email });
    expect(await isVerified(userId)).toBe(true);
  });
});

describe("after verifying", () => {
  it("sends nothing more", async () => {
    const userId = await signUp();
    await verifyLink({ auth, db, workspaces }, { token: await latestToken() });
    at(MINUTE);
    expect(await resend(userId)).toMatchObject({ status: "verified" });
    expect(await emailsTo(email)).toHaveLength(1);
  });
});

describe("an account that signed up before this change", () => {
  it("can resend straight away, and its new link is the only one that works", async () => {
    const userId = await signUp();
    const old = await latestToken();
    await db.delete(verificationEmail).where(eq(verificationEmail.userId, userId));
    await db.delete(emailsSentToAddress).where(eq(emailsSentToAddress.email, email));
    expect(await getResendStatus(db, email)).toEqual({ state: "ready" });

    // A few seconds on: links issued in the same second for the same person are identical.
    at(5 * SECOND);
    expect((await resend(userId)).status).toBe("sent");
    expect(await verifyLink({ auth, db, workspaces }, { token: old })).toEqual({ status: "invalid" });
    expect(await verifyLink({ auth, db, workspaces }, { token: await latestToken() })).toMatchObject({ status: "verified", email });
  });
});
