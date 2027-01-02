// Each workspace's emails, counted day by day (#287, EML-01, EML-03), against real Postgres: PGlite in memory, with a mail
// service that takes every email unless it is down. Each count starts from what really causes the email.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { sentStaffEmail } from "@/db/schema";
import { emailCount, outgoingEmail, supportAddress, ticket, user } from "@/db/workspace-schema";
import { databaseNameFor, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { requestPasswordReset } from "@/features/auth/password-reset";
import { sendSubdomainReminder } from "@/features/auth/subdomain-reminder";
import { askForDetails } from "@/features/details-request/details-request";
import { receiveBounce } from "@/features/receiving/bounces";
import { receiveEmail } from "@/features/receiving/receiving";
import { sendSubdomainChanged } from "@/features/settings/change-subdomain";
import { googleConfirmationEmail } from "@/features/settings/google-confirmation";
import { addSupportAddress, sendForwardingTest } from "@/features/settings/support-addresses";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, createTicket } from "@/features/tickets/tickets";
import { sendRequest } from "@/features/web-form/requests";
import { storageUsed } from "@/features/files/storage-used";
import { recordAgain, send } from "@/features/customer-email/customer-email";
import { createAuth, type Auth } from "@/lib/auth";
import type { IncomingEmail } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { bytes, CONTENT, testFiles } from "@/test/files";
import { testSender, type TestSender } from "@/test/customer-emails";
import { makeWorkspace, verifiedOwner } from "@/test/workspaces";
import { countEmails, monthlyTotals } from "./email-counts";
import { countStaffBounce, forgetOldStaffEmails } from "./staff-emails";

let regionDbs: RegionDbs;
const files = testFiles("w-acme");
const today = () => new Date().toISOString().slice(0, 10);

let main: MainDb;
let servers: TestDatabases["servers"];
let regionDb: RegionDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let acmeAuth: Auth;
let by: TestSender;

const workspace = { id: "w-acme", slug: "acme", region: "uk" };
const priya = { staffId: "u-priya", role: "owner", staff: [{ id: "u-priya", name: "Priya Shah" }] };

beforeAll(async () => {
  const dbs = await testDatabases({ regions: ["eu", "uk"] });
  ({ main, regionDbs, workspaces, servers } = dbs);
  regionDb = await dbs.regionDbs("eu");
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com", ticketEmails: true },
    { id: "u-sam", name: "Sam Lee", email: "sam@example.com", role: "member", ticketEmails: true },
  ]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com", ticketEmails: true }]);
  acmeAuth = createAuth(acme, { regionDb: await regionDbs("uk"), main, workspaceId: "w-acme", region: "uk", chatNow: testChatNowMail(regionDbs, { through: { send: (mail) => by.mailer.send(mail) } }).chatNow, nextjs: false });
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate email_count, support_address, forwarding_test, ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  }
  for (const region of ["eu", "uk"]) await (await regionDbs(region)).delete(sentStaffEmail);
  // A login is emailed a reset link at most once a minute (#343).
  await acme.update(user).set({ resetEmailSentAt: null });
  by = testSender(acme, { workspace });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Each kind's total, all days together. */
const counts = async (db = acme): Promise<Record<string, number>> =>
  Object.fromEntries((await db.select().from(emailCount).orderBy(emailCount.kind)).map(({ kind, emails }) => [kind, emails]));

/** What sends the news of a ticket, its emails in the same list as the customers'. */
const newsBy = (dbs = regionDbs) => ({ ...by, main, chatNow: testChatNowMail(dbs, { through: by.mailer }).chatNow });

async function newTicket(): Promise<string> {
  const made = await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "Hello", priority: "normal", assignee: "" });
  if (!made.ok) throw new Error("refused");
  return made.id;
}
const copyIn = async (id: string, email: string) => addCc({ main, db: acme, workspace }, priya, id, email);
async function reply(id: string) {
  const added = await addMessage(acme, priya, id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email || added.email.refused) throw new Error("not emailed");
  await send(by, added.email);
  const [last] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.id, added.email.id));
  return last;
}

