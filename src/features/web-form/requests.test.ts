// Web form requests (#144, WEB-01, baseline §1k) against real Postgres: PGlite in memory, with a mail service that
// records what it is given and can be told to be down.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { customer, heldMessage, outgoingEmail, ticket, ticketEvent } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addCustomer } from "@/features/customers/customers";
import { addMessage, changeCustomer, eraseDeletedTickets, deleteTicket, getTicket, sampleToReply } from "@/features/tickets/tickets";
import { emailsUsedToday, sendReceipt, type MailDeps } from "@/features/workspace-mail/workspace-mail";
import type { Mail } from "@/lib/mailer";
import { confirmRequest, sendLateConfirmEmails, sendRequest, type RequestInput } from "./requests";

const start = new Date("2026-12-24T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const after = (ms: number) => new Date(start.getTime() + ms);

let accounts: Db;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
/** The emails the mail service took, and whether it is down. */
let mails: Mail[];
let down: boolean;
let deps: MailDeps;

beforeAll(async () => {
  accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
  ]);
  await accounts.insert(user).values({ id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" });
  await accounts.insert(member).values({ id: "m-1", organizationId: "w-acme", userId: "u-aisha", role: "owner" });
  workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  acme = await workspaces.open("w-acme");
  bolt = await workspaces.open("w-bolt");
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_message`);
  }
  mails = [];
  down = false;
  deps = {
    db: acme,
    workspace: { name: "Acme", slug: "acme" },
    mailer: {
      async send(mail) {
        if (down) throw new Error("The mail service is down");
        mails.push(mail);
        return { id: `service-${mails.length}` };
      },
    },
    pause: async () => {},
  };
});

const tom: RequestInput = {
  firstName: "Tom",
  surname: "Baker",
  email: "tom@example.com",
  subject: "Where is my parcel",
  message: "It was due on Monday.",
};

/** The token in an email's link. */
const tokenIn = (mail: Mail) => new URL(mail.text.match(/https?:\/\/\S+\/contact\/\S+/)![0]).searchParams.get("token")!;

/** Sends a request that must be accepted, and returns the token of its emailed link. */
async function send(values: Partial<RequestInput> = {}, now = start): Promise<string> {
  const result = await sendRequest(deps, { ...tom, ...values }, now);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.fieldErrors)}`);
  return tokenIn(mails.at(-1)!);
}

/** Opens the link, as its page does: a first opening's receipt is sent. */
async function open(token: string, now = after(MINUTE), db = acme) {
  const result = await confirmRequest(db, token, now);
  if (result.state === "sent") await sendReceipt({ ...deps, db }, result.receipt);
  return result;
}

const tickets = () => acme.select().from(ticket);
const customers = () => acme.select().from(customer);

describe("the form's fields", () => {
  it("each say what is missing, and nothing is kept or sent", async () => {
    expect(await sendRequest(deps, { firstName: " ", surname: "", email: "tom", subject: " ", message: "\n" }, start)).toEqual({
      ok: false,
      fieldErrors: {
        firstName: "Enter your first name",
        surname: "Enter your surname",
        email: "Enter a valid email address",
        subject: "Enter a subject",
        message: "Enter a message",
      },
    });
    expect(await acme.select().from(heldMessage)).toEqual([]);
    expect(mails).toEqual([]);
  });

  it("each say when they are too long, and take the longest that fits", async () => {
    const long = { firstName: "f".repeat(51), surname: "s".repeat(51), subject: "s".repeat(251), message: "m".repeat(20_001) };
    expect(await sendRequest(deps, { ...tom, ...long }, start)).toEqual({
      ok: false,
      fieldErrors: {
        firstName: "Use 50 characters or fewer",
        surname: "Use 50 characters or fewer",
        subject: "Use 250 characters or fewer",
        message: "Keep it under 20,000 characters",
      },
    });
    // A browser sends each line break as two characters; it counts as one, as the person sees it.
    const longest = { firstName: "f".repeat(50), surname: "s".repeat(50), subject: "s".repeat(250), message: "a\r\n".repeat(9_999) + "zz" };
    await open(await send(longest));
    const [made] = await customers();
    expect(made.name).toHaveLength(101);
    const thread = (await getTicket(acme, (await tickets())[0].id))!.thread;
    expect(thread[0]).toMatchObject({ kind: "message", body: "a\n".repeat(9_999) + "zz" });
  });
});

describe("sending a request", () => {
  it("holds it, emails one confirm link from the business, and makes no ticket or customer", async () => {
    expect(await sendRequest(deps, { ...tom, email: " Tom@Example.com ", subject: 'Where is "it" <b>' }, start)).toEqual({
      ok: true,
      email: "tom@example.com",
      delayed: false,
    });

    expect(mails).toHaveLength(1);
    const token = tokenIn(mails[0]);
    const link = `http://acme.localhost:3000/contact/confirm?token=${token}`;
    expect(mails[0]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Confirm your request to Acme Support",
      text:
        `You wrote to Acme Support about "Where is "it" <b>". Confirm your email address to send your request:\n\n${link}\n\n` +
        "The link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent.\n\nPowered by ChatNow: https://chatnow.help",
    });
    expect(mails[0].html).toContain("Where is &quot;it&quot; &lt;b&gt;");
    expect(mails[0].html).toContain(`<a href="${link}"`);
    expect(mails[0].html).toContain(">Send my request</a>");

    const [held] = await acme.select().from(heldMessage);
    expect(held).toMatchObject({ reason: "unconfirmed", senderName: "Tom Baker", senderEmail: "tom@example.com", ticketId: null, expiresAt: after(7 * DAY) });
    expect(JSON.stringify(held)).not.toContain(token);
    expect(await tickets()).toEqual([]);
    expect(await customers()).toEqual([]);
  });

  it("answers the same for a known customer as for a stranger", async () => {
    const stranger = await sendRequest(deps, tom, start);
    await addCustomer(acme, { email: tom.email, name: "Tom Baker", country: "GB", number: "" });
    expect(await sendRequest(deps, tom, start)).toEqual(stranger);
    expect(mails).toHaveLength(2);
  });
});

