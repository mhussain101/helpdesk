// Receiving email (#148, EML-01, baseline §1k) against real Postgres: PGlite in memory, with a mail service that records
// what it is given.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { customer, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { getTicket } from "@/features/tickets/tickets";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import type { IncomingEmail, Mail, Mailer } from "@/lib/mailer";
import { receiveEmail } from "./receiving";

let accounts: Db;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
/** The emails the mail service took. */
let mails: Mail[];
const mailer: Mailer = {
  async send(mail) {
    mails.push(mail);
    return { id: `service-${mails.length}` };
  },
};

const start = new Date("2026-12-24T09:00:00Z");

beforeAll(async () => {
  accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
    { id: "w-new", name: "Newco", slug: "newco" },
  ]);
  await accounts.insert(user).values([
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com", emailVerified: true },
    { id: "u-bo", name: "Bo Lt", email: "bo@example.com", emailVerified: true },
    { id: "u-new", name: "New", email: "new@example.com", emailVerified: false },
  ]);
  await accounts.insert(member).values([
    { id: "m-1", organizationId: "w-acme", userId: "u-priya", role: "owner" },
    { id: "m-2", organizationId: "w-bolt", userId: "u-bo", role: "owner" },
    { id: "m-3", organizationId: "w-new", userId: "u-new", role: "owner" },
  ]);
  workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  acme = await workspaces.open("w-acme");
  bolt = await workspaces.open("w-bolt");
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_message`);
  }
  mails = [];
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
  ...values,
});

/** The mail service delivers it: it is received, then its receipt is sent, as the webhook does. */
async function receive(values: Partial<IncomingEmail> = {}, now = start) {
  const received = await receiveEmail({ accounts, workspaces }, fromTom(values), now);
  for (const { db, workspace, receipt } of received) if (receipt) await sendReceipt({ db, workspace, mailer, pause: async () => {} }, receipt);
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

  it("joins a known customer, ignoring case, and leaves their saved name as it is", async () => {
    await acme.insert(customer).values([{ email: "tom@example.com", name: "Thomas B." }, { email: "sam@example.com" }]);
    await receive({ from: { name: "Tom Baker", address: "Tom@Example.com" } });
    await receive({ from: { name: "Sam Lee", address: "sam@example.com" } });
    expect(await customers()).toEqual([
      { email: "sam@example.com", name: null },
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
    expect(mails).toEqual([]);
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
    expect(mails).toHaveLength(1);
  });

  it("at the same moment, too", async () => {
    const email = { messageId: "<once@example.com>" };
    const [a, b] = await Promise.all([receive(email), receive(email)]);
    expect([a[0].again, b[0].again].sort()).toEqual([false, true]);
    expect(await tickets()).toHaveLength(1);
    expect(mails).toHaveLength(1);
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
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Re: Where is my parcel [#1]",
      text:
        "We've got your request and we'll reply by email.\n\nYour reference is #1. To add anything, reply to this email.\n\n" +
        "Acme Support\n\nPowered by ChatNow: https://chatnow.help",
      headers: { "In-Reply-To": "<parcel@example.com>", References: "<parcel@example.com>" },
    });
  });

  it("names no email it answers when that one's Message-ID isn't one", async () => {
    await receive({ messageId: "<a@example.com>\r\nBcc: everyone@example.com" });
    expect(Object.keys(mails[0].headers!)).toEqual(["Message-ID"]);
  });

  it("doesn't go past the day's 200 automatic emails, and the ticket is made all the same", async () => {
    await acme.insert(outgoingEmail).values(
      Array.from({ length: 199 }, (_, i) => ({ kind: "confirm" as const, to: `c${i}@example.com`, mailMessageId: `<c${i}@x>`, state: "sent" as const, attemptedAt: start })),
    );
    expect(await receive()).toMatchObject([{ number: 1, receipt: { attempt: 1 } }]);
    expect(await receive()).toMatchObject([{ number: 2, receipt: null }]);
    expect(await tickets()).toHaveLength(2);
    expect(mails).toHaveLength(1);
    // The next day, counted from midnight UTC.
    await receive({}, new Date("2026-12-25T00:00:00Z"));
    expect(mails).toHaveLength(2);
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
