// Receiving email (#148, EML-01, baseline §1k) against real Postgres: PGlite in memory, with a mail service that records
// what it is given.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { customer, heldMessage, message, outgoingEmail, settings, ticket, ticketEvent } from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { deleteExpiredHeldMessages, deleteHeldMessage, heldList, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { search } from "@/features/search/search";
import {
  addMessage,
  changeCustomer,
  changeTicket,
  createTicket,
  deleteTicket,
  eraseDeletedTickets,
  getTicket,
  inboxList,
  type OpenTicket,
} from "@/features/tickets/tickets";
import { send } from "@/features/customer-email/customer-email";
import type { IncomingEmail } from "@/lib/mailer";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace, moveTo } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { receiveEmail } from "./receiving";

/** Asked only about a forwarding test (#203), of which there are none here. */
let regionDbs: RegionDbs;

const files = testFiles("w-acme");

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let by: TestSender;

const start = new Date("2026-12-24T09:00:00Z");

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases());
  // An unfinished sign-up, whose subdomain receives nothing.
  await list.hold(main, { id: "w-new", subdomain: "newco", region: "eu" });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com" }]);
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  }
  by = testSender(acme);
});

let sent = 0;
/** An email from Tom Baker to Acme, each with its own Message-ID. */
const fromTom = (values: Partial<IncomingEmail> = {}): IncomingEmail => ({
  messageId: `<tom-${++sent}@example.com>`,
  to: ["acme@mail.chatnow.help"],
  from: { name: "Tom Baker", address: "tom@example.com" },
  subject: "Where is my parcel",
  text: "It was due on Monday.",
  html: "",
  answers: [],
  automatic: null, toList: [], ccList: [], files: [], verdict: null,
  ...values,
});

/** The mail service delivers it: it is received, then its receipt is sent, as the webhook does. */
async function receive(values: Partial<IncomingEmail> = {}, now = start) {
  const received = await receiveEmail({ main, regionDbs, workspaces, store: files.store }, fromTom(values), now);
  for (const { db, workspace, receipt } of received) if (receipt) await send(by.sender({ db, workspace }), receipt);
  return received;
}

const customers = (db = acme) => db.select({ email: customer.email, name: customer.name }).from(customer).orderBy(customer.email);
const tickets = (db = acme) => db.select().from(ticket).orderBy(ticket.number);

describe("an email to a built-in address", () => {
  it("becomes a New, Normal, Unassigned ticket from its sender, and says it came by email", async () => {
    await receive();
    const [made] = await tickets();
    expect(await getTicket(acme, made.id)).toMatchObject({
      number: 1,
      subject: "Where is my parcel",
      status: "new",
      priority: "normal",
      assigneeId: null,
      createdBy: null,
      source: "email",
      customer: { email: "tom@example.com", name: "Tom Baker" },
      thread: [
        { kind: "message", type: "customer", body: "It was due on Monday.", addedBy: null },
        { kind: "created", actorId: null, customer: "Tom Baker" },
      ],
    });
    expect(await tickets(bolt)).toEqual([]);
  });

  it("joins a known customer, ignoring case, and leaves their saved name as it is, but fills in a missing one", async () => {
    await acme.insert(customer).values([{ email: "tom@example.com", name: "Thomas B." }, { email: "sam@example.com" }]);
    await receive({ from: { name: "Tom Baker", address: "Tom@Example.com" } });
    await receive({ from: { name: "Sam Lee", address: "sam@example.com" } });
    expect(await customers()).toEqual([
      { email: "sam@example.com", name: "Sam Lee" },
      { email: "tom@example.com", name: "Thomas B." },
    ]);
    expect(await tickets()).toHaveLength(2);
  });

  it("goes only to the workspace whose address it is, whatever its case, and to each one it was sent to", async () => {
    await receive({ to: ["BOLT@Mail.ChatNow.help"] });
    expect([(await tickets(acme)).length, (await tickets(bolt)).length]).toEqual([0, 1]);
    await receive({ to: ["someone@example.com", "acme@mail.chatnow.help", "bolt@mail.chatnow.help", "acme@mail.chatnow.help"] });
    expect([(await tickets(acme)).length, (await tickets(bolt)).length]).toEqual([1, 2]);
  });

  it.each([
    ["no workspace has", "nobody@mail.chatnow.help"],
    ["an unfinished sign-up holds", "newco@mail.chatnow.help"],
    ["is at another domain", "acme@example.com"],
    ["isn't an address", "acme"],
  ])("is dropped, with nothing made or sent, at an address that %s", async (_, to) => {
    expect(await receive({ to: [to] })).toEqual([]);
    expect([await tickets(acme), await tickets(bolt), await customers(acme), await customers(bolt)]).toEqual([[], [], [], []]);
    expect(by.mails).toEqual([]);
  });

  it("is dropped when it has no sender's address: there is no one to make a customer of", async () => {
    expect(await receive({ from: { name: null, address: "" } })).toEqual([]);
    expect(await receive({ from: { name: "Mailer", address: "not an address" } })).toEqual([]);
    expect(await receive({ from: { name: "Long", address: `${"x".repeat(5_000)}@example.com` } })).toEqual([]);
    expect(await tickets()).toEqual([]);
  });
});

