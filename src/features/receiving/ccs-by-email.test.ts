// CCs that come from email (#193, TKT-05, baseline §1l "CCs") against real Postgres: PGlite in memory, with a mail service
// that records what it is given.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { customer, ticket, user } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { suspendCustomer } from "@/features/customers/customers";
import { heldList, liftSuspension, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { addMessage, changeCustomer, changeTicket, getTicket, makeSampleTicket } from "@/features/tickets/tickets";
import { send } from "@/features/customer-email/customer-email";
import type { IncomingEmail, Person } from "@/lib/mailer";
import { testSender, type TestSender } from "@/test/customer-emails";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { receiveEmail } from "./receiving";

/** Asked only about a forwarding test (#203), of which there are none here. */
let regionDbs: RegionDbs;

const files = testFiles("w-acme");

const priya = { staffId: "u-priya", role: "owner", staff: [{ id: "u-priya", name: "Priya Shah" }] };
const start = new Date("2026-12-24T09:00:00Z");

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let by: TestSender;

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases());
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
});

beforeEach(async () => {
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  by = testSender(acme);
});

const tom: Person = { name: "Tom Baker", address: "tom@example.com" };
const sam: Person = { name: "Sam Lee", address: "sam@example.com" };
const ana: Person = { name: "Ana Diaz", address: "ana@example.com" };
const lee: Person = { name: "Lee Wong", address: "lee@example.com" };
const helpdesk: Person = { name: "Acme Support", address: "Acme@mail.chatnow.help" };
/** Person 1, Person 2, and so on. */
const people = (count: number, first = 1): Person[] => Array.from({ length: count }, (_, i) => ({ name: `Person ${first + i}`, address: `p${first + i}@example.com` }));

