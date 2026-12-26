// Tickets (#84, baseline §1d) against real Postgres: PGlite in memory for the accounts database and for each
// workspace's own database, as the app makes them (ADR-0002). No mocks.
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { customer, message, ticket, ticketCounter, ticketEvent } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import {
  addMessage,
  changeCustomer,
  changeTicket,
  createTicket,
  customerTickets,
  deletedTicket,
  deleteTicket,
  eraseDeletedTickets,
  type TicketChange,
  getTicket,
  inboxList,
  knownCustomer,
  makeSampleTicket,
  otherTickets,
  restoreTicket,
  sampleTicketAfterOnboarding,
  sampleToReply,
  ticketDate,
  ticketTime,
  workspaceStaff,
  type ChosenCustomer,
  type NewMessage,
  type NewTicketInput,
  type StaffMember,
} from "./tickets";
import { inboxHref, inboxView } from "./inbox-view";
import { statusChoices } from "./labels";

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
  name: "Priya Shah",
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

/** A customer from before names were required (#82), saved with only an email. */
const addNameless = (db: WorkspaceDb, email: string) => db.insert(customer).values({ email });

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
      await createTicket(acme, { staffId: "u-aisha", staff }, { ...blank, email: "priya-at-example.com", name: "n".repeat(102), subject: "  ", message: " \n " }),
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

  it("takes a new customer's name of 101 characters: the web form's longest first name and surname (#144)", async () => {
    const { id } = await create(acme, { name: "n".repeat(101) });
    expect((await getTicket(acme, id))!.customer.name).toHaveLength(101);
  });

  it("needs a new customer's name, but not a known one's, nor one for an email that isn't one", async () => {
    const as = { staffId: "u-aisha", staff };
    expect(await createTicket(acme, as, { ...blank, name: "  " })).toEqual({ ok: false, fieldErrors: { name: "Enter the customer's name" } });
    expect(await createTicket(acme, as, { ...blank, email: "priya", name: "" })).toEqual({
      ok: false,
      fieldErrors: { email: "Enter a valid email address" },
    });
    expect(await rows(acme)).toEqual({ tickets: 0, customers: 0, messages: 0, events: 0 });
    await create(acme);
    await create(acme, { email: "PRIYA@example.com", name: "" });
    expect(await rows(acme)).toMatchObject({ tickets: 2, customers: 1 });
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
    expect((await getTicket(acme, id))!.customer.name).toBe("Priya Shah");
    expect(await rows(acme)).toMatchObject({ customers: 1 });
  });
});

describe("the sample ticket (#90)", () => {
  it("is #1 in a new workspace: from Sample customer, New, Normal and the owner's, with ChatNow as the author of its message and 'created' line", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const open = await getTicket(acme, made!.id);
    expect(open).toMatchObject({
      number: 1,
      subject: "SAMPLE: Unable to sign in after a password reset",
      status: "new",
      priority: "normal",
      assigneeId: "u-aisha",
      createdBy: null,
      customer: { name: "Sample customer", email: "sample.customer@example.com" },
    });
    expect(open!.thread).toEqual([
      expect.objectContaining({
        kind: "message",
        type: "customer",
        addedBy: null,
        body: [
          "Hi, this is a sample message so you can try replying.",
          "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three times.",
          "Can you help me get back into my account?",
          "Thanks",
        ].join("\n\n"),
      }),
      expect.objectContaining({ kind: "created", actorId: null }),
    ]);
    expect(await rows(acme)).toEqual({ tickets: 1, customers: 1, messages: 1, events: 1 });
  });

  it("is made once: asked again, or twice at the same moment, there is still one, and the owner's first ticket is #2", async () => {
    const made = await Promise.all([makeSampleTicket(acme, { ownerId: "u-aisha" }), makeSampleTicket(acme, { ownerId: "u-aisha" })]);
    expect(made.filter(Boolean)).toHaveLength(1);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect(await rows(acme)).toEqual({ tickets: 1, customers: 1, messages: 1, events: 1 });
    expect((await create(acme)).number).toBe(2);
  });

  it("isn't made again once it is gone: its number is kept, so the next ticket is still #2", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    await acme.delete(ticket).where(sql`${ticket.id} = ${made!.id}`);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect((await create(acme)).number).toBe(2);
  });

  it("isn't made in a workspace that already has a ticket", async () => {
    await create(acme);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect(await rows(acme)).toMatchObject({ tickets: 1 });
  });

  it("is each workspace's own", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    expect(await makeSampleTicket(bolt, { ownerId: "u-bolt" })).not.toBeNull();
    expect(await rows(bolt)).toMatchObject({ tickets: 1 });
  });

  it("takes a reply like any ticket, which sets it Pending", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    expect(await addMessage(acme, { staffId: "u-aisha" }, made!.id, { kind: "reply", body: "Try the link again.", status: "pending" })).toEqual({ ok: true });
    const open = await getTicket(acme, made!.id);
    expect(open!.status).toBe("pending");
    expect(open!.thread.at(-1)).toMatchObject({ kind: "changed", actorId: "u-aisha", field: "status", from: "new", to: "pending" });
  });
});

