// The clean Acme workspace that tests stand on (#472): whatever a test leaves, the next one starts with Acme, and Bolt, as they were made. The tests of
// each pair run in this order: the first leaves things behind, and the second finds none of it. Alone, the second passes too.
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as regionSchema from "@/db/schema";
import { claimedDomain, webFormSendByIp } from "@/db/schema";
import * as workspaceSchema from "@/db/workspace-schema";
import { customer, emailCount, session, settings, ticket, ticketEvent, unprovenDomain, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { createTicket } from "@/features/tickets/new-ticket";
import { ACME, acme, bolt, cleanAcme, cleanAcmeEachTest, regionDbs, staff, workspaces } from "./acme";

const at = new Date("2027-01-02T09:00:00Z");
const tablesOf = (schema: object) => Object.values(schema).filter((table): table is PgTable => is(table, PgTable));

/** Every table of a workspace that has rows, by name, with them. */
async function contents(db: WorkspaceDb) {
  const found: Record<string, unknown[]> = {};
  for (const table of tablesOf(workspaceSchema)) {
    const rows = await db.select().from(table);
    if (rows.length > 0) found[getTableName(table)] = rows;
  }
  return found;
}

/** Leaves rows in many tables, and changes a setting and the staff. */
async function leaveRowsIn(db: WorkspaceDb) {
  const made = await createTicket(db, { staffId: "u-priya", staff: [] }, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "" });
  if (!made.ok) throw new Error("refused");
  await db.insert(emailCount).values({ day: "2027-01-02", kind: "reply", emails: 1 });
  await db.update(settings).set({ name: "Another name", poweredByOnEmails: false, teamSize: "2-5" });
  await db.update(user).set({ name: "Another name", ticketEmails: true });
  await db.insert(user).values({ id: "u-new", name: "New Person", email: "new@example.com", emailVerified: true, role: "member" });
  await db.insert(session).values({ id: "s-1", token: "t-1", userId: "u-new", expiresAt: at, createdAt: at, updatedAt: at });
}

describe("with nothing said, and Bolt there", () => {
  cleanAcmeEachTest({ bolt: { staff: [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com" }] } });

  const asMade = async () => {
    expect(await contents(acme)).toEqual({
      workspace_identity: [expect.objectContaining({ workspaceId: ACME.id })],
      settings: [expect.objectContaining({ name: "Acme", timezone: null, teamSize: null, senderName: null, poweredByOnEmails: true })],
      user: [expect.objectContaining({ id: "u-priya", name: "Priya Shah", email: "priya@example.com", role: "owner", ticketEmails: false })],
    });
    expect(await contents(bolt)).toEqual({
      workspace_identity: [expect.objectContaining({ workspaceId: "w-bolt" })],
      settings: [expect.objectContaining({ name: "Bolt", poweredByOnEmails: true })],
      user: [expect.objectContaining({ id: "u-bo", name: "Bo Lt" })],
    });
    for (const region of ["eu", "uk"]) {
      for (const table of tablesOf(regionSchema)) expect(await (await regionDbs(region)).$count(table), `${getTableName(table)} in ${region}`).toBe(0);
    }
  };
  const leaveThings = async () => {
    for (const db of [acme, bolt]) await leaveRowsIn(db);
    for (const region of ["eu", "uk"]) {
      await (await regionDbs(region)).insert(claimedDomain).values({ domain: "acme.com", workspaceId: ACME.id, claimedAt: at });
      await (await regionDbs(region)).insert(webFormSendByIp).values({ ip: "scrambled", sends: 1, windowStartedAt: at });
    }
  };

  it("is Acme with its owner, in the first data region", async () => {
    await asMade();
    expect(staff).toEqual([{ id: "u-priya", name: "priya@example.com" }]);
    expect(await workspaces.all()).toMatchObject([{ workspaceId: ACME.id, region: "eu" }, { workspaceId: "w-bolt", region: "eu" }]);
    await leaveThings();
  });

  it("is as it was made again in the next test", asMade);

  it("is made clean in the middle of a test when asked", async () => {
    await leaveThings();
    await cleanAcme();
    await asMade();
  });
});

describe("with what a test says", () => {
  cleanAcmeEachTest({ region: "uk", staff: [], bolt: { region: "eu" }, keep: [customer, unprovenDomain] });

  it("has Acme in that region, and nobody works at either", async () => {
    expect(await workspaces.all()).toMatchObject([{ workspaceId: ACME.id, region: "uk" }, { workspaceId: "w-bolt", region: "eu" }]);
    expect(staff).toEqual([]);
    await leaveRowsIn(acme);
  });

  it("keeps the table it names, and no other", async () => {
    expect(await acme.select().from(customer)).toMatchObject([{ email: "tom@example.com" }]);
    for (const table of [ticket, ticketEvent, emailCount, session, user]) expect(await acme.$count(table), getTableName(table)).toBe(0);
  });
});
