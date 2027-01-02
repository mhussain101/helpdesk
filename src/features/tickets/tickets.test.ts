// Tickets (#84, baseline §1d): creating, opening, changing and answering them.
import { sql } from "drizzle-orm";
import { describe, expect, it, onTestFinished } from "vitest";
import { ticketCounter } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { addMessage, changeTicket, createTicket, type TicketChange, getTicket, inboxList, knownCustomer, ticketDate, ticketTime, type NewMessage } from "./tickets";
import { statusChoices } from "./labels";
import { acme, bolt, cleanAcmeEachTest, staff } from "@/test/acme";
import { addNameless, AISHA_BEN_AND_BOLT, backdate, blank, create, rows } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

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
    onTestFinished(async () => void (await acme.execute(sql`drop function refuse cascade`)));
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
    await backdate(acme, one.id);
    await backdate(acme, two.id);
    await change(acme, one.id, "priority", "high");
    expect((await inboxList(acme, staff)).rows.map((row) => row.subject)).toEqual(["First", "Second"]);
    const [line] = await changes(one.id);
    expect(line.at).toEqual(await updatedAt(one.id));
    expect(Date.now() - line.at.getTime()).toBeLessThan(60_000);
  });

  it("to the value it already has writes nothing and leaves the updated time alone", async () => {
    const { id } = await create(acme, { priority: "high", assignee: "u-ben" });
    await backdate(acme, id);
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
    const first = (await getTicket(acme, id))!.thread;
    await change(acme, id, "status", "pending");
    await change(acme, id, "subject", "Another subject");
    const after = (await getTicket(acme, id))!.thread;
    expect(after).toHaveLength(first.length + 2);
    expect(after.slice(0, first.length)).toEqual(first);
  });
});

describe("replying to a ticket or adding a note (#87)", () => {
  const reply = (id: string, body: string, status = "pending", as = "u-aisha", db = acme) =>
    addMessage(db, { staffId: as }, id, { kind: "reply", body, status });
  const note = (id: string, body: string, as = "u-aisha", db = acme) => addMessage(db, { staffId: as }, id, { kind: "note", body });

  /** The thread after the customer's message and the "created" line. */
  const added = async (id: string) => (await getTicket(acme, id))!.thread.slice(2);

  it("a reply joins the thread, sets the chosen status and writes its history line, all at one time", async () => {
    const { id } = await create(acme);
    await backdate(acme, id);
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
    await backdate(acme, id);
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
  });

  it("refuses in place a reply that would set New once the ticket has left it, and saves nothing (#367)", async () => {
    const { id } = await create(acme);
    await reply(id, "Hello", "open");
    const before = (await getTicket(acme, id))!;
    expect(await reply(id, "A long answer", "new")).toEqual({ ok: false, statusError: "This ticket is no longer New. Check the status and send again." });
    expect(await getTicket(acme, id)).toEqual(before);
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
    onTestFinished(async () => void (await acme.execute(sql`drop function refuse cascade`)));
    await acme.execute(sql`create trigger refuse_events before insert on ticket_event for each row execute function refuse()`);
    await expect(reply(id, "Hi")).rejects.toThrow();
    expect(await added(id)).toEqual([]);
    expect(await getTicket(acme, id)).toMatchObject({ status: "new" });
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
