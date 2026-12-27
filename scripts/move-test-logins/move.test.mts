// The one-off move of today's test logins (#220), on real Postgres databases (PGlite, in memory) filled as production's are
// before the batch with #213 to #220: the shared accounts database, and two workspaces' own from before their settings and logins.
import { PGlite } from "@electric-sql/pglite";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb, type RegionDbs } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/main-schema";
import * as schema from "@/db/schema";
import { account, session, settings, user } from "@/db/workspace-schema";
import { createWorkspaceDirectory, databaseNameFor, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { addressAvailability } from "@/features/auth/address-availability";
import { signIn } from "@/features/auth/sign-in";
import { recentSignIns } from "@/features/auth/sign-in-audit";
import { sendSubdomainReminder } from "@/features/auth/subdomain-reminder";
import { getTicket, staffNames, workspaceStaff } from "@/features/tickets/tickets";
import { findWorkspace, settingsOf } from "@/features/workspaces/workspaces";
import { createAuth } from "@/lib/auth";
import type { Mail, Mailer } from "@/lib/mailer";
import { moveTestLogins } from "./move.mts";

const password = "correct-horse-1";
const ticketId = "11111111-1111-4111-8111-111111111111";
const DAY = 24 * 60 * 60 * 1000;
const lastWeek = new Date(Date.now() - 7 * DAY);

/** A migrations folder as it was before the migration with this number. */
function before(number: number, folder: string): string {
  const copy = path.join(mkdtempSync(path.join(tmpdir(), "migrations-")), folder);
  cpSync(path.join(process.cwd(), folder), copy, { recursive: true });
  const journalPath = path.join(copy, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx < number);
  writeFileSync(journalPath, JSON.stringify(journal));
  return copy;
}

let productionAccounts: string;
let productionWorkspace: string;
let passwordHash: string;
beforeAll(async () => {
  productionAccounts = before(23, "drizzle"); // with the ticket-email switch (#154), which the move carries over
  productionWorkspace = before(15, "drizzle-workspace");
  passwordHash = await hashPassword(password);
});

let old: RegionDb;
let regions: Map<string, RegionDb>;
let regionDbs: RegionDbs;
let main: MainDb;
let servers: { eu: ReturnType<typeof memoryServer>; uk: ReturnType<typeof memoryServer> };
let workspaces: WorkspaceDirectory;

/**
 * Priya's Acme (UK, with a ticket and an old subdomain) and Tom's Beta (EU) have databases; Mia's Gamma (EU) is verified but
 * has none; Zoe has not verified Zed.
 */
beforeEach(async () => {
  const client = new PGlite("memory://");
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: productionAccounts });
  old = db as unknown as RegionDb;
  await old.execute(sql`insert into organization (id, name, slug, timezone, data_region, team_size, sender_name, powered_by_on_emails, created_at) values
    ('w-acme', 'Acme', 'acme', 'Europe/London', 'uk', '2-5', 'Acme Help', false, '2026-12-20 09:05:00.123456+00'),
    ('w-beta', 'Beta', 'beta', null, 'eu', null, null, true, '2026-12-21 09:00:00+00'),
    ('w-gamma', 'Gamma', 'gamma', 'Europe/Berlin', 'eu', null, null, true, '2026-12-22 09:00:00+00'),
    ('w-zed', 'Zed', 'zed', 'Europe/Berlin', 'eu', null, null, true, '2026-12-23 09:00:00+00')`);
  await old.execute(sql`insert into "user" (id, name, email, email_verified, first_name, surname, phone, phone_answered, onboarded_at, ticket_emails, failed_sign_ins, locked_until, created_at) values
    ('u-priya', 'Priya O''Neil', 'priya@example.com', true, 'Priya', 'O''Neil', '+442079460000', true, '2026-12-20 10:00:00.654321+00', true, 0, null, '2026-12-20 09:05:00.123456+00'),
    ('u-tom', 'tom', 'tom@example.com', true, null, null, null, false, null, false, 5, now() + interval '10 minutes', now()),
    ('u-mia', 'mia', 'mia@example.com', true, null, null, null, false, null, false, 2, null, now()),
    ('u-zoe', 'zoe', 'zoe@example.com', false, null, null, null, false, null, false, 0, null, now())`);
  await old.execute(sql`insert into member (id, organization_id, user_id, role) values
    ('m1', 'w-acme', 'u-priya', 'owner'), ('m2', 'w-beta', 'u-tom', 'owner'), ('m3', 'w-gamma', 'u-mia', 'owner'), ('m4', 'w-zed', 'u-zoe', 'owner')`);
  for (const id of ["u-priya", "u-tom", "u-mia", "u-zoe"])
    await old.execute(sql`insert into account (id, account_id, provider_id, user_id, password) values (${`a-${id}`}, ${id}, 'credential', ${id}, ${passwordHash})`);
  await old.execute(sql`insert into session (id, expires_at, token, user_id) values ('s1', now() + interval '1 day', 'token', 'u-priya')`);
  await old.execute(sql`insert into sign_in_event (user_id, event, at, ip_address, user_agent, session_id) values
    ('u-tom', 'signed-in', '2026-12-21 09:00:00+00', null, null, null),
    ('u-priya', 'signed-in', '2026-12-20 09:05:00.123456+00', '192.0.2.1', 'Safari "17"', 's0'),
    ('u-priya', 'signed-out', '2026-12-20 11:00:00.5+00', '192.0.2.1', 'Safari "17"', 's0'),
    ('u-zoe', 'wrong-password', now(), null, null, null)`);
  await old.execute(sql`insert into subdomain_change (workspace_id, old_subdomain, changed_at) values ('w-acme', 'old-acme', ${lastWeek.toISOString()})`);

  servers = { eu: memoryServer(), uk: memoryServer() };
  for (const [region, id] of [["uk", "w-acme"], ["eu", "w-beta"]] as const) {
    const name = databaseNameFor(id);
    await old.execute(sql`insert into workspace_database (workspace_id, region, database_name) values (${id}, ${region}, ${name})`);
    await servers[region].createDatabase(name);
    await servers[region].migrate(name, productionWorkspace);
    await (await servers[region].open(name)).execute(sql`insert into workspace_identity (workspace_id) values (${id})`);
  }
  const acme = await servers.uk.open(databaseNameFor("w-acme"));
  await acme.execute(sql`insert into customer (id, email, name) values ('22222222-2222-4222-8222-222222222222', 'sam@example.com', 'Sam')`);
  await acme.execute(sql`insert into ticket (id, number, subject, customer_id, assignee_id, created_by) values (${ticketId}, 1, 'Refund', '22222222-2222-4222-8222-222222222222', 'u-priya', 'u-priya')`);
  await acme.execute(sql`insert into message (ticket_id, kind, added_by, body) values (${ticketId}, 'reply', 'u-priya', 'On its way')`);

  // The batch is deployed: the old database becomes the first region's, the main one and the other region's are new.
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  regions = new Map([["eu", old], ["uk", await createPgliteDb("memory://")]]);
  regionDbs = async (code) => regions.get(code)!;
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers });
});

