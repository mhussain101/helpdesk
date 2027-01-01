// The reply address (#206, EML-03, baseline §1k, §1l) against real Postgres (PGlite, in memory): Acme in the UK, with a mail service
// that records what it is given, and an own domain whose state a test changes (src/test/domains.ts).
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { claimedDomain, provenSupportAddress } from "@/db/schema";
import { customer, ownDomain as ownDomainRow, supportAddress, user } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { askForDetails } from "@/features/details-request/details-request";
import { handleCall } from "@/features/receiving/handle-call";
import { bouncedReply, deliveredReply, forwardedTest } from "@/features/receiving/test-notices";
import { emailSettings } from "@/features/settings/email-settings";
import { addOwnDomain, checkOwnDomain, ownDomain, removeOwnDomain } from "@/features/settings/own-domain";
import { addSupportAddress, chooseReplyAddress, removeSupportAddress, sendForwardingTest, supportAddresses } from "@/features/settings/support-addresses";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { sendRequest } from "@/features/web-form/requests";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { testDomains } from "@/test/domains";
import { testFileStore } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { emailsToday, recordReceipt, send } from "./customer-email";
import { limitInSettings } from "./daily-limit";

const BUILT_IN = "acme@mail.chatnow.help";
const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

let main: MainDb;
let regionDbs: RegionDbs;
let workspaces: WorkspaceDirectory;
let db: WorkspaceDb;
let by: TestSender;
let domains: ReturnType<typeof testDomains>;

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk"] }));
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  db = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com", firstName: "Priya", surname: "Shah" }]);
});

