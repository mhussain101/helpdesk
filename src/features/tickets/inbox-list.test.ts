// The inbox: its list, sorts, pages and links.
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { ticket } from "@/db/workspace-schema";
import { inboxList } from "./inbox-list";
import { inboxHref, inboxView } from "./inbox-view";
import { acme, bolt, cleanAcmeEachTest, staff } from "@/test/acme";
import { addNameless, AISHA_BEN_AND_BOLT, backdate, create } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

describe("the inbox", () => {
  /** Sets a ticket's fields directly, by its number: the state a sort or filter starts from. Its updated time is backdate's. */
  const set = (number: number, values: Partial<Pick<typeof ticket.$inferInsert, "status" | "priority" | "assigneeId">>) =>
    acme.update(ticket).set(values).where(sql`${ticket.number} = ${number}`);
  /** The numbers of the tickets a list shows, in its order. */
  const numbers = async (asked: Parameters<typeof inboxList>[2] = {}) => (await inboxList(acme, staff, asked)).rows.map((row) => row.number);

  it("lists the workspace's tickets, most recently updated first, with their customer", async () => {
    await addNameless(acme, "sam@example.com");
    const one = await create(acme, { subject: "First", name: "Priya Shah" });
    const two = await create(acme, { subject: "Second", email: "sam@example.com" });
    await backdate(acme, two.id);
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
      await addNameless(acme, "adam@example.com");
      const made = [
        await create(acme, { email: "zoe@example.com", name: "Zoe Adams" }),
        await create(acme, { email: "adam@example.com", name: "" }),
        await create(acme, { email: "ben@example.com", name: "ben carter" }),
        await create(acme, { email: "zoe@example.com" }),
        await create(acme, { email: "carla@example.com", name: "Carla Diaz" }),
        await create(acme, { email: "adam@example.com" }),
      ];
      for (const [i, minutes] of [20, 10, 30, 10, 10, 10].entries()) await backdate(acme, made[i].id, at(minutes));
      await set(1, { priority: "normal", status: "pending", assigneeId: "u-ben" });
      await set(2, { priority: "urgent", status: "new", assigneeId: null });
      await set(3, { priority: "low", status: "solved", assigneeId: "u-aisha" });
      await set(4, { priority: "high", status: "open", assigneeId: "u-gone" });
      await set(5, { priority: "urgent", status: "on_hold", assigneeId: "u-aisha" });
      await set(6, { priority: "normal", status: "pending", assigneeId: null });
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