const move = () => moveTestLogins({ main, regionDbs, workspaces });

const equalCounts = [
  { what: "Workspaces", old: 3, moved: 3 },
  { what: "Logins", old: 3, moved: 3 },
  { what: "Sign-in history rows", old: 3, moved: 3 },
  { what: "Old subdomains", old: 1, moved: 1 },
];

type Reader = Pick<RegionDb, "execute">;
const rows = async <T,>(db: Reader, query: ReturnType<typeof sql>) => ((await db.execute(query)) as unknown as { rows: T[] }).rows;

/** Every row of every table, as Postgres writes it. */
async function everythingIn(db: unknown): Promise<Record<string, string[]>> {
  const reader = db as Reader;
  const tables = await rows<{ name: string }>(reader, sql`select table_name as name from information_schema.tables where table_schema = 'public' order by 1`);
  const all: Record<string, string[]> = {};
  for (const { name } of tables) all[name] = (await rows<{ row: string }>(reader, sql`select t::text as row from ${sql.identifier(name)} t order by 1`)).map((r) => r.row);
  return all;
}

async function everything() {
  const own = await Promise.all((await workspaces.all()).map(async ({ workspaceId }) => everythingIn(await workspaces.open(workspaceId))));
  return { main: await everythingIn(main), eu: await everythingIn(old), uk: await everythingIn(regions.get("uk")), own };
}

const mails: Mail[] = [];
const mailer: Mailer = {
  async send(mail) {
    mails.push(mail);
    return { id: null };
  },
};

async function signInAt(subdomain: string, email: string, pw = password) {
  const found = (await findWorkspace({ main, workspaces }, subdomain))!;
  const staffAuth = createAuth(found.db, { regionDb: await regionDbs(found.region), main, workspaceId: found.id, region: found.region, mailer, nextjs: false });
  return signIn({ regionDbs, main, staffAuth, subdomain }, { email, password: pw });
}

