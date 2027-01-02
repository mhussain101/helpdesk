// A ticket's customer (#88): changing it, and their other tickets.
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { customer, message } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { knownCustomer } from "@/features/customers/customers";
import { customerTickets, otherTickets } from "./customer-tickets";
import { inboxList } from "./inbox-list";
import { getTicket } from "./open-ticket";
import { changeCustomer, changeTicket, type ChosenCustomer } from "./staff-changes";
import { acme, bolt, cleanAcmeEachTest, staff } from "@/test/acme";
import { addNameless, AISHA_BEN_AND_BOLT, create, rows } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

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
      { id: four.id, number: 4, subject: "Fourth", status: "new", cc: false, updatedAt: expect.any(Date) },
      { id: three.id, number: 3, subject: "Third", status: "new", cc: false, updatedAt: expect.any(Date) },
      { id: one.id, number: 1, subject: "First", status: "solved", cc: false, updatedAt: expect.any(Date) },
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