describe("the same email delivered twice", () => {
  it("makes one ticket and one receipt, and says which ticket it is", async () => {
    const email = { messageId: "<once@example.com>" };
    expect(await receive(email)).toMatchObject([{ number: 1, again: false }]);
    expect(await receive(email)).toMatchObject([{ number: 1, again: true, receipt: null }]);
    expect(await tickets()).toHaveLength(1);
    expect(by.mails).toHaveLength(1);
  });

  it("at the same moment, too", async () => {
    const email = { messageId: "<once@example.com>" };
    const [a, b] = await Promise.all([receive(email), receive(email)]);
    expect([a[0].again, b[0].again].sort()).toEqual([false, true]);
    expect(await tickets()).toHaveLength(1);
    expect(by.mails).toHaveLength(1);
  });

  it("is told apart by its Message-ID, whatever its length", async () => {
    const long = `<${"x".repeat(5_000)}@example.com>`;
    await receive({ messageId: long });
    await receive({ messageId: long });
    await receive({ messageId: `<${"x".repeat(5_001)}@example.com>` });
    expect(await tickets()).toHaveLength(2);
  });
});

describe("the receipt", () => {
  it("answers the email, with the ticket's number", async () => {
    await receive({ messageId: "<parcel@example.com>" });
    expect(by.mails).toHaveLength(1);
    expect(by.mails[0]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Re: Where is my parcel [#1]",
      text:
        "We've got your request and we'll reply by email.\n\nYour reference is #1. To add anything, reply to this email.\n\n" +
        "Acme Support\n\nPowered by ChatNow: https://chatnow.help",
      headers: { "In-Reply-To": "<parcel@example.com>", References: "<parcel@example.com>", "Auto-Submitted": "auto-replied" },
    });
  });

  it("names no email it answers when that one's Message-ID isn't one", async () => {
    await receive({ messageId: "<a@example.com>\r\nBcc: everyone@example.com" });
    expect(Object.keys(by.mails[0].headers!)).toEqual(["Message-ID", "Auto-Submitted"]);
  });

  it("doesn't go past the day's 200 automatic emails, and the ticket is made all the same", async () => {
    await emailsIn(acme, "sent", 199, { kind: "confirm" }, start);
    expect(await receive()).toMatchObject([{ number: 1, receipt: { attempt: 1 } }]);
    expect(await receive()).toMatchObject([{ number: 2, receipt: { refused: "limit" } }]);
    expect(await tickets()).toHaveLength(2);
    expect(by.mails).toHaveLength(1);
    // The next day, counted from midnight UTC.
    await receive({}, new Date("2026-12-25T00:00:00Z"));
    expect(by.mails).toHaveLength(2);
  });
});

/** The one ticket's subject, its customer's name and its message. */
async function theTicket() {
  const all = await tickets();
  expect(all).toHaveLength(1);
  const { subject, customer, thread } = (await getTicket(acme, all[0].id))!;
  const message = thread.find((entry) => entry.kind === "message")!;
  return { subject, name: customer.name, body: message.body };
}

describe("an email with gaps", () => {
  it("is from the part of the address before the @ when its sender has no name", async () => {
    await receive({ from: { name: null, address: "tom.baker@example.com" } });
    expect((await theTicket()).name).toBe("tom.baker");
  });

  it("says so when it has no subject and no message", async () => {
    await receive({ from: { name: "  ", address: "tom@example.com" }, subject: " \n ", text: "\r\n \r\n" });
    expect(await theTicket()).toEqual({ subject: "(No subject)", name: "tom", body: "(No message)" });
  });
});

describe("an email's text", () => {
  it("keeps its line breaks, and its subject and name are each one line", async () => {
    await receive({ from: { name: "Tom\r\n Baker", address: "tom@example.com" }, subject: "Where is\r\n my parcel", text: "Hello,\r\n\r\nIt was due.\u0000\r\nTom\r\n" });
    expect(await theTicket()).toEqual({ subject: "Where is my parcel", name: "Tom Baker", body: "Hello,\n\nIt was due.\nTom" });
  });

  it("is taken from the formatted version when there is no plain one, and only then", async () => {
    await receive({ text: " \n", html: "<p>It was due on <b>Monday</b>.</p>" });
    await receive({ text: "Plain", html: "<p>Formatted</p>" });
    const all = await tickets();
    const bodies = await Promise.all(all.map(async ({ id }) => (await getTicket(acme, id))!.thread[0]));
    expect(bodies).toMatchObject([{ body: "It was due on Monday." }, { body: "Plain" }]);
  });

  it("is (No message) when neither version has words", async () => {
    await receive({ text: "", html: '<div><img src="logo.png"></div>' });
    expect((await theTicket()).body).toBe("(No message)");
  });

  it("is whole at 100,000 characters", async () => {
    await receive({ text: "a".repeat(100_000) });
    expect((await theTicket()).body).toBe("a".repeat(100_000));
  });

  it("is cut past 100,000 characters, and says so", async () => {
    await receive({ text: "a".repeat(100_001) });
    expect((await theTicket()).body).toBe(`${"a".repeat(100_000)}\n\nThis email was cut at 100,000 characters.`);
  });

  it("isn't cut in the middle of an emoji", async () => {
    await receive({ text: `${"a".repeat(99_999)}😀 and more` });
    expect((await theTicket()).body).toBe(`${"a".repeat(99_999)}\n\nThis email was cut at 100,000 characters.`);
  });
});

