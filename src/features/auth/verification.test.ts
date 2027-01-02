// Email verification against a real Postgres (PGlite, in memory) and the file-capturing mailer.
import { eq, sql } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { signingUpBrowser, unfinishedSignUp, verifiedStaffEmail } from "@/db/schema";
import { account as staffAccount, session as staffSession, user as staffLogin } from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import { databaseNameFor, type DatabaseServer, type WorkspaceDirectory } from "@/db/workspaces";
import { createAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases, type MemoryServer } from "@/test/databases";
import { verifiedOwner } from "@/test/workspaces";
import { changeEmail } from "./change-email";
import { signUpOwner } from "./sign-up";
import { takeHandover } from "./handover";
import { signUpOfBrowser } from "./unfinished-sign-ups";
import { holdingPageView, verifyLink } from "./verification";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let eu: MemoryServer;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;
let chatNow: ChatNowMail;

beforeEach(async () => {
  const dbs = await testDatabases();
  ({ main, regionDbs, workspaces } = dbs);
  eu = dbs.servers.eu;
  db = await regionDbs("eu");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});
afterEach(() => vi.useRealTimers());

const input = { email: "priya@example.com", password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" };

async function signUp(overrides: Partial<typeof input> = {}) {
  const result = await signUpOwner({ regionDbs, main, chatNow }, { ...input, ...overrides });
  if (!result.ok) throw new Error("sign-up failed");
  const emails = await readCapturedEmails(emailDir);
  const mail = emails.filter((m) => m.to === result.email).at(-1)!;
  const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  // The owner's login gets the sign-up's ID.
  return { ...result, userId: result.workspaceId, mail, token };
}
/** The workspace a sign-up made, once verified: its own database and logins. */
async function opened(workspaceId: string) {
  const own = await workspaces.open(workspaceId);
  return { db: own, auth: createAuth(own, { regionDb: db, main, workspaceId, region: "eu", chatNow, nextjs: false }) };
}

describe("sign-up", () => {
  it("emails one link that works for 24 hours", async () => {
    const { mail } = await signUp();
    expect(await readCapturedEmails(emailDir)).toHaveLength(1);
    expect(mail).toMatchObject({ to: "priya@example.com", subject: "Confirm your email address" });
    expect(mail.text).toContain("The link works for 24 hours.");
  });

  it("says who the email is from, why it came and where to ask, in the wording iCloud accepts", async () => {
    const { mail } = await signUp();
    const link = mail.text.match(/https?:\/\/\S+/)![0];
    const why =
      "Thanks for signing up to ChatNow, the shared inbox for your team's customer emails. " +
      "Before we open your helpdesk, we need to know that this email address is yours.";
    const ignore = "The link works for 24 hours. If you didn't sign up, you can ignore this email: nothing will be opened in your name.";
    const help = "Questions? Write to support@chatnow.help and we'll help.";
    expect(mail.text).toBe([why, `Confirm your email address:\n${link}`, ignore, help].join("\n\n"));
    expect(mail.html).toBe(
      `<p>${why}</p><p><a href="${link.replaceAll("&", "&amp;")}">Confirm your email address</a></p><p>${ignore}</p><p>${help}</p>`,
    );
  });
});

describe("a workspace's /api/auth addresses", () => {
  const post = (path: string, body: unknown, cookie = "") =>
    new Request(`http://acme.localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://acme.localhost:3000", cookie },
      body: JSON.stringify(body),
    });
  const acme = () => verifiedOwner({ regionDbs, main, workspaces, mailer }, input);

  it("neither sign up, verify nor send a verification email", async () => {
    const { auth: staffAuth, db: own } = await acme();
    const before = (await readCapturedEmails(emailDir)).length;
    for (const [path, body] of [
      ["/send-verification-email", { email: input.email }],
      ["/sign-up/email", { email: "eve@example.com", password: "eves-password-1", name: "Eve", role: "owner" }],
    ] as const) {
      expect((await staffAuth.handler(post(path, body))).status, path).toBe(404);
    }
    expect(await own.$count(staffLogin)).toBe(1);
    expect(await readCapturedEmails(emailDir)).toHaveLength(before);
  });

  it("have none for openSession, so no request opens a session with it", async () => {
    const { userId, auth: staffAuth, db: own } = await acme();
    for (const p of ["open-session", "openSession", "open_session", ""]) {
      for (const request of [new Request(`http://acme.localhost:3000/api/auth/${p}`), post(`/${p}`, { userId })]) {
        const response = await staffAuth.handler(request);
        expect(response.status).toBe(404);
        expect(response.headers.get("set-cookie")).toBeNull();
      }
    }
    expect(await own.$count(staffSession)).toBe(0);
  });

  it("let nobody change their own role, and have no organization addresses", async () => {
    const { userId, auth: staffAuth, db: own } = await acme();
    await own.update(staffLogin).set({ role: "member" });
    const { headers } = await staffAuth.api.signInEmail({ body: { email: input.email, password: input.password }, returnHeaders: true });
    const cookie = headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    expect((await staffAuth.handler(post("/update-user", { name: "Renamed" }, cookie))).status).toBe(200);
    expect((await staffAuth.handler(post("/update-user", { role: "owner" }, cookie))).status).toBe(400);
    expect((await staffAuth.handler(post("/organization/invite-member", { email: "new@example.com", role: "member" }, cookie))).status).toBe(404);
    expect(await own.select().from(staffLogin).where(eq(staffLogin.id, userId))).toMatchObject([{ name: "Renamed", role: "member" }]);
  });
});

