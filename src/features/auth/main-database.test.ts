// The main database (#218, ADR-0010): what it holds of a workspace, from sign-up to a reminder, and that nothing in it names
// a person. Real Postgres (PGlite, in memory): the main database, the region databases and each workspace's own.
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { beforeEach, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import * as mainSchema from "@/db/main-schema";
import * as list from "@/db/workspace-list";
import { unfinishedSignUp, verifiedStaffEmail } from "@/db/schema";
import { databaseNameFor, type WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { changeSubdomain } from "@/features/settings/change-subdomain";
import { createAuth } from "@/lib/auth";
import type { Mail, Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";
import { sendSubdomainReminder } from "./subdomain-reminder";
import { verifyLink } from "./verification";

let regionDbs: RegionDbs;
/** The UK's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let mails: Mail[];
let chatNow: ChatNowMail;
const mailer: Mailer = {
  async send(mail) {
    mails.push(mail);
    return { id: `service-${mails.length}` };
  },
};

beforeEach(async () => {
  mails = [];
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk"] }));
  db = await regionDbs("uk");
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});

const email = "priya@example.com";
const password = "correct-horse-1";
const input = { email, password, workspaceName: "Shah Lamps", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "uk" };
const IP = "203.0.113.7";

async function signUp() {
  const made = await signUpOwner({ regionDbs, main, chatNow }, input);
  if (!made.ok) throw new Error("sign-up failed");
  return { id: made.workspaceId, token: decodeURIComponent(mails.at(-1)!.text.match(/token=(\S+)/)![1]) };
}

/** Every row of every table the main database really has, whether the schema names it or not. */
async function everything(): Promise<Record<string, unknown[]>> {
  const rows = async (query: ReturnType<typeof sql>) => ((await main.execute(query)) as unknown as { rows: Record<string, unknown>[] }).rows;
  const tables = await rows(sql`select table_name as name from information_schema.tables where table_schema = 'public'`);
  return Object.fromEntries(await Promise.all(tables.map(async ({ name }) => [name, await rows(sql`select * from ${sql.identifier(String(name))}`)])));
}

it("holds an unfinished sign-up's subdomain with its region and a date; once verified, the same row names the workspace's database", async () => {
  const { id, token } = await signUp();
  const held = { id, subdomain: "acme", data_region: "uk", created_at: expect.anything() };
  expect((await everything()).workspace).toEqual([{ ...held, database_name: null }]);

  expect(await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token })).toMatchObject({ status: "verified", subdomain: "acme" });
  expect((await everything()).workspace).toEqual([{ ...held, database_name: databaseNameFor(id) }]);
});

it("names nobody and holds no readable IP address after a sign-up, sign-in, change of subdomain and reminder", async () => {
  const { id, token } = await signUp();
  await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token });
  const own = await workspaces.open(id);
  const auth = createAuth(own, { regionDb: db, main, workspaceId: id, region: "uk", chatNow, nextjs: false });
  const headers = new Headers({ "x-forwarded-for": IP });
  expect(await signIn({ regionDbs, main, staffAuth: auth, subdomain: "acme", headers }, { email, password })).toMatchObject({ ok: true });
  const staff = { id, email, role: "owner", firstName: "Priya", surname: "Shah" };
  const workspace = { id, name: input.workspaceName, region: "uk", timezone: input.timezone };
  expect(await changeSubdomain({ auth, region: "uk", main, chatNow }, { staff, workspace, db: own }, { subdomain: "acme-help", password })).toMatchObject({ ok: true });
  expect(await sendSubdomainReminder({ regionDbs, main, chatNow, ip: IP }, { email })).toEqual({ ok: true });
  expect(mails.at(-1)).toMatchObject({ to: email, subject: "Your helpdesk's address" });

  const all = await everything();
  // Each table has something to look through, and there is none that the schema leaves out.
  const known = Object.values(mainSchema).filter((table) => is(table, PgTable)).map((table) => getTableName(table));
  expect(Object.keys(all).sort()).toEqual(known.sort());
  for (const [table, rows] of Object.entries(all)) expect(rows, table).toHaveLength(1);
  const text = JSON.stringify(all).toLowerCase();
  for (const personal of ["@", "priya", "shah", IP]) expect(text).not.toContain(personal);
});

it("scrambles an IP address with the app's secret: the same one each time, another with another secret", async () => {
  const stored = async () => (await main.select({ ip: mainSchema.reminderPressByIp.ip }).from(mainSchema.reminderPressByIp)).map((row) => row.ip);
  const press = () => sendSubdomainReminder({ regionDbs, main, chatNow, ip: IP }, { email: "nobody@example.com" });
  await press();
  await press();
  const [first, ...more] = await stored();
  expect(more).toEqual([]);
  expect(first).toMatch(/^[0-9a-f]{64}$/);
  vi.stubEnv("BETTER_AUTH_SECRET", "another-secret-0123456789-0123456789");
  await press();
  vi.unstubAllEnvs();
  expect(new Set(await stored()).size).toBe(2);
});

it("a sign-up that can't be saved lets go of the subdomain it held", async () => {
  await db.execute(sql`alter table "unfinished_sign_up" rename to "away"`);
  await expect(signUp()).rejects.toThrow();
  await db.execute(sql`alter table "away" rename to "unfinished_sign_up"`);
  expect(await list.at(main, "acme")).toBeNull();
  await signUp();
});

it("a link whose workspace was recorded, but whose sign-up wasn't cleared, finishes it when pressed again", async () => {
  const { id, token } = await signUp();
  // As when the connection to the region database is lost at the last moment.
  const lost: RegionDb = Object.create(db);
  lost.transaction = (run) => db.transaction(async (tx) => {
    await run(tx);
    throw new Error("lost");
  });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await verifyLink({ regionDbs: async () => lost, main, workspaces }, { region: "uk", token })).toEqual({ status: "not-set-up" });
  error.mockRestore();
  expect(await db.$count(unfinishedSignUp)).toBe(1);

  expect(await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token })).toMatchObject({ status: "verified", subdomain: "acme" });
  expect(await db.$count(unfinishedSignUp)).toBe(0);
  expect(await db.select().from(verifiedStaffEmail)).toEqual([{ email, workspaceId: id }]);
});
