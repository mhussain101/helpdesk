// What the inbox shows (#311), decided for its screen: what is open, where to go instead, the menus, the empty messages and the links.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { customer, customerLogin, heldMessage, message, supportAddress, ticket, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { deleteHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { openStaffWorkspace } from "@/features/workspaces/workspaces";
import { REGIONS } from "@/lib/regions";
import { emailsIn } from "@/test/customer-emails";
import { testFiles } from "@/test/files";
import { acme, bolt, cleanAcmeEachTest, main } from "@/test/acme";
import { addNameless, AISHA_BEN_AND_BOLT, create } from "@/test/tickets";
import { addCc } from "./ccs";
import { inboxPage, type InboxAsked, type InboxPage } from "./inbox-page";
import { deleteTicket } from "./deleted-tickets";
import { getTicket } from "./open-ticket";
import { makeSampleTicket } from "./sample-ticket";
import { changeCustomer, changeTicket } from "./staff-changes";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

const aisha = { id: "u-aisha", email: "aisha@example.com", role: "owner", firstName: "Aisha", surname: "Khan" };
const ben = { id: "u-ben", email: "ben@example.com", role: "member", firstName: "Ben", surname: "Ode" };
const by = { staffId: aisha.id, role: aisha.role };
const files = testFiles("w-acme");
const unknown = "00000000-0000-4000-8000-000000000000";

/** What the inbox answers this staff member of Acme: Aisha, its owner, unless said otherwise. */
const answer = async (asks: InboxAsked = {}, who = aisha) =>
  inboxPage(await openStaffWorkspace({ ...who, workspace: { id: "w-acme", slug: "acme", region: REGIONS[0].code, db: acme } }), asks, { main: async () => main });

/** The page it shows, when it doesn't go elsewhere. */
async function page(asks: InboxAsked = {}, who = aisha): Promise<InboxPage> {
  const shown = await answer(asks, who);
  if ("go" in shown) throw new Error(`Goes to ${shown.go}`);
  return shown;
}

/** The open ticket, and what its page needs. */
async function openTicket(id: string, who = aisha) {
  const { open } = await page({ id }, who);
  if (!open || !("ticket" in open)) throw new Error("No ticket open");
  return open;
}

/** A web form request that waits in the Held list. Its ID. */
async function hold(db: WorkspaceDb = acme): Promise<string> {
  await emailsIn(db, "sent", 1, { kind: "confirm", held: true });
  return (await db.select({ id: heldMessage.id }).from(heldMessage))[0].id;
}

const customerOf = async (id: string) => (await getTicket(acme, id))!.customer.id;
const solve = (id: string) => changeTicket(acme, { staffId: aisha.id, staff: [] }, id, { field: "status", value: "solved" });

