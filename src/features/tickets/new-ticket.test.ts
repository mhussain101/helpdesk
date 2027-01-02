// Making a ticket (#84, baseline §1d).
import { sql } from "drizzle-orm";
import { describe, expect, it, onTestFinished } from "vitest";
import { ticketCounter } from "@/db/workspace-schema";
import { createTicket } from "./new-ticket";
import { getTicket } from "./open-ticket";
import { acme, bolt, cleanAcmeEachTest, staff } from "@/test/acme";
import { AISHA_BEN_AND_BOLT, blank, create, rows } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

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
