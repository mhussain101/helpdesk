// An email that couldn't be delivered (#151, EML-03, baseline §1k) against real Postgres: PGlite in memory, with a mail
// service that takes every email and gives each its own ID.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/main-schema";
import { outgoingEmail } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, changeTicket, createTicket, deleteTicket, getTicket, inboxList, restoreTicket, type OpenTicket } from "@/features/tickets/tickets";
import { claimReplyAgain, emailsUsedToday, sendReceipt, sendReply } from "@/features/workspace-mail/workspace-mail";
import { heldList } from "@/features/held-messages/held-messages";
import { confirmRequest, sendRequest } from "@/features/web-form/requests";
import type { Mailer } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { bounceLastReply, deliverLastReply, receiveBounce } from "./bounces";
import { receiveEmail } from "./receiving";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

let regionDb: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let emails = 0;
/** The mail service's ID for the last email it took. */
const lastId = () => `service-${emails}`;
const mailer: Mailer = { send: async () => ({ id: `service-${++emails}` }) };

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com" }]);
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
});

const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

async function newTicket(db = acme): Promise<string> {
  const made = await createTicket(db, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  return made.id;
}

/** Priya's public reply, sent: the mail service's ID for its email. */
async function reply(id: string, { body = "It's on its way.", status = "pending", db = acme } = {}): Promise<string> {
  const added = await addMessage(db, priya, id, { kind: "reply", body, status });
  if (!added.ok || !added.email) throw new Error("not emailed");
  await sendReply({ db, workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true }, mailer }, added.email);
  return lastId();
}

const open = async (id: string, db = acme): Promise<OpenTicket> => (await getTicket(db, id))!;
const setStatus = async (id: string, status: string) =>
  expect(await changeTicket(acme, priya, id, { field: "status", value: status })).toEqual({ ok: true, changed: true });
/** What the line under each public reply says, oldest first. */
const lines = (ticket: OpenTicket) =>
  ticket.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [`${entry.body} ${entry.delivery?.state} ${entry.delivery?.to}`] : []));

/** The mail service says that this email, from Acme's address, couldn't be delivered. */
const bounce = (serviceId: string, from = "acme@mail.chatnow.help", failed = ["tom@example.com"]) =>
  receiveBounce({ main, workspaces }, { serviceId, from, failed });
const failedOf = async (serviceId: string) =>
  (await acme.select({ failed: outgoingEmail.failed }).from(outgoingEmail).where(eq(outgoingEmail.serviceId, serviceId)))[0].failed;

