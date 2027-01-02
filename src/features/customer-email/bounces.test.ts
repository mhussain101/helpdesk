// An email that couldn't be delivered (#151, EML-03, baseline §1k) against real Postgres: PGlite in memory, with a mail
// service that takes every email and gives each its own ID.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { outgoingEmail } from "@/db/workspace-schema";
import { deleteTicket, restoreTicket } from "@/features/tickets/deleted-tickets";
import { inboxList } from "@/features/tickets/inbox-list";
import { getTicket, type OpenTicket } from "@/features/tickets/open-ticket";
import { changeTicket } from "@/features/tickets/staff-changes";
import { heldList } from "@/features/held-messages/held-messages";
import { reopenItsTicket } from "@/features/receiving/bounces";
import { confirmRequest, sendRequest } from "@/features/web-form/requests";
import { acme, bolt, cleanAcmeEachTest, main, regionDb, regionDbs, workspaces } from "@/test/acme";
import { testSender, type TestSender } from "@/test/customer-emails";
import { moveTo } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { emailArrives } from "@/test/incoming-email";
import { repliedTicket, sendReply, tomsTicket } from "@/test/replied-ticket";
import { emailsToday, lastSentReply, recordAgain, recordOutcome, send } from "./customer-email";

const files = testFiles("w-acme");

let by: TestSender;
/** The mail service's ID for the last email it took. */
const lastId = () => `service-${by.mails.length}`;