describe("the holding page", () => {
  it("keeps Sign out for whoever waits on the email, whatever the address says", () => {
    expect(holdingPageView({ waitingEmail: "priya@example.com", emailParam: "x@example.com" })).toEqual({
      email: "priya@example.com",
      action: "sign-out",
    });
  });
  it("asks anyone else to sign in to continue, with the email filled in", () => {
    expect(holdingPageView({ waitingEmail: null, emailParam: "priya@example.com" })).toEqual({
      email: "priya@example.com",
      action: "sign-in",
      signInHref: "/sign-in?email=priya%40example.com",
    });
  });
  it("sends a visitor with no email at all to sign in", () => {
    expect(holdingPageView({ waitingEmail: null })).toEqual({ redirect: "/sign-in" });
    expect(holdingPageView({ waitingEmail: null, emailParam: "  " })).toEqual({ redirect: "/sign-in" });
  });
});

describe("verifyLink", () => {
  it("hands the browser that signed up over to its subdomain, which signs it in there", async () => {
    const { userId, workspaceId, token, pendingCookie } = await signUp();
    expect((await signUpOfBrowser(regionDbs, pendingCookie))?.email).toBe(input.email);
    const headers = new Headers({ "user-agent": "Chrome" });
    const result = await verifyLink({ regionDbs, main, workspaces, headers }, { region: "eu", token, cookie: pendingCookie });
    expect(result).toMatchObject({ status: "hand-over", email: input.email, subdomain: "acme" });
    // No session on the root site: the subdomain opens it.
    const acme = await opened(workspaceId);
    expect(await acme.db.$count(staffSession)).toBe(0);
    expect(await signUpOfBrowser(regionDbs, pendingCookie)).toBeNull();
    const handover = result.status === "hand-over" ? result.handover : "";
    expect(await takeHandover({ ...acme, headers }, { token: handover })).toBe(true);
    expect(await acme.db.select({ userId: staffSession.userId }).from(staffSession)).toEqual([{ userId }]);
  });

  it("only verifies in another browser, and the password is still needed", async () => {
    const { userId, workspaceId, token } = await signUp();
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token })).toMatchObject({ status: "verified", email: input.email, subdomain: "acme" });
    const acme = await opened(workspaceId);
    expect(await acme.db.$count(staffSession)).toBe(0);
    await expect(acme.auth.api.signInEmail({ body: { email: input.email, password: "wrong-password" } })).rejects.toThrow();
    const ok = await acme.auth.api.signInEmail({ body: { email: input.email, password: input.password } });
    expect(ok.user.id).toBe(userId);
  });

  it("does not sign in a browser with an empty, made-up, or someone else's secret", async () => {
    const mine = await signUp();
    const other = await signUp({ email: "tom@example.com", workspaceName: "Other", workspaceAddress: "other", timezone: "Europe/London", dataRegion: "eu" });
    for (const cookie of ["", "guess", "eu.guess", mine.userId, other.pendingCookie]) {
      const name = `x${Math.random().toString(36).slice(2)}`;
      const fresh = await signUp({ email: `${name}@example.com`, workspaceName: "Xtra", workspaceAddress: name });
      const result = await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: fresh.token, cookie });
      expect(result.status).toBe("verified");
    }
  });

  it("uses up the secret: the same link a second time signs nobody in", async () => {
    const { token, pendingCookie } = await signUp();
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token, cookie: pendingCookie });
    const again = await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token, cookie: pendingCookie });
    expect(again.status).toBe("verified");
    expect(await db.select().from(signingUpBrowser)).toHaveLength(0);
  });

  it("works just before 24 hours and not after", async () => {
    const start = new Date("2026-12-19T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const early = await signUp();
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 - 60_000));
    expect((await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: early.token, cookie: early.pendingCookie })).status).toBe("hand-over");

    vi.setSystemTime(start);
    const late = await signUp({ email: "late@example.com", workspaceName: "Late", workspaceAddress: "late", timezone: "Europe/London", dataRegion: "eu" });
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 + 60_000));
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: late.token, cookie: late.pendingCookie })).toEqual({ status: "invalid" });
  });

  it("rejects a garbage link", async () => {
    const { workspaceId, token } = await signUp();
    for (const bad of ["nonsense", "", workspaceId, `${workspaceId}.guess`, `${token}x`]) {
      expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: bad })).toEqual({ status: "invalid" });
    }
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token });
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: `${workspaceId}.guess` })).toEqual({ status: "invalid" });
  });
});

