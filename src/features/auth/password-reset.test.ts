// Forgot password (#10, IAM-01): one answer whoever asks, a 60-minute single-use link, the sign-up password
// rule, and a reset that signs out every other session and signs the person in.
// Real Postgres (PGlite, in memory), the test mail service and a fake clock.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { session, staffResetPressByIp, user } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import type { Auth } from "@/lib/auth";
import { testDatabases } from "@/test/databases";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { requestPasswordReset, resetLinkWorks, resetPassword } from "./password-reset";
import { recentSignIns } from "./sign-in-audit";

let regionDbs: RegionDbs;
let main: MainDb;
/** The staff logins of Acme, once its owner has verified. */
let auth: Auth;
/** What every ChatNow email here is sent with. */
let chat: TestChatNowMail;
/** Its database. */
let own: WorkspaceDb;
let workspaces: WorkspaceDirectory;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  ({ main, regionDbs, workspaces } = await testDatabases());
  chat = testChatNowMail(regionDbs);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const email = "priya@example.com";
const password = "correct-horse-1";
const newPassword = "brand-new-horse-2";

async function acmeOwner(): Promise<VerifiedOwner> {
  const acme = await verifiedOwner({ regionDbs, main, workspaces, chat }, { email, password, workspaceAddress: "acme" });
  auth = acme.auth;
  own = acme.db;
  return acme;
}
const resetEmails = (to: string) =>
  chat.mails.filter((m) => m.to === to && m.subject === "Reset your password");
async function resetToken(to = email) {
  const mail = resetEmails(to).at(-1)!;
  return new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
}
/** Asking at Acme's subdomain. */
const asking = () => ({ workspace: { auth, db: own } });
const signIn = (password: string) => auth.api.signInEmail({ body: { email, password } });
const sessionsFor = async ({ db, userId }: VerifiedOwner) => db.select().from(session).where(eq(session.userId, userId));

