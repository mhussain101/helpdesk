// Support addresses (#203, EML-01, baseline §1k, §1l) against real Postgres (PGlite, in memory): Acme in the UK and Bolt in the
// EU, each with its own database, and the test mail service of ChatNow email (#460).
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { provenSupportAddress } from "@/db/schema";
import { customer, emailCount, forwardingTest, heldMessage, message, settings, supportAddress, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveEmail } from "@/features/receiving/receiving";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { getTicket } from "@/features/tickets/tickets";
import { emailsToday } from "@/features/customer-email/customer-email";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { testFiles } from "@/test/files";
import { makeWorkspace, moveTo } from "@/test/workspaces";
import { googleConfirmationEmail } from "./google-confirmation";
import { addSupportAddress, forgetOldForwardingTests, receiveForwardingTest, removeSupportAddress, sendForwardingTest, supportAddresses } from "./support-addresses";

const files = testFiles("w-acme");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const noon = new Date("2026-12-26T12:00:00Z");
const after = (ms: number) => new Date(noon.getTime() + ms);

let main: MainDb;
let regionDbs: RegionDbs;
let workspaces: WorkspaceDirectory;
let acmeDb: WorkspaceDb;
let boltDb: WorkspaceDb;
let chat: TestChatNowMail;
let mails: Mail[];

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk"] }));
  // Opened here, as one first opened in a test is closed after it.
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  acmeDb = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme-old", dataRegion: "uk" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  boltDb = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt", dataRegion: "eu" });
  await moveTo(main, "w-acme", "acme", noon);
});

beforeEach(async () => {
  for (const db of [acmeDb, boltDb]) {
    await db.execute(sql`truncate support_address, forwarding_test, ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message, email_count cascade`);
  }
  for (const region of ["eu", "uk"]) await (await regionDbs(region)).delete(provenSupportAddress);
  chat = testChatNowMail(regionDbs);
  mails = chat.mails;
});

const as = (role: string, bolt = false) => ({
  staff: { role },
  workspace: bolt ? { id: "w-bolt", slug: "bolt", region: "eu" } : { id: "w-acme", slug: "acme", region: "uk" },
  get db() {
    return bolt ? boltDb : acmeDb;
  },
});
const acme = as("owner");
const bolt = as("owner", true);
const deps = () => ({ main, regionDbs, chatNow: chat.chatNow });

const add = (address: string, asking = acme, now = noon) => addSupportAddress(deps(), asking, address, now);
const list = async (asking = acme, now = noon) => (await supportAddresses(asking, now))!;
const statuses = async (asking = acme, now = noon) => (await list(asking, now)).map(({ status }) => status);
const idOf = async (address: string, asking = acme) => (await list(asking)).find((one) => one.address === address)!.id;
const test = async (address: string, now = noon, asking = acme) => sendForwardingTest(deps(), asking, await idOf(address, asking), now);