describe("a finished sign-up (#215)", () => {
  it("leaves the login in the workspace's own database and nowhere else: the region database keeps only its email", async () => {
    const { userId, workspaceId, token } = await signUp();
    const [{ passwordHash: password }] = await db.select().from(unfinishedSignUp);
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token });

    for (const table of [unfinishedSignUp, signingUpBrowser]) expect(await db.select().from(table)).toEqual([]);
    expect(await db.select().from(verifiedStaffEmail)).toEqual([{ email: input.email, workspaceId }]);
    const own = await workspaces.open(workspaceId);
    expect(await own.select().from(staffLogin)).toMatchObject([{ id: userId, email: input.email, emailVerified: true, role: "owner" }]);
    expect(await own.select().from(staffAccount)).toMatchObject([{ userId, providerId: "credential", password }]);
  });

  it("twice with one email makes two logins, each with its own password", async () => {
    const acme = await verifiedOwner({ regionDbs, main, workspaces, mailer }, input);
    const beta = await verifiedOwner({ regionDbs, main, workspaces, mailer }, { ...input, workspaceAddress: "beta", password: "battery-staple-2" });
    expect(beta.userId).not.toBe(acme.userId);
    for (const [at, right, wrong] of [[acme, input.password, "battery-staple-2"], [beta, "battery-staple-2", input.password]] as const) {
      expect((await at.auth.api.signInEmail({ body: { email: input.email, password: right } })).user.id).toBe(at.userId);
      await expect(at.auth.api.signInEmail({ body: { email: input.email, password: wrong } })).rejects.toThrow();
    }
  });

  it("two at once with one email each finish into their own workspace, from their own link and browser (#216)", async () => {
    const acme = await signUp();
    const beta = await signUp({ workspaceName: "Beta", workspaceAddress: "beta", password: "battery-staple-2" });
    // Acme's link opened where Beta signed up: not that browser's sign-up.
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: acme.token, cookie: beta.pendingCookie })).toEqual({ status: "verified", email: input.email, subdomain: "acme" });
    expect((await signUpOfBrowser(regionDbs, beta.pendingCookie))?.id).toBe(beta.workspaceId);
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: beta.token, cookie: beta.pendingCookie })).toMatchObject({ status: "hand-over", subdomain: "beta" });
    for (const [made, password] of [[acme, input.password], [beta, "battery-staple-2"]] as const) {
      const own = await opened(made.workspaceId);
      expect((await own.auth.api.signInEmail({ body: { email: input.email, password } })).user.id).toBe(made.workspaceId);
    }
    expect(await db.$count(verifiedStaffEmail)).toBe(2);
  });

  it("pressed at the same moment from two browsers still makes one login", async () => {
    const { workspaceId, token } = await signUp();
    const results = await Promise.all([verifyLink({ regionDbs, main, workspaces }, { region: "eu", token }), verifyLink({ regionDbs, main, workspaces }, { region: "eu", token })]);
    expect(results.map((r) => r.status)).toEqual(["verified", "verified"]);
    expect(await (await workspaces.open(workspaceId)).$count(staffLogin)).toBe(1);
  });
});

