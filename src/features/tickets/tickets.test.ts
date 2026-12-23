// Tickets (#84, baseline §1d) against real Postgres: PGlite in memory for the accounts database and for each
// workspace's own database, as the app makes them (ADR-0002). No mocks.
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { customer, message, ticket, ticketCounter, ticketEvent } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import {
  createTicket,
  getTicket,
  inboxTickets,
  knownCustomer,
  rowTime,
  threadTime,
  ticketDate,
  workspaceStaff,
  type NewTicketInput,
  type StaffMember,
} from "./tickets";

let accounts: Db;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let staff: StaffMember[];

beforeEach(async () => {
  accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
  ]);
  await accounts.insert(user).values([
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" },
    { id: "u-ben", name: "Ben Ode", email: "ben@example.com", firstName: "Ben", surname: "Ode" },
    { id: "u-bolt", name: "Bo Lt", email: "bo@example.com", firstName: "Bo", surname: "Lt" },
  ]);
  await accounts.insert(member).values([
    { id: "m-1", organizationId: "w-acme", userId: "u-aisha", role: "owner" },
    { id: "m-2", organizationId: "w-acme", userId: "u-ben", role: "member" },
    { id: "m-3", organizationId: "w-bolt", userId: "u-bolt", role: "owner" },
  ]);
  const workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  acme = await workspaces.open("w-acme");
  bolt = await workspaces.open("w-bolt");
  staff = await workspaceStaff(accounts, "w-acme");
});

const blank: NewTicketInput = {
  email: "priya@example.com",
  name: "",
  subject: "Can't sign in",
  message: "I reset my password and now I can't sign in.",
  priority: "normal",
  assignee: "u-aisha",
};

/** Makes a ticket as Aisha that must be accepted, and returns it. */
async function create(db: WorkspaceDb, values: Partial<NewTicketInput> = {}) {
  const result = await createTicket(db, { staffId: "u-aisha", staff }, { ...blank, ...values });
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result;
}

const rows = async (db: WorkspaceDb) => ({
  tickets: (await db.select().from(ticket)).length,
  customers: (await db.select().from(customer)).length,
  messages: (await db.select().from(message)).length,
  events: (await db.select().from(ticketEvent)).length,
});

describe("the workspace's staff", () => {
  it("are its members, by name, and no one from another workspace", async () => {
    expect(staff).toEqual([
      { id: "u-aisha", name: "Aisha Khan" },
      { id: "u-ben", name: "Ben Ode" },
    ]);
  });
});

describe("creating a ticket", () => {
  it("for a new customer adds them with their name, and opens as New with the message and a 'created' line", async () => {
    const { id, number } = await create(acme, { email: " Priya@Example.com ", name: " Priya Shah ", priority: "high", assignee: "u-ben" });
    expect(number).toBe(1);
    const open = await getTicket(acme, id);
    expect(open).toMatchObject({
      id,
      number: 1,
      subject: "Can't sign in",
      status: "new",
      priority: "high",
      assigneeId: "u-ben",
      createdBy: "u-aisha",
      customer: { email: "priya@example.com", name: "Priya Shah" },
    });
    expect(open!.thread).toEqual([
      expect.objectContaining({ kind: "message", body: "I reset my password and now I can't sign in.", addedBy: "u-aisha" }),
      expect.objectContaining({ kind: "created", actorId: "u-aisha" }),
    ]);
    expect(await rows(acme)).toEqual({ tickets: 1, customers: 1, messages: 1, events: 1 });
  });

  it("for a known email, ignoring case, uses that customer and leaves their name alone", async () => {
    const first = await create(acme, { name: "Priya Shah" });
    const second = await create(acme, { email: "PRIYA@example.COM", name: "Someone else", assignee: "" });
    expect(second.number).toBe(2);
    const open = await getTicket(acme, second.id);
    expect(open).toMatchObject({ assigneeId: null, customer: { name: "Priya Shah" } });
    expect(open!.customer.id).toBe((await getTicket(acme, first.id))!.customer.id);
    expect(await rows(acme)).toMatchObject({ tickets: 2, customers: 1 });
  });

  it("keeps the subject trimmed and the message's line breaks", async () => {
    const { id } = await create(acme, { subject: "  Refund  ", message: "\nLine one\n\nLine two  \n" });
    const open = await getTicket(acme, id);
    expect(open!.subject).toBe("Refund");
    expect(open!.thread[0]).toMatchObject({ body: "Line one\n\nLine two" });
  });

  it("gives two tickets made at the same moment two consecutive numbers", async () => {
    const made = await Promise.all([create(acme, { email: "a@example.com" }), create(acme, { email: "b@example.com" })]);
    expect(made.map((m) => m.number).sort()).toEqual([1, 2]);
    expect((await create(acme)).number).toBe(3);
  });

  it("numbers each workspace's tickets from #1", async () => {
    await create(acme);
    await create(acme);
    expect((await createTicket(bolt, { staffId: "u-bolt", staff: [{ id: "u-bolt", name: "Bo Lt" }] }, { ...blank, assignee: "u-bolt" }))).toMatchObject({
      ok: true,
      number: 1,
    });
  });

  it("that fails part way uses up no number and leaves no customer behind", async () => {
    await acme.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    await acme.execute(sql`create trigger refuse_messages before insert on message for each row execute function refuse()`);
    await expect(create(acme, { email: "new@example.com", name: "New Person" })).rejects.toThrow();
    expect(await rows(acme)).toEqual({ tickets: 0, customers: 0, messages: 0, events: 0 });
    expect(await acme.select().from(ticketCounter)).toEqual([]);

    await acme.execute(sql`drop trigger refuse_messages on message`);
    expect((await create(acme, { email: "new@example.com" })).number).toBe(1);
  });

  it("refuses each bad field under itself and saves nothing", async () => {
    expect(
      await createTicket(acme, { staffId: "u-aisha", staff }, { ...blank, email: "priya-at-example.com", name: "n".repeat(101), subject: "  ", message: " \n " }),
    ).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address",
        name: "Use 100 characters or fewer",
        subject: "Enter a subject",
        message: "Enter the customer's message",
      },
    });
    expect(
      await createTicket(acme, { staffId: "u-aisha", staff }, { ...blank, subject: "s".repeat(251), message: "m".repeat(20_001) }),
    ).toEqual({
      ok: false,
      fieldErrors: { subject: "Use 250 characters or fewer", message: "Keep it under 20,000 characters" },
    });
    expect(await rows(acme)).toEqual({ tickets: 0, customers: 0, messages: 0, events: 0 });
  });

  it("takes a subject of 250 characters and a message of 20,000", async () => {
    const { id } = await create(acme, { subject: "s".repeat(250), message: "m".repeat(20_000) });
    expect((await getTicket(acme, id))!.subject).toHaveLength(250);
  });

  it("refuses as a bad request an assignee from outside the workspace, or a priority that doesn't exist", async () => {
    expect(await createTicket(acme, { staffId: "u-aisha", staff }, { ...blank, assignee: "u-bolt" })).toEqual({ ok: false, status: 400 });
    expect(await createTicket(acme, { staffId: "u-aisha", staff }, { ...blank, priority: "whenever" })).toEqual({ ok: false, status: 400 });
    expect(await rows(acme)).toMatchObject({ tickets: 0, customers: 0 });
  });

  it("for another workspace's customer's email makes a new customer here: the same email there is another person", async () => {
    const bolts = { staffId: "u-bolt", staff: [{ id: "u-bolt", name: "Bo Lt" }] };
    await createTicket(bolt, bolts, { ...blank, name: "Bolt's Priya", assignee: "u-bolt" });
    const { id } = await create(acme);
    expect((await getTicket(acme, id))!.customer.name).toBeNull();
    expect(await rows(acme)).toMatchObject({ customers: 1 });
  });
});