describe("a reply that couldn't be delivered", () => {
  it("says so on its own line and no other, and reopens the ticket", async () => {
    const id = await newTicket();
    await reply(id, { body: "One" });
    const second = await reply(id, { body: "Two" });
    await reply(id, { body: "Three" });
    await bounce(second);
    const after = await open(id);
    expect(lines(after)).toEqual(["One sent tom@example.com", "Two bounced tom@example.com", "Three sent tom@example.com"]);
    expect(after.status).toBe("open");
  });

  it.each(["pending", "on_hold", "solved"])("makes a %s ticket Open, keeping the assignee, with one history line", async (status) => {
    const id = await newTicket();
    const sent = await reply(id, { status });
    const before = await open(id);
    expect(await bounce(sent)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com", again: false });
    const after = await open(id);
    expect(after).toMatchObject({ status: "open", assigneeId: "u-priya" });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.thread.slice(before.thread.length)).toEqual([{ kind: "undelivered", id: expect.any(String), from: status, to: "open", at: after.updatedAt }]);
  });

  it.each(["new", "open"])("leaves a ticket that is %s as it is, with no history line, and moves its updated time", async (status) => {
    const id = await newTicket();
    const sent = await reply(id, { status });
    const before = await open(id);
    await bounce(sent);
    const after = await open(id);
    expect(after.status).toBe(status);
    expect(after.thread).toHaveLength(before.thread.length);
    expect(lines(after)).toEqual(["It's on its way. bounced tom@example.com"]);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("moves the ticket up the inbox", async () => {
    const first = await newTicket();
    const sent = await reply(first);
    const second = await newTicket();
    const order = async () => (await inboxList(acme, priya.staff)).rows.map((row) => row.id);
    expect(await order()).toEqual([second, first]);
    await bounce(sent);
    expect(await order()).toEqual([first, second]);
  });

  it("told twice, one after the other or at once, adds one history line and changes nothing more", async () => {
    const id = await newTicket();
    const sent = await reply(id);
    const told = await Promise.all([bounce(sent), bounce(sent)]);
    expect(told.map((bounced) => bounced?.again).sort()).toEqual([false, true]);
    const before = await open(id);
    expect(before.thread.filter((entry) => entry.kind === "undelivered")).toHaveLength(1);
    // Solved since: the same news again doesn't bring it back.
    await setStatus(id, "solved");
    const solved = await open(id);
    expect(await bounce(sent)).toMatchObject({ again: true });
    expect(await open(id)).toEqual(solved);
  });

  it("records each address that failed, in one notice or in several, and only the first notice is news", async () => {
    const id = await newTicket();
    const sent = await reply(id);
    expect(await failedOf(sent)).toEqual([]);
    expect(await bounce(sent, undefined, ["tom@example.com", "ana@example.com"])).toMatchObject({ again: false, news: { kind: "undelivered" } });
    expect(await failedOf(sent)).toEqual(["tom@example.com", "ana@example.com"]);
    await setStatus(id, "solved");
    const before = await open(id);
    expect(await bounce(sent, undefined, ["ana@example.com", "sam@example.com"])).toMatchObject({ again: true, news: null });
    expect(await failedOf(sent)).toEqual(["tom@example.com", "ana@example.com", "sam@example.com"]);
    const after = await open(id);
    expect(after).toMatchObject({ status: "solved", updatedAt: before.updatedAt });
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("records addresses told of at once, none of them lost", async () => {
    const sent = await reply(await newTicket());
    await Promise.all([bounce(sent, undefined, ["tom@example.com"]), bounce(sent, undefined, ["ana@example.com"])]);
    expect((await failedOf(sent)).sort()).toEqual(["ana@example.com", "tom@example.com"]);
  });

  it("records the address it was for when the mail service names none", async () => {
    const sent = await reply(await newTicket());
    await bounce(sent, undefined, []);
    expect(await failedOf(sent)).toEqual(["tom@example.com"]);
  });

  it("can't be sent again, and still counts towards the day's 100", async () => {
    const id = await newTicket();
    await bounce(await reply(id));
    const bounced = (await open(id)).thread.find((entry) => entry.kind === "message" && entry.type === "reply")!;
    expect(await claimReplyAgain(acme, bounced.id)).toBeNull();
    expect(lines(await open(id))).toEqual(["It's on its way. bounced tom@example.com"]);
    expect(await emailsUsedToday(acme)).toBe(1);
  });

  it("on a deleted ticket changes only the reply's line, which shows once it is restored", async () => {
    const id = await newTicket();
    const sent = await reply(id);
    const before = await open(id);
    const owner = { staffId: "u-priya", role: "owner" };
    await deleteTicket(acme, owner, id);
    await bounce(sent);
    expect(await getTicket(acme, id)).toBeNull();
    await restoreTicket(acme, owner, id);
    const after = await open(id);
    expect(after).toMatchObject({ status: "pending", updatedAt: before.updatedAt });
    expect(after.thread.slice(before.thread.length).map((entry) => entry.kind)).toEqual(["deleted", "restored"]);
    expect(lines(after)).toEqual(["It's on its way. bounced tom@example.com"]);
  });
});

describe("a bounce that isn't this workspace's to know", () => {
  it.each([
    ["an email we never sent", "acme@mail.chatnow.help"],
    ["ChatNow's own emails", "accounts@chatnow.help"],
    ["an address no workspace has", "nobody@mail.chatnow.help"],
  ])("of %s changes nothing", async (_, from) => {
    const id = await newTicket();
    await reply(id);
    const before = await open(id);
    expect(await bounce("service-unknown", from)).toBeNull();
    expect(await open(id)).toEqual(before);
  });

  it("of another workspace's email changes nothing in either", async () => {
    const [ours, theirs] = [await newTicket(), await newTicket(bolt)];
    await reply(ours);
    const sent = await reply(theirs, { db: bolt });
    const before = [await open(ours), await open(theirs, bolt)];
    expect(await bounce(sent, "acme@mail.chatnow.help")).toBeNull();
    expect([await open(ours), await open(theirs, bolt)]).toEqual(before);
  });

  it("is refused while an email's ID isn't saved yet, so that the mail service tells us again", async () => {
    const id = await newTicket();
    const added = await addMessage(acme, priya, id, { kind: "reply", body: "Hello", status: "pending" });
    if (!added.ok || !added.email) throw new Error("not emailed");
    // The service knows its ID, and we don't.
    await expect(bounce(`service-${emails + 1}`)).rejects.toThrow("being sent");
    await sendReply({ db: acme, workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true }, mailer }, added.email);
    await bounce(lastId());
    expect(lines(await open(id))).toEqual(["Hello bounced tom@example.com"]);
  });
});

describe("an email that went by itself and couldn't be delivered", () => {
  it("is recorded and shows nowhere: a confirm email, whose link still works if it arrived after all", async () => {
    let link = "";
    const reading: Mailer = {
      async send(mail) {
        link = mail.text.match(/https?:\/\/\S+\/contact\/\S+/)![0];
        return mailer.send(mail);
      },
    };
    const form = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Where is my parcel", message: "Hello", botCheck: "a-token", trap: "" };
    await sendRequest({ regionDb, ip: null, botCheck: async () => "passed", db: acme, workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true }, mailer: reading }, form);
    const held = () => heldList(acme, { staffId: "u-priya", role: "owner" }, undefined);
    const before = (await held())!.rows;
    expect(await bounce(lastId())).toMatchObject({ to: "tom@example.com", again: false });
    expect((await held())!.rows).toEqual(before);
    expect(await acme.select({ kind: outgoingEmail.kind, state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ kind: "confirm", state: "bounced" }]);
    expect(await confirmRequest(acme, files, new URL(link).searchParams.get("token")!)).toMatchObject({ state: "sent", number: 1 });
  });

  it("is recorded and shows nowhere: a receipt", async () => {
    const email = { messageId: "<1@example.com>", to: ["acme@mail.chatnow.help"], from: { name: "Tom Baker", address: "tom@example.com" }, subject: "Where is my parcel", text: "Hello", html: "", answers: [], automatic: null, toList: [], ccList: [], files: [], verdict: null };
    const [{ workspace, receipt }] = await receiveEmail({ main, regionDbs, workspaces, store: files.store }, email);
    await sendReceipt({ db: acme, workspace, mailer }, receipt!);
    const [{ id }] = (await inboxList(acme, priya.staff)).rows;
    await setStatus(id, "solved");
    const before = await open(id);
    await bounce(lastId());
    expect(await open(id)).toEqual(before);
    expect(await acme.select({ kind: outgoingEmail.kind, state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ kind: "receipt", state: "bounced" }]);
  });
});

it("a bounce of an email sent from the old address, before a change of subdomain, still reaches its reply (#152)", async () => {
  const id = await newTicket();
  const email = await reply(id);
  await main.update(workspaceList).set({ slug: "acme-help" }).where(eq(workspaceList.id, "w-acme"));
  await main.insert(subdomainChange).values({ workspaceId: "w-acme", oldSubdomain: "acme", changedAt: new Date() });
  try {
    expect(await bounce(email)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com", again: false });
    expect((await open(id)).status).toBe("open");
  } finally {
    await main.delete(subdomainChange);
    await main.update(workspaceList).set({ slug: "acme" }).where(eq(workspaceList.id, "w-acme"));
  }
});

describe("a reply that bounces for a CC (#192)", () => {
  /** A ticket with Sam and Ana copied in, and Priya's reply to all three: its ID, and the mail service's for the email. */
  async function repliedToAll() {
    const id = await newTicket();
    for (const email of ["sam@example.com", "ana@example.com"]) await addCc({ main, db: acme, workspace: { slug: "acme", region: "eu" } }, priya, id, email);
    return { id, sent: await reply(id) };
  }
  const delivery = async (id: string) => (await open(id)).thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0];

  it("names that address, reopens the ticket and is news for staff; a later one for someone else is only recorded", async () => {
    const { id, sent } = await repliedToAll();
    expect(await bounce(sent, undefined, ["sam@example.com"])).toMatchObject({ again: false, news: { kind: "undelivered", reopened: true } });
    expect(await delivery(id)).toMatchObject({ state: "bounced", failed: ["sam@example.com"] });
    expect((await open(id)).status).toBe("open");

    await setStatus(id, "pending");
    expect(await bounce(sent, undefined, ["ana@example.com"])).toMatchObject({ again: true, news: null });
    expect(await delivery(id)).toMatchObject({ failed: ["sam@example.com", "ana@example.com"] });
    expect((await open(id)).status).toBe("pending");
  });

  it("on the test page: the last reply is delivered to everyone, or bounces for the address given, else the customer's", async () => {
    const { id } = await repliedToAll();
    const address = "acme@mail.chatnow.help";
    expect(await deliverLastReply({ main, workspaces }, address, 1)).toMatchObject({ to: "tom@example.com" });
    expect(await delivery(id)).toMatchObject({ delivered: ["tom@example.com", "sam@example.com", "ana@example.com"] });
    expect(await bounceLastReply({ main, workspaces }, address, 1, "sam@example.com")).toMatchObject({ again: false, failed: ["sam@example.com"] });
    expect(await bounceLastReply({ main, workspaces }, address, 1)).toMatchObject({ failed: ["tom@example.com"] });
    expect(await bounceLastReply({ main, workspaces }, address, 1, "nobody@example.com")).toBeNull();
  });
});