// Owner, 25 Dec 2026 (#148).
describe("a subject or a sender's name that is too long", () => {
  it("is whole at 250 and at 100 characters", async () => {
    await receive({ subject: "s".repeat(250), from: { name: "n".repeat(100), address: "tom@example.com" } });
    expect(await theTicket()).toEqual({ subject: "s".repeat(250), name: "n".repeat(100), body: "It was due on Monday." });
  });

  it("is cut, and the whole of it starts the message: the subject, then the name", async () => {
    await receive({ subject: "s".repeat(251), from: { name: "n".repeat(101), address: "tom@example.com" } });
    expect(await theTicket()).toEqual({
      subject: `${"s".repeat(249)}…`,
      name: `${"n".repeat(99)}…`,
      body: `${"s".repeat(251)}\n${"n".repeat(101)}\n\nIt was due on Monday.`,
    });
  });

  it("starts the message alone when only it is too long", async () => {
    await receive({ subject: "s".repeat(251) });
    expect((await theTicket()).body).toBe(`${"s".repeat(251)}\n\nIt was due on Monday.`);
  });

  it("starts the message for a known customer too, whose saved name stays", async () => {
    await acme.insert(customer).values({ email: "tom@example.com", name: "Thomas B." });
    await receive({ from: { name: "n".repeat(101), address: "tom@example.com" }, text: "" });
    expect(await theTicket()).toMatchObject({ name: "Thomas B.", body: `${"n".repeat(101)}\n\n(No message)` });
  });
});

// A reply by email (#149, EML-02).
const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };
const owner = { staffId: "u-priya", role: "owner" };
const sam = { from: { name: "Sam Lee", address: "sam@example.com" } };

/** The ticket with this number, open. */
async function open(number: number, db = acme): Promise<OpenTicket> {
  const found = (await tickets(db)).find((row) => row.number === number)!;
  return (await getTicket(db, found.id))!;
}
/** The thread as short lines: each message's text, and each history line's kind. */
const threadOf = (opened: OpenTicket) => opened.thread.map((entry) => (entry.kind === "message" ? entry.body : entry.kind));
const setStatus = async (number: number, status: string) =>
  expect(await changeTicket(acme, priya, (await open(number)).id, { field: "status", value: status })).toEqual({ ok: true, changed: true });

/** Priya's public reply, emailed to the ticket's customer: the email's Message-ID. */
async function priyaReplies(number: number, status = "pending"): Promise<string> {
  const result = await addMessage(acme, priya, (await open(number)).id, { kind: "reply", body: "Is this the right address?", status }, { now: start });
  if (!result.ok || !result.email) throw new Error("not emailed");
  await send(by, result.email);
  return by.mails.at(-1)!.headers!["Message-ID"];
}

describe("a reply from the ticket's customer", () => {
  it("joins the ticket whose email it answers, even with another subject, and gets no receipt", async () => {
    await receive();
    const emailed = await priyaReplies(1);
    by.mails.length = 0;
    const received = await receive({ answers: [emailed], subject: "Something else", text: "Yes, it is." }, new Date());
    expect(received).toMatchObject([{ number: 1, joined: true, again: false, receipt: null }]);
    expect(await tickets()).toHaveLength(1);
    const ticket = await open(1);
    expect(ticket.subject).toBe("Where is my parcel");
    expect(ticket.thread.at(-2)).toMatchObject({ kind: "message", type: "customer", body: "Yes, it is.", addedBy: null, byEmail: true });
    expect(by.mails).toEqual([]);
  });

  it("joins by an earlier email its headers name, the customer's own too: a mail service may give ours another Message-ID", async () => {
    await receive({ messageId: "<first@example.com>" });
    await receive({ answers: ["<unknown@service.example>", "<first@example.com>"], subject: "Hello", text: "Any news?" });
    expect(await tickets()).toHaveLength(1);
  });

  it("joins by the receipt's email", async () => {
    await receive();
    await receive({ answers: [by.mails[0].headers!["Message-ID"]], subject: "Hello", text: "Any news?" });
    expect(await tickets()).toHaveLength(1);
  });

  it("joins by [#1] in the subject alone, whatever the case of the address", async () => {
    await receive();
    await receive({ from: { name: null, address: "TOM@example.com" }, subject: "RE: Where is my parcel [#1]", text: "Any news?" });
    expect(await tickets()).toHaveLength(1);
    expect(threadOf(await open(1))).toEqual(["It was due on Monday.", "created", "Any news?"]);
  });

  it("goes by its headers before its subject", async () => {
    await receive({ messageId: "<one@example.com>" });
    await receive();
    await receive({ answers: ["<one@example.com>"], subject: "Re: Where is my parcel [#2]", text: "Any news?" });
    expect((await open(1)).thread).toHaveLength(3);
    expect((await open(2)).thread).toHaveLength(2);
  });

  it("goes by its subject when its headers name someone else's ticket", async () => {
    await receive({ ...sam, messageId: "<sams@example.com>" });
    await receive();
    await receive({ answers: ["<sams@example.com>"], subject: "Re: Where is my parcel [#2]", text: "Any news?" });
    expect(await tickets()).toHaveLength(2);
    expect((await open(2)).thread).toHaveLength(3);
  });

  it("joins a ticket a staff member typed in, and says that only the reply came by email", async () => {
    await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Phoned about a parcel", message: "Where is it?", priority: "normal", assignee: "" });
    await receive({ answers: [await priyaReplies(1)], text: "Yes, it is." });
    const said = (await open(1)).thread.flatMap((entry) => (entry.kind === "message" ? [[entry.body, entry.byEmail]] : []));
    expect(said).toEqual([["Where is it?", false], ["Is this the right address?", false], ["Yes, it is.", true]]);
  });

  it("delivered twice is added once", async () => {
    await receive();
    const reply = { messageId: "<reply@example.com>", subject: "Re: Where is my parcel [#1]", text: "Any news?" };
    expect(await receive(reply)).toMatchObject([{ number: 1, again: false }]);
    expect(await receive(reply)).toMatchObject([{ number: 1, again: true }]);
    expect((await open(1)).thread).toHaveLength(3);
  });

  it("moves the ticket up the inbox, and is found by search", async () => {
    await receive({ subject: "First" });
    await receive({ subject: "Second" });
    const order = async () => (await inboxList(acme, priya.staff)).rows.map((row) => row.subject);
    expect(await order()).toEqual(["Second", "First"]);
    await receive({ subject: "Re: First [#1]", text: "My budgerigar ordered it." });
    expect(await order()).toEqual(["First", "Second"]);
    expect((await search(acme, "budgerigar")).tickets.rows).toMatchObject([{ number: 1 }]);
  });
});