describe("what is open in the inbox", () => {
  it("is nothing at first, and the main pane says so", async () => {
    expect(await page()).toMatchObject({ open: null, label: "No ticket open", results: null, sample: null });
    expect(await page({ asked: { status: "held" } })).toMatchObject({ open: null, label: "No message open" });
  });

  it("is a ticket, with its customer beside it", async () => {
    const { id } = await create(acme);
    const other = await create(acme, { subject: "Another" });
    const shown = await page({ id });
    expect(shown.label).toBe("Can't sign in");
    expect(shown.open).toMatchObject({
      ticket: { id, number: 1 },
      came: null,
      maySpam: true,
      panel: { ticketId: id, customer: { name: "Priya Shah", email: "priya@example.com", phone: null, suspended: false }, login: null, keepAsCc: { full: false, ccs: [] }, others: [{ id: other.id }] },
      composer: { sample: false, emailsLeft: 100, emailLimit: 100, ccs: [] },
    });
  });

  it("is a customer that a search found", async () => {
    const customerId = await customerOf((await create(acme)).id);
    const shown = await page({ customerId, asked: { q: "priya" } });
    expect(shown).toMatchObject({ open: { customer: { id: customerId } }, label: "Priya Shah", query: "priya", results: { customers: { total: 1 } } });
  });

  it("is a held message, beside the Held list whatever the address asks for", async () => {
    const heldId = await hold();
    const shown = await page({ heldId, asked: { status: "open", sort: "number" } });
    expect(shown).toMatchObject({ open: { held: { id: heldId } }, label: "s", list: { status: "held", sort: "number", total: 1 } });
  });

  it("is a deleted ticket's bar, with nothing else open", async () => {
    const { id } = await create(acme);
    await deleteTicket(acme, by, id);
    const shown = await page({ id, asked: { status: "held" } });
    expect(shown).toMatchObject({ open: { deleted: { id, number: 1, daysLeft: 30 } }, label: "No ticket open" });
    expect(shown.links.page(2)).toBe("/inbox?status=held&page=2");
  });

  it("is the sample ticket's sheet when it is asked for, but not over something open", async () => {
    const sampleAsked = (await makeSampleTicket(acme, { ownerId: aisha.id }))!.id;
    expect(await page({ sampleAsked })).toMatchObject({ open: null, sample: { id: sampleAsked, customer: "Sample customer" } });
    expect(await page({ sampleAsked, id: sampleAsked })).toMatchObject({ sample: null, open: { maySpam: false, composer: { sample: true, ccs: null }, panel: { keepAsCc: null } } });
  });
});

describe("the inbox goes elsewhere", () => {
  const notFound = { go: "not-found" };

  it("to not found, for a ticket that is another workspace's, unknown or no ID at all", async () => {
    const { id } = await create(bolt, { assignee: "" });
    for (const missing of [id, unknown, "1"]) expect(await answer({ id: missing })).toEqual(notFound);
  });

  it("to not found, for an unknown customer", async () => {
    expect(await answer({ customerId: unknown })).toEqual(notFound);
  });

  it("to not found, for a held message when they may not see the Held list", async () => {
    expect(await answer({ heldId: await hold() }, ben)).toEqual(notFound);
    expect(await answer({ heldId: unknown }, ben)).toEqual(notFound);
  });

  it("to the ticket that a held message became, with the list as it was", async () => {
    const heldId = await hold();
    const made = await ticketFromHeldMessage(acme, files, by, heldId);
    expect(await answer({ heldId, asked: { sort: "number", q: "parcel" } })).toEqual({ go: `/inbox/${made.ok && made.ticketId}?status=held&sort=number&q=parcel` });
  });

  it("to the Held list, for a held message that is gone, unknown or another workspace's", async () => {
    const heldId = await hold();
    await deleteHeldMessage(acme, files, by, heldId);
    for (const gone of [heldId, unknown, await hold(bolt)]) expect(await answer({ heldId: gone, asked: { sort: "number" } })).toEqual({ go: "/inbox?status=held&sort=number" });
  });
});

describe("the inbox's menus", () => {
  const statuses = async (who = aisha) => (await page({}, who)).menus!.status.items.map((item) => item.label);
  const everyone = ["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets"];

  it("offer Held, the last status, only to the owner", async () => {
    expect(await statuses()).toEqual([...everyone, "Held"]);
    expect(await statuses(ben)).toEqual(everyone);
    // Asked for by its address, it is the plain inbox.
    expect(await page({ asked: { status: "held" } }, ben)).toMatchObject({ list: { status: null }, menus: { status: { current: "All" } } });
  });

  it("say what is chosen, and go to the first page of another", async () => {
    const { menus } = await page({ asked: { status: "on-hold", sort: "priority", page: "2" } });
    expect(menus!.status.current).toBe("On-hold");
    expect(menus!.status.items.filter((item) => item.chosen)).toEqual([{ label: "On-hold", href: "/inbox?status=on-hold&sort=priority", chosen: true, apart: false }]);
    expect(menus!.status.items.filter((item) => item.apart).map((item) => item.label)).toEqual(["Deleted tickets"]);
    expect(menus!.sort).toMatchObject({ current: "Priority" });
    expect(menus!.sort!.items).toContainEqual({ label: "Number, newest first", href: "/inbox?status=on-hold&sort=number", chosen: false });
  });

  it("have no Sort for Deleted tickets and Held, and aren't there with a search", async () => {
    expect((await page({ asked: { status: "deleted" } })).menus).toMatchObject({ status: { current: "Deleted" }, sort: null });
    expect((await page({ asked: { status: "held" } })).menus).toMatchObject({ status: { current: "Held" }, sort: null });
    expect((await page({ asked: { q: "parcel" } })).menus).toBeNull();
  });
});