cleanAcmeEachTest({ bolt: { staff: [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com" }] } });

beforeEach(async () => {
  by = testSender(acme);
});

const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

const open = async (id: string, db = acme): Promise<OpenTicket> => (await getTicket(db, id))!;
const setStatus = async (id: string, status: string) =>
  expect(await changeTicket(acme, priya, id, { field: "status", value: status })).toEqual({ ok: true, changed: true });
/** What the line under each public reply says, oldest first. */
const lines = (ticket: OpenTicket) =>
  ticket.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [`${entry.body} ${entry.delivery?.state} ${entry.delivery?.to}`] : []));

/** The mail service says that this email, from Acme's address, couldn't be delivered; as in the app, a reply's ticket is then reopened. */
const bounce = (serviceId: string, from = "acme@mail.chatnow.help", failed = ["tom@example.com"]) =>
  recordOutcome({ main, regionDbs, workspaces }, { serviceId, from, failed }, reopenItsTicket);
const failedOf = async (serviceId: string) =>
  (await acme.select({ failed: outgoingEmail.failed }).from(outgoingEmail).where(eq(outgoingEmail.serviceId, serviceId)))[0].failed;

describe("a reply that couldn't be delivered", () => {
  it("says so on its own line and no other, and reopens the ticket", async () => {
    const { id } = await repliedTicket(by, { body: "One" });
    const second = await sendReply(by, id, { body: "Two" });
    await sendReply(by, id, { body: "Three" });
    await bounce(second.serviceId);
    const after = await open(id);
    expect(lines(after)).toEqual(["One sent tom@example.com", "Two bounced tom@example.com", "Three sent tom@example.com"]);
    expect(after.status).toBe("open");
  });

  it.each(["pending", "on_hold", "solved"])("makes a %s ticket Open, keeping the assignee, with one history line", async (status) => {
    const { id, serviceId: sent } = await repliedTicket(by, { status });
    const before = await open(id);
    expect(await bounce(sent)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com", bounced: "first" });
    const after = await open(id);
    expect(after).toMatchObject({ status: "open", assigneeId: "u-priya" });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.thread.slice(before.thread.length)).toEqual([{ kind: "undelivered", id: expect.any(String), from: status, to: "open", at: after.updatedAt }]);
  });

  it.each(["new", "open"])("leaves a ticket that is %s as it is, with no history line, and moves its updated time", async (status) => {
    const { id, serviceId: sent } = await repliedTicket(by, { status });
    const before = await open(id);
    await bounce(sent);
    const after = await open(id);
    expect(after.status).toBe(status);
    expect(after.thread).toHaveLength(before.thread.length);
    expect(lines(after)).toEqual(["It's on its way. bounced tom@example.com"]);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("moves the ticket up the inbox", async () => {
    const { id: first, serviceId: sent } = await repliedTicket(by);
    const second = await tomsTicket(acme);
    const order = async () => (await inboxList(acme, priya.staff)).rows.map((row) => row.id);
    expect(await order()).toEqual([second, first]);
    await bounce(sent);
    expect(await order()).toEqual([first, second]);
  });

  it("told twice, one after the other or at once, adds one history line and changes nothing more", async () => {
    const { id, serviceId: sent } = await repliedTicket(by);
    const told = await Promise.all([bounce(sent), bounce(sent)]);
    expect(told.map((outcome) => outcome?.bounced).sort()).toEqual(["again", "first"]);
    const before = await open(id);
    expect(before.thread.filter((entry) => entry.kind === "undelivered")).toHaveLength(1);
    // Solved since: the same news again doesn't bring it back.
    await setStatus(id, "solved");
    const solved = await open(id);
    expect(await bounce(sent)).toMatchObject({ bounced: "again" });
    expect(await open(id)).toEqual(solved);
  });

  it("records each address that failed, in one notice or in several, and only the first notice is news", async () => {
    const { id, serviceId: sent } = await repliedTicket(by);
    expect(await failedOf(sent)).toEqual([]);
    expect(await bounce(sent, undefined, ["tom@example.com", "ana@example.com"])).toMatchObject({ bounced: "first", step: { kind: "undelivered" } });
    expect(await failedOf(sent)).toEqual(["tom@example.com", "ana@example.com"]);
    await setStatus(id, "solved");
    const before = await open(id);
    expect(await bounce(sent, undefined, ["ana@example.com", "sam@example.com"])).toMatchObject({ bounced: "again", step: null });
    expect(await failedOf(sent)).toEqual(["tom@example.com", "ana@example.com", "sam@example.com"]);
    const after = await open(id);
    expect(after).toMatchObject({ status: "solved", updatedAt: before.updatedAt });
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("records addresses told of at once, none of them lost", async () => {
    const { serviceId: sent } = await repliedTicket(by);
    await Promise.all([bounce(sent, undefined, ["tom@example.com"]), bounce(sent, undefined, ["ana@example.com"])]);
    expect((await failedOf(sent)).sort()).toEqual(["ana@example.com", "tom@example.com"]);
  });

  it("records the address it was for when the mail service names none", async () => {
    const { serviceId: sent } = await repliedTicket(by);
    await bounce(sent, undefined, []);
    expect(await failedOf(sent)).toEqual(["tom@example.com"]);
  });

  it("can't be sent again, and still counts towards the day's 100", async () => {
    const { id, serviceId } = await repliedTicket(by);
    await bounce(serviceId);
    const bounced = (await open(id)).thread.find((entry) => entry.kind === "message" && entry.type === "reply")!;
    expect(await recordAgain(acme, { reply: bounced.id })).toMatchObject({ refused: "nothing" });
    expect(lines(await open(id))).toEqual(["It's on its way. bounced tom@example.com"]);
    expect(await emailsToday(acme)).toMatchObject({ used: 1 });
  });

  it("on a deleted ticket changes only the reply's line, which shows once it is restored", async () => {
    const { id, serviceId: sent } = await repliedTicket(by);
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
    const { id } = await repliedTicket(by);
    const before = await open(id);
    expect(await bounce("service-unknown", from)).toBeNull();
    expect(await open(id)).toEqual(before);
  });

  it("of another workspace's email changes nothing in either", async () => {
    const { id: ours } = await repliedTicket(by);
    const { id: theirs, serviceId: sent } = await repliedTicket({ ...by, db: bolt }, { staffId: "u-bo" });
    const before = [await open(ours), await open(theirs, bolt)];
    expect(await bounce(sent, "acme@mail.chatnow.help")).toBeNull();
    expect([await open(ours), await open(theirs, bolt)]).toEqual(before);
  });

  it("is refused while an email's ID isn't saved yet, so that the mail service tells us again", async () => {
    const { id, email } = await repliedTicket(by, { body: "Hello", unsent: true });
    // The service knows its ID, and we don't.
    await expect(bounce("service-1")).rejects.toThrow("being sent");
    await send(by, email);
    await bounce(lastId());
    expect(lines(await open(id))).toEqual(["Hello bounced tom@example.com"]);
  });
});

describe("an email that went by itself and couldn't be delivered", () => {
  it("is recorded and shows nowhere: a confirm email, whose link still works if it arrived after all", async () => {
    const form = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Where is my parcel", message: "Hello", botCheck: "a-token", trap: "" };
    await sendRequest({ ...by, regionDb, ip: null, botCheck: async () => "passed" }, form);
    const link = by.mails[0].text.match(/https?:\/\/\S+\/contact\/\S+/)![0];
    const held = () => heldList(acme, { staffId: "u-priya", role: "owner" }, undefined);
    const before = (await held())!.rows;
    expect(await bounce(lastId())).toMatchObject({ to: "tom@example.com", bounced: "first" });
    expect((await held())!.rows).toEqual(before);
    expect(await acme.select({ kind: outgoingEmail.kind, state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ kind: "confirm", state: "bounced" }]);
    expect(await confirmRequest(acme, files, new URL(link).searchParams.get("token")!)).toMatchObject({ state: "sent", number: 1 });
  });

  it("is recorded and shows nowhere: a receipt", async () => {
    await emailArrives({}, { store: files.store, receiptBy: by });
    const [{ id }] = (await inboxList(acme, priya.staff)).rows;
    await setStatus(id, "solved");
    const before = await open(id);
    await bounce(lastId());
    expect(await open(id)).toEqual(before);
    expect(await acme.select({ kind: outgoingEmail.kind, state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ kind: "receipt", state: "bounced" }]);
  });
});

it("a bounce of an email sent from the old address, before a change of subdomain, still reaches its reply (#152)", async () => {
  const { id, serviceId } = await repliedTicket(by);
  await moveTo(main, "w-acme", "acme-help");
  try {
    expect(await bounce(serviceId)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com", bounced: "first" });
    expect((await open(id)).status).toBe("open");
  } finally {
    await moveTo(main, "w-acme", "acme");
  }
});

describe("a reply that bounces for a CC (#192)", () => {
  /** A ticket with Sam and Ana copied in, and Priya's reply to all three: its ID, and the mail service's for the email. */
  const repliedToAll = () => repliedTicket(by, { copiedIn: ["sam@example.com", "ana@example.com"] });
  const delivery = async (id: string) => (await open(id)).thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0];

  it("names that address, reopens the ticket and is news for staff; a later one for someone else is only recorded", async () => {
    const { id, serviceId: sent } = await repliedToAll();
    expect(await bounce(sent, undefined, ["sam@example.com"])).toMatchObject({ bounced: "first", step: { kind: "undelivered", reopened: true } });
    expect(await delivery(id)).toMatchObject({ state: "bounced", failed: ["sam@example.com"] });
    expect((await open(id)).status).toBe("open");

    await setStatus(id, "pending");
    expect(await bounce(sent, undefined, ["ana@example.com"])).toMatchObject({ bounced: "again", step: null });
    expect(await delivery(id)).toMatchObject({ failed: ["sam@example.com", "ana@example.com"] });
    expect((await open(id)).status).toBe("pending");
  });

  it("is found for the test page by its ticket's number, with everyone it was sent to", async () => {
    const { serviceId: sent } = await repliedToAll();
    const from = "acme@mail.chatnow.help";
    expect(await lastSentReply({ main, workspaces }, from, 1)).toEqual({ serviceId: sent, from, to: "tom@example.com", cc: ["sam@example.com", "ana@example.com"] });
    expect(await lastSentReply({ main, workspaces }, from, 2)).toBeNull();
    expect(await lastSentReply({ main, workspaces }, "nobody@mail.chatnow.help", 1)).toBeNull();
  });
});