describe("a ticket's status after its customer's reply", () => {
  it.each(["pending", "solved", "on_hold"])("%s becomes Open, keeping the assignee, with one history line", async (status) => {
    await receive();
    await changeTicket(acme, priya, (await open(1)).id, { field: "assignee", value: "u-priya" });
    await setStatus(1, status);
    const before = await open(1);
    await receive({ subject: "Re: [#1]", text: "Any news?" });
    const after = await open(1);
    expect(after).toMatchObject({ status: "open", assigneeId: "u-priya" });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.thread.slice(before.thread.length)).toMatchObject([
      { kind: "message", body: "Any news?", at: after.updatedAt },
      { kind: "changed", field: "status", from: status, to: "open", actorId: null, customer: "Tom Baker", at: after.updatedAt },
    ]);
  });

  it.each(["new", "open"])("%s stays, with no history line, and its updated time moves", async (status) => {
    await receive();
    if (status === "open") await setStatus(1, status);
    const before = await open(1);
    await receive({ subject: "Re: [#1]", text: "Any news?" });
    const after = await open(1);
    expect(after.status).toBe(status);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.thread.slice(before.thread.length)).toMatchObject([{ kind: "message", body: "Any news?" }]);
  });
});

describe("a reply that can't join the ticket it answers", () => {
  it("from someone else makes their own ticket, which names the first, and never shows on it", async () => {
    await receive();
    const emailed = await priyaReplies(1);
    const first = await open(1);
    by.mails.length = 0;
    const received = await receive({ ...sam, answers: [emailed], subject: "Re: Where is my parcel [#1]", text: "I can answer that." });
    expect(received).toMatchObject([{ number: 2, joined: false }]);
    expect(await open(1)).toEqual(first);
    expect(await open(2)).toMatchObject({
      subject: "Where is my parcel",
      status: "new",
      customer: { email: "sam@example.com" },
      thread: [
        { kind: "message", body: "I can answer that." },
        { kind: "created", customer: "Sam Lee" },
        { kind: "in_reply_to", customer: "Sam Lee", ticket: { number: 1, id: first.id } },
      ],
    });
    expect(by.mails).toMatchObject([{ to: "sam@example.com", subject: "Re: Where is my parcel [#2]" }]);
  });

  it("from its former customer, after the ticket moved to another, makes a new ticket", async () => {
    await receive();
    await changeCustomer(acme, priya, (await open(1)).id, { email: "sam@example.com", name: "Sam Lee" });
    await receive({ subject: "Re: Where is my parcel [#1]" });
    expect((await open(2)).customer.email).toBe("tom@example.com");
  });

  it("to a deleted ticket makes a new one with the same line, and the deleted one stays deleted", async () => {
    await receive({ messageId: "<first@example.com>" });
    const { id } = await open(1);
    await deleteTicket(acme, owner, id);
    await receive({ answers: ["<first@example.com>"], subject: "Re: Where is my parcel [#1]", text: "Any news?" });
    expect((await tickets()).map((row) => [row.number, row.deletedAt !== null])).toEqual([[1, true], [2, false]]);
    expect((await open(2)).thread.at(-1)).toMatchObject({ kind: "in_reply_to", customer: "Tom Baker", ticket: { number: 1, id } });
    // Gone for good since: the line keeps its number, which leads nowhere.
    const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
    const gone = { kind: "in_reply_to", ticket: { number: 1, id: null } };
    const { id: second } = await open(2);
    expect((await getTicket(acme, second, later))!.thread.at(-1)).toMatchObject(gone);
    await eraseDeletedTickets(acme, testFiles("w-acme"), later);
    expect((await getTicket(acme, second))!.thread.at(-1)).toMatchObject(gone);
  });

  it("naming a ticket there isn't is an ordinary new email, as it was written", async () => {
    await receive({ subject: "Re: Where is my parcel [#7]", text: "Hello\n\n> quoted" });
    expect(threadOf(await open(1))).toEqual(["Hello\n\n> quoted", "created"]);
    expect((await open(1)).subject).toBe("Re: Where is my parcel [#7]");
  });

  it("never matches another workspace's ticket, whatever its headers or subject say", async () => {
    await receive({ messageId: "<acme-1@example.com>" });
    const emailed = await priyaReplies(1);
    const first = await open(1);
    await receive({ to: ["bolt@mail.chatnow.help"], answers: [emailed, "<acme-1@example.com>"], subject: "Re: Where is my parcel [#1]" });
    expect(await open(1)).toEqual(first);
    expect(threadOf(await open(1, bolt))).toEqual(["It was due on Monday.", "created"]);
  });

  it("is called (No subject) when nothing is left of its subject", async () => {
    await receive();
    await receive({ ...sam, subject: "Re: [#1]" });
    expect((await open(2)).subject).toBe("(No subject)");
  });
});