describe("opening the link", () => {
  it("makes one New, Normal, Unassigned ticket and one receipt, however often it is opened", async () => {
    const token = await send();
    expect(await open(token)).toMatchObject({ state: "sent", number: 1, email: "tom@example.com" });
    expect(await open(token)).toEqual({ state: "already", number: 1 });
    expect(await open(token, after(6 * DAY))).toEqual({ state: "already", number: 1 });

    expect(await tickets()).toMatchObject([
      { number: 1, subject: "Where is my parcel", status: "new", priority: "normal", assigneeId: null, createdBy: null, source: "web_form" },
    ]);
    expect(await customers()).toMatchObject([{ email: "tom@example.com", name: "Tom Baker", phone: null }]);
    expect(mails).toHaveLength(2);
    expect(mails[1]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Where is my parcel [#1]",
      text:
        "We've got your request and we'll reply by email.\n\nYour reference is #1. To add anything, reply to this email.\n\n" +
        "Acme Support\n\nPowered by ChatNow: https://chatnow.help",
    });
    const [receipt] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.kind, "receipt"));
    expect(receipt).toMatchObject({ state: "sent", mailMessageId: mails[1].headers!["Message-ID"] });
  });

  it("twice at the same moment makes one ticket", async () => {
    const token = await send();
    const states = (await Promise.all([open(token), open(token)])).map((r) => r.state);
    expect(states.sort()).toEqual(["already", "sent"]);
    expect(await tickets()).toHaveLength(1);
    expect(mails).toHaveLength(2);
  });

  it("no longer works 7 days after sending, for a made-up link, or at another workspace", async () => {
    const token = await send();
    expect(await open(token, after(MINUTE), bolt)).toEqual({ state: "gone" });
    expect(await open("made-up")).toEqual({ state: "gone" });
    expect(await open("")).toEqual({ state: "gone" });
    expect(await open(token, after(7 * DAY))).toEqual({ state: "gone" });
    expect(await tickets()).toEqual([]);
    expect(await open(token, after(7 * DAY - 1))).toMatchObject({ state: "sent" });
    // Sent, it says so only until the 7 days are up.
    expect(await open(token, after(7 * DAY))).toEqual({ state: "gone" });
  });

  it("keeps a known customer's saved name, and fills an empty one", async () => {
    await addCustomer(acme, { email: "tom@example.com", name: "Thomas B.", country: "GB", number: "" });
    await acme.insert(customer).values({ email: "sam@example.com" });
    await open(await send());
    await open(await send({ firstName: "Sam", surname: "Lee", email: "SAM@example.com" }));
    expect((await customers()).map((c) => [c.email, c.name]).sort()).toEqual([
      ["sam@example.com", "Sam Lee"],
      ["tom@example.com", "Thomas B."],
    ]);
  });

  it("still opens once its ticket is deleted, and goes with the ticket when that is erased", async () => {
    const token = await send();
    await open(token);
    await deleteTicket(acme, { staffId: "u-aisha", role: "owner" }, (await tickets())[0].id);
    expect(await open(token)).toEqual({ state: "already", number: 1 });
    expect(await eraseDeletedTickets(acme, new Date(Date.now() + 31 * DAY))).toBe(1);
    expect(await acme.select().from(heldMessage)).toEqual([]);
  });
});

