// The one-off copy of the accounts database to London (#184), between two real Postgres databases: PGlite in memory.
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "../../src/db/client";
import * as schema from "../../src/db/schema";
import { workspaceIdentity } from "../../src/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer } from "../../src/db/workspaces";
import { copyAccounts } from "./copy-accounts.mts";

let frankfurt: Db;
let london: Db;
const migrateLondon = () => migrate(london as never, { migrationsFolder: "drizzle" });

beforeEach(async () => {
  frankfurt = await createPgliteDb("memory://");
  london = drizzle({ client: new PGlite("memory://"), schema }) as unknown as Db; // as Neon makes it: no tables yet
});

const copy = () => copyAccounts({ from: frankfurt, to: london, migrateTo: migrateLondon });

/** Every row of a table as Postgres writes it, so nothing is lost on the way through JavaScript. */
async function rowsOf(db: Db, table: string) {
  const result = await db.execute(sql`select t::text as row from ${sql.identifier(table)} t order by 1`);
  return (result as unknown as { rows: { row: string }[] }).rows.map((r) => r.row);
}

async function tablesOf(db: Db) {
  const result = await db.execute(sql`select table_name as name from information_schema.tables where table_schema = 'public' order by 1`);
  return (result as unknown as { rows: { name: string }[] }).rows.map((r) => r.name);
}

/** An owner with a workspace, and at least one row in every table of the accounts database. */
async function fill(db: Db) {
  await db.execute(sql`insert into "user" (id, name, email, created_at) values ('u1', 'Priya O''Neil', 'priya@example.com', '2026-12-20 09:05:00.123456+00')`);
  await db.execute(sql`insert into organization (id, name, slug, data_region) values ('eu1', 'Acme', 'acme', 'eu'), ('uk1', 'Beta', 'beta', 'uk'), ('kept1', 'Kept', 'kept', 'eu')`);
  await db.execute(sql`insert into account (id, account_id, provider_id, user_id, password) values ('a1', 'u1', 'credential', 'u1', 'salt:hash')`);
  await db.execute(sql`insert into session (id, expires_at, token, user_id, active_organization_id) values ('s1', now(), 'token', 'u1', 'eu1')`);
  await db.execute(sql`insert into verification (id, identifier, value, expires_at) values ('v1', 'reset', 'value', now())`);
  await db.execute(sql`insert into member (id, organization_id, user_id, role) values ('m1', 'eu1', 'u1', 'owner')`);
  await db.execute(sql`insert into invitation (id, organization_id, email, expires_at, inviter_id) values ('i1', 'eu1', 'tom@example.com', now(), 'u1')`);
  await db.execute(sql`insert into workspace_database (workspace_id, region, database_name) values ('eu1', 'eu', 'ws_a'), ('uk1', 'uk', 'ws_b')`);
  await db.execute(sql`insert into subdomain_change (workspace_id, old_subdomain, changed_at) values ('eu1', 'old-acme', now())`);
  await db.execute(sql`insert into pending_verification (id, user_id, secret_hash, expires_at) values ('p1', 'u1', 'secret', now())`);
  await db.execute(sql`insert into kept_sign_up_form (pending_verification_id, organization_id, password_hash) values ('p1', 'kept1', 'hash')`);
  await db.execute(sql`insert into verification_email (user_id, email_changes) values ('u1', 2)`);
  await db.execute(sql`insert into emails_sent_to_address (email, sent_at) values ('priya@example.com', array['2026-12-20 09:05:00.654321+00', '2026-12-21 10:00:00+00']::timestamptz[])`);
  await db.execute(sql`insert into sign_in_event (user_id, event, at, user_agent) values ('u1', 'signed-in', '2026-12-20 09:05:00.123456+00', 'Safari "17"'), ('u1', 'signed-out', now(), null), ('u1', 'signed-in', now(), null)`);
  await db.execute(sql`insert into sign_in_failure_by_ip (ip, failures, window_started_at) values ('192.0.2.1', 3, now())`);
  await db.execute(sql`insert into holding_page_press_by_ip (ip, presses, window_started_at) values ('192.0.2.1', 1, now())`);
  await db.execute(sql`insert into subdomain_reminder_sent (email, sent_at) values ('priya@example.com', '{}')`);
  await db.execute(sql`insert into subdomain_reminder_press_by_ip (ip, presses, window_started_at) values ('192.0.2.1', 1, now())`);
  await db.execute(sql`insert into web_form_send_by_ip (ip, sends, window_started_at) values ('192.0.2.1', 1, now())`);
  await db.execute(sql`insert into sign_in_handover (token_hash, user_id, expires_at) values ('h1', 'u1', now())`);
}