describe("an empty list says", () => {
  const empty = async (status?: string) => (await page({ asked: { status } })).empty;

  it("that there are no tickets yet, whichever status is chosen", async () => {
    const none = { title: "No tickets yet.", text: "When customers get in touch, their requests appear here.", action: "new ticket" };
    expect(await empty()).toEqual(none);
    expect(await empty("open")).toEqual(none);
  });

  it("that every ticket is solved", async () => {
    await solve((await create(acme)).id);
    expect(await empty()).toEqual({ title: "Every ticket is solved.", text: "Choose Solved in Status to see them.", action: "new ticket" });
  });

  it("that the chosen status has none, that none are deleted, or that nothing is held", async () => {
    await create(acme);
    expect(await empty("on-hold")).toEqual({ title: "No On-hold tickets.", action: "show all statuses" });
    expect(await empty("deleted")).toEqual({ title: "No deleted tickets.", action: "show all statuses" });
    expect(await empty("held")).toEqual({ title: "Nothing is held.", action: "show all statuses" });
  });

  it("nothing when there are rows, or a search", async () => {
    expect((await page({ asked: { q: "parcel" } })).empty).toBeNull();
    const { id } = await create(acme);
    await hold();
    expect(await empty()).toBeNull();
    expect(await empty("held")).toBeNull();
    await deleteTicket(acme, by, id);
    expect(await empty("deleted")).toBeNull();
  });
});

describe("the inbox's links", () => {
  it("keep the list as it is, and what is open", async () => {
    const { id } = await create(acme);
    const { links } = await page({ id, asked: { status: "new", sort: "number" } });
    const list = "status=new&sort=number";
    expect(links.back).toBe(`/inbox?${list}`);
    expect(links.ticket("t-2")).toBe(`/inbox/t-2?${list}`);
    expect(links.page(2)).toBe(`/inbox/${id}?${list}&page=2`);
    expect(links.allStatuses).toBe(`/inbox/${id}?sort=number`);
  });

  it("keep a search too, until it is cleared", async () => {
    const customerId = await customerOf((await create(acme)).id);
    const { links } = await page({ customerId, asked: { status: "new", q: " priya " } });
    expect(links.back).toBe("/inbox?status=new&q=priya");
    expect(links.ticket("t-2")).toBe("/inbox/t-2?status=new&q=priya");
    expect(links.customer("c-2")).toBe("/inbox/customers/c-2?status=new&q=priya");
    expect(links.clearSearch).toBe(`/inbox/customers/${customerId}?status=new`);
  });

  it("leave a held message behind for any list but Held", async () => {
    const heldId = await hold();
    const { links, menus } = await page({ heldId });
    expect(links.held("h-2")).toBe("/inbox/held/h-2?status=held");
    expect(links.page(2)).toBe(`/inbox/held/${heldId}?status=held&page=2`);
    expect(links.allStatuses).toBe("/inbox");
    const to = (label: string) => menus!.status.items.find((item) => item.label === label)!.href;
    expect(to("Held")).toBe(`/inbox/held/${heldId}?status=held`);
    expect(to("Open")).toBe("/inbox?status=open");
  });
});

