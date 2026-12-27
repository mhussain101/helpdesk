// The hand-over after email verification (#78), against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb } from "@/db/client";
import { session } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer } from "@/lib/mailer";
import { makeWorkspace } from "@/test/workspaces";
import { startHandover, takeHandover } from "./handover";

/** Acme's own database and logins, and Beta's, where a login even has the same id. */
let db: WorkspaceDb;
let auth: Auth;
let beta: { auth: Auth; db: WorkspaceDb };

beforeEach(async () => {
  const regionDb = await createPgliteDb("memory://");
  const main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  const mailer = fileMailer(await mkdtemp(path.join(tmpdir(), "mail-")));
  const open = async (id: string, slug: string) => {
    const db = await makeWorkspace({ main, workspaces }, { id, name: slug, slug }, [{ id: "u1", name: "priya", email: "priya@example.com" }]);
    return { db, auth: createAuth(db, { regionDb, main, workspaceId: id, region: "eu", mailer, nextjs: false }) };
  };
  ({ db, auth } = await open("w1", "acme"));
  beta = await open("w2", "beta");
});
afterEach(() => vi.useRealTimers());

const chrome = new Headers({ "user-agent": "Chrome" });
const sessions = async () => db.select().from(session).where(eq(session.userId, "u1"));

describe("takeHandover", () => {
  it("signs the same browser in at its own subdomain, once", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ auth, db, headers: chrome }, { token })).toBe(true);
    expect(await sessions()).toHaveLength(1);
    expect(await takeHandover({ auth, db, headers: chrome }, { token })).toBe(false);
    expect(await sessions()).toHaveLength(1);
  });

  it("is refused in another browser, and is then used up", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ auth, db, headers: new Headers({ "user-agent": "Firefox" }) }, { token })).toBe(false);
    expect(await takeHandover({ auth, db, headers: chrome }, { token })).toBe(false);
    expect(await sessions()).toHaveLength(0);
  });

  it("is refused at another workspace's subdomain", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ ...beta, headers: chrome }, { token })).toBe(false);
    expect(await sessions()).toHaveLength(0);
  });

  it("works for 60 seconds, and not after", async () => {
    const start = new Date("2026-12-22T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const early = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    const late = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    vi.setSystemTime(new Date(start.getTime() + 59_000));
    expect(await takeHandover({ auth, db, headers: chrome }, { token: early })).toBe(true);
    vi.setSystemTime(new Date(start.getTime() + 61_000));
    expect(await takeHandover({ auth, db, headers: chrome }, { token: late })).toBe(false);
  });

  it("refuses a made-up token", async () => {
    expect(await takeHandover({ auth, db, headers: chrome }, { token: "made-up" })).toBe(false);
  });
});