beforeEach(async () => {
  await db.execute(sql`truncate own_domain, support_address, forwarding_test, email_count, ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  for (const region of ["eu", "uk"]) {
    await (await regionDbs(region)).delete(claimedDomain);
    await (await regionDbs(region)).delete(provenSupportAddress);
  }
  by = testSender(db, { workspace: { id: "w-acme", slug: "acme", region: "uk" } });
  domains = testDomains();
});

const as = (role: string) => ({
  staff: { role },
  workspace: { id: "w-acme", slug: "acme", region: "uk" },
  get db() {
    return db;
  },
});
const owner = as("owner");
const deps = () => ({ main, regionDbs, workspaces, store: testFileStore(), service: domains.service, dns: domains.dns, mailer: by.mailer, pause: by.pause, chatNow: testChatNowMail(regionDbs, { through: by.mailer }).chatNow });
const list = async () => (await supportAddresses(owner))!;
const idOf = async (address: string) => (await list()).find((one) => one.address === address)!.id;
/** Each support address with what it is to replies, in the page's order. */
const replies = async () => Object.fromEntries((await list()).map(({ address, reply }) => [address, reply]));
const address = async () => (await emailSettings(owner))!.replyAddress;

const domainIs = async (verified: boolean, domain = "acme.com") => {
  domains.say("uk", domain, verified);
  expect(await checkOwnDomain(deps(), owner)).toEqual({ ok: true, verified });
};
async function verifiedDomain(domain = "acme.com") {
  expect(await addOwnDomain(deps(), owner, domain)).toEqual({ ok: true });
  await domainIs(true, domain);
}
const add = async (...addresses: string[]) => {
  for (const one of addresses) expect(await addSupportAddress(deps(), owner, one)).toEqual({ ok: true });
};
/** Adds it unless it is there, sends its test, and the business's own email provider forwards that. */
async function tested(...addresses: string[]) {
  for (const one of addresses) {
    if (!(await list()).some((row) => row.address === one)) await add(one);
    expect(await sendForwardingTest(deps(), owner, await idOf(one))).toEqual({ ok: true });
    await handleCall(deps(), (await forwardedTest(deps(), BUILT_IN, one))!.call);
  }
  by.mails.length = 0;
}

async function newTicket(): Promise<string> {
  const made = await createTicket(db, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  return made.id;
}
/** Priya's public reply: whether it went. */
async function reply(id: string, now?: Date) {
  const added = await addMessage(db, priya, id, { kind: "reply", body: "It's on its way.", status: "pending" }, { now });
  if (!added.ok || !added.email) throw new Error("not recorded");
  return send(by, added.email);
}
const sender = ({ from, replyTo }: Mail) => ({ from, replyTo });
const FROM_SUPPORT = { from: "Acme Support <support@acme.com>", replyTo: "support@acme.com" };

describe("which address is the reply address", () => {
  it("is the first at the verified domain to pass its test, without a click", async () => {
    await verifiedDomain();
    await add("support@acme.com", "billing@acme.com");
    expect(await replies()).toEqual({ "support@acme.com": null, "billing@acme.com": null });
    expect(await address()).toBeNull();

    await tested("billing@acme.com");
    expect(await address()).toBe("billing@acme.com");
    // One added earlier that passes later doesn't take its place.
    await tested("support@acme.com");
    expect(await replies()).toEqual({ "support@acme.com": "can_be", "billing@acme.com": "in_use" });
  });

  it("is chosen as the domain is verified, when its address was tested before that: the oldest", async () => {
    await tested("support@acme.com", "billing@acme.com");
    await addOwnDomain(deps(), owner, "acme.com");
    expect(await replies()).toEqual({ "support@acme.com": null, "billing@acme.com": null });
    await domainIs(true);
    expect(await replies()).toEqual({ "support@acme.com": "in_use", "billing@acme.com": "can_be" });
  });

  it("is never one at another domain, one under or above it, nor an untested one", async () => {
    await verifiedDomain("help.acme.com");
    await tested("support@acme.com", "support@eu.help.acme.com", "acme@gmail.com");
    await add("billing@help.acme.com");
    expect(new Set(Object.values(await replies()))).toEqual(new Set([null]));
    for (const one of await list()) expect(await chooseReplyAddress(owner, one.id)).toEqual({ ok: true });
    expect(await address()).toBeNull();
  });

  it("changes with Use for replies, for the owner only", async () => {
    await verifiedDomain();
    await tested("support@acme.com", "billing@acme.com");
    expect(await chooseReplyAddress(as("agent"), await idOf("billing@acme.com"))).toBeNull();
    expect(await address()).toBe("support@acme.com");
    expect(await chooseReplyAddress(owner, await idOf("billing@acme.com"))).toEqual({ ok: true });
    expect(await replies()).toEqual({ "support@acme.com": "can_be", "billing@acme.com": "in_use" });
    // Taken off in another tab.
    expect(await chooseReplyAddress(owner, "00000000-0000-4000-8000-000000000000")).toEqual({ ok: true });
    expect(await address()).toBe("billing@acme.com");
  });

  it("stays while a later test of it is watched for, or doesn't arrive", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    await sendForwardingTest(deps(), owner, await idOf("support@acme.com"));
    expect(await replies()).toEqual({ "support@acme.com": "in_use" });
  });

  it("goes to the oldest other one when it is removed, and then back to none", async () => {
    await verifiedDomain();
    await tested("support@acme.com", "billing@acme.com", "sales@acme.com");
    await chooseReplyAddress(owner, await idOf("sales@acme.com"));
    await removeSupportAddress(deps(), owner, await idOf("sales@acme.com"));
    expect(await address()).toBe("support@acme.com");
    // Another one's removal changes nothing.
    await removeSupportAddress(deps(), owner, await idOf("billing@acme.com"));
    expect(await address()).toBe("support@acme.com");
    await removeSupportAddress(deps(), owner, await idOf("support@acme.com"));
    expect(await address()).toBeNull();
  });

  it("is right after the version before it ran, which keeps no choice: one tested meanwhile is used, and one removed meanwhile isn't", async () => {
    await verifiedDomain();
    await tested("support@acme.com", "billing@acme.com");
    await db.update(ownDomainRow).set({ replyAddress: null });
    expect(await replies()).toEqual({ "support@acme.com": "in_use", "billing@acme.com": "can_be" });

    await db.update(ownDomainRow).set({ replyAddress: "support@acme.com" });
    await db.delete(supportAddress).where(eq(supportAddress.address, "support@acme.com"));
    expect(await address()).toBe("billing@acme.com");
    await db.delete(supportAddress);
    expect(await address()).toBeNull();
  });

  it("can't be chosen while the domain isn't verified, as from a tab that is out of date", async () => {
    await verifiedDomain();
    await tested("support@acme.com", "billing@acme.com");
    await domainIs(false);
    expect(await chooseReplyAddress(owner, await idOf("billing@acme.com"))).toEqual({ ok: true });
    await domainIs(true);
    expect(await address()).toBe("support@acme.com");
  });

  it("is none once the domain is removed", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    await removeOwnDomain(deps(), owner);
    expect(await address()).toBeNull();
    expect((await ownDomain(owner))!.domain).toBeNull();
    expect(await replies()).toEqual({ "support@acme.com": null });
  });
});

describe("emails to customers", () => {
  it("come from it, all four kinds, and replies to them go there", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    const id = await newTicket();
    expect(await reply(id)).toBe(true);
    await send(by, await recordReceipt(db, id, "tom@example.com", new Date()));
    const request = { firstName: "Ana", surname: "Diaz", email: "ana@example.com", subject: "Refund", message: "Please.", botCheck: "a-token", trap: "" };
    expect(await sendRequest({ ...by, regionDb: await regionDbs("uk"), ip: null, botCheck: async () => "passed" }, request)).toMatchObject({ ok: true });
    await db.update(customer).set({ knownEmail: "tom@example.com" });
    const [tom] = await db.select().from(customer).where(eq(customer.email, "tom@example.com"));
    expect(await askForDetails(by, tom.id)).toEqual({});
    expect(by.mails.map(({ subject }) => subject)).toEqual(["Re: Where is my parcel [#1]", "Where is my parcel [#1]", "Confirm your request to Acme Support", "Acme Support would like your phone number"]);
    expect(by.mails.map(sender)).toEqual(Array(4).fill(FROM_SUPPORT));
  });

  it("come from the built-in address while there is none", async () => {
    await verifiedDomain();
    await add("support@acme.com");
    await reply(await newTicket());
    expect(by.mails.map(sender)).toEqual([{ from: `Acme Support <${BUILT_IN}>`, replyTo: BUILT_IN }]);
  });

  it("don't change who an email to staff comes from", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    const id = await newTicket();
    await reply(id);
    await db.update(user).set({ ticketEmails: true });
    const { bounced: about } = await handleCall(deps(), (await bouncedReply(deps(), BUILT_IN, 1))!);
    by.mails.length = 0;
    await sendTicketNews({ ...by, main, chatNow: testChatNowMail(regionDbs, { through: by.mailer }).chatNow }, about!.news!);
    expect(by.mails).toHaveLength(1);
    expect(by.mails[0]).toMatchObject({ to: "priya@example.com" });
    expect(by.mails[0].from ?? "").not.toContain("acme.com");
    expect(by.mails[0].replyTo ?? "").not.toContain("acme.com");
  });

  it("find their workspace when they bounce or are delivered, by the address they came from", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    const id = await newTicket();
    await reply(id);
    const delivery = async () => (await getTicket(db, id))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery!] : []))[0];

    const delivered = (await deliveredReply(deps(), BUILT_IN, 1))!;
    expect(delivered.email.from).toBe("support@acme.com");
    expect((await handleCall(deps(), delivered)).delivered).toMatchObject({ workspace: { id: "w-acme" }, to: "tom@example.com" });
    expect(await delivery()).toMatchObject({ delivered: ["tom@example.com"] });

    const { bounced } = await handleCall(deps(), (await bouncedReply(deps(), BUILT_IN, 1))!);
    expect(bounced).toMatchObject({ workspace: { id: "w-acme" }, failed: ["tom@example.com"], news: { kind: "undelivered" } });
    expect(await delivery()).toMatchObject({ state: "bounced" });
    expect(await getTicket(db, id)).toMatchObject({ status: "open" });
  });

  it("aren't found by an address that isn't proven, or no longer is", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    await reply(await newTicket());
    const call = (await deliveredReply(deps(), BUILT_IN, 1))!;
    expect((await handleCall(deps(), { ...call, email: { ...call.email, from: "billing@acme.com" } })).delivered).toBeNull();
    await removeSupportAddress(deps(), owner, await idOf("support@acme.com"));
    expect((await handleCall(deps(), call)).delivered).toBeNull();
  });

  it("are answered as before: the answer, forwarded in, joins its ticket", async () => {
    await verifiedDomain();
    await tested("support@acme.com");
    await reply(await newTicket());
    const [{ headers }] = by.mails;
    const email: IncomingEmail = {
      messageId: "<answer@example.com>",
      to: [BUILT_IN],
      toList: [{ name: null, address: "support@acme.com" }],
      ccList: [],
      from: { name: "Tom Baker", address: "tom@example.com" },
      subject: "Re: Where is my parcel [#1]",
      text: "Thanks!",
      html: "",
      files: [],
      answers: [headers!["Message-ID"]],
      automatic: null,
      verdict: null,
    };
    expect((await handleCall(deps(), { state: "received", email })).received).toMatchObject([{ number: 1, joined: true }]);
  });
});

describe("the day's limit", () => {
  it.each([
    [false, 0, 100],
    [false, 100, 100],
    [true, 0, null],
    [true, 799, null],
    [true, 800, 1000],
    [true, 1000, 1000],
  ])("in Settings, with a reply address (%s) and %i used, is %s", (hasReplyAddress, used, limit) => {
    expect(limitInSettings(hasReplyAddress, used)).toBe(limit);
  });

  const noon = new Date("2026-12-26T12:00:00Z");

  it("is 1,000 with a reply address and 100 without, whatever has gone", async () => {
    const id = await newTicket();
    await emailsIn(db, "sent", 100, { repliesOn: id }, noon);
    expect(await emailsToday(db, noon)).toEqual({ used: 100, limit: 100 });
    expect(await reply(id, noon)).toBe(false);

    await verifiedDomain();
    await tested("support@acme.com");
    expect(await emailsToday(db, noon)).toEqual({ used: 100, limit: 1000 });
    expect(await reply(id, noon)).toBe(true);

    await emailsIn(db, "sent", 899, { repliesOn: id }, noon);
    expect(await reply(id, noon)).toBe(false);
    const states = (await getTicket(db, id, noon))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" && entry.delivery?.state === "limit" ? [entry.delivery] : []));
    // Each says the limit it was stopped by.
    expect(states).toMatchObject([
      { left: 0, dayLimit: 100 },
      { left: 0, dayLimit: 1000 },
    ]);
    await db.update(customer).set({ knownEmail: "tom@example.com" });
    const [tom] = await db.select().from(customer);
    expect(await askForDetails(by, tom.id, noon)).toEqual({ error: "Today's limit of 1,000 emails is used up. Try again tomorrow." });

    await db.delete(supportAddress);
    await removeOwnDomain(deps(), owner);
    expect(await emailsToday(db, noon)).toEqual({ used: 1000, limit: 100 });
  });
});