describe("moving today's test logins", () => {
  it("puts every workspace in the list, in its own region, and every verified login in its own database, and counts both sides", async () => {
    const result = await move();

    expect(result).toEqual({ counts: equalCounts, unfinishedSignUps: 1 });
    const list = await main.select({ id: workspaceList.id, slug: workspaceList.slug, region: workspaceList.dataRegion, database: workspaceList.databaseName }).from(workspaceList).orderBy(workspaceList.id);
    expect(list).toEqual([
      { id: "w-acme", slug: "acme", region: "uk", database: databaseNameFor("w-acme") },
      { id: "w-beta", slug: "beta", region: "eu", database: databaseNameFor("w-beta") },
      { id: "w-gamma", slug: "gamma", region: "eu", database: databaseNameFor("w-gamma") },
    ]);
    expect([servers.eu.created, servers.uk.created]).toEqual([2, 1]); // Gamma's was made now
    for (const [id, email] of [["w-acme", "priya@example.com"], ["w-beta", "tom@example.com"], ["w-gamma", "mia@example.com"]]) {
      expect(await (await workspaces.open(id)).select({ email: user.email, role: user.role }).from(user)).toEqual([{ email, role: "owner" }]);
    }
  });

  it("keeps each login and its history to the microsecond, but no session", async () => {
    const wasUser = await rows(old, sql`select to_jsonb(u) as it from "user" u where id = 'u-priya'`);
    const wasAccount = await rows(old, sql`select to_jsonb(a) as it from account a where user_id = 'u-priya'`);
    const wasEvents = await rows(old, sql`select to_jsonb(e) as it from sign_in_event e where user_id = 'u-priya' order by id`);
    await move();
    const acme = await workspaces.open("w-acme");
    expect(await rows(acme as unknown as Reader, sql`select to_jsonb(u) - 'role' as it from "user" u`)).toEqual(wasUser);
    expect(await rows(acme as unknown as Reader, sql`select to_jsonb(a) as it from account a`)).toEqual(wasAccount);
    expect(await rows(acme as unknown as Reader, sql`select to_jsonb(e) as it from sign_in_event e order by id`)).toEqual(wasEvents);
    expect(wasEvents).toHaveLength(2);
    expect(await acme.$count(session)).toBe(0);
  });

  it("lets a moved person sign in at their subdomain with their old password, and adds that to their history", async () => {
    await move();
    expect(await signInAt("acme", "priya@example.com", "wrong-horse-9")).toEqual({ ok: false, error: "wrong" });
    expect(await signInAt("acme", "priya@example.com")).toEqual({ ok: true, verified: true });
    expect(await signInAt("gamma", "mia@example.com")).toEqual({ ok: true, verified: true });
    expect(await signInAt("beta", "tom@example.com")).toEqual({ ok: false, error: "locked" });
    const events = await recentSignIns(await workspaces.open("w-acme"), "u-priya");
    expect(events.map((e) => e.event)).toEqual(["Signed in", "Wrong password", "Signed out", "Signed in"]);
  });

  it("shows a moved person their tickets, with their name on what they wrote and were assigned", async () => {
    await move();
    const acme = await workspaces.open("w-acme");
    const name = staffNames(await workspaceStaff(acme));
    const ticket = (await getTicket(acme, ticketId))!;
    expect(ticket).toMatchObject({ number: 1, subject: "Refund", customer: { name: "Sam" } });
    expect([name(ticket.assigneeId), name(ticket.createdBy)]).toEqual(["Priya O'Neil", "Priya O'Neil"]);
    const [reply] = ticket.thread;
    expect(reply.kind === "message" && name(reply.addedBy)).toBe("Priya O'Neil");
  });

  it("keeps a workspace's name and settings, and its old subdomain still leads to it", async () => {
    await move();
    expect(await settingsOf(await workspaces.open("w-acme"))).toEqual({ name: "Acme", timezone: "Europe/London", teamSize: "2-5", senderName: "Acme Help", poweredByOnEmails: false });
    expect(await settingsOf(await workspaces.open("w-beta"))).toEqual({ name: "Beta", timezone: null, teamSize: null, senderName: null, poweredByOnEmails: true });
    expect(await findWorkspace({ main, workspaces }, "old-acme")).toMatchObject({ id: "w-acme", slug: "acme" });
    expect(await main.select({ at: subdomainChange.changedAt }).from(subdomainChange)).toEqual([{ at: lastWeek }]);
  });

  it("leaves an unfinished sign-up behind, and its subdomain free", async () => {
    await move();
    expect(await addressAvailability(main, "zed")).toBe("available");
    expect(await addressAvailability(main, "acme")).toBe("taken");
    expect(JSON.stringify((await everything()).own)).not.toContain("zoe@example.com");
  });

  it("puts each email in its own region's list, so \"Forgot your subdomain?\" reminds a moved login", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
    vi.stubEnv("VERCEL_ENV", "");
    await move();
    const listed = async (region: string) => (await regions.get(region)!.select({ email: schema.verifiedStaffEmail.email }).from(schema.verifiedStaffEmail)).map((r) => r.email).sort();
    expect([await listed("eu"), await listed("uk")]).toEqual([["mia@example.com", "tom@example.com"], ["priya@example.com"]]);
    mails.length = 0;
    await sendSubdomainReminder({ regionDbs, main, mailer }, { email: "priya@example.com" });
    expect(mails).toMatchObject([{ to: "priya@example.com", region: "uk", text: expect.stringContaining("Your subdomain is acme") }]);
    vi.unstubAllEnvs();
  });

  it("changes nothing in the old tables, and nothing at all when run again, whatever people did in between", async () => {
    const was = await everythingIn(old);
    await move();
    const is = await everythingIn(old);
    expect({ ...is, verified_staff_email: [] }).toEqual(was);

    await signInAt("acme", "priya@example.com");
    const acme = await workspaces.open("w-acme");
    await acme.update(settings).set({ name: "Acme Ltd" });
    await acme.update(account).set({ password: "changed" });
    await main.update(workspaceList).set({ slug: "acme-ltd" }).where(eq(workspaceList.id, "w-acme"));
    const between = await everything();
    expect(await move()).toEqual({ counts: equalCounts, unfinishedSignUps: 1 });
    expect(await everything()).toEqual(between);
  });

  it.each(["main", "eu", "uk"])("refuses to start when the %s database can't be reached, and writes nothing", async (which) => {
    const was = await everythingIn(old);
    const client = new PGlite("memory://");
    await client.close();
    const unreachable = drizzle({ client }) as unknown;
    const deps = {
      main: which === "main" ? (unreachable as MainDb) : main,
      regionDbs: (async (code) => (code === which ? (unreachable as RegionDb) : regions.get(code)!)) as RegionDbs,
      workspaces,
    };
    await expect(moveTestLogins(deps)).rejects.toThrow(/database can't be used: PGlite is closed\. Nothing was changed/);
    expect(await main.$count(workspaceList)).toBe(0);
    expect([await everythingIn(old), servers.eu.created]).toEqual([was, 1]);
  });

  it("refuses when the old tables hold no verified login, as with two connections swapped", async () => {
    regions = new Map([["eu", regions.get("uk")!], ["uk", old]]);
    await expect(move()).rejects.toThrow(/No verified login.*Nothing was changed/);
    expect(await main.$count(workspaceList)).toBe(0);
  });

  it.each(["gamma", "old-acme"])("refuses, naming it, when a sign-up since the deployment has taken a present or old subdomain: %s", async (slug) => {
    await main.insert(workspaceList).values({ id: "new", slug, dataRegion: "eu" });
    await expect(move()).rejects.toThrow(`another workspace: ${slug}. Nothing was changed`);
    expect(await main.$count(workspaceList)).toBe(1);
  });

  it("finishes the job when run again after failing part way", async () => {
    const createDatabase = servers.eu.createDatabase;
    servers.eu.createDatabase = async (name) => {
      if (name === databaseNameFor("w-gamma")) throw new Error("no room");
      return createDatabase(name);
    };
    await expect(move()).rejects.toThrow("no room");
    expect((await workspaces.all()).map((w) => w.workspaceId)).toEqual(["w-acme", "w-beta"]);
    servers.eu.createDatabase = createDatabase;
    expect((await move()).counts).toEqual(equalCounts);
    expect(await signInAt("gamma", "mia@example.com")).toEqual({ ok: true, verified: true });
  });

  it("counts a login it had nowhere to put, so the two sides differ", async () => {
    await old.execute(sql`delete from member where user_id = 'u-mia'`);
    const { counts } = await move();
    expect(counts.find((c) => c.what === "Logins")).toEqual({ what: "Logins", old: 3, moved: 2 });
  });
});