describe("asking for a reset", () => {
  it("gives the same answer whether or not the email has an account, and emails only an account", async () => {
    await acmeOwner();
    expect(await requestPasswordReset(asking(), { email: "Priya@Example.com" })).toEqual({ ok: true });
    expect(await requestPasswordReset(asking(), { email: "nobody@example.com" })).toEqual({ ok: true });

    const mails = resetEmails(email);
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain("http://acme.localhost:3000/reset-password?token=");
    expect(mails[0].text).toContain("The link works for 60 minutes");
    expect(mails[0].headers).toEqual({ "Auto-Submitted": "auto-generated" });
    expect(resetEmails("nobody@example.com")).toHaveLength(0);
  });

  it("gives the mail service a key for the email that holds neither the link's token nor the address (#463)", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const { idempotencyKey } = chat.tries.at(-1)!;
    expect(idempotencyKey).toMatch(/./);
    expect(idempotencyKey).not.toContain(await resetToken());
    expect(idempotencyKey).not.toContain("@");
  });

  it("is closed at Better Auth's own addresses, so every reset goes through our password rule", async () => {
    await acmeOwner();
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
    expect(resetEmails(email)).toHaveLength(0);
  });

  it("gives the same answer at an unfinished sign-up's subdomain, which has no logins, and emails nobody (#215)", async () => {
    expect(await requestPasswordReset({ workspace: null }, { email })).toEqual({ ok: true });
    expect(chat.mails).toEqual([]);
  });

  it("accepts an email address copied with a space before or after it", async () => {
    await acmeOwner();
    expect(await requestPasswordReset(asking(), { email: ` ${email} ` })).toEqual({ ok: true });
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("emails one login at most once a minute, with the same answer, and the link already sent goes on working (#343)", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const first = await resetToken();

    at(MINUTE - SECOND);
    expect(await requestPasswordReset(asking(), { email })).toEqual({ ok: true });
    expect(resetEmails(email)).toHaveLength(1);
    expect(await resetLinkWorks({ auth }, first)).toBe(true);

    at(MINUTE);
    expect(await requestPasswordReset(asking(), { email })).toEqual({ ok: true });
    expect(resetEmails(email)).toHaveLength(2);
  });

  it("sends one email for two presses at once", async () => {
    await acmeOwner();
    await Promise.all([requestPasswordReset(asking(), { email }), requestPasswordReset(asking(), { email })]);
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("keeps the minute after a link was used", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    await resetPassword({ auth, db: own }, { token: await resetToken(), password: newPassword });
    await requestPasswordReset(asking(), { email });
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("doesn't spend the minute, or cancel the link already sent, on an email that couldn't be sent in three tries", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const first = await resetToken();

    at(MINUTE);
    chat.tries.length = 0;
    chat.failNext(3);
    expect(await requestPasswordReset(asking(), { email })).toEqual({ ok: true });
    expect(chat.tries).toHaveLength(3);
    expect(resetEmails(email)).toHaveLength(1);
    expect(await resetLinkWorks({ auth }, first)).toBe(true);

    await requestPasswordReset(asking(), { email });
    expect(resetEmails(email)).toHaveLength(2);
    expect(await resetLinkWorks({ auth }, first)).toBe(false);
  });

  it("answers before it looks whether the email has an account, so the time it takes tells nothing", async () => {
    await acmeOwner();
    const later: (() => Promise<void>)[] = [];
    const afterwards = (work: () => Promise<void>) => void later.push(work);
    expect(await requestPasswordReset({ ...asking(), afterwards }, { email })).toEqual({ ok: true });
    expect(await requestPasswordReset({ ...asking(), afterwards }, { email: "nobody@example.com" })).toEqual({ ok: true });
    expect(resetEmails(email)).toHaveLength(0);
    for (const work of later) await work();
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("asks for a valid email address", async () => {
    await acmeOwner();
    expect(await requestPasswordReset(asking(), { email: "not-an-email" })).toEqual({
      ok: false,
      fieldErrors: { email: "Enter a valid email address" },
    });
  });
});

// The customer page's own count, and that neither page shuts the other: src/features/customer-logins/ip-limit.test.ts.
describe("the limit of 5 presses an hour from one IP address (#555)", () => {
  const HOUR = 60 * MINUTE;
  const HOME = "203.0.113.7";
  const OTHER = "198.51.100.20";
  const sent = { ok: true };
  const tooMany = { ok: false, reason: "too-many" };
  const press = (ip: string | null, address = "nobody@example.com", at: { workspace: { auth: Auth; db: WorkspaceDb } | null } = asking()) =>
    requestPasswordReset({ ...at, ip }, { email: address });

  it("refuses the sixth, which sends nothing, but not another address", async () => {
    await acmeOwner();
    for (let i = 0; i < 5; i++) expect(await press(HOME, `nobody-${i}@example.com`)).toEqual(sent);
    expect(await press(HOME, email)).toEqual(tooMany);
    expect(resetEmails(email)).toHaveLength(0);
    expect(await press(OTHER, email)).toEqual(sent);
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("ends an hour after the first press, however many were refused since", async () => {
    await acmeOwner();
    await press(HOME);
    at(30 * MINUTE);
    for (let i = 0; i < 4; i++) await press(HOME);
    at(HOUR - 1);
    for (let i = 0; i < 3; i++) expect(await press(HOME, email)).toEqual(tooMany);
    at(HOUR);
    expect(await press(HOME, email)).toEqual(sent);
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("counts a press alike with a login, within its minute and without one, and none with an email that isn't valid", async () => {
    await acmeOwner();
    const invalid = { ok: false, fieldErrors: { email: "Enter a valid email address" } };
    for (let i = 0; i < 6; i++) expect(await press(HOME, "not-an-email")).toEqual(invalid);
    for (const address of [email, email, "nobody@example.com", email, "nobody@example.com"]) expect(await press(HOME, address)).toEqual(sent);
    for (const address of [email, "nobody@example.com"]) expect(await press(HOME, address)).toEqual(tooMany);
    expect(await press(HOME, "not-an-email")).toEqual(invalid);
  });

  it("is counted for each workspace by itself", async () => {
    await acmeOwner();
    const beta = await verifiedOwner({ regionDbs, main, workspaces, chat }, { email, password, workspaceAddress: "beta" });
    for (let i = 0; i < 5; i++) await press(HOME);
    expect(await press(HOME, email)).toEqual(tooMany);
    expect(await press(HOME, email, { workspace: beta })).toEqual(sent);
    expect(resetEmails(email)).toHaveLength(1);
  });

  it("leaves an unfinished sign-up's subdomain answering as always, as there is no workspace to count in", async () => {
    for (let i = 0; i < 6; i++) expect(await press(HOME, email, { workspace: null })).toEqual(sent);
    expect(chat.mails).toEqual([]);
  });

  it("keeps an address no longer than until the next press after its hour", async () => {
    await acmeOwner();
    await press(HOME);
    at(HOUR);
    await press(OTHER);
    expect(await own.select().from(staffResetPressByIp)).toEqual([{ ip: OTHER, presses: 1, windowStartedAt: new Date(start.getTime() + HOUR) }]);
  });
});

describe("the reset link", () => {
  it("works for 60 minutes", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();

    at(60 * MINUTE);
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    at(60 * MINUTE + SECOND);
    expect(await resetLinkWorks({ auth }, token)).toBe(false);
    expect(await resetPassword({ auth, db: own }, { token, password: newPassword })).toEqual({ ok: false, reason: "invalid-link" });
    expect((await signIn(password)).user.email).toBe(email);
  });

  it("works once", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();
    expect((await resetPassword({ auth, db: own }, { token, password: newPassword })).ok).toBe(true);

    expect(await resetLinkWorks({ auth }, token)).toBe(false);
    expect(await resetPassword({ auth, db: own }, { token, password: "a-third-password-3" })).toEqual({
      ok: false,
      reason: "invalid-link",
    });
    expect((await signIn(newPassword)).user.email).toBe(email);
  });

  it("stops working once a newer one is sent, for that person only (#343)", async () => {
    const acme = await acmeOwner();
    await own.insert(user).values({ id: "sam", name: "Sam", email: "sam@example.com", emailVerified: true, role: "agent" });
    await requestPasswordReset(asking(), { email });
    const older = await resetToken();
    await requestPasswordReset(asking(), { email: "sam@example.com" });
    const sams = await resetToken("sam@example.com");

    at(MINUTE);
    await requestPasswordReset(asking(), { email });
    const newest = await resetToken();
    expect(await resetLinkWorks({ auth }, older)).toBe(false);
    expect(await resetPassword({ auth, db: own }, { token: older, password: newPassword })).toEqual({ ok: false, reason: "invalid-link" });
    expect(await resetLinkWorks({ auth }, sams)).toBe(true);
    expect(await resetPassword({ auth, db: own }, { token: newest, password: newPassword })).toEqual({ ok: true });
    expect(await sessionsFor(acme)).toHaveLength(1);
  });

  it("refuses a made-up link", async () => {
    await acmeOwner();
    expect(await resetLinkWorks({ auth }, "made-up")).toBe(false);
    expect(await resetPassword({ auth, db: own }, { token: "made-up", password: newPassword })).toEqual({
      ok: false,
      reason: "invalid-link",
    });
  });
});

describe("the new password", () => {
  it("follows the sign-up rule, and a refused password leaves the link working", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();

    expect(await resetPassword({ auth, db: own }, { token, password: "short" })).toEqual({
      ok: false,
      fieldErrors: { password: "Use at least 10 characters" },
    });
    expect(await resetPassword({ auth, db: own }, { token, password: "x".repeat(129) })).toEqual({
      ok: false,
      fieldErrors: { password: "Use 128 characters or fewer" },
    });
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    expect((await signIn(password)).user.email).toBe(email);
  });
});

describe("a leaked new password", () => {
  it("is refused with the reason, and the link keeps working", async () => {
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();

    expect(await resetPassword({ auth, db: own }, { token, password: "password1234" })).toEqual({
      ok: false,
      fieldErrors: { password: "This password has appeared in a data breach. Choose a different password" },
    });
    expect(await resetLinkWorks({ auth }, token)).toBe(true);
    expect((await signIn(password)).user.email).toBe(email);
  });
});

describe("a successful reset", () => {
  it("signs out every other session, signs the person in, and replaces the password", async () => {
    const acme = await acmeOwner();
    const laptop = await signIn(password);
    const phone = await signIn(password);
    expect(await sessionsFor(acme)).toHaveLength(2);

    await requestPasswordReset(asking(), { email });
    const result = await resetPassword({ auth, db: own }, { token: await resetToken(), password: newPassword });
    expect(result).toEqual({ ok: true });

    const sessions = await sessionsFor(acme);
    expect(sessions).toHaveLength(1);
    expect(sessions.map((s) => s.token)).not.toContain(laptop.token);
    expect(sessions.map((s) => s.token)).not.toContain(phone.token);

    await expect(signIn(password)).rejects.toThrow();
    expect((await signIn(newPassword)).user.email).toBe(email);
  });

  it("at one workspace leaves the same email's login at another as it was (#215)", async () => {
    const beta = await verifiedOwner({ regionDbs, main, workspaces, chat }, { email, password, workspaceAddress: "beta" });
    await beta.auth.api.signInEmail({ body: { email, password } });
    await acmeOwner();
    await requestPasswordReset(asking(), { email });
    expect(resetEmails(email).map((m) => m.text.includes("http://acme.localhost:3000/reset-password"))).toEqual([true]);
    const token = await resetToken();
    // Acme's link does nothing at Beta.
    expect(await resetPassword({ auth: beta.auth, db: beta.db }, { token, password: newPassword })).toEqual({ ok: false, reason: "invalid-link" });

    expect(await resetPassword({ auth, db: own }, { token, password: newPassword })).toEqual({ ok: true });
    expect(await sessionsFor(beta)).toHaveLength(1);
    expect((await beta.auth.api.signInEmail({ body: { email, password } })).user.email).toBe(email);
    await expect(beta.auth.api.signInEmail({ body: { email, password: newPassword } })).rejects.toThrow();
  });
});

// A sign-in adds its session only after it has checked the password, so a reset at that moment can't see that session.
describe("a sign-in with the old password that overlaps a reset (#554)", () => {
  async function ownerWithLink() {
    const acme = await acmeOwner();
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();
    return { acme, reset: () => resetPassword({ auth, db: own }, { token, password: newPassword }), steps: (await auth.$context).internalAdapter };
  }
  const historyOf = async ({ userId }: VerifiedOwner) => (await recentSignIns(own, userId)).map((line) => line.event).sort();

  it("is refused when the reset runs just before its session is added", async () => {
    const { acme, reset, steps } = await ownerWithLink();
    const addSession = steps.createSession;
    let afterReset: string[] = [];
    vi.spyOn(steps, "createSession").mockImplementationOnce(async (...added) => {
      expect(await reset()).toEqual({ ok: true });
      afterReset = (await sessionsFor(acme)).map((s) => s.token);
      return addSession(...added);
    });

    await expect(signIn(password)).rejects.toMatchObject({ body: { code: "INVALID_EMAIL_OR_PASSWORD" } });

    // Only the browser that reset the password.
    expect(afterReset).toHaveLength(1);
    expect((await sessionsFor(acme)).map((s) => s.token)).toEqual(afterReset);
    expect(await historyOf(acme)).toEqual(["Signed in", "Signed in", "Signed out: password reset", "Wrong password"]);
  });

  it("is signed out when it finishes after the reset's sign-outs and before its new password", async () => {
    const { acme, reset, steps } = await ownerWithLink();
    const changePassword = steps.updatePassword;
    let late = "";
    vi.spyOn(steps, "updatePassword").mockImplementationOnce(async (...change) => {
      late = (await signIn(password)).token;
      return changePassword(...change);
    });

    expect(await reset()).toEqual({ ok: true });

    const tokens = (await sessionsFor(acme)).map((s) => s.token);
    expect(tokens).toHaveLength(1);
    expect(tokens).not.toContain(late);
    expect(await historyOf(acme)).toEqual(["Signed in", "Signed in", "Signed out: password reset"]);
  });
});

describe("a reset whose sign-out fails (#453)", () => {
  it("leaves the old password working, never a new one with the other sessions still signed in", async () => {
    const acme = await acmeOwner();
    const laptop = await signIn(password);
    await requestPasswordReset(asking(), { email });
    const token = await resetToken();
    await own.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    await own.execute(sql`create trigger refuse_sign_outs before delete on session for each row execute function refuse()`);

    await expect(resetPassword({ auth, db: own }, { token, password: newPassword })).rejects.toThrow();

    expect((await sessionsFor(acme)).map((s) => s.token)).toEqual([laptop.token]);
    await expect(signIn(newPassword)).rejects.toThrow();
    expect((await signIn(password)).user.email).toBe(email);
  });
});

describe("a reset of a locked account (#11)", () => {
  it("ends the lock at once and restarts the wrong-password count", async () => {
    await acmeOwner();
    for (let i = 0; i < 5; i++) await signIn("wrong-horse-9").catch(() => undefined);
    await expect(signIn(password)).rejects.toThrow();

    await requestPasswordReset(asking(), { email });
    expect(await resetPassword({ auth, db: own }, { token: await resetToken(), password: newPassword })).toEqual({ ok: true });
    // A fresh 5: four wrong passwords don't lock it again.
    for (let i = 0; i < 4; i++) await signIn("wrong-horse-9").catch(() => undefined);
    expect((await signIn(newPassword)).user.email).toBe(email);
  });
});
