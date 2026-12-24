// Email verification against a real Postgres (PGlite, in memory) and the file-capturing mailer.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { invitation, pendingVerification, session, user } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { signUpOwner } from "./sign-up";
import { takeHandover } from "./handover";
import { holdingPageFor, holdingPageView, pendingEmail, verifyLink } from "./verification";

let db: Db;
let auth: Auth;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
});
afterEach(() => vi.useRealTimers());

const input = { email: "priya@example.com", password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" };

async function signUp(overrides: Partial<typeof input> = {}) {
  const result = await signUpOwner({ auth, db, mailer }, { ...input, ...overrides });
  if (!result.ok) throw new Error("sign-up failed");
  const emails = await readCapturedEmails(emailDir);
  const mail = emails.filter((m) => m.to === result.email).at(-1)!;
  const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  return { ...result, mail, token };
}
const sessionsFor = async (userId: string) => db.select().from(session).where(eq(session.userId, userId));

describe("sign-up", () => {
  it("opens no session and emails one link that works for 24 hours", async () => {
    const { userId, mail } = await signUp();
    expect(await sessionsFor(userId)).toHaveLength(0);
    expect(await readCapturedEmails(emailDir)).toHaveLength(1);
    expect(mail.to).toBe("priya@example.com");
    expect(mail.text).toContain("The link works for 24 hours.");
    const [row] = await db.select().from(user).where(eq(user.id, userId));
    expect(row.emailVerified).toBe(false);
  });

  it("opens a restricted session on sign-in before verifying, and a full one after", async () => {
    const { userId, token } = await signUp();
    await expect(auth.api.signInEmail({ body: { email: input.email, password: "wrong-password" } })).rejects.toThrow();
    expect(await sessionsFor(userId)).toHaveLength(0);

    const early = await auth.api.signInEmail({ body: { email: input.email, password: input.password } });
    expect(await sessionsFor(userId)).toHaveLength(1);
    // A protected page sends this person to the holding page, not to sign-in.
    expect(holdingPageFor(early.user)).toBe(`/check-email?email=${encodeURIComponent(input.email)}`);

    await verifyLink({ auth, db, workspaces }, { token });
    const later = await auth.api.signInEmail({ body: { email: input.email, password: input.password } });
    expect(holdingPageFor(later.user)).toBeNull();
  });

  it("has no public send-verification-email: it sends nothing", async () => {
    await signUp();
    const before = (await readCapturedEmails(emailDir)).length;
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/send-verification-email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ email: input.email }),
      }),
    );
    expect(response.status).toBe(404);
    expect(await readCapturedEmails(emailDir)).toHaveLength(before);
  });

  it("gives openSession no web address and opens no session through the handler", async () => {
    const { userId, token } = await signUp();
    await verifyLink({ auth, db, workspaces }, { token });
    for (const p of ["open-session", "openSession", "open_session", ""]) {
      for (const method of ["GET", "POST"]) {
        const response = await auth.handler(
          new Request(`http://localhost:3000/api/auth/${p}`, {
            method,
            headers: { "content-type": "application/json", origin: "http://localhost:3000" },
            ...(method === "POST" ? { body: JSON.stringify({ userId }) } : {}),
          }),
        );
        expect(response.status).toBe(404);
        expect(response.headers.get("set-cookie")).toBeNull();
      }
    }
    expect(await sessionsFor(userId)).toHaveLength(0);
  });
});