describe("the owner finishing onboarding (#90)", () => {
  it("gets the sample ticket to reply to: its customer, its message and when it came", async () => {
    const id = await sampleTicketAfterOnboarding(async () => acme, "u-aisha");
    const [made] = await acme.select().from(ticket);
    expect(id).toBe(made.id);
    expect(await sampleToReply(acme, made.id)).toEqual({
      id: made.id,
      customer: "Sample customer",
      message: expect.objectContaining({
        type: "customer",
        addedBy: null,
        body: expect.stringMatching(/^Hi, this is a sample message so you can try replying\.\n\nI reset my password/),
        at: made.createdAt,
      }),
    });
  });

  it("gets none when the workspace already has a ticket", async () => {
    await create(acme);
    expect(await sampleTicketAfterOnboarding(async () => acme, "u-aisha")).toBeNull();
  });

  it("gets none, and no error, when the sample ticket can't be made", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = async () => {
      throw new Error("no database");
    };
    expect(await sampleTicketAfterOnboarding(down, "u-aisha")).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it("has no ordinary ticket to reply to, nor another workspace's sample, nor something that isn't an ID", async () => {
    const { id } = await create(acme);
    const other = await makeSampleTicket(bolt, { ownerId: "u-bolt" });
    expect(await sampleToReply(acme, id)).toBeNull();
    expect(await sampleToReply(acme, other!.id)).toBeNull();
    expect(await sampleToReply(acme, "1")).toBeNull();
  });
});

describe("a known customer", () => {
  it("is found by email ignoring case, with their name", async () => {
    await create(acme, { name: "Priya Shah" });
    expect(await knownCustomer(acme, "  PRIYA@example.com ")).toMatchObject({ name: "Priya Shah" });
  });

  it("with no name shows their email", async () => {
    await addNameless(acme, "priya@example.com");
    await create(acme);
    expect(await knownCustomer(acme, "priya@example.com")).toMatchObject({ name: "priya@example.com" });
  });

  it("isn't found for a new email, another workspace's customer, or something that isn't an email", async () => {
    await create(acme);
    expect(await knownCustomer(acme, "sam@example.com")).toBeNull();
    expect(await knownCustomer(bolt, "priya@example.com")).toBeNull();
    expect(await knownCustomer(acme, "priya")).toBeNull();
  });
});

describe("changing a ticket (#86)", () => {
  /** Changes a ticket as Aisha (or `as`). */
  const change = (db: WorkspaceDb, id: string, field: TicketChange["field"], value: string, as = "u-aisha") =>
    changeTicket(db, { staffId: as, staff }, id, { field, value });

  const changes = async (id: string) => (await getTicket(acme, id))!.thread.filter((entry) => entry.kind === "changed");
  const updatedAt = async (id: string) => (await getTicket(acme, id))!.updatedAt;

  /** Moves a ticket's updated time an hour back, so a change that moves it shows. */
  const backdate = (id: string) =>
    acme.update(ticket).set({ updatedAt: new Date(Date.now() - 3_600_000) }).where(sql`${ticket.id} = ${id}`);

  it("saves each of status, priority, assignee and subject with one history line of who, before and after", async () => {
    const { id } = await create(acme, { assignee: "" });
    expect(await change(acme, id, "status", "pending")).toEqual({ ok: true, changed: true });
    expect(await change(acme, id, "priority", "urgent", "u-ben")).toEqual({ ok: true, changed: true });
    expect(await change(acme, id, "assignee", "u-ben")).toEqual({ ok: true, changed: true });
    expect(await change(acme, id, "subject", "  Can't sign in after a reset  ")).toEqual({ ok: true, changed: true });
    expect(await change(acme, id, "assignee", "")).toEqual({ ok: true, changed: true });

    expect(await getTicket(acme, id)).toMatchObject({ status: "pending", priority: "urgent", assigneeId: null, subject: "Can't sign in after a reset" });
    expect((await changes(id)).map(({ actorId, field, from, to }) => ({ actorId, field, from, to }))).toEqual([
      { actorId: "u-aisha", field: "status", from: "new", to: "pending" },
      { actorId: "u-ben", field: "priority", from: "normal", to: "urgent" },
      { actorId: "u-aisha", field: "assignee", from: null, to: "u-ben" },
      { actorId: "u-aisha", field: "subject", from: "Can't sign in", to: "Can't sign in after a reset" },
      { actorId: "u-aisha", field: "assignee", from: "u-ben", to: null },
    ]);
    // The thread keeps the message and the "created" line first, oldest first.
    expect((await getTicket(acme, id))!.thread.map((entry) => entry.kind)).toEqual(["message", "created", "changed", "changed", "changed", "changed", "changed"]);
  });

  it("moves the ticket's updated time, so it rises in the inbox, and the line has that time", async () => {
    const one = await create(acme, { subject: "First" });
    const two = await create(acme, { subject: "Second" });
    await backdate(one.id);
    await backdate(two.id);
    await change(acme, one.id, "priority", "high");
    expect((await inboxList(acme, staff)).rows.map((row) => row.subject)).toEqual(["First", "Second"]);
    const [line] = await changes(one.id);
    expect(line.at).toEqual(await updatedAt(one.id));
    expect(Date.now() - line.at.getTime()).toBeLessThan(60_000);
  });

  it("to the value it already has writes nothing and leaves the updated time alone", async () => {
    const { id } = await create(acme, { priority: "high", assignee: "u-ben" });
    await backdate(id);
    const before = await updatedAt(id);
    expect(await change(acme, id, "status", "new")).toEqual({ ok: true, changed: false });
    expect(await change(acme, id, "priority", "high")).toEqual({ ok: true, changed: false });
    expect(await change(acme, id, "assignee", "u-ben")).toEqual({ ok: true, changed: false });
    expect(await change(acme, id, "subject", " Can't sign in ")).toEqual({ ok: true, changed: false });
    expect(await changes(id)).toEqual([]);
    expect(await updatedAt(id)).toEqual(before);
  });

  it("can set Open, Pending, On-hold or Solved at any time, but never New again once it has left New, nor Closed", async () => {
    const { id } = await create(acme);
    expect(await change(acme, id, "status", "closed")).toEqual({ ok: false, status: 400 });
    for (const status of ["solved", "on_hold", "open", "pending", "solved"]) {
      expect(await change(acme, id, "status", status)).toEqual({ ok: true, changed: true });
    }
    expect(await change(acme, id, "status", "new")).toEqual({ ok: false, status: 400 });
    expect(await change(acme, id, "status", "closed")).toEqual({ ok: false, status: 400 });
    expect(await change(acme, id, "status", "waiting")).toEqual({ ok: false, status: 400 });
    expect(await getTicket(acme, id)).toMatchObject({ status: "solved" });
    expect(await changes(id)).toHaveLength(5);
  });

  it("offers New in the status menu only while the ticket is New, and never Closed", () => {
    expect(statusChoices("new")).toEqual(["new", "open", "pending", "on_hold", "solved"]);
    expect(statusChoices("open")).toEqual(["open", "pending", "on_hold", "solved"]);
    expect(statusChoices("solved")).toEqual(["open", "pending", "on_hold", "solved"]);
  });

  it("refuses a subject that is empty or over 250 characters in place, and saves nothing", async () => {
    const { id } = await create(acme);
    expect(await change(acme, id, "subject", "   ")).toEqual({ ok: false, error: "Enter a subject" });
    expect(await change(acme, id, "subject", "s".repeat(251))).toEqual({ ok: false, error: "Use 250 characters or fewer" });
    expect(await change(acme, id, "subject", "s".repeat(250))).toEqual({ ok: true, changed: true });
    expect(await changes(id)).toHaveLength(1);
  });

  it("refuses as a bad request a priority that doesn't exist or an assignee from outside the workspace", async () => {
    const { id } = await create(acme);
    expect(await change(acme, id, "priority", "critical")).toEqual({ ok: false, status: 400 });
    expect(await change(acme, id, "assignee", "u-bolt")).toEqual({ ok: false, status: 400 });
    expect(await changeTicket(acme, { staffId: "u-aisha", staff }, id, { field: "customer" as "status", value: "x" })).toEqual({ ok: false, status: 400 });
    expect(await changes(id)).toEqual([]);
  });

  it("doesn't find another workspace's ticket, or something that isn't an ID", async () => {
    const { id } = await create(acme);
    expect(await change(bolt, id, "status", "open")).toEqual({ ok: false, status: 404 });
    expect(await change(acme, "00000000-0000-4000-8000-000000000000", "status", "open")).toEqual({ ok: false, status: 404 });
    expect(await change(acme, "1", "status", "open")).toEqual({ ok: false, status: 404 });
    expect(await getTicket(acme, id)).toMatchObject({ status: "new" });
  });

  it("gives two changes made at the same moment each its own true before and after", async () => {
    const { id } = await create(acme);
    await Promise.all([change(acme, id, "priority", "high"), change(acme, id, "priority", "urgent", "u-ben")]);
    const lines = await changes(id);
    expect(lines).toHaveLength(2);
    expect(lines[0].from).toBe("normal");
    expect(lines[1].from).toBe(lines[0].to);
    expect((await getTicket(acme, id))!.priority).toBe(lines[1].to);
  });

  it("never changes an earlier history line", async () => {
    const { id } = await create(acme);
    await change(acme, id, "status", "open");
    const first = await acme.select().from(ticketEvent);
    await change(acme, id, "status", "pending");
    await change(acme, id, "subject", "Another subject");
    const after = await acme.select().from(ticketEvent);
    expect(after).toHaveLength(4);
    expect(after).toEqual(expect.arrayContaining(first));
  });
});

describe("replying to a ticket or adding a note (#87)", () => {
  const reply = (id: string, body: string, status = "pending", as = "u-aisha", db = acme) =>
    addMessage(db, { staffId: as }, id, { kind: "reply", body, status });
  const note = (id: string, body: string, as = "u-aisha", db = acme) => addMessage(db, { staffId: as }, id, { kind: "note", body });

  /** The thread after the customer's message and the "created" line. */
  const added = async (id: string) => (await getTicket(acme, id))!.thread.slice(2);
  const backdate = (id: string) =>
    acme.update(ticket).set({ updatedAt: new Date(Date.now() - 3_600_000) }).where(sql`${ticket.id} = ${id}`);

  it("a reply joins the thread, sets the chosen status and writes its history line, all at one time", async () => {
    const { id } = await create(acme);
    await backdate(id);
    expect(await reply(id, "  Try this link.\n\nIt lasts an hour. ", "pending", "u-ben")).toMatchObject({ ok: true });
    const open = (await getTicket(acme, id))!;
    expect(open.status).toBe("pending");
    expect(open.thread[0]).toMatchObject({ kind: "message", type: "customer" });
    expect(await added(id)).toEqual([
      expect.objectContaining({ kind: "message", type: "reply", body: "Try this link.\n\nIt lasts an hour.", addedBy: "u-ben", at: open.updatedAt }),
      expect.objectContaining({ kind: "changed", field: "status", from: "new", to: "pending", actorId: "u-ben", at: open.updatedAt }),
    ]);
    expect(Date.now() - open.updatedAt.getTime()).toBeLessThan(60_000);
  });

  it("a reply that leaves the status as it was adds no history line", async () => {
    const { id } = await create(acme);
    await reply(id, "First", "new");
    expect(await getTicket(acme, id)).toMatchObject({ status: "new" });
    expect((await added(id)).map((entry) => entry.kind)).toEqual(["message"]);
  });

  it("a note joins the thread as a note, leaves the status alone and moves the updated time", async () => {
    const { id } = await create(acme);
    await backdate(id);
    // Even a request that carries a status, which the composer never sends for a note.
    expect(await addMessage(acme, { staffId: "u-ben" }, id, { kind: "note", body: "Known bug", status: "solved" } as NewMessage)).toEqual({ ok: true });
    const open = (await getTicket(acme, id))!;
    expect(open.status).toBe("new");
    expect(await added(id)).toEqual([
      expect.objectContaining({ kind: "message", type: "note", body: "Known bug", addedBy: "u-ben", at: open.updatedAt }),
    ]);
    expect(Date.now() - open.updatedAt.getTime()).toBeLessThan(60_000);
  });

  it("a reply to a Solved ticket sets the status chosen", async () => {
    const { id } = await create(acme);
    await reply(id, "Done", "solved");
    expect(await reply(id, "One more thing", "open")).toMatchObject({ ok: true });
    expect(await getTicket(acme, id)).toMatchObject({ status: "open" });
    expect((await added(id)).at(-1)).toMatchObject({ kind: "changed", from: "solved", to: "open" });
  });

  it("refuses an empty message or one over 20,000 characters in place, and saves nothing", async () => {
    const { id } = await create(acme);
    expect(await reply(id, " \n ")).toEqual({ ok: false, error: "Enter a reply" });
    expect(await note(id, "")).toEqual({ ok: false, error: "Enter a note" });
    expect(await reply(id, "m".repeat(20_001))).toEqual({ ok: false, error: "Keep it under 20,000 characters" });
    expect(await added(id)).toEqual([]);
    expect(await getTicket(acme, id)).toMatchObject({ status: "new" });
    expect(await note(id, "m".repeat(20_000))).toEqual({ ok: true });
  });

  it("refuses as a bad request a status the menu doesn't offer, or a message that is neither, and saves nothing", async () => {
    const { id } = await create(acme);
    expect(await reply(id, "Bye", "closed")).toEqual({ ok: false, status: 400 });
    expect(await addMessage(acme, { staffId: "u-aisha" }, id, { kind: "customer" as "note", body: "Hi" })).toEqual({ ok: false, status: 400 });
    expect(await added(id)).toEqual([]);
    await reply(id, "Hello", "open");
    expect(await reply(id, "Again", "new")).toEqual({ ok: false, status: 400 });
    expect(await added(id)).toHaveLength(2);
  });

  it("doesn't find another workspace's ticket, or something that isn't an ID", async () => {
    const { id } = await create(acme);
    expect(await reply(id, "Hi", "open", "u-bolt", bolt)).toEqual({ ok: false, status: 404 });
    expect(await note("1", "Hi")).toEqual({ ok: false, status: 404 });
    expect(await added(id)).toEqual([]);
  });

  it("that fails part way saves neither the reply nor its status", async () => {
    const { id } = await create(acme);
    await acme.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    await acme.execute(sql`create trigger refuse_events before insert on ticket_event for each row execute function refuse()`);
    await expect(reply(id, "Hi")).rejects.toThrow();
    expect(await added(id)).toEqual([]);
    expect(await getTicket(acme, id)).toMatchObject({ status: "new" });
  });
});

describe("changing a ticket's customer (#88)", () => {
  /** Moves a ticket to another customer as Aisha. */
  const move = (db: WorkspaceDb, id: string, to: ChosenCustomer) => changeCustomer(db, { staffId: "u-aisha" }, id, to);
  const changes = async (id: string) => (await getTicket(acme, id))!.thread.filter((entry) => entry.kind === "changed");

  it("to a known customer moves it, with its message, and adds one history line with both names", async () => {
    const { id } = await create(acme, { name: "Priya Shah" });
    await create(acme, { email: "sam@example.com", name: "Sam Lee" });
    const sam = (await knownCustomer(acme, "sam@example.com"))!;

    expect(await move(acme, id, { customerId: sam.id })).toEqual({ ok: true, changed: true });

    const open = (await getTicket(acme, id))!;
    expect(open.customer).toMatchObject({ id: sam.id, name: "Sam Lee", email: "sam@example.com" });
    const lines = await changes(id);
    expect(lines).toEqual([expect.objectContaining({ actorId: "u-aisha", field: "customer", from: "Priya Shah", to: "Sam Lee" })]);
    expect(lines[0].at).toEqual(open.updatedAt);
    expect((await inboxList(acme, staff)).rows[0]).toMatchObject({ id, customer: { name: "Sam Lee" } });
    // Nothing of the ticket still points at the customer it was logged under by mistake.
    const messages = await acme.select().from(message).where(sql`${message.ticketId} = ${id}`);
    expect(messages.map((m) => m.customerId)).toEqual([sam.id]);
  });

  it("by a known email, ignoring case, uses that customer and leaves their name alone", async () => {
    const { id } = await create(acme);
    await create(acme, { email: "sam@example.com", name: "Sam Lee" });
    expect(await move(acme, id, { email: " SAM@Example.com ", name: "Someone else" })).toEqual({ ok: true, changed: true });
    expect((await getTicket(acme, id))!.customer).toMatchObject({ name: "Sam Lee", email: "sam@example.com" });
    expect((await rows(acme)).customers).toBe(2);
  });

  it("to a new email adds that customer with their name; a customer with no name is their email in the line", async () => {
    await addNameless(acme, "priya@example.com");
    const { id } = await create(acme);
    expect(await move(acme, id, { email: "Sam@Example.com", name: " Sam Lee " })).toEqual({ ok: true, changed: true });
    expect((await getTicket(acme, id))!.customer).toMatchObject({ name: "Sam Lee", email: "sam@example.com" });
    expect(await changes(id)).toEqual([expect.objectContaining({ from: "priya@example.com", to: "Sam Lee" })]);
  });

  it("to the customer it already has changes nothing", async () => {
    const { id } = await create(acme, { name: "Priya Shah" });
    const before = await getTicket(acme, id);
    expect(await move(acme, id, { email: "PRIYA@example.com", name: "" })).toEqual({ ok: true, changed: false });
    expect(await move(acme, id, { customerId: before!.customer.id })).toEqual({ ok: true, changed: false });
    expect(await getTicket(acme, id)).toEqual(before);
  });

  it("refuses an email that isn't one, or a new customer's name that is empty or over 101 characters, and saves nothing", async () => {
    const { id } = await create(acme);
    const before = await rows(acme);
    expect(await move(acme, id, { email: "sam", name: "" })).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
    expect(await move(acme, id, { email: "sam@example.com", name: " " })).toEqual({
      ok: false,
      fieldErrors: { name: "Enter the customer's name" },
    });
    expect(await move(acme, id, { email: "sam@example.com", name: "n".repeat(102) })).toEqual({
      ok: false,
      fieldErrors: { name: "Use 100 characters or fewer" },
    });
    expect(await rows(acme)).toEqual(before);
  });

  it("refuses as a bad request another workspace's customer, or something that isn't an ID", async () => {
    const { id } = await create(acme);
    await create(bolt, { email: "bolt-customer@example.com", assignee: "" });
    const theirs = (await knownCustomer(bolt, "bolt-customer@example.com"))!;
    expect(await move(acme, id, { customerId: theirs.id })).toEqual({ ok: false, status: 400 });
    expect(await move(acme, id, { customerId: "1" })).toEqual({ ok: false, status: 400 });
    expect((await getTicket(acme, id))!.customer.email).toBe("priya@example.com");
    expect(await changes(id)).toEqual([]);
  });

  it("doesn't find another workspace's ticket, and adds no customer for it", async () => {
    const { id } = await create(acme);
    expect(await move(bolt, id, { email: "sam@example.com", name: "Sam Lee" })).toEqual({ ok: false, status: 404 });
    expect(await move(acme, "1", { email: "sam@example.com", name: "Sam Lee" })).toEqual({ ok: false, status: 404 });
    expect((await rows(bolt)).customers).toBe(0);
  });
});

describe("the customer panel (#88)", () => {
  it("lists the customer's other tickets, most recently updated first, Solved ones too, without the open one", async () => {
    const one = await create(acme, { subject: "First" });
    const open = await create(acme, { subject: "Open" });
    const three = await create(acme, { subject: "Third" });
    await create(acme, { subject: "Someone else's", email: "sam@example.com" });
    await changeTicket(acme, { staffId: "u-aisha", staff }, one.id, { field: "status", value: "solved" });

    const others = await otherTickets(acme, (await getTicket(acme, open.id))!);
    expect(others).toEqual([
      { id: one.id, number: 1, subject: "First", status: "solved", updatedAt: expect.any(Date) },
      { id: three.id, number: 3, subject: "Third", status: "new", updatedAt: expect.any(Date) },
    ]);
  });

  it("has no other tickets for a customer with only this one", async () => {
    const { id } = await create(acme);
    expect(await otherTickets(acme, (await getTicket(acme, id))!)).toEqual([]);
  });

  it("has the customer's phone, when they have one", async () => {
    const { id } = await create(acme);
    expect((await getTicket(acme, id))!.customer.phone).toBeNull();
    await acme.update(customer).set({ phone: "+442079460000" });
    expect((await getTicket(acme, id))!.customer.phone).toBe("+442079460000");
  });
});

describe("a customer's tickets", () => {
  it("are all theirs and no one else's, whatever their status, the newest first", async () => {
    const one = await create(acme, { subject: "First", name: "Priya Shah" });
    await create(acme, { subject: "Someone else's", email: "sam@example.com" });
    const three = await create(acme, { subject: "Third", email: "PRIYA@example.com" });
    const four = await create(acme, { subject: "Fourth" });
    // The oldest one changes last: it still comes last.
    await changeTicket(acme, { staffId: "u-aisha", staff }, one.id, { field: "status", value: "solved" });

    const { customerId } = (await getTicket(acme, one.id))!;
    expect(await customerTickets(acme, customerId)).toEqual([
      { id: four.id, number: 4, subject: "Fourth", status: "new", updatedAt: expect.any(Date) },
      { id: three.id, number: 3, subject: "Third", status: "new", updatedAt: expect.any(Date) },
      { id: one.id, number: 1, subject: "First", status: "solved", updatedAt: expect.any(Date) },
    ]);
    // Another workspace's database hasn't got them.
    expect(await customerTickets(bolt, customerId)).toEqual([]);
  });

  it("follow a ticket that is moved to another customer", async () => {
    const { id } = await create(acme);
    const { customerId } = (await getTicket(acme, id))!;
    await changeCustomer(acme, { staffId: "u-aisha" }, id, { email: "sam@example.com", name: "Sam Lee" });
    expect(await customerTickets(acme, customerId)).toEqual([]);
    expect(await customerTickets(acme, (await getTicket(acme, id))!.customerId)).toHaveLength(1);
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

describe("deleting and restoring a ticket (#92)", () => {
  const owner = { staffId: "u-aisha", role: "owner" };
  const aisha = { staffId: "u-aisha", staff: [{ id: "u-aisha", name: "Aisha Khan" }] };
  const days = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000 + 60_000);

  it("then restoring leaves it as it was, with a 'deleted' and a 'restored' line of who and when", async () => {
    const { id } = await create(acme, { priority: "high" });
    await addMessage(acme, aisha, id, { kind: "reply", body: "Try again now.", status: "on_hold" });
    const before = (await getTicket(acme, id))!;
    expect(await deleteTicket(acme, owner, id)).toEqual({ ok: true });
    expect(await getTicket(acme, id)).toBeNull();
    expect(await restoreTicket(acme, owner, id)).toEqual({ ok: true });
    const { thread, ...after } = (await getTicket(acme, id))!;
    const { thread: threadBefore, ...ticketBefore } = before;
    expect(after).toEqual(ticketBefore);
    expect(thread.slice(0, threadBefore.length)).toEqual(threadBefore);
    expect(thread.slice(threadBefore.length)).toEqual([
      { kind: "deleted", id: expect.any(String), actorId: "u-aisha", at: expect.any(Date) },
      { kind: "restored", id: expect.any(String), actorId: "u-aisha", at: expect.any(Date) },
    ]);
  });

  it("twice, or restoring one that isn't deleted, changes nothing and adds no line", async () => {
    const { id } = await create(acme);
    expect(await restoreTicket(acme, owner, id)).toEqual({ ok: true });
    await Promise.all([deleteTicket(acme, owner, id), deleteTicket(acme, owner, id)]);
    await Promise.all([restoreTicket(acme, owner, id), restoreTicket(acme, owner, id)]);
    expect((await getTicket(acme, id))!.thread.map((entry) => entry.kind)).toEqual(["message", "created", "deleted", "restored"]);
  });

  it("is refused for anyone but the owner, and changes nothing", async () => {
    const { id } = await create(acme);
    for (const role of ["admin", "member", ""]) {
      expect(await deleteTicket(acme, { staffId: "u-ben", role }, id)).toEqual({ ok: false, status: 403 });
    }
    expect(await getTicket(acme, id)).not.toBeNull();
    await deleteTicket(acme, owner, id);
    expect(await restoreTicket(acme, { staffId: "u-ben", role: "member" }, id)).toEqual({ ok: false, status: 403 });
    expect(await getTicket(acme, id)).toBeNull();
  });

  it("doesn't find another workspace's ticket, or something that isn't an ID", async () => {
    const { id } = await create(bolt);
    for (const wrong of [id, "nope"]) {
      expect(await deleteTicket(acme, owner, wrong)).toEqual({ ok: false, status: 404 });
      expect(await restoreTicket(acme, owner, wrong)).toEqual({ ok: false, status: 404 });
      expect(await deletedTicket(acme, wrong)).toBeNull();
    }
    expect(await getTicket(bolt, id)).not.toBeNull();
  });

  it("counts the days left: 30 on day 0, 29 on day 1, 1 on day 29, and says when they are up", async () => {
    const { id, number } = await create(acme);
    expect(await deletedTicket(acme, id)).toBeNull();
    await deleteTicket(acme, owner, id);
    const [{ deletedAt }] = await acme.select({ deletedAt: ticket.deletedAt }).from(ticket);
    const goneAt = new Date(deletedAt!.getTime() + 30 * 24 * 60 * 60 * 1000);
    for (const [day, daysLeft] of [[0, 30], [1, 29], [29, 1]]) {
      expect(await deletedTicket(acme, id, days(day)), `day ${day}`).toEqual({ id, number, daysLeft, goneAt });
      expect((await inboxList(acme, staff, { status: "deleted" }, days(day))).rows[0].goneAt, `day ${day}`).toEqual(goneAt);
    }
  });

  it("is over after 30 days: it leaves Deleted tickets and can't be restored, before the daily job erases it (#93)", async () => {
    const { id } = await create(acme);
    await deleteTicket(acme, owner, id);
    expect(await deletedTicket(acme, id, days(30))).toBeNull();
    expect(await inboxList(acme, staff, { status: "deleted" }, days(30))).toMatchObject({ rows: [], total: 0 });
    expect(await restoreTicket(acme, owner, id, days(30))).toEqual({ ok: false, status: 404 });
    expect(await getTicket(acme, id)).toBeNull();
    expect(await restoreTicket(acme, owner, id, days(29))).toEqual({ ok: true });
  });

  it("erases for good only what was deleted 30 days ago, with its messages and history; its customer stays (#93)", async () => {
    const gone = await create(acme, { email: "sam@example.com", name: "Sam Lee" });
    await addMessage(acme, aisha, gone.id, { kind: "note", body: "Check the depot." });
    const kept = await create(acme);
    await deleteTicket(acme, owner, gone.id);
    expect(await eraseDeletedTickets(acme, days(29))).toBe(0);
    expect(await eraseDeletedTickets(acme, days(30))).toBe(1);
    expect(await eraseDeletedTickets(acme, days(30))).toBe(0);

    expect((await acme.select().from(ticket)).map((t) => t.id)).toEqual([kept.id]);
    expect((await acme.select().from(message)).map((m) => m.ticketId)).toEqual([kept.id]);
    expect((await acme.select().from(ticketEvent)).map((e) => e.ticketId)).toEqual([kept.id]);
    expect((await acme.select().from(customer)).map((c) => c.email).sort()).toEqual(["priya@example.com", "sam@example.com"]);
    expect(await restoreTicket(acme, owner, gone.id)).toEqual({ ok: false, status: 404 });
  });

  it("never gives an erased ticket's number again, even when it was the highest (#93)", async () => {
    await create(acme);
    const { id } = await create(acme);
    await deleteTicket(acme, owner, id);
    expect(await eraseDeletedTickets(acme, days(30))).toBe(1);
    expect((await create(acme)).number).toBe(3);
  });

  it("refuses a reply, a note or a change to it until it is restored, and saves nothing", async () => {
    const { id } = await create(acme);
    await create(acme, { email: "sam@example.com", name: "Sam Lee" });
    await deleteTicket(acme, owner, id);
    const before = await rows(acme);
    const refused = { ok: false, error: "This ticket was deleted. Restore it to add this." };
    expect(await addMessage(acme, aisha, id, { kind: "reply", body: "Hello", status: "pending" })).toEqual(refused);
    expect(await addMessage(acme, aisha, id, { kind: "note", body: "Hello" })).toEqual(refused);
    for (const change of [
      { field: "status", value: "open" },
      { field: "priority", value: "urgent" },
      { field: "assignee", value: "" },
      { field: "subject", value: "New subject" },
    ] as TicketChange[]) {
      expect(await changeTicket(acme, aisha, id, change), change.field).toEqual({ ok: false, status: 410 });
    }
    expect(await changeCustomer(acme, aisha, id, { email: "zoe@example.com", name: "Zoe Adams" })).toEqual({ ok: false, status: 410 });
    expect(await rows(acme)).toEqual(before);
    await restoreTicket(acme, owner, id);
    expect(await getTicket(acme, id)).toMatchObject({ status: "new", priority: "normal", subject: blank.subject, customer: { name: "Priya Shah" } });
    expect(await addMessage(acme, aisha, id, { kind: "note", body: "Hello" })).toEqual({ ok: true });
  });

  it("keeps its number: the next ticket never takes it, even when it was the highest", async () => {
    await create(acme);
    const { id } = await create(acme);
    await deleteTicket(acme, owner, id);
    expect((await create(acme)).number).toBe(3);
    await restoreTicket(acme, owner, id);
    expect((await getTicket(acme, id))!.number).toBe(2);
  });

  it("hides it from the inbox under every status, the customer page and the customer panel, until it is restored", async () => {
    const { id } = await create(acme, { subject: "Deleted" });
    const other = await create(acme, { subject: "Kept" });
    const open = (await getTicket(acme, other.id))!;
    /** Where the ticket shows: each inbox status, the customer page, the panel beside their other ticket. */
    const seen = async (status: string) => {
      const listed = await inboxList(acme, staff, { status });
      return {
        inbox: listed.rows.some((row) => row.id === id),
        counted: listed.total,
        page: (await customerTickets(acme, open.customerId)).some((t) => t.id === id),
        panel: (await otherTickets(acme, open)).some((t) => t.id === id),
      };
    };
    for (const status of ["new", "open", "pending", "on-hold", "solved"]) {
      const value = status.replace("-", "_");
      if (value !== "new") await changeTicket(acme, aisha, id, { field: "status", value });
      const shown = await seen(status);
      expect(shown, status).toMatchObject({ inbox: true, page: true, panel: true });
      await deleteTicket(acme, owner, id);
      expect(await seen(status), status).toEqual({ inbox: false, counted: shown.counted - 1, page: false, panel: false });
      expect((await inboxList(acme, staff)).rows.map((row) => row.subject), status).toEqual(["Kept"]);
      await restoreTicket(acme, owner, id);
      expect(await seen(status), status).toEqual(shown);
    }
  });

  it("lists deleted tickets, and only those, the last deleted first whatever sort is asked for", async () => {
    const made = [];
    for (const subject of ["One", "Two", "Three", "Four"]) made.push(await create(acme, { subject }));
    for (const i of [1, 2, 0]) {
      await deleteTicket(acme, owner, made[i].id);
      await new Promise((later) => setTimeout(later, 5)); // the in-memory clock ticks in milliseconds
    }
    for (const sort of [undefined, "number"]) {
      const list = await inboxList(acme, staff, { status: "deleted", sort });
      expect(list.rows.map((row) => row.subject)).toEqual(["One", "Three", "Two"]);
      expect(list).toMatchObject({ status: "deleted", sort: sort ?? "updated", total: 3, previous: null, next: null });
      expect(list.rows[0]).toMatchObject({ number: 1, customer: { name: "Priya Shah" }, goneAt: expect.any(Date) });
    }
    expect((await inboxList(bolt, staff, { status: "deleted" })).rows).toEqual([]);
  });

  it("the only ticket leaves an inbox with no tickets", async () => {
    const { id } = await create(acme);
    await deleteTicket(acme, owner, id);
    expect(await inboxList(acme, staff)).toMatchObject({ total: 0, anyTickets: false });
  });

  it("the sample ticket takes it from 'Reply to a sample ticket'", async () => {
    const sample = (await makeSampleTicket(acme, { ownerId: "u-aisha" }))!;
    await deleteTicket(acme, owner, sample.id);
    expect(await sampleToReply(acme, sample.id)).toBeNull();
  });
});

describe("the inbox", () => {
  /** Sets a ticket's fields directly, by its number: the state a sort or filter starts from. */
  const set = (number: number, values: Partial<typeof ticket.$inferInsert>) =>
    acme.update(ticket).set(values).where(sql`${ticket.number} = ${number}`);
  /** The numbers of the tickets a list shows, in its order. */
  const numbers = async (asked: Parameters<typeof inboxList>[2] = {}) => (await inboxList(acme, staff, asked)).rows.map((row) => row.number);

  it("lists the workspace's tickets, most recently updated first, with their customer", async () => {
    await addNameless(acme, "sam@example.com");
    const one = await create(acme, { subject: "First", name: "Priya Shah" });
    const two = await create(acme, { subject: "Second", email: "sam@example.com" });
    await acme.update(ticket).set({ updatedAt: new Date(Date.now() + 60_000) }).where(sql`${ticket.id} = ${one.id}`);
    const list = await inboxList(acme, staff);
    expect(list.rows).toEqual([
      expect.objectContaining({ id: one.id, number: 1, subject: "First", status: "new", customer: { name: "Priya Shah", email: "priya@example.com" } }),
      expect.objectContaining({ id: two.id, number: 2, subject: "Second", customer: { name: null, email: "sam@example.com" } }),
    ]);
    expect(list).toMatchObject({ status: null, sort: "updated", page: 1, from: 1, to: 2, total: 2, previous: null, next: null, anyTickets: true });
    expect(await inboxList(bolt, [])).toMatchObject({ rows: [], from: 0, to: 0, total: 0, anyTickets: false });
  });

  it("leaves Solved tickets out of All statuses, and shows one status alone when it is chosen", async () => {
    for (let n = 1; n <= 6; n++) await create(acme);
    const statuses = ["new", "open", "pending", "on_hold", "solved", "closed"] as const;
    for (const [i, status] of statuses.entries()) await set(i + 1, { status });

    expect((await numbers()).sort()).toEqual([1, 2, 3, 4]);
    expect(await numbers({ status: "new" })).toEqual([1]);
    expect(await numbers({ status: "open" })).toEqual([2]);
    expect(await numbers({ status: "pending" })).toEqual([3]);
    expect(await numbers({ status: "on-hold" })).toEqual([4]);
    expect(await numbers({ status: "solved" })).toEqual([5]);
    expect(await inboxList(acme, staff, { status: "solved" })).toMatchObject({ status: "solved", total: 1 });
  });

  it("tells an inbox with no tickets at all from one whose tickets are all solved or in another status", async () => {
    expect(await inboxList(acme, staff, { status: "on-hold" })).toMatchObject({ rows: [], total: 0, anyTickets: false });
    await create(acme);
    await set(1, { status: "solved" });
    expect(await inboxList(acme, staff)).toMatchObject({ rows: [], status: null, total: 0, from: 0, to: 0, anyTickets: true });
    expect(await inboxList(acme, staff, { status: "on-hold" })).toMatchObject({ rows: [], status: "on_hold", total: 0, anyTickets: true });
  });

  describe("sorted", () => {
    // Six tickets, numbered 1 to 6 as made. Updated: 3 newest, then 1, then the rest together.
    beforeEach(async () => {
      const at = (minutes: number) => new Date(Date.UTC(2026, 11, 23, 9, minutes));
      await create(acme, { email: "zoe@example.com", name: "Zoe Adams" });
      await addNameless(acme, "adam@example.com");
      await create(acme, { email: "adam@example.com", name: "" });
      await create(acme, { email: "ben@example.com", name: "ben carter" });
      await create(acme, { email: "zoe@example.com" });
      await create(acme, { email: "carla@example.com", name: "Carla Diaz" });
      await create(acme, { email: "adam@example.com" });
      await set(1, { updatedAt: at(20), priority: "normal", status: "pending", assigneeId: "u-ben" });
      await set(2, { updatedAt: at(10), priority: "urgent", status: "new", assigneeId: null });
      await set(3, { updatedAt: at(30), priority: "low", status: "solved", assigneeId: "u-aisha" });
      await set(4, { updatedAt: at(10), priority: "high", status: "open", assigneeId: "u-gone" });
      await set(5, { updatedAt: at(10), priority: "urgent", status: "on_hold", assigneeId: "u-aisha" });
      await set(6, { updatedAt: at(10), priority: "normal", status: "pending", assigneeId: null });
    });
    const all = { status: undefined };

    it("by updated, newest first, unless another sort is chosen", async () => {
      expect(await numbers()).toEqual([1, 6, 5, 4, 2]);
      expect(await numbers({ sort: "updated" })).toEqual([1, 6, 5, 4, 2]);
      expect(await numbers({ sort: "updated", status: "solved" })).toEqual([3]);
    });

    it("by priority, Urgent first", async () => {
      expect(await numbers({ ...all, sort: "priority" })).toEqual([5, 2, 4, 6, 1]);
    });

    it("by requester, A to Z ignoring case, by their email when they have no name", async () => {
      // adam@example.com (2, 6), ben carter (3, solved), Carla Diaz (5), Zoe Adams (1, 4).
      expect(await numbers({ sort: "requester" })).toEqual([6, 2, 5, 4, 1]);
      expect(await numbers({ sort: "requester", status: "solved" })).toEqual([3]);
    });

    it("by status, New to Solved", async () => {
      expect(await numbers({ sort: "status" })).toEqual([2, 4, 6, 1, 5]);
    });

    it("by assignee, Unassigned first, then A to Z by name, then anyone no longer on the staff", async () => {
      // Unassigned (2, 6), Aisha Khan (5), Ben Ode (1), a former staff member (4).
      expect(await numbers({ sort: "assignee" })).toEqual([6, 2, 5, 1, 4]);
    });

    it("by number, newest first", async () => {
      expect(await numbers({ sort: "number" })).toEqual([6, 5, 4, 2, 1]);
    });

    it("by the default for a status or a sort the inbox hasn't got", async () => {
      expect(await inboxList(acme, staff, { status: "closed", sort: "subject" })).toMatchObject({ status: null, sort: "updated", total: 5 });
      expect(await numbers({ status: "on_hold", sort: "PRIORITY" })).toEqual([1, 6, 5, 4, 2]);
      expect(await numbers({ status: "", sort: "" })).toEqual([1, 6, 5, 4, 2]);
    });
  });

  describe("with 51 tickets", () => {
    beforeEach(async () => {
      // Ticket 1 as the app makes it, then 50 more rows like it at once, each a minute newer.
      const first = await create(acme);
      const [{ customerId, updatedAt }] = await acme.select().from(ticket);
      const made = (n: number) => new Date(updatedAt.getTime() + n * 60_000);
      await acme.insert(ticket).values(
        Array.from({ length: 50 }, (_, i) => ({ number: i + 2, subject: `Ticket ${i + 2}`, customerId, createdBy: "u-aisha", createdAt: made(i + 2), updatedAt: made(i + 2) })),
      );
      expect(first.number).toBe(1);
      // Everything Normal but the oldest, which is Low: last by priority, on a page of its own.
      await set(1, { priority: "low" });
      await set(30, { priority: "urgent" });
    });

    it("shows 50 to a page, with Previous and Next only where they go somewhere", async () => {
      const first = await inboxList(acme, staff);
      expect(first).toMatchObject({ page: 1, from: 1, to: 50, total: 51, previous: null, next: 2 });
      expect(first.rows).toHaveLength(50);
      const second = await inboxList(acme, staff, { page: "2" });
      expect(second).toMatchObject({ page: 2, from: 51, to: 51, total: 51, previous: 1, next: null });
      expect(second.rows).toHaveLength(1);
    });

    it("keeps the sort's order, tie-break included, from one page to the next", async () => {
      const first = await numbers({ sort: "priority" });
      expect(first.slice(0, 3)).toEqual([30, 51, 50]);
      expect(first.at(-1)).toBe(2);
      expect(await numbers({ sort: "priority", page: "2" })).toEqual([1]);
      expect(await numbers({ sort: "number", page: "2" })).toEqual([1]);
    });

    it("counts and pages only the chosen status", async () => {
      await set(7, { status: "solved" });
      expect(await inboxList(acme, staff)).toMatchObject({ from: 1, to: 50, total: 50, next: null });
      expect(await inboxList(acme, staff, { status: "solved", page: "2" })).toMatchObject({ page: 1, from: 1, to: 1, total: 1 });
    });

    it("shows the first page for a page that isn't a number, and the last for one past the end", async () => {
      for (const page of ["0", "-1", "1.5", "two", ""]) expect(await inboxList(acme, staff, { page })).toMatchObject({ page: 1, from: 1 });
      expect(await inboxList(acme, staff, { page: "99" })).toMatchObject({ page: 2, from: 51, to: 51 });
    });
  });
});

describe("an inbox link", () => {
  it("leaves out what is the default, and carries the open ticket, status, sort and page", () => {
    expect(inboxHref({ status: null, sort: "updated" })).toBe("/inbox");
    expect(inboxHref({ status: null, sort: "updated", page: 1 }, "t-1")).toBe("/inbox/t-1");
    expect(inboxHref({ status: "on_hold", sort: "priority", page: 2 }, "t-1")).toBe("/inbox/t-1?status=on-hold&sort=priority&page=2");
    expect(inboxHref({ status: "solved", sort: "updated" })).toBe("/inbox?status=solved");
  });

  it("carries a search beside the status, sort and page it goes back to, and a customer found by one (#91)", () => {
    expect(inboxHref({ status: "open", sort: "number", page: 2, q: "50% off & more" }, "t-1")).toBe("/inbox/t-1?status=open&sort=number&page=2&q=50%25+off+%26+more");
    expect(inboxHref({ status: null, sort: "updated", q: "refund" }, { customer: "c-1" })).toBe("/inbox/customers/c-1?q=refund");
    expect(inboxHref({ status: null, sort: "updated", q: "" })).toBe("/inbox");
  });

  it("carries Deleted tickets, and the sort to go back to (#92)", () => {
    expect(inboxHref({ status: "deleted", sort: "number" })).toBe("/inbox?status=deleted&sort=number");
    expect(inboxView({ status: "deleted" })).toEqual({ status: "deleted", sort: "updated" });
    expect(inboxHref({ status: "held", sort: "number", page: 2 }, { held: "h-1" })).toBe("/inbox/held/h-1?status=held&sort=number&page=2");
    expect(inboxView({ status: "held" })).toEqual({ status: null, sort: "updated" });
  });

  it("is read back as the same status and sort", () => {
    expect(inboxView({ status: "on-hold", sort: "priority" })).toEqual({ status: "on_hold", sort: "priority" });
    expect(inboxView({})).toEqual({ status: null, sort: "updated" });
  });
});

describe("times on a ticket, in the workspace's time zone", () => {
  const now = new Date("2026-12-23T15:00:00Z");

  it("in a row and in the thread show the day, month, year and time, as Your recent sign-ins does", () => {
    expect(ticketTime(new Date("2026-12-23T09:31:00Z"), "Europe/London")).toBe("23 Dec 2026, 09:31");
    expect(ticketTime(new Date("2026-12-23T09:31:00Z"), "Asia/Kolkata")).toBe("23 Dec 2026, 15:01");
    expect(ticketTime(new Date("2025-06-21T09:31:00Z"), "Europe/London")).toBe("21 Jun 2025, 10:31");
  });

  it("give the day a ticket was created in its header", () => {
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Europe/London", now)).toBe("21 Dec");
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Asia/Tokyo", now)).toBe("22 Dec");
    expect(ticketDate(new Date("2025-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec 2025");
  });
});
