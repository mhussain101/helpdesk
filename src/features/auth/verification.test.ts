// Email verification against a real Postgres (PGlite, in memory) and the file-capturing mailer.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { pendingVerification, session, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer } from "@/lib/mailer";
import { signUpOwner } from "./sign-up";
import { holdingPageFor, pendingEmail, verifyLink } from "./verification";

let db: Db;
let auth: Auth;
let emailDir: string;

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  auth = createAuth(db, { mailer: fileMailer(emailDir), nextjs: false });
});
afterEach(() => vi.useRealTimers());

const input = { email: "priya@example.com", password: "correct-horse-1", workspaceName: "Acme" };

async function signUp(overrides: Partial<typeof input> = {}) {
  const result = await signUpOwner({ auth, db }, { ...input, ...overrides });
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

    await verifyLink({ auth, db }, { token });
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
    await verifyLink({ auth, db }, { token });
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

describe("verifyLink", () => {
  it("signs in the browser that signed up", async () => {
    const { userId, token, pendingSecret } = await signUp();
    expect(await pendingEmail(db, pendingSecret)).toBe(input.email);
    const result = await verifyLink({ auth, db }, { token, secret: pendingSecret });
    expect(result).toEqual({ status: "signed-in", email: input.email });
    expect(await sessionsFor(userId)).toHaveLength(1);
    expect(await pendingEmail(db, pendingSecret)).toBeNull();
  });

  it("only verifies in another browser, and the password is still needed", async () => {
    const { userId, token } = await signUp();
    expect(await verifyLink({ auth, db }, { token })).toEqual({ status: "verified", email: input.email });
    expect(await sessionsFor(userId)).toHaveLength(0);
    await expect(auth.api.signInEmail({ body: { email: input.email, password: "wrong-password" } })).rejects.toThrow();
    const ok = await auth.api.signInEmail({ body: { email: input.email, password: input.password } });
    expect(ok.user.id).toBe(userId);
  });

  it("does not sign in a browser with an empty, made-up, or someone else's secret", async () => {
    const mine = await signUp();
    const other = await signUp({ email: "tom@example.com", workspaceName: "Other" });
    for (const secret of ["", "guess", mine.userId, other.pendingSecret]) {
      const fresh = await signUp({ email: `x${Math.random().toString(36).slice(2)}@example.com`, workspaceName: "Xtra" });
      const result = await verifyLink({ auth, db }, { token: fresh.token, secret });
      expect(result.status).toBe("verified");
      expect(await sessionsFor(fresh.userId)).toHaveLength(0);
    }
  });

  it("uses up the secret: the same link a second time signs nobody in", async () => {
    const { userId, token, pendingSecret } = await signUp();
    await verifyLink({ auth, db }, { token, secret: pendingSecret });
    const again = await verifyLink({ auth, db }, { token, secret: pendingSecret });
    expect(again.status).toBe("verified");
    expect(await sessionsFor(userId)).toHaveLength(1);
    expect(await db.select().from(pendingVerification).where(eq(pendingVerification.userId, userId))).toHaveLength(0);
  });

  it("works just before 24 hours and not after", async () => {
    const start = new Date("2026-12-19T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const early = await signUp();
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 - 60_000));
    expect((await verifyLink({ auth, db }, { token: early.token, secret: early.pendingSecret })).status).toBe("signed-in");

    vi.setSystemTime(start);
    const late = await signUp({ email: "late@example.com", workspaceName: "Late" });
    vi.setSystemTime(new Date(start.getTime() + 24 * 3600_000 + 60_000));
    expect(await verifyLink({ auth, db }, { token: late.token, secret: late.pendingSecret })).toEqual({ status: "invalid" });
    expect(await sessionsFor(late.userId)).toHaveLength(0);
  });

  it("rejects a garbage link", async () => {
    expect(await verifyLink({ auth, db }, { token: "nonsense" })).toEqual({ status: "invalid" });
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