describe("an unverified session", () => {
  /** Sign in, and return a function that calls /api/auth with that session's cookie. */
  async function signedInCaller() {
    const { headers } = await auth.api.signInEmail({
      body: { email: input.email, password: input.password },
      returnHeaders: true,
    });
    const cookie = headers.get("set-cookie")!.split(";")[0];
    return (p: string, body?: unknown) =>
      auth.handler(
        new Request(`http://localhost:3000/api/auth${p}`, {
          method: body === undefined ? "GET" : "POST",
          headers: { cookie, origin: "http://localhost:3000", "content-type": "application/json" },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
      );
  }
  const changes = [
    ["/update-user", { name: "Renamed" }],
    ["/change-password", { currentPassword: input.password, newPassword: "another-horse-2" }],
    ["/organization/set-active", { organizationSlug: "acme" }],
    ["/organization/invite-member", { email: "new@example.com", role: "member" }],
  ] as const;

  it("is refused by Better Auth's own addresses and changes nothing", async () => {
    const { userId } = await signUp();
    const call = await signedInCaller();
    for (const [p, body] of changes) expect((await call(p, body)).status, p).toBe(403);

    const [row] = await db.select().from(user).where(eq(user.id, userId));
    expect(row.name).not.toBe("Renamed");
    expect(await db.select().from(invitation)).toHaveLength(0);
    await expect(
      auth.api.signInEmail({ body: { email: input.email, password: "another-horse-2" } }),
    ).rejects.toThrow();
  });

  it("can still read its session and sign out", async () => {
    const { userId } = await signUp();
    const call = await signedInCaller();
    expect((await call("/get-session")).status).toBe(200);
    expect((await call("/sign-out", {})).status).toBe(200);
    expect(await sessionsFor(userId)).toHaveLength(0);
  });

  it("reaches them again once the email is verified", async () => {
    const { token } = await signUp();
    await verifyLink({ auth, db, workspaces }, { token });
    const call = await signedInCaller();
    for (const [p, body] of changes) expect((await call(p, body)).status, p).toBe(200);
  });
});

describe("the holding page", () => {
  const unverified = { email: "priya@example.com", emailVerified: false };
  it("keeps Sign out for an unverified session, whatever the address says", () => {
    expect(holdingPageView({ user: unverified, pendingEmail: null, emailParam: "x@example.com" })).toEqual({
      email: "priya@example.com",
      action: "sign-out",
    });
  });
  it("sends a verified session to the inbox", () => {
    expect(holdingPageView({ user: { ...unverified, emailVerified: true }, pendingEmail: null })).toEqual({
      redirect: "/inbox",
    });
  });
  it("keeps Sign out in the browser that signed up, so it can forget that browser", () => {
    expect(holdingPageView({ user: null, pendingEmail: "priya@example.com" })).toEqual({
      email: "priya@example.com",
      action: "sign-out",
    });
  });
  it("asks anyone else to sign in to continue, with the email filled in", () => {
    expect(holdingPageView({ user: null, pendingEmail: null, emailParam: "priya@example.com" })).toEqual({
      email: "priya@example.com",
      action: "sign-in",
      signInHref: "/sign-in?email=priya%40example.com",
    });
  });
  it("sends a visitor with no email at all to sign in", () => {
    expect(holdingPageView({ user: null, pendingEmail: null })).toEqual({ redirect: "/sign-in" });
    expect(holdingPageView({ user: null, pendingEmail: null, emailParam: "  " })).toEqual({ redirect: "/sign-in" });
  });
});

describe("verifyLink", () => {
  it("hands the browser that signed up over to its subdomain, which signs it in there", async () => {
    const { userId, token, pendingSecret } = await signUp();
    expect(await pendingEmail(db, pendingSecret)).toBe(input.email);
    const headers = new Headers({ "user-agent": "Chrome" });
    const result = await verifyLink({ auth, db, workspaces, headers }, { token, secret: pendingSecret });
    expect(result).toMatchObject({ status: "hand-over", email: input.email, subdomain: "acme" });
    // No session on the root site: the subdomain opens it.
    expect(await sessionsFor(userId)).toHaveLength(0);
    expect(await pendingEmail(db, pendingSecret)).toBeNull();
    const handover = result.status === "hand-over" ? result.handover : "";
    expect(await takeHandover({ auth, db, headers }, { token: handover, subdomain: "acme" })).toBe(true);
    expect(await sessionsFor(userId)).toHaveLength(1);
  });

  it("only verifies in another browser, and the password is still needed", async () => {
    const { userId, token } = await signUp();
    expect(await verifyLink({ auth, db, workspaces }, { token })).toMatchObject({ status: "verified", email: input.email, subdomain: "acme" });
    expect(await sessionsFor(userId)).toHaveLength(0);
    await expect(auth.api.signInEmail({ body: { email: input.email, password: "wrong-password" } })).rejects.toThrow();
    const ok = await auth.api.signInEmail({ body: { email: input.email, password: input.password } });
    expect(ok.user.id).toBe(userId);
  });

  it("does not sign in a browser with an empty, made-up, or someone else's secret", async () => {
    const mine = await signUp();
    const other = await signUp({ email: "tom@example.com", workspaceName: "Other", workspaceAddress: "other", timezone: "Europe/London", dataRegion: "eu" });
    for (const secret of ["", "guess", mine.userId, other.pendingSecret]) {
      const name = `x${Math.random().toString(36).slice(2)}`;
      const fresh = await signUp({ email: `${name}@example.com`, workspaceName: "Xtra", workspaceAddress: name });
      const result = await verifyLink({ auth, db, workspaces }, { token: fresh.token, secret });
      expect(result.status).toBe("verified");
      expect(await sessionsFor(fresh.userId)).toHaveLength(0);
    }
  });

  it("uses up the secret: the same link a second time signs nobody in", async () => {
    const { userId, token, pendingSecret } = await signUp();
    await verifyLink({ auth, db, workspaces }, { token, secret: pendingSecret });
    const again = await verifyLink({ auth, db, workspaces }, { token, secret: pendingSecret });
    expect(again.status).toBe("verified");
    expect(await db.select().from(pendingVerification).where(eq(pendingVerification.userId, userId))).toHaveLength(0);
  });

  it("works just before 24 hours and not after", async () => {
    const start = new Date("2026-12-19T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const early = await signUp();
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 - 60_000));
    expect((await verifyLink({ auth, db, workspaces }, { token: early.token, secret: early.pendingSecret })).status).toBe("hand-over");

    vi.setSystemTime(start);
    const late = await signUp({ email: "late@example.com", workspaceName: "Late", workspaceAddress: "late", timezone: "Europe/London", dataRegion: "eu" });
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 + 60_000));
    expect(await verifyLink({ auth, db, workspaces }, { token: late.token, secret: late.pendingSecret })).toEqual({ status: "invalid" });
    expect(await sessionsFor(late.userId)).toHaveLength(0);
  });

  it("rejects a garbage link", async () => {
    expect(await verifyLink({ auth, db, workspaces }, { token: "nonsense" })).toEqual({ status: "invalid" });
  });
});

describe("migration 0002", () => {
  it("marks accounts that existed before as verified", async () => {
    const { readFile } = await import("node:fs/promises");
    await signUp();
    const sql = await readFile(path.join(process.cwd(), "drizzle", "0002_verify_existing_users.sql"), "utf8");
    await db.execute(sql.replace(/^--.*$/gm, ""));
    const [row] = await db.select().from(user);
    expect(row.emailVerified).toBe(true);
  });
});