describe("when the workspace's database can't be made (#215)", () => {
  it("leaves the sign-up as it was, and the same link finishes it later", async () => {
    const { userId, workspaceId, token, pendingCookie } = await signUp();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const down: DatabaseServer = { ...eu, createDatabase: () => Promise.reject(new Error("Neon is down")) };
    const { workspaces: broken } = await testDatabases({ main, servers: { eu: down } });
    expect(await verifyLink({ regionDbs, main, workspaces: broken }, { region: "eu", token, cookie: pendingCookie })).toEqual({ status: "not-set-up" });
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(String), workspaceId, expect.stringContaining("Neon is down"));
    error.mockRestore();

    expect(await db.select().from(unfinishedSignUp)).toMatchObject([{ id: userId, workspaceName: "Acme", timezone: "Europe/London" }]);
        expect(await db.select().from(verifiedStaffEmail)).toEqual([]);
    expect(await list.at(main, "acme")).toEqual({ held: { id: workspaceId, region: "eu" } });
    expect((await signUpOfBrowser(regionDbs, pendingCookie))?.id).toBe(userId);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token, cookie: pendingCookie })).toMatchObject({ status: "hand-over", subdomain: "acme" });
  });

  /** Fails at the last step, in the region database: the login is written and the main database names the workspace. */
  async function failAtTheEnd<T>(run: () => Promise<T>): Promise<T> {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.execute(sql`alter table "verified_staff_email" rename to "away"`);
    try {
      return await run();
    } finally {
      await db.execute(sql`alter table "away" rename to "verified_staff_email"`);
      error.mockRestore();
    }
  }

  it.each(["migrate", "open"] as const)("does the same when it fails at %s (#216)", async (step) => {
    const { token } = await signUp();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { workspaces: broken } = await testDatabases({ main, servers: { eu: { ...eu, [step]: () => Promise.reject(new Error("lost")) } } });
    expect(await verifyLink({ regionDbs, main, workspaces: broken }, { region: "eu", token })).toEqual({ status: "not-set-up" });
    error.mockRestore();
    expect(await db.$count(unfinishedSignUp)).toBe(1);
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token })).toMatchObject({ status: "verified", subdomain: "acme" });
  });

  it("can fail after the login is written, and be finished with one login (#216)", async () => {
    const { workspaceId, token } = await signUp();
    expect(await failAtTheEnd(() => verifyLink({ regionDbs, main, workspaces }, { region: "eu", token }))).toEqual({ status: "not-set-up" });
    expect(await db.$count(unfinishedSignUp)).toBe(1);
    expect(await list.workspaces(main)).toMatchObject([{ id: workspaceId, databaseName: databaseNameFor(workspaceId) }]);
    expect(await (await eu.open(databaseNameFor(workspaceId))).$count(staffLogin)).toBe(1);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token })).toMatchObject({ status: "verified", subdomain: "acme" });
    const own = await opened(workspaceId);
    expect([await own.db.$count(staffLogin), await own.db.$count(staffAccount)]).toEqual([1, 1]);
    expect((await own.auth.api.signInEmail({ body: { email: input.email, password: input.password } })).user.id).toBe(workspaceId);
  });

  it("then a change of address: the login gets the address verified in the end (#216)", async () => {
    const { workspaceId, token } = await signUp();
    await failAtTheEnd(() => verifyLink({ regionDbs, main, workspaces }, { region: "eu", token }));
    expect(await changeEmail({ db, region: "eu", chatNow }, workspaceId, { email: "new@example.com" })).toMatchObject({ ok: true });
    const mail = (await readCapturedEmails(emailDir)).find((m) => m.to === "new@example.com")!;
    const newToken = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: newToken })).toMatchObject({ status: "verified", email: "new@example.com" });
    const own = await workspaces.open(workspaceId);
    expect(await own.select({ email: staffLogin.email }).from(staffLogin)).toEqual([{ email: "new@example.com" }]);
    // The link to the old address stays dead.
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token })).toEqual({ status: "invalid" });
  });
});
