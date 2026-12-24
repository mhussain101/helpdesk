// Forgot password (#10, IAM-01): one answer whoever asks, a 60-minute single-use link, the sign-up password
// rule, and a reset that signs out every other session and signs the person in.
// Real Postgres (PGlite, in memory), the file-capturing mailer and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { session, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { requestPasswordReset, resetLinkWorks, resetPassword } from "./password-reset";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let emailDir: string;
let mailer: Mailer;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const oldPassword = "correct-horse-1";
const newPassword = "brand-new-horse-2";

async function verifiedOwner() {
  const result = await signUpOwner({ auth, db, mailer }, { email, password: oldPassword, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
  return result.userId;
}
const resetEmails = async (to: string) =>
  (await readCapturedEmails(emailDir)).filter((m) => m.to === to && m.subject === "Reset your password");
async function resetToken() {
  const mail = (await resetEmails(email)).at(-1)!;
  return new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
}
const signIn = (password: string) => auth.api.signInEmail({ body: { email, password } });
const sessionsFor = async (userId: string) => db.select().from(session).where(eq(session.userId, userId));

describe("asking for a reset", () => {
  it("gives the same answer whether or not the email has an account, and emails only an account", async () => {
    await verifiedOwner();
    expect(await requestPasswordReset({ auth }, { email: "Priya@Example.com" })).toEqual({ ok: true });
    expect(await requestPasswordReset({ auth }, { email: "nobody@example.com" })).toEqual({ ok: true });

    const mails = await resetEmails(email);
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain("http://acme.localhost:3000/reset-password?token=");
    expect(mails[0].text).toContain("The link works for 60 minutes");
    expect(await resetEmails("nobody@example.com")).toHaveLength(0);
  });

  it("is closed at Better Auth's own addresses, so every reset goes through our password rule", async () => {
    await verifiedOwner();
    const post = (url: string, body: object) =>
      auth.handler(
        new Request(`http://localhost:3000/api/auth${url}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify(body),
        }),
      );
    expect((await post("/request-password-reset", { email })).status).toBe(404);
    expect((await post("/reset-password", { token: "x", newPassword: "short" })).status).toBe(404);
    expect(await resetEmails(email)).toHaveLength(0);
  });

  it("asks for a valid email address", async () => {
    expect(await requestPasswordReset({ auth }, { email: "not-an-email" })).toEqual({
      ok: false,
      fieldErrors: { email: "Enter a valid email address" },
    });
  });
});

describe("the reset link", () => {
  it("works for 60 minutes", async () => {
    await verifiedOwner();
    await requestPasswordReset({ auth }, { email });
    const token = await resetToken();

    at(60 * MINUTE);
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    at(60 * MINUTE + SECOND);
    expect(await resetLinkWorks({ auth }, token)).toBe(false);
    expect(await resetPassword({ auth, db }, { token, password: newPassword })).toEqual({ ok: false, reason: "invalid-link" });
    expect((await signIn(oldPassword)).user.email).toBe(email);
  });

  it("works once", async () => {
    await verifiedOwner();
    await requestPasswordReset({ auth }, { email });
    const token = await resetToken();
    expect((await resetPassword({ auth, db }, { token, password: newPassword })).ok).toBe(true);

    expect(await resetLinkWorks({ auth }, token)).toBe(false);
    expect(await resetPassword({ auth, db }, { token, password: "a-third-password-3" })).toEqual({
      ok: false,
      reason: "invalid-link",
    });
    expect((await signIn(newPassword)).user.email).toBe(email);
  });

  it("refuses a made-up link", async () => {
    expect(await resetLinkWorks({ auth }, "made-up")).toBe(false);
    expect(await resetPassword({ auth, db }, { token: "made-up", password: newPassword })).toEqual({
      ok: false,
      reason: "invalid-link",
    });
  });
});

describe("the new password", () => {
  it("follows the sign-up rule, and a refused password leaves the link working", async () => {
    await verifiedOwner();
    await requestPasswordReset({ auth }, { email });
    const token = await resetToken();

    expect(await resetPassword({ auth, db }, { token, password: "short" })).toEqual({
      ok: false,
      fieldErrors: { password: "Use at least 10 characters" },
    });
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    expect((await signIn(oldPassword)).user.email).toBe(email);
  });
});

describe("a leaked new password", () => {
  it("is refused with the reason, and the link keeps working", async () => {
    await verifiedOwner();
    await requestPasswordReset({ auth }, { email });
    const token = await resetToken();

    expect(await resetPassword({ auth, db }, { token, password: "password1234" })).toEqual({
      ok: false,
      fieldErrors: { password: "This password has appeared in a data breach. Choose a different password" },
    });
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    expect((await signIn(oldPassword)).user.email).toBe(email);
  });
});

describe("a successful reset", () => {
  it("signs out every other session, signs the person in, and replaces the password", async () => {
    const userId = await verifiedOwner();
    const laptop = await signIn(oldPassword);
    const phone = await signIn(oldPassword);
    expect(await sessionsFor(userId)).toHaveLength(2);

    await requestPasswordReset({ auth }, { email });
    const result = await resetPassword({ auth, db }, { token: await resetToken(), password: newPassword });
    expect(result).toEqual({ ok: true, email, verified: true });

    const sessions = await sessionsFor(userId);
    expect(sessions).toHaveLength(1);
    expect(sessions.map((s) => s.token)).not.toContain(laptop.token);
    expect(sessions.map((s) => s.token)).not.toContain(phone.token);

    await expect(signIn(oldPassword)).rejects.toThrow();
    expect((await signIn(newPassword)).user.email).toBe(email);
  });

  it("says when the email is not verified yet, so the person lands on the holding page", async () => {
    const result = await signUpOwner({ auth, db, mailer }, { email, password: oldPassword, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
    if (!result.ok) throw new Error("sign-up failed");
    await requestPasswordReset({ auth }, { email });
    expect(await resetPassword({ auth, db }, { token: await resetToken(), password: newPassword })).toEqual({
      ok: true,
      email,
      verified: false,
    });
  });
});

describe("a reset of a locked account (#11)", () => {
  it("ends the lock at once and restarts the wrong-password count", async () => {
    await verifiedOwner();
    for (let i = 0; i < 5; i++) await signIn("wrong-horse-9").catch(() => undefined);
    await expect(signIn(oldPassword)).rejects.toThrow();

    await requestPasswordReset({ auth }, { email });
    expect(await resetPassword({ auth, db }, { token: await resetToken(), password: newPassword })).toEqual({
      ok: true,
      email,
      verified: true,
    });
    // A fresh 5: four wrong passwords don't lock it again.
    for (let i = 0; i < 4; i++) await signIn("wrong-horse-9").catch(() => undefined);
    expect((await signIn(newPassword)).user.email).toBe(email);
  });
});