describe("copying the accounts database to London", () => {
  it("copies every table row for row, and reports each table's count on both sides", async () => {
    await fill(frankfurt);
    const tables = await tablesOf(frankfurt);
    const before = await Promise.all(tables.map((t) => rowsOf(frankfurt, t)));
    expect(before.every((rows) => rows.length > 0)).toBe(true); // a new table must be added to fill()

    const counts = await copy();

    expect(await tablesOf(london)).toEqual(tables);
    expect(await Promise.all(tables.map((t) => rowsOf(london, t)))).toEqual(before);
    expect(await Promise.all(tables.map((t) => rowsOf(frankfurt, t)))).toEqual(before);
    expect(counts.map((c) => c.table).sort()).toEqual(tables);
    expect(counts.find((c) => c.table === "sign_in_event")).toEqual({ table: "sign_in_event", from: 3, to: 3 });
    expect(counts.find((c) => c.table === "organization")).toEqual({ table: "organization", from: 3, to: 3 });
  });

  it("leaves the copy ready for new rows: the next sign-in is numbered after the copied ones", async () => {
    await fill(frankfurt);
    await copy();
    await london.insert(schema.signInEvent).values({ userId: "u1", event: "signed-in", at: new Date() });
    await london.insert(schema.subdomainChange).values({ workspaceId: "eu1", oldSubdomain: "older-acme", changedAt: new Date() });
    const ids = await london.select({ id: schema.signInEvent.id }).from(schema.signInEvent).orderBy(schema.signInEvent.id);
    expect(ids.map((r) => r.id)).toEqual([1, 2, 3, 4]);
  });

  it("copies an accounts database with empty tables, whose first row is then numbered 1", async () => {
    await frankfurt.insert(schema.user).values({ id: "u1", name: "Priya", email: "priya@example.com" });
    const counts = await copy();
    expect(counts.find((c) => c.table === "sign_in_event")).toEqual({ table: "sign_in_event", from: 0, to: 0 });
    const [event] = await london.insert(schema.signInEvent).values({ userId: "u1", event: "signed-in", at: new Date() }).returning();
    expect(event.id).toBe(1);
  });

  it("refuses a second run, and changes nothing", async () => {
    await fill(frankfurt);
    await copy();
    await frankfurt.insert(schema.user).values({ id: "u2", name: "Tom", email: "tom@example.com" });
    await expect(copy()).rejects.toThrow(/already has logins/);
    expect(await rowsOf(london, "user")).toHaveLength(1);
  });

  it("refuses with the two connections the wrong way round, before touching the filled one", async () => {
    await fill(frankfurt);
    let migrated = false;
    const migrateTo = async () => void (migrated = true);
    await expect(copyAccounts({ from: london, to: frankfurt, migrateTo })).rejects.toThrow(/already has logins/);
    expect(migrated).toBe(false);
  });

  it("refuses while production's database is on another version than this checkout, so no column is lost", async () => {
    await fill(frankfurt);
    await frankfurt.execute(sql`delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)`);
    await expect(copy()).rejects.toThrow(/same version/);
    expect(await rowsOf(london, "user")).toEqual([]);
  });

  it("copies all of it or none: a copy that fails partway leaves London empty, to be run again", async () => {
    await fill(frankfurt);
    await copyAccounts({
      from: frankfurt,
      to: london,
      migrateTo: async () => {
        await migrateLondon();
        await london.execute(sql`alter table sign_in_handover add constraint broken check (user_id <> 'u1')`);
      },
    }).then(
      () => expect.unreachable("the copy should have failed"),
      () => {},
    );
    expect(await rowsOf(london, "user")).toEqual([]);

    await london.execute(sql`alter table sign_in_handover drop constraint broken`);
    await copy();
    expect(await rowsOf(london, "user")).toHaveLength(1);
  });

  it("each workspace still opens its own database, in its own region, and a new one is made where it was chosen", async () => {
    const [eu, uk] = [memoryServer(), memoryServer()];
    await frankfurt.insert(schema.organization).values([
      { id: "eu1", name: "Acme", slug: "acme", dataRegion: "eu" },
      { id: "uk1", name: "Beta", slug: "beta", dataRegion: "uk" },
    ]);
    const before = createWorkspaceDirectory({ accounts: frankfurt, servers: { eu, uk } });
    await before.provision("eu1");
    await before.provision("uk1");

    await copy();

    const after = createWorkspaceDirectory({ accounts: london, servers: { eu, uk } });
    for (const id of ["eu1", "uk1"]) {
      const [identity] = await (await after.open(id)).select().from(workspaceIdentity);
      expect(identity.workspaceId).toBe(id);
    }
    expect([eu.created, uk.created]).toEqual([1, 1]);

    await london.insert(schema.organization).values({ id: "eu2", name: "Gamma", slug: "gamma", dataRegion: "eu" });
    expect(await after.provision("eu2")).toMatchObject({ region: "eu" });
    expect([eu.created, uk.created]).toEqual([2, 1]);
  });
});
