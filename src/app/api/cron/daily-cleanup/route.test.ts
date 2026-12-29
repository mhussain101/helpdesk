// The daily cleanup's route (#47, #93): only Vercel Cron, with the secret, may run it. The handler is called directly
// with a Request, on a real Postgres (PGlite, in memory, for each region and each workspace) and a fake clock.
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { unfinishedSignUp } from "@/db/schema";
import { ownDomain, ticket } from "@/db/workspace-schema";
import type { DatabaseServer, WorkspaceDb } from "@/db/workspaces";
import { signUpOwner } from "@/features/auth/sign-up";
import { addOwnDomain } from "@/features/settings/own-domain";
import { createTicket, deleteTicket } from "@/features/tickets/tickets";
import { createDnsLookup } from "@/lib/dns-lookup";
import { createDomainService } from "@/lib/domain-service";
import { fileMailer } from "@/lib/mailer";
import { testDatabases, type MemoryServer } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { GET } from "./route";

// The package that keeps server code out of the browser refuses to load outside Next.js.
vi.mock("server-only", () => ({}));

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let eu: MemoryServer;
let bolt: WorkspaceDb;
const start = new Date("2026-12-20T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const SECRET = "test-cron-secret-0123456789";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  const dbs = await testDatabases();
  await dbs.asTheApps();
  ({ main, regionDbs } = dbs);
  eu = dbs.servers.eu;
  db = await regionDbs("eu");
  vi.stubEnv("CRON_SECRET", SECRET);

  // A ticket, deleted 31 days before the job is called.
  bolt = await makeWorkspace(dbs, { id: "w-bolt", name: "Bolt", slug: "bolt" });
  const made = await createTicket(
    bolt,
    { staffId: "u-bo", staff: [] },
    { email: "sam@example.com", name: "Sam Lee", subject: "Old", message: "Hello", priority: "normal", assignee: "" },
  );
  if (!made.ok) throw new Error("ticket refused");
  await deleteTicket(bolt, { staffId: "u-bo", role: "owner" }, made.id);
  // Its own domain, 8 days unproven by then.
  vi.setSystemTime(new Date(start.getTime() + 23 * DAY));
  const added = await addOwnDomain(
    { main, regionDbs, service: createDomainService()!, dns: createDnsLookup() },
    { staff: { role: "owner" }, workspace: { id: "w-bolt", region: "eu" }, db: bolt },
    "bolt.example",
  );
  if (!added?.ok) throw new Error("domain refused");

  // An unfinished sign-up, 8 days old by then.
  const mailer = fileMailer(await mkdtemp(path.join(tmpdir(), "mail-")));
  const signedUp = await signUpOwner(
    { regionDbs, main, mailer },
    { email: "priya@example.com", password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!signedUp.ok) throw new Error("sign-up failed");
  vi.setSystemTime(new Date(start.getTime() + 31 * DAY));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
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
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(1);
    expect(await bolt.select().from(ticket)).toHaveLength(1);
  });

  it("refuses every request when CRON_SECRET isn't set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(401);
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(1);
  });

  it("runs the cleanup with the secret, and says what it did", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedSignUps: 1, failedRegions: 0, releasedSubdomains: 0, idleSignOuts: 0, erasedTickets: 1, deletedHeldMessages: 0, failedWorkspaces: 0, removedDomains: 1, failedDomainChecks: 0, lateEmails: 0 });
    expect(await db.select().from(unfinishedSignUp)).toEqual([]);
    expect(await bolt.select().from(ticket)).toEqual([]);
    expect(await bolt.select().from(ownDomain)).toEqual([]);
  });

  it("answers 500 when a workspace's database failed, with the rest of the work done", async () => {
    const down: DatabaseServer = { ...eu, open: () => Promise.reject(new Error("Neon is down")) };
    await (await testDatabases({ main, regionDbs, servers: { eu: down } })).asTheApps();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await call(`Bearer ${SECRET}`);
    error.mockRestore();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ deletedSignUps: 1, failedRegions: 0, releasedSubdomains: 0, idleSignOuts: 0, erasedTickets: 0, deletedHeldMessages: 0, failedWorkspaces: 1, removedDomains: 0, failedDomainChecks: 1, lateEmails: 0 });
    expect(await db.select().from(unfinishedSignUp)).toEqual([]);
  });

  it("answers 500 when a region's database failed, with the rest of the work done", async () => {
    const ukIsDown: RegionDbs = (region) => (region === "uk" ? Promise.reject(new Error("Neon is down")) : regionDbs(region));
    await (await testDatabases({ main, regionDbs: ukIsDown, servers: { eu } })).asTheApps();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await call(`Bearer ${SECRET}`);
    error.mockRestore();
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ deletedSignUps: 1, failedRegions: 1, erasedTickets: 1, failedWorkspaces: 0 });
  });
});

describe("the Vercel Cron schedule", () => {
  it("calls the route once a day", async () => {
    const config = JSON.parse(await readFile(path.join(process.cwd(), "vercel.json"), "utf8"));
    expect(config.crons).toEqual([{ path: "/api/cron/daily-cleanup", schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/) }]);
  });
});
