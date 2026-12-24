// The daily cleanup's route (#47): only Vercel Cron, with the secret, may run it. The handler is called directly with
// a Request, on a real Postgres (PGlite, in memory) and a fake clock.
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { user } from "@/db/schema";
import { signUpOwner } from "@/features/auth/sign-up";
import { createAuth } from "@/lib/auth";
import { fileMailer } from "@/lib/mailer";
import { GET } from "./route";

let db: Db;
const start = new Date("2026-12-20T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const SECRET = "test-cron-secret-0123456789";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  // The app's shared database (getDb) is this one.
  (globalThis as unknown as { helpdeskDb?: Promise<Db> }).helpdeskDb = Promise.resolve(db);
  vi.stubEnv("CRON_SECRET", SECRET);

  // An unfinished sign-up, 8 days old by the time the job is called.
  const mailer = fileMailer(await mkdtemp(path.join(tmpdir(), "mail-")));
  const auth = createAuth(db, { mailer, nextjs: false });
  const signedUp = await signUpOwner(
    { auth, db, mailer },
    { email: "priya@example.com", password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!signedUp.ok) throw new Error("sign-up failed");
  vi.setSystemTime(new Date(start.getTime() + 8 * DAY));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  delete (globalThis as unknown as { helpdeskDb?: Promise<Db> }).helpdeskDb;
});

const call = (authorization?: string) =>
  GET(new Request("http://localhost/api/cron/daily-cleanup", { headers: authorization ? { authorization } : {} }));

describe("the daily cleanup route", () => {
  it.each([
    ["no Authorization header", undefined],
    ["a wrong secret", "Bearer not-the-secret"],
    ["the secret without Bearer", SECRET],
  ])("refuses a request with %s, and deletes nothing", async (_, authorization) => {
    const response = await call(authorization);
    expect(response.status).toBe(401);
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it("refuses every request when CRON_SECRET isn't set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(401);
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it("runs the cleanup with the secret, and says what it did", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedSignUps: 1, idleSignOuts: 0 });
    expect(await db.select().from(user)).toEqual([]);
  });
});

describe("the Vercel Cron schedule", () => {
  it("calls the route once a day", async () => {
    const config = JSON.parse(await readFile(path.join(process.cwd(), "vercel.json"), "utf8"));
    expect(config.crons).toEqual([{ path: "/api/cron/daily-cleanup", schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/) }]);
  });
});
