// The hand-over after email verification (#78), against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, session, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer } from "@/lib/mailer";
import { startHandover, takeHandover } from "./handover";

let db: Db;
let auth: Auth;

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  auth = createAuth(db, { mailer: fileMailer(await mkdtemp(path.join(tmpdir(), "mail-"))), nextjs: false });
  await db.insert(organization).values([
    { id: "w1", name: "Acme", slug: "acme" },
    { id: "w2", name: "Beta", slug: "beta" },
  ]);
  await db.insert(user).values({ id: "u1", name: "priya", email: "priya@example.com", emailVerified: true });
  await db.insert(member).values({ id: "m1", organizationId: "w1", userId: "u1", role: "owner" });
});
afterEach(() => vi.useRealTimers());

const chrome = new Headers({ "user-agent": "Chrome" });
const sessions = async () => db.select().from(session).where(eq(session.userId, "u1"));

describe("takeHandover", () => {
  it("signs the same browser in at its own subdomain, once", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ auth, db, headers: chrome }, { token, subdomain: "acme" })).toBe(true);
    expect(await sessions()).toHaveLength(1);
    expect(await takeHandover({ auth, db, headers: chrome }, { token, subdomain: "acme" })).toBe(false);
    expect(await sessions()).toHaveLength(1);
  });

  it("is refused in another browser, and is then used up", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ auth, db, headers: new Headers({ "user-agent": "Firefox" }) }, { token, subdomain: "acme" })).toBe(false);
    expect(await takeHandover({ auth, db, headers: chrome }, { token, subdomain: "acme" })).toBe(false);
    expect(await sessions()).toHaveLength(0);
  });

  it("is refused at another workspace's subdomain", async () => {
    const token = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    expect(await takeHandover({ auth, db, headers: chrome }, { token, subdomain: "beta" })).toBe(false);
    expect(await sessions()).toHaveLength(0);
  });

  it("works for 60 seconds, and not after", async () => {
    const start = new Date("2026-12-22T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    const early = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    const late = await startHandover(db, { userId: "u1", userAgent: "Chrome" });
    vi.setSystemTime(new Date(start.getTime() + 59_000));
    expect(await takeHandover({ auth, db, headers: chrome }, { token: early, subdomain: "acme" })).toBe(true);
    vi.setSystemTime(new Date(start.getTime() + 61_000));
    expect(await takeHandover({ auth, db, headers: chrome }, { token: late, subdomain: "acme" })).toBe(false);
  });

  it("refuses a made-up token", async () => {
    expect(await takeHandover({ auth, db, headers: chrome }, { token: "made-up", subdomain: "acme" })).toBe(false);
  });
});