describe("the open ticket's page is given", () => {
  it("the staff to assign it to, with a former one who still has it", async () => {
    const { id } = await create(acme);
    expect((await openTicket(id)).assignees).toEqual([{ id: "u-aisha", name: "Aisha Khan" }, { id: "u-ben", name: "Ben Ode" }]);
    await acme.update(ticket).set({ assigneeId: "u-gone" });
    expect((await openTicket(id)).assignees.at(-1)).toEqual({ id: "u-gone", name: "A former staff member" });
  });

  it("the address its first message was written to, only when there are several support addresses", async () => {
    const { id } = await create(acme);
    const byEmail = { writtenTo: "billing@acme.com", customerId: await customerOf(id) };
    await acme.update(message).set({ ...byEmail, mailMessageId: "<1@example.com>" });
    await acme.insert(message).values({ ...byEmail, ticketId: id, body: "And another thing", mailMessageId: "<2@example.com>", createdAt: new Date(Date.now() + 60_000) });
    await acme.insert(supportAddress).values({ address: "billing@acme.com" });
    expect((await openTicket(id)).writtenTo).toBeNull();
    await acme.insert(supportAddress).values({ address: "support@acme.com" });
    const { ticket: open, writtenTo } = await openTicket(id);
    expect(writtenTo).toEqual({ messageId: open.thread[0].id, address: "billing@acme.com" });
  });

  it("how it came, for one its customer sent", async () => {
    const made = await ticketFromHeldMessage(acme, files, by, await hold());
    expect((await openTicket(made.ok ? made.ticketId! : "")).came).toEqual({ how: "from the web form", label: "From the web form" });
  });

  it("how many of today's emails are left, and never fewer than none", async () => {
    const { id } = await create(acme);
    await emailsIn(acme, "sent", 30, { repliesOn: id });
    expect((await openTicket(id)).composer.emailsLeft).toBe(70);
    await emailsIn(acme, "sent", 75, { repliesOn: id });
    expect((await openTicket(id)).composer.emailsLeft).toBe(0);
  });

  it("its CCs, by name or else address, and whether its customer can become one", async () => {
    const { id } = await create(acme);
    await addNameless(acme, "sam@example.com");
    expect(await addCc({ main, db: acme, workspace: { slug: "acme", region: REGIONS[0].code } }, by, id, "sam@example.com")).toEqual({ ok: true });
    const { composer, panel } = await openTicket(id);
    expect(composer.ccs).toEqual([{ id: expect.any(String), name: "sam@example.com", suspended: false }]);
    expect(panel.keepAsCc).toEqual({ full: false, ccs: [composer.ccs![0].id] });

    // A staff member can't be a CC.
    await changeCustomer(acme, by, id, { email: "ben@example.com", name: "Ben Ode" });
    expect((await openTicket(id)).panel.keepAsCc).toBeNull();
  });

  it("whether it can be marked as spam, which only the owner may do", async () => {
    const { id } = await create(acme);
    expect((await openTicket(id)).maySpam).toBe(true);
    expect((await openTicket(id, ben)).maySpam).toBe(false);
  });

  it("since when its customer has a login", async () => {
    const { id } = await create(acme);
    const since = new Date("2026-12-26T10:00:00Z");
    await acme.insert(customerLogin).values({ customerId: await customerOf(id), name: "Priya Shah", email: "priya@example.com", emailVerified: true, createdAt: since });
    expect((await openTicket(id)).panel.login).toEqual(since);
  });

  it("whether its customer is suspended", async () => {
    const { id } = await create(acme);
    await acme.update(customer).set({ suspendedAt: new Date() }).where(eq(customer.id, await customerOf(id)));
    expect((await openTicket(id)).panel).toMatchObject({ customer: { suspended: true }, keepAsCc: null, ask: null });
  });
});

it("gives the staff, and the signed-in one's name", async () => {
  await acme.update(user).set({ firstName: "Aysha" }).where(eq(user.id, aisha.id));
  const { staff, you, names, authors } = await page();
  expect(staff.map(({ name }) => name)).toEqual(["Aysha Khan", "Ben Ode"]);
  expect(you).toEqual({ id: "u-aisha", name: "Aysha Khan" });
  expect([names(null), names("u-ben"), authors(null), authors("u-ben")]).toEqual(["Unassigned", "Ben Ode", "ChatNow", "Ben Ode"]);
});