let arrived = 0;
const receive = (values: Partial<IncomingEmail> = {}, now = new Date()) =>
  receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<in-${++arrived}@example.com>`,
      to: ["acme@mail.chatnow.help"],
      toList: [],
      ccList: [],
      from: { name: "Tom Baker", address: "tom@example.com" },
      subject: "Where is my parcel",
      text: "It was due on Monday.",
      html: "",
      answers: [],
      automatic: null,
      files: [],
      verdict: null,
      ...values,
    },
    now,
  );

describe("sent to customers", () => {
  it("a reply counts once for each person it goes to, in its own workspace only", async () => {
    const id = await newTicket();
    await copyIn(id, "ann@example.com");
    await copyIn(id, "ben@example.com");
    await reply(id);
    expect(by.mails).toMatchObject([{ to: "tom@example.com", cc: ["ann@example.com", "ben@example.com"] }]);
    expect(await acme.select().from(emailCount)).toEqual([{ day: today(), kind: "reply", emails: 3 }]);
    expect(await counts(bolt)).toEqual({});
  });

  it("one that the mail service refuses isn't counted until Send again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await newTicket();
    by.failNext(Infinity);
    const { messageId } = await reply(id);
    expect(await counts()).toEqual({});
    by.failNext(0);
    await send(by, await recordAgain(acme, { reply: messageId! }));
    expect(await counts()).toEqual({ reply: 1 });
  });

  it("a receipt, a confirm email and Ask for details each have their own count", async () => {
    const [received] = await receive();
    await send(by, received.receipt!);
    const form = { firstName: "Ann", surname: "Lee", email: "ann@example.com", subject: "Hi", message: "Hello", botCheck: "a-token", trap: "" };
    await sendRequest({ ...by, regionDb, ip: null, botCheck: async () => "passed" }, form);
    const [{ customerId }] = await acme.select({ customerId: ticket.customerId }).from(ticket);
    await askForDetails(by, customerId);
    expect(await counts()).toEqual({ received: 1, receipt: 1, confirm: 1, details: 1 });
  });
});

describe("sent to staff", () => {
  it("each staff member emailed about a ticket counts", async () => {
    await sendTicketNews(newsBy(), { kind: "new_ticket", ticketId: await newTicket(), by: null });
    expect(await counts()).toEqual({ staff: 2 });
    expect(await counts(bolt)).toEqual({});
  });

  it("a password reset, a lockout and a changed subdomain are account emails", async () => {
    const owner = await verifiedOwner({ regionDbs, main, workspaces, mailer: by.mailer }, { email: "olu@olus.example" });
    // The one that verified the sign-up went before there was a workspace.
    expect(by.mails).toHaveLength(1);
    expect(await counts(owner.db)).toEqual({});

    await requestPasswordReset({ workspace: owner }, { email: "olu@olus.example" });
    expect(await counts(owner.db)).toEqual({ account: 1 });
    await requestPasswordReset({ workspace: owner }, { email: "nobody@olus.example" });
    expect(await counts(owner.db)).toEqual({ account: 1 });

    for (let tries = 1; tries <= 5; tries++) await owner.auth.api.signInEmail({ body: { email: "olu@olus.example", password: "wrong-horse-1" } }).catch(() => {});
    expect(by.mails.at(-1)!.subject).toBe("Your account was locked");
    expect(await counts(owner.db)).toEqual({ account: 2 });

    await sendSubdomainChanged({ db: acme, chatNow: newsBy().chatNow }, { workspaceId: "w-acme", workspaceName: "Acme", region: "uk", from: "old", to: "acme", by: "Priya Shah" });
    expect(await counts()).toEqual({ account: 2 });
    expect(await counts(bolt)).toEqual({});
  });

  it("Forgot your subdomain? is in no workspace's count", async () => {
    const { db } = await verifiedOwner({ regionDbs, main, workspaces, mailer: by.mailer }, { email: "ivy@ivys.example" });
    await sendSubdomainReminder({ regionDbs, main, chatNow: newsBy().chatNow }, { email: "ivy@ivys.example" });
    expect(by.mails).toHaveLength(2);
    expect(await counts(db)).toEqual({});
  });
});

describe("received", () => {
  it("counts once, however many of the workspace's addresses it was to and however often it is delivered", async () => {
    const email = { messageId: "<same@example.com>", toList: [{ name: null, address: "acme@mail.chatnow.help" }] };
    await Promise.all([receive(email), receive(email)]);
    await receive(email);
    expect(await counts()).toEqual({ received: 1 });
  });

  it("a held one counts, and one to an address nobody owns doesn't", async () => {
    expect(await receive({ verdict: "spam" })).toMatchObject([{ held: "spam" }]);
    expect(await receive({ to: ["nobody@mail.chatnow.help"] })).toEqual([]);
    expect(await counts()).toEqual({ received: 1 });
  });

  it("one to two workspaces counts in each", async () => {
    await receive({ to: ["acme@mail.chatnow.help", "bolt@mail.chatnow.help"] });
    expect([await counts(), await counts(bolt)]).toEqual([{ received: 1 }, { received: 1 }]);
  });

  it("a forwarding test counts when it goes and once when it comes back, and Google's code when it comes", async () => {
    const asking = { staff: { role: "owner" }, workspace, db: acme };
    await addSupportAddress({ main, regionDbs }, asking, "support@acme.com");
    const [{ id }] = await acme.select().from(supportAddress);

    const google = googleConfirmationEmail("support@acme.com", "acme@mail.chatnow.help", "111222333");
    await receive(google);
    await receive(google);
    expect(await counts()).toEqual({ received: 1 });

    expect(await sendForwardingTest({ regionDbs, chatNow: newsBy().chatNow }, asking, id)).toEqual({ ok: true });
    expect(await counts()).toEqual({ forwarding_test: 1, received: 1 });
    const { subject, text, html } = by.mails[0];
    await Promise.all([receive({ subject, text, html }), receive({ subject, text, html })]);
    await receive({ subject, text, html });
    expect(await counts()).toEqual({ forwarding_test: 1, received: 2 });
    expect(await acme.$count(ticket)).toBe(0);
  });
});

it("bounced counts each address once, however often and in whatever order the mail service tells of it", async () => {
  const id = await newTicket();
  await copyIn(id, "ann@example.com");
  const { serviceId } = await reply(id);
  const bounce = (...failed: string[]) => receiveBounce({ main, regionDbs, workspaces }, { serviceId: serviceId!, from: "acme@mail.chatnow.help", failed });
  await bounce("ann@example.com");
  await Promise.all([bounce("ann@example.com"), bounce("ann@example.com")]);
  expect(await counts()).toEqual({ reply: 2, bounced: 1 });
  await bounce("tom@example.com", "ann@example.com");
  expect(await counts()).toEqual({ reply: 2, bounced: 2 });
});

describe("an email to staff that bounced", () => {
  const bounced = (serviceId: string) => countStaffBounce({ regionDbs, workspaces }, { serviceId });
  const news = async () => sendTicketNews(newsBy(), { kind: "new_ticket", ticketId: await newTicket(), by: null });

  it("counts once, for its own workspace, however often the mail service tells of it", async () => {
    await news();
    await Promise.all([bounced("service-1"), bounced("service-1")]);
    expect(await bounced("service-1")).toBe(false);
    expect(await counts()).toEqual({ staff: 2, bounced: 1 });
    expect(await bounced("service-2")).toBe(true);
    expect(await counts()).toEqual({ staff: 2, bounced: 2 });
    expect(await counts(bolt)).toEqual({});
  });

  it("counts for an account email and a forwarding test too", async () => {
    await requestPasswordReset({ workspace: { auth: acmeAuth, db: acme } }, { email: "priya@example.com" });
    const asking = { staff: { role: "owner" }, workspace, db: acme };
    await addSupportAddress({ main, regionDbs }, asking, "support@acme.com");
    const [{ id }] = await acme.select().from(supportAddress);
    await sendForwardingTest({ regionDbs, chatNow: newsBy().chatNow }, asking, id);
    expect([await bounced("service-1"), await bounced("service-2")]).toEqual([true, true]);
    expect(await counts()).toEqual({ account: 1, forwarding_test: 1, bounced: 2 });
  });

  it("is remembered by its ID and workspace alone, in the workspace's own region, for 30 days", async () => {
    const DAY = 24 * 60 * 60_000;
    await news();
    const [uk, eu] = [await regionDbs("uk"), await regionDbs("eu")];
    expect(await uk.select().from(sentStaffEmail)).toEqual(["service-1", "service-2"].map((serviceId) => ({ serviceId, workspaceId: "w-acme", sentAt: expect.any(Date) })));
    expect(await eu.$count(sentStaffEmail)).toBe(0);
    await forgetOldStaffEmails(uk, new Date(Date.now() + 29 * DAY));
    expect(await uk.$count(sentStaffEmail)).toBe(2);
    await forgetOldStaffEmails(uk, new Date(Date.now() + 30 * DAY));
    expect(await uk.$count(sentStaffEmail)).toBe(0);
    expect(await bounced("service-1")).toBe(false);
  });

  it("another email's news changes nothing", async () => {
    await news();
    expect(await bounced("a sign-up's")).toBe(false);
    expect(await counts()).toEqual({ staff: 2 });
  });

  it("when the region database is down, the emails still go and count, and the error is logged", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const downDbs = async () => Promise.reject(new Error("down"));
    await sendTicketNews(newsBy(downDbs), { kind: "new_ticket", ticketId: await newTicket(), by: null });
    expect(by.mails).toHaveLength(2);
    expect(await counts()).toEqual({ staff: 2 });
    expect(logged).toHaveBeenCalledTimes(2);
  });
});

it("counts on Amazon too, where the region is in the address", async () => {
  vi.stubEnv("MAIL_SERVICE", "amazon");
  const { serviceId } = await reply(await newTicket());
  await receive({ to: ["acme@uk.mail.chatnow.help"] });
  await receiveBounce({ main, regionDbs, workspaces }, { serviceId: serviceId!, from: "acme@uk.mail.chatnow.help", failed: [] });
  expect(await counts()).toEqual({ reply: 1, received: 1, bounced: 1 });
});

it("emails at the same moment all count", async () => {
  await Promise.all(Array.from({ length: 10 }, () => countEmails(acme, "reply", 2)));
  expect(await counts()).toEqual({ reply: 20 });
});

it("the day is UTC's", async () => {
  await countEmails(acme, "reply", 1, new Date("2026-12-31T23:59:59.999Z"));
  await countEmails(acme, "reply", 1, new Date("2027-01-01T00:00:00Z"));
  expect(await acme.select().from(emailCount).orderBy(emailCount.day)).toEqual([
    { day: "2026-12-31", kind: "reply", emails: 1 },
    { day: "2027-01-01", kind: "reply", emails: 1 },
  ]);
});

it("erasing the ticket and its emails changes no total", async () => {
  await reply(await newTicket());
  await receive();
  const before = await counts();
  await acme.delete(ticket);
  expect(await acme.$count(outgoingEmail)).toBe(0);
  expect(before).toEqual({ received: 1, reply: 1 });
  expect(await counts()).toEqual(before);
});

it("when counting fails, every email still goes and comes in, and the error is logged", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const id = await newTicket();
  await acme.execute(sql`alter table email_count rename to email_count_gone`);
  try {
    expect(await reply(id)).toMatchObject({ state: "sent", serviceId: "service-1" });
    expect(await receive()).toMatchObject([{ held: null, again: false }]);
    await sendTicketNews(newsBy(), { kind: "new_ticket", ticketId: id, by: null });
    await requestPasswordReset({ workspace: { auth: acmeAuth, db: acme } }, { email: "priya@example.com" });
    // In any order: the news goes to each of the staff, in none of its own.
    expect(by.mails.map(({ to }) => to).toSorted()).toEqual(["priya@example.com", "priya@example.com", "sam@example.com", "tom@example.com"]);
    expect(logged).toHaveBeenCalledTimes(5);
    expect(logged.mock.calls.flat().join(" ")).not.toContain("@");
  } finally {
    await acme.execute(sql`alter table email_count_gone rename to email_count`);
  }
});

describe("a month's totals", () => {
  const totalsOf = async (workspaceId: string, month = "2026-12") => (await monthlyTotals({ workspaces, servers }, month)).find((total) => total.workspaceId === workspaceId);

  it("are every workspace's own, by its ID, for that month alone", async () => {
    await countEmails(acme, "reply", 3, new Date("2026-11-30T23:00:00Z"));
    await countEmails(acme, "reply", 1, new Date("2026-12-01T00:00:00Z"));
    await countEmails(acme, "reply", 2, new Date("2026-12-31T23:00:00Z"));
    await countEmails(acme, "account", 1, new Date("2026-12-05T00:00:00Z"));
    await countEmails(acme, "received", 7, new Date("2026-12-05T00:00:00Z"));
    await countEmails(acme, "bounced", 1, new Date("2026-12-05T00:00:00Z"));
    await countEmails(acme, "reply", 9, new Date("2027-01-01T00:00:00Z"));
    expect(await totalsOf("w-acme")).toEqual({ workspaceId: "w-acme", region: "uk", sent: 4, received: 7, bounced: 1, kinds: { reply: 3, account: 1, received: 7, bounced: 1 }, fileBytes: 0 });
    expect(await totalsOf("w-bolt")).toEqual({ workspaceId: "w-bolt", region: "eu", sent: 0, received: 0, bounced: 0, kinds: {}, fileBytes: 0 });
  });

  it("have the size of each workspace's files now, as Settings counts it, whichever month is asked for (#292)", async () => {
    const lid = { name: "lid.jpg", type: "image/jpeg", content: bytes(CONTENT.jpg), inline: false };
    await receive({ files: [lid] });
    await receive({ files: [lid], verdict: "spam" });
    // On a ticket and on a held message, in the UK; none in the EU.
    expect(await totalsOf("w-acme")).toMatchObject({ region: "uk", fileBytes: 2 * CONTENT.jpg.length });
    expect(await totalsOf("w-acme", "2020-01")).toMatchObject({ received: 0, fileBytes: await storageUsed(acme) });
    expect(await totalsOf("w-bolt")).toMatchObject({ region: "eu", fileBytes: 0 });
    // A deleted ticket's count until it can no longer be restored.
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await acme.update(ticket).set({ deletedAt: new Date(thirtyDaysAgo.getTime() + 60_000) });
    expect(await totalsOf("w-acme")).toMatchObject({ fileBytes: 2 * CONTENT.jpg.length });
    await acme.update(ticket).set({ deletedAt: thirtyDaysAgo });
    expect(await totalsOf("w-acme")).toMatchObject({ fileBytes: CONTENT.jpg.length });
  });

  it("a workspace whose database can't be read says so, and the others still show", async () => {
    const lost = { ...servers, eu: { ...servers.eu, open: (name: string) => Promise.reject(new Error(`No database ${name}`)) } };
    const totals = await monthlyTotals({ workspaces, servers: lost }, "2026-12");
    expect(totals.find(({ workspaceId }) => workspaceId === "w-bolt")).toEqual({ workspaceId: "w-bolt", region: "eu", error: expect.stringContaining(databaseNameFor("w-bolt")) });
    expect(totals.find(({ workspaceId }) => workspaceId === "w-acme")).toMatchObject({ sent: 0, fileBytes: 0 });
  });

  it.each(["2026", "2026-13", "2026-1", "December"])("refuses %s as a month", async (month) => {
    await expect(monthlyTotals({ workspaces, servers }, month)).rejects.toThrow("2026-12");
  });
});