describe("the ticket", () => {
  it("says the customer sent it from the web form, even once it is moved to someone else", async () => {
    await open(await send());
    const [{ id }] = await tickets();
    expect(await getTicket(acme, id)).toMatchObject({
      source: "web_form",
      thread: [
        { kind: "message", type: "customer", body: "It was due on Monday.", addedBy: null },
        { kind: "created", actorId: null, customer: "Tom Baker" },
      ],
    });
    await changeCustomer(acme, { staffId: "u-aisha" }, id, { email: "sam@example.com", name: "Sam Lee" });
    expect((await getTicket(acme, id))!.thread.find((entry) => entry.kind === "created")).toMatchObject({ customer: "Tom Baker" });
    expect(await acme.select().from(ticketEvent)).toHaveLength(2);
  });

  it("isn't taken for the sample ticket, though no staff member made it", async () => {
    await open(await send());
    expect(await sampleToReply(acme, (await tickets())[0].id)).toBeNull();
  });

  it("can be replied to, and neither the confirm email nor the receipt counts towards the 100 replies", async () => {
    await open(await send());
    const now = new Date();
    expect(await emailsUsedToday(acme, now)).toBe(0);
    expect(await emailsUsedToday(acme, after(MINUTE))).toBe(0);
    const [{ id }] = await tickets();
    const added = await addMessage(acme, { staffId: "u-aisha" }, id, { kind: "reply", body: "On its way", status: "open" }, now);
    expect(added).toMatchObject({ ok: true, email: { attempt: 1 } });
    expect(await emailsUsedToday(acme, now)).toBe(1);
  });
});

describe("when the mail service can't be reached", () => {
  const late = (now: Date, forMs?: number) => sendLateConfirmEmails({ ...deps, accounts, workspaces }, now, forMs);

  it("the request is kept and said to be delayed, and the daily job sends its link, which then works for 7 days", async () => {
    down = true;
    expect(await sendRequest(deps, tom, start)).toEqual({ ok: true, email: "tom@example.com", delayed: true });
    expect(await late(after(5 * MINUTE))).toBe(0);
    down = false;
    expect(await late(after(DAY))).toBe(1);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "tom@example.com", subject: "Confirm your request to Acme Support" });
    // Once sent, never again.
    expect(await late(after(2 * DAY))).toBe(0);

    expect(await open(tokenIn(mails[0]), after(8 * DAY - 1))).toMatchObject({ state: "sent", number: 1 });
  });

  it("a first link that arrived after all keeps working beside the late one", async () => {
    const first = await send();
    await acme.update(outgoingEmail).set({ state: "failed" });
    expect(await late(after(DAY))).toBe(1);
    const second = tokenIn(mails.at(-1)!);
    expect(second).not.toBe(first);
    expect(await open(first, after(2 * DAY))).toMatchObject({ state: "sent", number: 1 });
    expect(await open(second, after(2 * DAY))).toEqual({ state: "already", number: 1 });
  });

  it("the daily job gives up 7 days after sending, and leaves requests whose link has gone alone", async () => {
    await send();
    down = true;
    await sendRequest(deps, { ...tom, email: "sam@example.com" }, start);
    expect(await late(after(6 * DAY))).toBe(0);
    down = false;
    mails = [];
    expect(await late(after(7 * DAY))).toBe(0);
    expect(mails).toEqual([]);
  });

  it("the daily job sends for every workspace, from its own address, and stops when its time is up", async () => {
    down = true;
    await sendRequest(deps, tom, start);
    await sendRequest({ ...deps, db: bolt, workspace: { name: "Bolt", slug: "bolt" } }, tom, start);
    down = false;
    expect(await late(after(DAY), 0)).toBe(0);
    expect(await late(after(DAY))).toBe(2);
    expect(mails.map((mail) => mail.from).sort()).toEqual(["Acme Support <acme@mail.chatnow.help>", "Bolt Support <bolt@mail.chatnow.help>"]);
    expect(mails.find((mail) => mail.from!.startsWith("Bolt"))!.text).toContain("http://bolt.localhost:3000/contact/confirm?token=");
  });

  it("one that was cut off while sending is sent by the daily job too", async () => {
    await send();
    await acme.update(outgoingEmail).set({ state: "sending", updatedAt: start });
    expect(await late(after(30_000))).toBe(0);
    expect(await late(after(DAY))).toBe(1);
  });
});