describe("the earlier messages a reply quotes", () => {
  const quote = "\n\nOn Thu, 24 Dec 2026 at 10:02, Acme Support <acme@mail.chatnow.help> wrote:\n\n> Is this the right address?\n";
  const lastMessage = async (number: number) => (await open(number)).thread.filter((entry) => entry.kind === "message").at(-1);

  it("are removed, and nothing else is (No message)", async () => {
    await receive();
    await receive({ subject: "Re: [#1]", text: `Yes, it is.${quote.replaceAll("\n", "\r\n")}` });
    expect(await lastMessage(1)).toMatchObject({ body: "Yes, it is." });
    await receive({ subject: "Re: [#1]", text: quote });
    expect(await lastMessage(1)).toMatchObject({ body: "(No message)" });
    await receive({ subject: "Re: [#1]", text: "", html: "<p>Yes.</p><blockquote>Is this the right address?</blockquote>" });
    expect(await lastMessage(1)).toMatchObject({ body: "Yes." });
  });

  it("are removed from someone else's reply too", async () => {
    await receive();
    await receive({ ...sam, subject: "Re: [#1]", text: `I can answer that.${quote}` });
    expect(await lastMessage(2)).toMatchObject({ body: "I can answer that." });
  });

  // Owner, 25 Dec 2026 (#149).
  it("stay in an email that answers no ticket, and in one that forwards another", async () => {
    const text = `See below.${quote}`;
    await receive({ subject: "Re: Your delivery", text });
    expect(await lastMessage(1)).toMatchObject({ body: text.trim() });
    await receive({ subject: "Fwd: Your delivery [#1]", text });
    expect(await tickets()).toHaveLength(1);
    expect(await lastMessage(1)).toMatchObject({ body: text.trim() });
  });

  it("don't count towards the 100,000 characters a reply is cut at", async () => {
    await receive();
    await receive({ subject: "Re: [#1]", text: `Yes.\n\n${"> quoted\n".repeat(20_000)}` });
    expect(await lastMessage(1)).toMatchObject({ body: "Yes." });
    await receive({ subject: "Re: [#1]", text: "a".repeat(100_001) });
    expect(await lastMessage(1)).toMatchObject({ body: `${"a".repeat(100_000)}\n\nThis email was cut at 100,000 characters.` });
  });
});

describe("a public reply's email", () => {
  it("answers the customer's latest email, so that their answer names it", async () => {
    await receive({ messageId: "<first@example.com>" });
    await receive({ messageId: "<second@example.com>", subject: "Re: [#1]" });
    await priyaReplies(1);
    expect(by.mails.at(-1)!.headers).toMatchObject({ "In-Reply-To": "<second@example.com>", References: "<second@example.com>" });
  });
});

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const heldRows = async (db = acme, now = start) => (await heldList(db, owner, undefined, now))!.rows;

