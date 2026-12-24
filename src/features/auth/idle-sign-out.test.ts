// 12-hour idle sign-out (#13, D65): staff stay signed in, but 12 hours without activity signs them out.
// Real Postgres (PGlite, in memory) and a fake clock, through the real auth API.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let mailer: Mailer;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  mailer = fileMailer(await mkdtemp(path.join(tmpdir(), "mail-")));
  auth = createAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const password = "correct-horse-1";

/** A verified owner, signed in: the Cookie header their browser now sends. */
async function signedIn(): Promise<Headers> {
  const result = await signUpOwner({ auth, db, mailer }, { email, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
  const { headers } = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
  const token = headers.getSetCookie().find((c) => c.includes("session_token="));
  if (!token) throw new Error("no session cookie");
  return new Headers({ cookie: token.split(";")[0] });
}

/** A page view: what requireUser asks on every page. */
const pageView = (browser: Headers) => auth.api.getSession({ headers: browser });

describe("an idle session", () => {
  it("stays signed in up to 12 hours without activity", async () => {
    const browser = await signedIn();
    at(12 * HOUR - MINUTE);
    expect((await pageView(browser))?.user.email).toBe(email);
  });

  it("is signed out after 12 hours without activity", async () => {
    const browser = await signedIn();
    at(12 * HOUR + SECOND);
    expect(await pageView(browser)).toBeNull();
  });
});

describe("activity", () => {
  it("restarts the 12 hours: a page view at 11 hours keeps the session until 23 hours", async () => {
    const browser = await signedIn();
    at(11 * HOUR);
    await pageView(browser);
    at(23 * HOUR - MINUTE);
    expect((await pageView(browser))?.user.email).toBe(email);
  });

  it("restarts it again on each page view, so a working day never signs out", async () => {
    const browser = await signedIn();
    for (let hour = 1; hour <= 30; hour++) {
      at(hour * HOUR);
      expect((await pageView(browser))?.user.email).toBe(email);
    }
  });

  it("then 12 hours idle after the last page view still signs out", async () => {
    const browser = await signedIn();
    at(11 * HOUR);
    await pageView(browser);
    at(23 * HOUR + SECOND);
    expect(await pageView(browser)).toBeNull();
  });
});