describe("a known customer", () => {
  it("is found by email ignoring case, with their name", async () => {
    await create(acme, { name: "Priya Shah" });
    expect(await knownCustomer(acme, "  PRIYA@example.com ")).toEqual({ name: "Priya Shah" });
  });

  it("with no name shows their email", async () => {
    await create(acme);
    expect(await knownCustomer(acme, "priya@example.com")).toEqual({ name: "priya@example.com" });
  });

  it("isn't found for a new email, another workspace's customer, or something that isn't an email", async () => {
    await create(acme);
    expect(await knownCustomer(acme, "sam@example.com")).toBeNull();
    expect(await knownCustomer(bolt, "priya@example.com")).toBeNull();
    expect(await knownCustomer(acme, "priya")).toBeNull();
  });
});

describe("the open ticket", () => {
  it("isn't found for another workspace's ticket ID, or something that isn't an ID", async () => {
    const { id } = await create(acme);
    expect(await getTicket(bolt, id)).toBeNull();
    expect(await getTicket(acme, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await getTicket(acme, "1")).toBeNull();
  });
});

describe("the inbox", () => {
  it("lists the workspace's tickets, most recently updated first, with their customer", async () => {
    const one = await create(acme, { subject: "First", name: "Priya Shah" });
    const two = await create(acme, { subject: "Second", email: "sam@example.com" });
    await acme.update(ticket).set({ updatedAt: new Date(Date.now() + 60_000) }).where(sql`${ticket.id} = ${one.id}`);
    expect(await inboxTickets(acme)).toEqual([
      expect.objectContaining({ id: one.id, number: 1, subject: "First", status: "new", customer: { name: "Priya Shah", email: "priya@example.com" } }),
      expect.objectContaining({ id: two.id, number: 2, subject: "Second", customer: { name: null, email: "sam@example.com" } }),
    ]);
    expect(await inboxTickets(bolt)).toEqual([]);
  });
});

describe("times on a ticket, in the workspace's time zone", () => {
  const now = new Date("2026-12-23T15:00:00Z");

  it("show only the time in a row for today, else the day and month, and the year when it isn't this one", () => {
    expect(rowTime(new Date("2026-12-23T09:31:00Z"), "Europe/London", now)).toBe("09:31");
    expect(rowTime(new Date("2026-12-23T09:31:00Z"), "Asia/Kolkata", now)).toBe("15:01");
    expect(rowTime(new Date("2026-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec");
    expect(rowTime(new Date("2025-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec 2025");
  });

  it("show the time in the thread, with the day when it isn't today", () => {
    expect(threadTime(new Date("2026-12-23T09:31:00Z"), "Europe/London", now)).toBe("09:31");
    expect(threadTime(new Date("2026-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec, 09:31");
    expect(threadTime(new Date("2025-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec 2025, 09:31");
  });

  it("give the day a ticket was created in its header", () => {
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Europe/London", now)).toBe("21 Dec");
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Asia/Tokyo", now)).toBe("22 Dec");
    expect(ticketDate(new Date("2025-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec 2025");
  });
});