describe("an email that is held", () => {
  it.each([
    ["one that carries a virus", { verdict: "virus" }, "virus"],
    ["spam", { verdict: "spam" }, "spam"],
    ["a delivery failure notice", { automatic: "delivery_failure" }, "delivery_failure"],
    ["an automatic reply", { automatic: "automatic_reply" }, "automatic_reply"],
    ["one from the workspace's own address", { from: { name: "Acme Support", address: "Acme@Mail.ChatNow.help" } }, "own_address"],
    ["one from a staff member", { from: { name: "Priya", address: "Priya@Example.com" } }, "staff"],
  ] as const)("is %s: it makes no ticket and no customer, and nothing is sent", async (_, values, reason) => {
    expect(await receive(values)).toMatchObject([{ held: reason, again: false, receipt: null }]);
    expect(await heldRows()).toMatchObject([{ subject: "Where is my parcel", reason, receivedAt: start, daysLeft: 14 }]);
    expect([await tickets(), await customers(), by.mails, await acme.$count(outgoingEmail)]).toEqual([[], [], [], 0]);
  });

  it("isn't one from another workspace's address or staff", async () => {
    expect(await receive({ from: { name: "Bolt Support", address: "bolt@mail.chatnow.help" } })).toMatchObject([{ held: null, number: 1 }]);
    expect(await receive({ from: { name: "Bo", address: "bo@example.com" } })).toMatchObject([{ held: null, number: 2 }]);
    expect(await heldRows()).toEqual([]);
  });

  it("has the first reason that applies", async () => {
    const [own, staff] = [{ name: "A", address: "acme@mail.chatnow.help" }, { name: "P", address: "priya@example.com" }];
    for (let i = 0; i < 20; i++) await receive({ from: staff });
    expect(await receive({ from: staff })).toMatchObject([{ held: "staff" }]);
    expect(await receive({ from: staff, automatic: "automatic_reply" })).toMatchObject([{ held: "automatic_reply" }]);
    expect(await receive({ from: own, automatic: "automatic_reply" })).toMatchObject([{ held: "automatic_reply" }]);
    expect(await receive({ from: own, automatic: "delivery_failure" })).toMatchObject([{ held: "delivery_failure" }]);
    expect(await receive({ from: own, automatic: "delivery_failure", verdict: "spam" })).toMatchObject([{ held: "spam" }]);
    expect(await receive({ from: staff, automatic: "delivery_failure", verdict: "virus" })).toMatchObject([{ held: "virus" }]);
  });

  it("is held when it answers a ticket too: an out-of-office message doesn't reopen it", async () => {
    await receive();
    const [{ id }] = await tickets();
    await changeTicket(acme, priya, id, { field: "status", value: "solved" });
    const before = (await getTicket(acme, id))!;
    expect(await receive({ subject: "Re: Where is my parcel [#1]", automatic: "automatic_reply" })).toMatchObject([{ held: "automatic_reply" }]);
    expect(await getTicket(acme, id)).toEqual(before);
  });

  it("delivered twice is held once, even at the same moment, and says so", async () => {
    const email = { messageId: "<away@example.com>", automatic: "automatic_reply" } as const;
    const [[a], [b]] = await Promise.all([receive(email), receive(email)]);
    expect([a.again, b.again].sort()).toEqual([false, true]);
    expect(await receive(email)).toMatchObject([{ held: "automatic_reply", again: true, receipt: null }]);
    expect(await heldRows()).toHaveLength(1);
  });

  it("shows as it was written, its gaps filled and cut as a ticket's, and that it came by email", async () => {
    const text = "Away.\n\nOn Thu, 24 Dec 2026 at 10:02, Acme <acme@mail.chatnow.help> wrote:\n\n> Hello";
    await receive({ automatic: "automatic_reply", text, subject: "Re: Hello [#7]" });
    await receive({ automatic: "automatic_reply", text: "\u0000", subject: "", from: { name: null, address: "sam@example.com" } }, new Date(start.getTime() + 1));
    const [second, first] = await heldRows(acme, new Date(start.getTime() + 1));
    expect(await openHeldMessage(acme, owner, first.id, start)).toMatchObject({
      message: { subject: "Re: Hello [#7]", senderName: "Tom Baker", senderEmail: "tom@example.com", body: text, byEmail: true, daysLeft: 14 },
    });
    // No name: the list has the address alone.
    expect(await openHeldMessage(acme, owner, second.id, start)).toMatchObject({
      message: { subject: "(No subject)", senderName: "", senderEmail: "sam@example.com", body: "(No message)" },
    });
  });
});

describe("Make a ticket on a held email with a verdict", () => {
  it.each(["virus", "spam"] as const)("(%s) does what the email would have done: a new ticket, or a reply on its own", async (verdict) => {
    await receive({ verdict });
    const [first] = await heldRows();
    expect(await ticketFromHeldMessage(acme, files, owner, first.id, start)).toMatchObject({ ok: true, ticketId: expect.any(String), receipt: null });
    await receive({ verdict, subject: "Re: Where is my parcel [#1]", text: "Any news?" });
    const [second] = await heldRows();
    const [{ id }] = await tickets();
    expect(await ticketFromHeldMessage(acme, files, owner, second.id, start)).toMatchObject({ ok: true, ticketId: id });
    expect([(await tickets()).length, await heldRows(), by.mails]).toEqual([1, [], []]);
  });
});

describe("a held email with half an emoji", () => {
  it("is held, and let through, like any other", async () => {
    const half = "Away \ud83d";
    expect(await receive({ automatic: "automatic_reply", subject: half, text: half, from: { name: half, address: "tom@example.com" }, answers: [half] })).toMatchObject([{ held: "automatic_reply" }]);
    const [{ id }] = await heldRows();
    expect(await ticketFromHeldMessage(acme, files, owner, id, start)).toMatchObject({ ok: true, ticketId: expect.any(String) });
  });
});