let sent = 0;
/** An email to Acme, from Tom unless it says otherwise, each with its own Message-ID; and its receipt, as the webhook does. */
async function receive(values: Partial<IncomingEmail> = {}, now = start) {
  const [received] = await receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<cc-${++sent}@example.com>`,
      to: ["acme@mail.chatnow.help"],
      toList: [helpdesk],
      ccList: [],
      from: tom,
      subject: "Where is my parcel",
      text: "It was due on Monday.",
      html: "",
      answers: [],
      automatic: null,
      files: [], verdict: null,
      ...values,
    },
    now,
  );
  if (received.receipt) await send(by, received.receipt);
  return received;
}
/** An answer on ticket #number. */
const reply = (number: number, values: Partial<IncomingEmail> = {}) => receive({ subject: `Re: Where is my parcel [#${number}]`, text: "Any news?", ...values });

async function open(number = 1) {
  const [{ id }] = await acme.select({ id: ticket.id }).from(ticket).where(eq(ticket.number, number));
  return (await getTicket(acme, id))!;
}
const ccs = async (number = 1) => (await open(number)).ccs.map(({ name, email }) => name ?? email);
/** The history lines that emails write about CCs, oldest first. */
const history = async (number = 1) =>
  (await open(number)).thread.flatMap((entry) =>
    entry.kind === "copied_in" ? [`${entry.customer} copied in ${entry.ccs.join(", ")}`] : entry.kind === "cc_left_out" ? [`${entry.name} left out`] : [],
  );
const customers = () => acme.select({ email: customer.email, name: customer.name }).from(customer).orderBy(customer.email);
const idOf = async (address: string) => (await acme.select().from(customer).where(eq(customer.email, address)))[0].id;
const add = async (address: string) => addCc({ main, db: acme, workspace: { slug: "acme", region: "eu" } }, priya, (await open()).id, address);

describe("the people copied in on a new email", () => {
  it("become CCs, those on its To line first, each a customer with the name the email gives", async () => {
    await receive({ toList: [helpdesk, ana], ccList: [sam] });
    expect(await ccs()).toEqual(["Ana Diaz", "Sam Lee"]);
    expect(await history()).toEqual(["Tom Baker copied in Ana Diaz, Sam Lee"]);
    expect((await open()).customer.email).toBe("tom@example.com");
    expect(await customers()).toEqual([
      { email: "ana@example.com", name: "Ana Diaz" },
      { email: "sam@example.com", name: "Sam Lee" },
      { email: "tom@example.com", name: "Tom Baker" },
    ]);
  });

  it("get no receipt: only the sender does", async () => {
    await receive({ ccList: [sam, ana] });
    expect(by.mails.map(({ to, cc }) => [to, cc])).toEqual([["tom@example.com", undefined]]);
  });

  it("aren't the helpdesk itself, staff, suspended customers, the sample customer, the sender, or what isn't an address", async () => {
    await receive({ from: sam });
    await suspendCustomer(acme, priya, await idOf("sam@example.com"));
    await receive({
      toList: [helpdesk, { name: null, address: "undisclosed-recipients:;" }, { name: null, address: "a,b@example.com" }],
      ccList: [{ name: "Priya Shah", address: "Priya@Example.com" }, sam, { name: "Sample", address: "sample.customer@example.com" }, { name: "Tom", address: "TOM@example.com" }, ana],
    });
    expect(await ccs(2)).toEqual(["Ana Diaz"]);
    expect(await history(2)).toEqual(["Tom Baker copied in Ana Diaz"]);
  });

  it("leave no line when there is nobody to add", async () => {
    await receive({ ccList: [{ name: "Priya Shah", address: "priya@example.com" }] });
    expect([await ccs(), await history()]).toEqual([[], []]);
  });

  it("are each added once, whatever the case of their address", async () => {
    await receive({ toList: [helpdesk, sam], ccList: [{ name: "Sam", address: "SAM@example.com" }] });
    expect(await ccs()).toEqual(["Sam Lee"]);
  });
});

describe("a CC's name", () => {
  it("is their address when the email gives none, until a later one does, and a saved name is never replaced", async () => {
    await receive({ ccList: [{ name: null, address: "sam@example.com" }, ana] });
    expect(await ccs()).toEqual(["sam@example.com", "Ana Diaz"]);
    await reply(1, { ccList: [sam, { name: "A. Diaz", address: "ana@example.com" }] });
    expect(await ccs()).toEqual(["Sam Lee", "Ana Diaz"]);
  });

  it("is filled in also when they were taken off the CCs and added again (#419)", async () => {
    await receive({ ccList: [{ name: null, address: "sam@example.com" }] });
    await removeCc(acme, priya, (await open()).id, await idOf("sam@example.com"));
    await add("sam@example.com");
    await reply(1, { ccList: [sam] });
    expect(await ccs()).toEqual(["Sam Lee"]);
    // One line, from the first email: they were a CC already when the second came.
    expect(await history()).toEqual(["Tom Baker copied in Sam Lee"]);
  });

  it("is filled in by their own reply, but not from the part before the @", async () => {
    await receive({ ccList: [{ name: null, address: "sam@example.com" }] });
    await reply(1, { from: { name: null, address: "sam@example.com" } });
    expect(await ccs()).toEqual(["sam@example.com"]);
    await reply(1, { from: sam });
    expect(await ccs()).toEqual(["Sam Lee"]);
  });

  it("is cut at 100 characters, as a sender's", async () => {
    await receive({ ccList: [{ name: "x".repeat(101), address: "sam@example.com" }] });
    expect(await ccs()).toEqual([`${"x".repeat(99)}…`]);
  });
});

describe("a later email", () => {
  it("adds someone new, from the customer or from a CC, and removes nobody it leaves out", async () => {
    await receive({ ccList: [sam] });
    await reply(1, { ccList: [ana] });
    expect(await ccs()).toEqual(["Sam Lee", "Ana Diaz"]);
    await reply(1, { from: sam, toList: [helpdesk, tom], ccList: [ana, lee] });
    expect(await ccs()).toEqual(["Sam Lee", "Ana Diaz", "Lee Wong"]);
    await reply(1);
    expect(await ccs()).toEqual(["Sam Lee", "Ana Diaz", "Lee Wong"]);
    expect(await history()).toEqual(["Tom Baker copied in Sam Lee", "Tom Baker copied in Ana Diaz", "Sam Lee copied in Lee Wong"]);
  });

  it("doesn't bring back a CC that a staff member removed: only a staff member can", async () => {
    await receive({ ccList: [sam] });
    await removeCc(acme, priya, (await open()).id, await idOf("sam@example.com"));
    await reply(1, { ccList: [sam] });
    expect([await ccs(), await history()]).toEqual([[], ["Tom Baker copied in Sam Lee"]]);
    expect(await add("sam@example.com")).toEqual({ ok: true });
    expect(await ccs()).toEqual(["Sam Lee"]);
  });

  it("delivered twice adds nobody twice", async () => {
    await receive({ messageId: "<twice@example.com>", ccList: [sam] });
    await receive({ messageId: "<twice@example.com>", ccList: [sam, ana] });
    expect([await ccs(), await history()]).toEqual([["Sam Lee"], ["Tom Baker copied in Sam Lee"]]);
  });
});

describe("more people than the 10 a ticket can have", () => {
  it("keeps the first 10 as written, and names each other one, who isn't made a customer", async () => {
    await receive({ ccList: people(12) });
    expect(await ccs()).toEqual(people(10).map(({ name }) => name));
    expect((await history()).slice(1)).toEqual(["Person 11 left out", "Person 12 left out"]);
    expect(await customers()).toHaveLength(11);
  });

  it("names them once, however often they are listed, and only someone new again, by address when they have no name", async () => {
    await receive({ ccList: people(11) });
    await reply(1, { ccList: [...people(11), { name: null, address: "max@example.com" }] });
    expect((await history()).slice(1)).toEqual(["Person 11 left out", "max@example.com left out"]);
  });

  it("adds one who was left out once there is room", async () => {
    await receive({ ccList: people(11) });
    await removeCc(acme, priya, (await open()).id, await idOf("p1@example.com"));
    await reply(1, { ccList: people(11) });
    expect(await ccs()).toEqual(people(10, 2).map(({ name }) => name));
  });
});

describe("a CC's reply", () => {
  it("joins the ticket with their name and the mark of a CC, reopens it, and is emailed on to nobody but the assignee", async () => {
    await acme.update(user).set({ ticketEmails: true });
    await receive({ ccList: [sam, ana] });
    const { id } = await open();
    await changeTicket(acme, priya, id, { field: "status", value: "pending" });
    await changeTicket(acme, priya, id, { field: "assignee", value: "u-priya" });
    by.mails.length = 0;

    const received = await reply(1, { from: sam });
    expect(received).toMatchObject({ number: 1, joined: true, receipt: null });
    const { status, thread } = await open();
    expect(status).toBe("open");
    expect(thread.slice(-2)).toMatchObject([
      { kind: "message", type: "customer", body: "Any news?", cc: "Sam Lee", byEmail: true },
      { kind: "changed", field: "status", customer: "Sam Lee", from: "pending", to: "open" },
    ]);
    expect(thread[0]).toMatchObject({ kind: "message", cc: null });
    expect(by.mails).toEqual([]);

    await sendTicketNews({ ...by, main, chatNow: testChatNowMail(regionDbs, { through: by.mailer }).chatNow }, received.news!);
    expect(by.mails).toMatchObject([{ to: "priya@example.com", subject: "Sam Lee replied on #1: Where is my parcel", text: expect.stringContaining("Sam Lee (sam@example.com) wrote:") }]);
    expect(by.mails[0].cc).toBeUndefined();
  });

  it("joins by the email it answers too, the customer's own", async () => {
    await receive({ messageId: "<first@example.com>", ccList: [sam] });
    expect(await receive({ from: sam, subject: "Hello", answers: ["<first@example.com>"] })).toMatchObject({ number: 1, joined: true });
  });

  it("is followed by the staff's reply to the customer and every CC, which both can see as an answer to their thread", async () => {
    await receive({ messageId: "<toms@example.com>", ccList: [sam, ana] });
    await reply(1, { from: sam, messageId: "<sams@example.com>" });
    by.mails.length = 0;
    const added = await addMessage(acme, priya, (await open()).id, { kind: "reply", body: "It's on its way.", status: "pending" }, { now: start });
    if (!added.ok || !added.email) throw new Error("not to be sent");
    await send(by, added.email);
    expect(by.mails).toMatchObject([
      { to: "tom@example.com", cc: ["sam@example.com", "ana@example.com"], headers: { "In-Reply-To": "<sams@example.com>", References: "<toms@example.com> <sams@example.com>" } },
    ]);
  });

  it("makes a new ticket once they are taken off the CCs, as anyone else's does", async () => {
    await receive({ ccList: [sam] });
    await removeCc(acme, priya, (await open()).id, await idOf("sam@example.com"));
    expect(await reply(1, { from: sam })).toMatchObject({ number: 2, joined: false });
    expect(await reply(1, { from: ana })).toMatchObject({ number: 3, joined: false });
  });

  it("stays theirs, with the mark, when they are taken off the CCs or the ticket moves to another customer", async () => {
    await receive({ ccList: [sam] });
    await reply(1, { from: sam });
    const { id } = await open();
    await removeCc(acme, priya, id, await idOf("sam@example.com"));
    await changeCustomer(acme, priya, id, { email: "ana@example.com", name: "Ana Diaz" });
    const messages = (await open()).thread.flatMap((entry) => (entry.kind === "message" ? [entry.cc] : []));
    expect(messages).toEqual([null, "Sam Lee"]);
  });
});

describe("an old customer of the ticket (#194)", () => {
  /** A ticket of Tom's that Priya moves to Ana, with the box ticked, unticked or not there; then Ana copies Tom in. */
  async function movedThenCopied(keepAsCc: boolean | undefined) {
    await receive();
    const { id } = await open();
    await changeCustomer(acme, priya, id, { email: "ana@example.com", name: "Ana Diaz" }, { main, workspace: { slug: "acme", region: "eu" }, keepAsCc });
    await reply(1, { from: ana, ccList: [tom] });
    return id;
  }

  it("isn't brought back by an email once Priya unticked the box, and is by Priya", async () => {
    const id = await movedThenCopied(false);
    expect([await ccs(), await history()]).toEqual([[], []]);
    expect(await addCc({ main, db: acme, workspace: { slug: "acme", region: "eu" } }, priya, id, "tom@example.com")).toEqual({ ok: true });
  });

  it("is copied in as anyone is when there was no box to untick", async () => {
    await movedThenCopied(undefined);
    expect([await ccs(), await history()]).toEqual([["Tom Baker"], ["Ana Diaz copied in Tom Baker"]]);
  });

  it("who was kept can reply, and it joins the ticket", async () => {
    await movedThenCopied(true);
    expect(await reply(1, { from: tom })).toMatchObject({ number: 1, joined: true });
    expect((await open()).thread.flatMap((entry) => (entry.kind === "message" ? [entry.cc] : []))).toEqual(["Tom Baker", null, "Tom Baker"]);
  });
});

describe("a held email that becomes a ticket", () => {
  it("brings the people it copied in, as if it had never been held", async () => {
    await receive({ verdict: "spam", ccList: [sam, { name: "Priya Shah", address: "priya@example.com" }, helpdesk] });
    const [{ id }] = (await heldList(acme, priya, undefined, start))!.rows;
    await ticketFromHeldMessage(acme, files, priya, id, start);
    expect([await ccs(), await history()]).toEqual([["Sam Lee"], ["Tom Baker copied in Sam Lee"]]);
  });

  it("joins the ticket its sender is a CC on, once their suspension is lifted", async () => {
    await receive({ ccList: [sam] });
    const samId = await idOf("sam@example.com");
    await suspendCustomer(acme, priya, samId);
    expect(await reply(1, { from: sam })).toMatchObject({ held: "suspended_customer" });
    await liftSuspension(acme, files, priya, samId, start);
    expect((await open()).thread.filter((entry) => entry.kind === "message")).toHaveLength(2);
  });
});

it("the sample ticket gets no CCs from an email, even once it is a real customer's", async () => {
  const { id } = (await makeSampleTicket(acme, { ownerId: "u-priya" }))!;
  await changeCustomer(acme, priya, id, { email: "tom@example.com", name: "Tom Baker" });
  expect(await reply(1, { ccList: [sam] })).toMatchObject({ number: 1, joined: true });
  expect([await ccs(), await history()]).toEqual([[], []]);
});
