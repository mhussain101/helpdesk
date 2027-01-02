// Deleting, restoring and erasing tickets (#92, #93).
import { describe, expect, it } from "vitest";
import { customer, message, ticket, ticketEvent } from "@/db/workspace-schema";
import { testFiles } from "@/test/files";
import { customerTickets, otherTickets } from "./customer-tickets";
import { deletedTicket, deleteTicket, eraseDeletedTickets, restoreTicket } from "./deleted-tickets";
import { inboxList } from "./inbox-list";
import { getTicket } from "./open-ticket";
import { makeSampleTicket } from "./sample-ticket";
import { sampleToReply } from "./sample-to-reply";
import { addMessage, changeCustomer, changeTicket, type TicketChange } from "./staff-changes";
import { acme, bolt, cleanAcmeEachTest, staff } from "@/test/acme";
import { AISHA_BEN_AND_BOLT, blank, create, rows } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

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
      expect(await deletedTicket(acme, id, days(day)), `day ${day}`).toEqual({ id, number, daysLeft, goneAt, spam: false, suspended: null });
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
    expect(await eraseDeletedTickets(acme, testFiles("w-acme"), days(29))).toBe(0);
    expect(await eraseDeletedTickets(acme, testFiles("w-acme"), days(30))).toBe(1);
    expect(await eraseDeletedTickets(acme, testFiles("w-acme"), days(30))).toBe(0);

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
    expect(await eraseDeletedTickets(acme, testFiles("w-acme"), days(30))).toBe(1);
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