describe("too many emails from one sender", () => {
  /** As if everything so far had come this much earlier. */
  async function earlier(ms: number) {
    const by = sql`${ms} * interval '1 millisecond'`;
    await acme.update(message).set({ createdAt: sql`${message.createdAt} - ${by}` });
    await acme.update(heldMessage).set({ receivedAt: sql`${heldMessage.receivedAt} - ${by}` });
  }

  it("are held from the 21st in an hour, tickets and replies alike, until the hour has passed", async () => {
    await receive({}, new Date());
    for (let i = 2; i <= 19; i++) await receive({ subject: i % 2 ? "Re: [#1]" : "Another" }, new Date());
    expect(await receive({ subject: "Re: [#1]" }, new Date())).toMatchObject([{ held: null, joined: true }]);
    expect(await receive({}, new Date())).toMatchObject([{ held: "too_many", receipt: null }]);
    expect(await receive({ subject: "Re: [#1]", from: { name: "Tom", address: "TOM@example.com" } }, new Date())).toMatchObject([{ held: "too_many" }]);
    // Anyone else's still arrive, and so do the sender's at another workspace.
    expect(await receive({ from: { name: "Sam", address: "sam@example.com" } }, new Date())).toMatchObject([{ held: null }]);
    expect(await receive({ to: ["bolt@mail.chatnow.help"] }, new Date())).toMatchObject([{ held: null }]);

    await earlier(HOUR - 60_000);
    expect(await receive({}, new Date())).toMatchObject([{ held: "too_many" }]);
    await earlier(61_000);
    expect(await receive({}, new Date())).toMatchObject([{ held: null }]);
  });

  it("are counted with the ones held, so that a loop stays stopped", async () => {
    for (let i = 0; i < 20; i++) await receive({ automatic: "automatic_reply" }, new Date());
    expect(await receive({}, new Date())).toMatchObject([{ held: "too_many" }]);
  });

  it("are counted once each: one let through isn't a new one", async () => {
    for (let i = 0; i < 10; i++) await receive({ automatic: "automatic_reply" }, new Date());
    for (const { id } of await heldRows(acme, new Date())) await ticketFromHeldMessage(acme, files, owner, id);
    for (let i = 0; i < 10; i++) expect(await receive({}, new Date())).toMatchObject([{ held: null }]);
    expect(await receive({}, new Date())).toMatchObject([{ held: "too_many" }]);
  });

  it("can't get past the limit by arriving together", async () => {
    for (let i = 0; i < 18; i++) await receive({}, new Date());
    const all = await Promise.all([1, 2, 3, 4].map(() => receive({}, new Date())));
    expect(all.filter(([email]) => email.held === "too_many")).toHaveLength(2);
  });

  it("don't count typed-in tickets or web form requests", async () => {
    await receive({}, new Date());
    const [{ customerId }] = await tickets();
    const [{ id: ticketId }] = await tickets();
    await acme.insert(message).values(Array.from({ length: 30 }, () => ({ ticketId, customerId, addedBy: "u-priya", body: "Typed in" })));
    expect(await receive({}, new Date())).toMatchObject([{ held: null }]);
  });
});

describe("Make a ticket on a held email", () => {
  const away = { automatic: "automatic_reply", text: "Yes, it is.\n\n> Is this the right address?" } as const;
  /** Holds one, and presses the button. */
  async function letThrough(values: Partial<IncomingEmail> = {}) {
    await receive({ ...away, ...values });
    const [{ id }] = await heldRows();
    const result = await ticketFromHeldMessage(acme, files, owner, id, start);
    if (!result.ok) throw new Error("refused");
    expect(result.receipt).toBeNull();
    expect(await heldRows()).toEqual([]);
    return { id, ticketId: result.ticketId! };
  }

  it("makes a new ticket that came by email, with both history lines and no receipt", async () => {
    const { id, ticketId } = await letThrough();
    expect(await getTicket(acme, ticketId)).toMatchObject({
      number: 1,
      subject: "Where is my parcel",
      status: "new",
      source: "email",
      customer: { email: "tom@example.com", name: "Tom Baker" },
      thread: [
        // It answers no ticket, so it is kept whole.
        { kind: "message", body: away.text, addedBy: null, byEmail: true },
        { kind: "created", customer: "Tom Baker" },
        { kind: "let_through", actorId: "u-priya" },
      ],
    });
    expect([by.mails, await acme.$count(outgoingEmail)]).toEqual([[], 0]);
    // Pressed again: the same ticket.
    expect(await ticketFromHeldMessage(acme, files, owner, id, start)).toEqual({ ok: true, ticketId, receipt: null, news: null });
    expect(await deleteHeldMessage(acme, files, owner, id, start)).toEqual({ ok: true, ticketId });
    expect(await tickets()).toHaveLength(1);
  });

  /** As if everything on the tickets so far was an hour before the email that is held next. */
  async function hourBefore() {
    const createdAt = new Date(start.getTime() - HOUR);
    await acme.update(message).set({ createdAt });
    await acme.update(ticketEvent).set({ createdAt });
  }

  it("shows when the email came in, and at the top of the inbox when it was let through", async () => {
    const pressed = Date.now();
    const { ticketId } = await letThrough();
    const made = (await getTicket(acme, ticketId))!;
    expect(made.createdAt).toEqual(start);
    expect(made.thread.map(({ at }) => at).slice(0, 2)).toEqual([start, start]);
    expect(made.thread[2].at.getTime()).toBeGreaterThanOrEqual(pressed - 1000);
    expect((await tickets())[0].updatedAt).toEqual(made.thread[2].at);
  });

  it("puts an answer in its ticket at the time it came in, before what was written since", async () => {
    await receive();
    const [{ id }] = await tickets();
    await hourBefore();
    await changeTicket(acme, priya, id, { field: "status", value: "pending" });
    await letThrough({ subject: "Re: Where is my parcel [#1]" });
    const { thread } = (await getTicket(acme, id))!;
    expect(thread.map((entry) => (entry.kind === "message" ? entry.body : entry.kind))).toEqual(["It was due on Monday.", "created", "Yes, it is.", "changed", "changed"]);
    expect(thread[2].at).toEqual(start);
    expect(thread[4].at.getTime()).toBeGreaterThan(thread[3].at.getTime());
  });

  it("joins the ticket it answers when it is from that ticket's customer, and reopens it", async () => {
    const [{ receipt }] = await receive();
    const [{ id }] = await tickets();
    const [ours] = await acme.select().from(outgoingEmail);
    expect(receipt).toMatchObject({ id: ours.id });
    await changeTicket(acme, priya, id, { field: "status", value: "pending" });
    await hourBefore();
    const { ticketId } = await letThrough({ subject: "Out of office", answers: [ours.mailMessageId] });
    expect(ticketId).toBe(id);
    const joined = (await getTicket(acme, id))!;
    expect(joined.status).toBe("open");
    expect(joined.thread.slice(-2)).toMatchObject([
      { kind: "message", body: "Yes, it is.", byEmail: true },
      { kind: "changed", customer: "Tom Baker", field: "status", from: "pending", to: "open" },
    ]);
    expect(joined.thread.some((entry) => entry.kind === "let_through")).toBe(false);
    expect([(await tickets()).length, by.mails.length]).toEqual([1, 1]);
  });

  it("from anyone else makes a new ticket that names the one it answers", async () => {
    await receive();
    const { ticketId } = await letThrough({ subject: "Re: Where is my parcel [#1]", from: { name: "Priya", address: "priya@example.com" } });
    expect(await getTicket(acme, ticketId)).toMatchObject({
      number: 2,
      subject: "Where is my parcel",
      thread: [
        { kind: "message", body: "Yes, it is." },
        { kind: "created" },
        { kind: "in_reply_to", customer: "Priya", ticket: { number: 1 } },
        { kind: "let_through", actorId: "u-priya" },
      ],
    });
    expect(by.mails).toHaveLength(1);
  });

  it("delivered again afterwards changes nothing", async () => {
    await letThrough({ messageId: "<once@example.com>" });
    expect(await receive({ ...away, messageId: "<once@example.com>" })).toMatchObject([{ held: null, number: 1, again: true }]);
    expect([(await tickets()).length, (await heldRows()).length]).toEqual([1, 0]);
  });

  it("works for one with only a formatted version, no name and a very long Message-ID", async () => {
    const values = { messageId: `<${"x".repeat(2_000)}@example.com>`, from: { name: null, address: "sam@example.com" }, text: "", html: "<p>Hello <b>there</b></p>" };
    const { ticketId } = await letThrough(values);
    expect(await getTicket(acme, ticketId)).toMatchObject({ customer: { name: "sam" }, thread: [{ body: "Hello there" }, {}, {}] });
    expect(await receive({ ...away, ...values })).toMatchObject([{ again: true }]);
  });
});