let sent = 0;
/** An email comes in, to Acme's built-in address unless it says otherwise, as a mail service hands it over. */
const receive = (values: Partial<IncomingEmail> = {}, now = noon) =>
  receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<in-${++sent}@example.com>`,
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
const to = (...addresses: string[]) => addresses.map((address) => ({ name: null, address }));

/** The test email with this mail's code comes back, forwarded. */
const forward = (mail: Mail, now = noon, values: Partial<IncomingEmail> = {}) =>
  receive({ from: { name: "ChatNow", address: "accounts@chatnow.help" }, toList: to(mail.to), subject: mail.subject, text: mail.text, html: mail.html, ...values }, now);

/** Adds the address and passes its test. */
async function pass(address: string, asking = acme) {
  await add(address, asking);
  await test(address, noon, asking);
  await forward(mails.at(-1)!, noon, { to: [`${asking.workspace.slug}@mail.chatnow.help`] });
}

const nothingMade = async (db = acmeDb) => expect([await db.$count(ticket), await db.$count(heldMessage), await db.$count(customer)]).toEqual([0, 0, 0]);

describe("adding a support address", () => {
  it("lists it in lower case as not tested yet, after those before it", async () => {
    expect(await add(" Support@Acme.com ")).toEqual({ ok: true });
    expect(await add("acme.team@gmail.com")).toEqual({ ok: true });
    expect(await list()).toEqual([
      { id: expect.any(String), address: "support@acme.com", status: "untested", testedAt: null, reply: null, google: null },
      { id: expect.any(String), address: "acme.team@gmail.com", status: "untested", testedAt: null, reply: null, google: null },
    ]);
    expect(await list(bolt)).toEqual([]);
    expect(mails).toEqual([]);
  });

  it.each([
    ["nothing", ""],
    ["no address", "acme.com"],
    ["one that is too long", `${"a".repeat(250)}@acme.com`],
  ])("refuses %s", async (_, address) => {
    expect(await add(address)).toEqual({ ok: false, error: "Enter a valid email address" });
  });

  it("refuses one already added, whatever its case", async () => {
    await add("support@acme.com");
    expect(await add("SUPPORT@acme.com")).toEqual({ ok: false, error: "You've already added that address" });
  });

  it("refuses the built-in address, also of a subdomain the workspace has left", async () => {
    for (const address of ["acme@mail.chatnow.help", "acme-old@mail.chatnow.help"]) {
      expect(await add(address)).toEqual({ ok: false, error: "That's your helpdesk's own address" });
    }
  });

  it("refuses one that another helpdesk uses, in another data region too, and any other built-in address", async () => {
    await pass("support@acme.com");
    const taken = { ok: false, error: "Another helpdesk already uses that address" };
    expect(await add("Support@acme.com", bolt)).toEqual(taken);
    expect(await add("acme@mail.chatnow.help", bolt)).toEqual(taken);
    expect(await add("nobody-yet@mail.chatnow.help", bolt)).toEqual(taken);
    expect(await list(bolt)).toEqual([]);
  });

  it("refuses a sixth, also when two are added at once", async () => {
    for (const n of [1, 2, 3, 4]) await add(`team${n}@acme.com`);
    const full = { ok: false, error: "You can add at most 5 support addresses. Remove one first." };
    const both = await Promise.all([add("team5@acme.com"), add("team6@acme.com")]);
    expect(both).toContainEqual({ ok: true });
    expect(both).toContainEqual(full);
    expect(await add("team7@acme.com")).toEqual(full);
    expect(await list()).toHaveLength(5);
  });
});

describe("an address no test has passed for", () => {
  it("keeps nobody else out: the first helpdesk to pass its test gets it, and the other is told when it sends one", async () => {
    await add("support@acme.com", bolt);
    await pass("support@acme.com");
    expect(await statuses()).toEqual(["works"]);
    expect(await test("support@acme.com", noon, bolt)).toEqual({ ok: false, error: "Another helpdesk already uses that address" });
    expect(await statuses(bolt)).toEqual(["untested"]);
  });

  it("doesn't pass on a test sent before another helpdesk got it, and that email is still no ticket", async () => {
    await add("support@acme.com", bolt);
    await test("support@acme.com", noon, bolt);
    const boltsTest = mails[0];
    await pass("support@acme.com");
    expect(await forward(boltsTest, noon, { to: ["bolt@mail.chatnow.help"] })).toEqual([]);
    expect(await statuses(bolt, after(3 * MINUTE))).toEqual(["failed"]);
    await nothingMade(boltDb);
  });
});

describe("the test email", () => {
  it("goes from ChatNow, through the workspace's region, in the owner's words, and counts towards no customer limit", async () => {
    await add("support@acme.com");
    expect(await test("support@acme.com")).toEqual({ ok: true });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "support@acme.com", region: "uk", subject: "ChatNow forwarding test" });
    expect(mails[0].from).toBeUndefined();
    expect(mails[0].text).toMatch(/^This is a test email from ChatNow to check that support@acme\.com forwards to your helpdesk\. You don't need to do anything\.\n\nTest code: [0-9a-f]{32}$/);
    expect(await emailsToday(acmeDb, noon)).toMatchObject({ used: 0 });
  });

  it("is watched for 2 minutes, then didn't arrive", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    expect(await statuses(acme, after(2 * MINUTE - 1))).toEqual(["waiting"]);
    expect(await statuses(acme, after(2 * MINUTE))).toEqual(["failed"]);
  });

  it("passes when it arrives in time, with no ticket, held message or customer", async () => {
    await add("support@acme.com");
    await add("billing@acme.com");
    await test("support@acme.com");
    expect(await forward(mails[0], after(MINUTE))).toEqual([]);
    expect(await list(acme, after(MINUTE))).toMatchObject([
      { address: "support@acme.com", status: "works", testedAt: after(MINUTE) },
      { address: "billing@acme.com", status: "untested", testedAt: null },
    ]);
    await nothingMade();
  });

  it("still passes when it arrives days later, or after a newer one was sent", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    await test("support@acme.com", after(5 * MINUTE));
    await forward(mails[0], after(3 * DAY));
    expect(await list(acme, after(3 * DAY))).toMatchObject([{ status: "works", testedAt: after(3 * DAY) }]);
  });

  it.each<[string, (mail: Mail) => Partial<IncomingEmail>]>([
    ["from a changed sender, with a changed subject", () => ({ from: { name: null, address: "forwarder@acme.com" }, subject: "[Support] Fwd: test" })],
    ["with no sender", () => ({ from: { name: null, address: "" } })],
    ["with only its formatted version", () => ({ text: "" })],
    ["marked as automatic, or judged spam", () => ({ automatic: "automatic_reply", verdict: "spam" })],
  ])("passes when it is forwarded %s", async (_, change) => {
    await add("support@acme.com");
    await test("support@acme.com");
    await forward(mails[0], noon, change(mails[0]));
    expect(await statuses()).toEqual(["works"]);
    await nothingMade();
  });

  it("counts once: a second copy changes nothing and is no ticket", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    await forward(mails[0]);
    await test("support@acme.com", after(MINUTE));
    expect(await forward(mails[0], after(2 * MINUTE))).toEqual([]);
    expect(await list(acme, after(2 * MINUTE))).toMatchObject([{ status: "waiting", testedAt: noon }]);
    await nothingMade();
  });

  it("is an ordinary email at another helpdesk, where it passes nothing, and is still no ticket here once its address is taken off", async () => {
    await add("support@acme.com");
    await add("support@acme.com", bolt);
    await test("support@acme.com");
    // A customer of Bolt's who got it asks what it is.
    const asks = { to: ["bolt@mail.chatnow.help"], from: { name: "Tom Baker", address: "tom@example.com" }, text: `What is this?\n\n${mails[0].text}` };
    expect(await forward(mails[0], noon, asks)).toMatchObject([{ held: null, number: 1 }]);
    expect(await statuses(bolt)).toEqual(["untested"]);
    await removeSupportAddress(deps(), acme, await idOf("support@acme.com"));
    expect(await forward(mails[0])).toEqual([]);
    await nothingMade();
  });

  it("can't be made up: an email with a code of its own is an ordinary one", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    const [{ id }] = await acmeDb.select().from(forwardingTest);
    await receive({ text: `Test code: ${id}${"0".repeat(16)}` });
    expect(await acmeDb.$count(ticket)).toBe(1);
    expect(await statuses()).toEqual(["waiting"]);
  });

  it("isn't sent again while one is being watched, and can be sent again after, also once it passed", async () => {
    await add("support@acme.com");
    await Promise.all([test("support@acme.com"), test("support@acme.com")]);
    expect(await test("support@acme.com", after(MINUTE))).toEqual({ ok: true });
    expect(mails).toHaveLength(1);
    await forward(mails[0], after(MINUTE));
    await test("support@acme.com", after(MINUTE + 1));
    expect(mails).toHaveLength(2);
    expect(await statuses(acme, after(MINUTE + 1))).toEqual(["waiting"]);
  });

  it("goes 20 times a day for a workspace, also when addresses are taken off and added again", async () => {
    for (let i = 0; i < 20; i++) {
      const now = after(i * 2 * MINUTE);
      await add("support@acme.com", acme, now);
      expect(await test("support@acme.com", now)).toEqual({ ok: true });
      await removeSupportAddress(deps(), acme, await idOf("support@acme.com"));
    }
    await add("support@acme.com", acme, after(40 * MINUTE));
    const limit = { ok: false, error: "You've sent 20 test emails today. You can send more tomorrow." };
    expect(await test("support@acme.com", after(11 * 60 * MINUTE))).toEqual(limit);
    expect(await statuses()).toEqual(["untested"]);
    expect(mails).toHaveLength(20);
    expect(await test("support@acme.com", after(12 * 60 * MINUTE))).toEqual({ ok: true });
  });

  it("is still watched for when its address is taken off and added again, so nothing more is sent", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    await removeSupportAddress(deps(), acme, await idOf("support@acme.com"));
    await add("support@acme.com", acme, after(2 * MINUTE - 1));
    expect(await statuses(acme, after(2 * MINUTE - 1))).toEqual(["waiting"]);
    await test("support@acme.com", after(2 * MINUTE - 1));
    expect(mails).toHaveLength(1);
    await forward(mails[0], after(2 * MINUTE));
    expect(await statuses(acme, after(2 * MINUTE))).toEqual(["works"]);

    // One that came, or is no longer watched for, says nothing about an address added anew.
    await removeSupportAddress(deps(), acme, await idOf("support@acme.com"));
    await add("support@acme.com", acme, after(2 * MINUTE));
    expect(await statuses(acme, after(2 * MINUTE))).toEqual(["untested"]);
  });

  it("says so when the mail service won't take it, and the address stays as it was", async () => {
    await add("support@acme.com");
    chat.failNext(Infinity);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await test("support@acme.com")).toEqual({ ok: false, error: "We couldn't send the test email. Try again in a moment." });
    expect(JSON.stringify(error.mock.calls)).not.toContain("support@acme.com");
    error.mockRestore();
    expect(await statuses()).toEqual(["untested"]);
    // Tried three times under one key, and its row stays, so it counts towards the day's. Nothing was sent to count.
    expect(chat.tries.map(({ idempotencyKey }) => idempotencyKey)).toEqual(Array(3).fill(expect.stringMatching(/^forwarding-test\/[0-9a-f]{16}$/)));
    expect(new Set(chat.tries.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1);
    expect(await acmeDb.$count(forwardingTest)).toBe(1);
    expect(await acmeDb.$count(emailCount)).toBe(0);
    chat.failNext(0);
    expect(await test("support@acme.com")).toEqual({ ok: true });
  });

  it("carries no \"automatic\" mark, so that it is forwarded, and counts as a forwarding test", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    expect(mails).toHaveLength(1);
    expect(mails[0].headers).toBeUndefined();
    expect(await acmeDb.select().from(emailCount)).toMatchObject([{ kind: "forwarding_test", emails: 1 }]);
  });

  it("is forgotten after 30 days, and its address's status stays", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    await forgetOldForwardingTests(acmeDb, after(30 * DAY - 1));
    expect(await acmeDb.$count(forwardingTest)).toBe(1);
    await forgetOldForwardingTests(acmeDb, after(30 * DAY));
    expect(await acmeDb.$count(forwardingTest)).toBe(0);
    expect(await statuses(acme, after(30 * DAY))).toEqual(["failed"]);
    // One that turns up even now is an ordinary email, and passes nothing.
    expect(await forward(mails[0], after(30 * DAY))).toMatchObject([{ held: null, number: 1 }]);
    expect(await statuses(acme, after(30 * DAY))).toEqual(["failed"]);
  });
});

describe("Google's confirmation email (#204)", () => {
  const builtIn = "acme@mail.chatnow.help";
  const confirm = (address: string, code: string, values: Partial<IncomingEmail> = {}) => receive({ ...googleConfirmationEmail(address, builtIn, code), ...values });
  const codes = async (asking = acme) => (await list(asking)).map(({ google }) => google?.code ?? null);

  it("shows its code and link under its address, and is no ticket, held message or customer", async () => {
    await add("support@acme.com");
    await add("billing@acme.com");
    expect(await confirm("Billing@acme.com", "482913075")).toEqual([]);
    expect(await list()).toMatchObject([
      { address: "support@acme.com", google: null },
      { address: "billing@acme.com", status: "untested", google: { code: "482913075", link: expect.stringMatching(/^https:\/\/mail-settings\.google\.com\/mail\/vf-/) } },
    ]);
    await nothingMade();
  });

  // Word for word one that Google sent, but for its addresses: lists.freebsd.org/pipermail/freebsd-questions/2012-August/244059.html
  it("knows one from Google's older sender and link, with its subject over two lines", async () => {
    await add("792889b7@gmail.com");
    const link = "https://isolated.mail.google.com/mail/vf-8b8057926a-acme%40mail.chatnow.help-ZCrBKm329rqlkkSwdB7jbBUVGT8";
    const text = `792889b7@gmail.com has requested to automatically forward mail to your email\naddress ${builtIn}.\nConfirmation code: 87581243\n\nplease click the link below to confirm the request:\n\n${link}\n\nclick this link to cancel this\nverification:\n${link.replace("vf-", "uf-")}`;
    const subject = "(#87581243) Gmail Forwarding Confirmation - Receive Mail from\n\t792889b7@gmail.com";
    expect(await receive({ from: { name: "Gmail Team", address: "mail-noreply@google.com" }, subject, text })).toEqual([]);
    expect(await list()).toMatchObject([{ google: { code: "87581243", link } }]);
  });

  it("is caught in another language, with only a formatted version, or when marked as automatic", async () => {
    await add("support@acme.com");
    const { text } = googleConfirmationEmail("support@acme.com", builtIn, "111222333");
    const link = text.match(/https:\S+vf-\S+/)![0];
    const german = { subject: "(#111222333) Bestätigung der Gmail-Weiterleitung – E-Mails von support@acme.com empfangen", text: "", html: `<p><a href="${link}">Bestätigen</a></p>` };
    expect(await confirm("support@acme.com", "111222333", { ...german, automatic: "automatic_reply" })).toEqual([]);
    expect(await list()).toMatchObject([{ google: { code: "111222333", link } }]);
    await nothingMade();
  });

  it("replaces the first code with a second one's", async () => {
    await add("support@acme.com");
    await confirm("support@acme.com", "111222333");
    await confirm("support@acme.com", "444555666");
    expect(await list()).toMatchObject([{ google: { code: "444555666", link: expect.stringContaining("444555666") } }]);
  });

  it("goes when that address's test passes, not another's, and with its address", async () => {
    await add("support@acme.com");
    await add("billing@acme.com");
    await confirm("support@acme.com", "111222333");
    await confirm("billing@acme.com", "444555666");
    await test("support@acme.com");
    expect(await codes()).toEqual(["111222333", "444555666"]);
    await forward(mails[0]);
    expect(await codes()).toEqual([null, "444555666"]);
    await removeSupportAddress(deps(), acme, await idOf("billing@acme.com"));
    await add("billing@acme.com");
    expect(await codes()).toEqual([null, null]);
  });

  it("is dropped when it is for an address the workspace hasn't added, also one that forwards to a support address", async () => {
    await add("support@acme.com");
    await add("billing@acme.com", bolt);
    expect(await confirm("billing@acme.com", "111222333")).toEqual([]);
    expect(await receive(googleConfirmationEmail("tom@example.com", "support@acme.com", "444555666"))).toEqual([]);
    expect([...(await codes()), ...(await codes(bolt))]).toEqual([null, null]);
    await nothingMade();
  });

  it.each<[string, Partial<IncomingEmail>]>([
    ["from anyone but Google", { from: { name: "Gmail Team", address: "forwarding-noreply@google.com.example.com" } }],
    ["whose link leads anywhere but Gmail", { text: "https://mail-settings.google.com.example.com/mail/vf-1 https://example.com/mail/vf-1 https://mail.google.com@example.com/mail/vf-1" }],
    ["that only has the link to cancel", { text: "https://mail-settings.google.com/mail/uf-1" }],
  ])("is an ordinary email when it is one %s", async (_, values) => {
    await add("support@acme.com");
    await confirm("support@acme.com", "111222333", values);
    expect(await codes()).toEqual([null]);
    expect(await acmeDb.$count(ticket)).toBe(1);
  });
});

describe("taking one off", () => {
  it("takes it off at once, and another helpdesk can then have it", async () => {
    await pass("support@acme.com");
    expect(await removeSupportAddress(deps(), acme, await idOf("support@acme.com"))).toBe(true);
    expect(await list()).toEqual([]);
    await pass("support@acme.com", bolt);
    expect(await statuses(bolt)).toEqual(["works"]);
  });

  it("lets go of one whose test arrives while it is taken off", async () => {
    await add("support@acme.com");
    await test("support@acme.com");
    // It is taken off after the test was found and before it is recorded.
    const between: RegionDbs = async (region) => {
      await acmeDb.delete(supportAddress);
      return regionDbs(region);
    };
    expect(await receiveForwardingTest({ main, regionDbs: between }, acme, { subject: "", text: mails[0].text, html: "" }, noon)).toBe(true);
    expect(await add("support@acme.com", bolt)).toEqual({ ok: true });
    expect(await test("support@acme.com", noon, bolt)).toEqual({ ok: true });
  });

  it("takes only the workspace's own: another's stays its own, and an ID that isn't one changes nothing", async () => {
    await pass("support@acme.com");
    await add("support2@acme.com", bolt);
    expect(await removeSupportAddress(deps(), bolt, await idOf("support@acme.com"))).toBe(true);
    expect(await removeSupportAddress(deps(), bolt, "nonsense")).toBe(true);
    expect(await statuses()).toEqual(["works"]);
    expect(await add("support@acme.com", bolt)).toMatchObject({ ok: false });
  });
});

it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s, and changes nothing", async (role) => {
  await add("support@acme.com");
  const id = await idOf("support@acme.com");
  expect(await supportAddresses(as(role), noon)).toBeNull();
  expect(await addSupportAddress(deps(), as(role), "billing@acme.com", noon)).toBeNull();
  expect(await sendForwardingTest(deps(), as(role), id, noon)).toBeNull();
  expect(await removeSupportAddress(deps(), as(role), id)).toBeNull();
  expect(await list()).toMatchObject([{ address: "support@acme.com", status: "untested" }]);
  expect(mails).toEqual([]);
});

describe("an email that was forwarded in", () => {
  const writtenTo = async () => (await acmeDb.select({ writtenTo: message.writtenTo }).from(message).orderBy(message.createdAt)).map((one) => one.writtenTo);
  const opened = async () => (await getTicket(acmeDb, (await acmeDb.select().from(ticket))[0].id))!;

  it("becomes a ticket that records which address it was written to: the first support address on To, then Cc, else the built-in one", async () => {
    await add("support@acme.com");
    await add("billing@acme.com");
    await receive({ toList: to("Billing@acme.com"), ccList: to("support@acme.com") });
    await receive({ toList: to("sam@example.com"), ccList: to("support@acme.com", "billing@acme.com") });
    await receive({ toList: to("acme@mail.chatnow.help") });
    await receive({ toList: to("someone@example.com") });
    expect(await writtenTo()).toEqual(["billing@acme.com", "support@acme.com", "acme@mail.chatnow.help", "acme@mail.chatnow.help"]);
  });

  it("shows it on the ticket, and on a reply that joins it", async () => {
    await add("billing@acme.com");
    await receive({ toList: to("billing@acme.com") });
    await receive({ subject: "Re: Where is my parcel [#1]", toList: to("acme@mail.chatnow.help") });
    const messages = (await opened()).thread.filter((entry) => entry.kind === "message");
    expect(messages).toMatchObject([{ byEmail: true, writtenTo: "billing@acme.com" }, { byEmail: true, writtenTo: "acme@mail.chatnow.help" }]);
  });

  it("keeps it while the email is held", async () => {
    await add("billing@acme.com");
    await receive({ toList: to("billing@acme.com"), automatic: "automatic_reply" });
    const [held] = await acmeDb.select().from(heldMessage);
    await ticketFromHeldMessage(acmeDb, files, { staffId: "u-priya", role: "owner" }, held.id, noon);
    expect(await writtenTo()).toEqual(["billing@acme.com"]);
  });

  it("never makes a CC of a support address, by email or by a staff member", async () => {
    await add("support@acme.com");
    await receive({ toList: to("support@acme.com"), ccList: to("sam@example.com") });
    const { id, ccs } = await opened();
    expect(ccs.map(({ email }) => email)).toEqual(["sam@example.com"]);
    const adding = { main, db: acmeDb, workspace: acme.workspace };
    expect(await addCc(adding, { staffId: "u-priya" }, id, "Support@acme.com")).toEqual({ ok: false, error: "That's one of your helpdesk's own addresses" });
    await removeCc(acmeDb, { staffId: "u-priya" }, id, ccs[0].id);
  });

  it("makes no CC of one that was added while the email was held", async () => {
    await receive({ toList: to("acme@mail.chatnow.help", "support@acme.com", "sam@example.com"), verdict: "spam" });
    await add("support@acme.com");
    const [held] = await acmeDb.select().from(heldMessage);
    await ticketFromHeldMessage(acmeDb, files, { staffId: "u-priya", role: "owner" }, held.id, noon);
    const people = (await acmeDb.select({ email: customer.email }).from(customer)).map(({ email }) => email);
    expect(people.sort()).toEqual(["sam@example.com", "tom@example.com"]);
  });

  it("is held when it is from a support address, only at the workspace that has it", async () => {
    await add("support@acme.com");
    const from = { name: "Acme", address: "Support@acme.com" };
    expect(await receive({ from })).toMatchObject([{ held: "own_address" }]);
    expect(await receive({ from, to: ["bolt@mail.chatnow.help"] })).toMatchObject([{ held: null, number: 1 }]);
    expect(await acmeDb.$count(ticket)).toBe(0);
  });
});

it("leaves the workspace's other settings alone", async () => {
  const before = await acmeDb.select().from(settings);
  await pass("support@acme.com");
  expect(await acmeDb.select().from(settings)).toEqual(before);
  expect(await acmeDb.$count(supportAddress)).toBe(1);
});