describe("a held email's 14 days", () => {
  it("count down from 14, and then the daily job deletes it", async () => {
    await receive({ automatic: "automatic_reply" });
    const at = (ms: number) => new Date(start.getTime() + ms);
    expect((await heldRows(acme, at(13 * DAY))).map((row) => row.daysLeft)).toEqual([1]);
    expect(await deleteExpiredHeldMessages(acme, files, at(14 * DAY - 1))).toBe(0);
    expect(await heldRows(acme, at(14 * DAY))).toEqual([]);
    expect(await deleteExpiredHeldMessages(acme, files, at(14 * DAY))).toBe(1);
  });
});

it("the receipt of an email has the sender name and the switch saved in Settings (#153)", async () => {
  await acme.update(settings).set({ senderName: "Acme Customer Care", poweredByOnEmails: false });
  try {
    await receive();
  } finally {
    await acme.update(settings).set({ senderName: null, poweredByOnEmails: true });
  }
  expect(by.mails).toMatchObject([{ from: "Acme Customer Care <acme@mail.chatnow.help>" }]);
  expect(by.mails[0].text).toMatch(/\n\nAcme Customer Care$/);
});

describe("after a change of subdomain (#152)", () => {
  // Acme left "acme" for "acme-help" at the start.
  beforeAll(() => moveTo(main, "w-acme", "acme-help", start));
  afterAll(() => moveTo(main, "w-acme", "acme"));
  const oldAddress = "acme@mail.chatnow.help";
  const newAddress = "acme-help@mail.chatnow.help";

  it("an email to the new address becomes a ticket, and its receipt comes from there", async () => {
    expect(await receive({ to: [newAddress] })).toMatchObject([{ held: null, number: 1, joined: false }]);
    expect(by.mails).toMatchObject([{ from: `Acme Support <${newAddress}>`, replyTo: newAddress }]);
  });

  it("an email to the old address does too, for 90 days, and is dropped after", async () => {
    expect(await receive({ to: [oldAddress] }, new Date(start.getTime() + 90 * DAY - 1))).toMatchObject([{ held: null, number: 1 }]);
    expect(by.mails).toMatchObject([{ from: `Acme Support <${newAddress}>`, replyTo: newAddress }]);
    expect(await receive({ to: [oldAddress] }, new Date(start.getTime() + 90 * DAY))).toEqual([]);
    expect(await tickets()).toHaveLength(1);
  });

  it("one sent to both is one ticket, with one receipt", async () => {
    expect(await receive({ to: [oldAddress, newAddress] })).toHaveLength(1);
    expect(by.mails).toHaveLength(1);
  });

  it("one from either address is held as the workspace's own", async () => {
    for (const address of [oldAddress, newAddress]) {
      expect(await receive({ to: [newAddress], from: { name: null, address } })).toMatchObject([{ held: "own_address" }]);
    }
  });
});
