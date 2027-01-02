// A verified domain that stops being verified, and comes back (#207, baseline §1k, §1l), against real Postgres (PGlite, in memory): Acme in the
// UK, whose emails come from support@acme.com until its domain breaks. The mail service records what it is given, and refuses an email from
// a domain that isn't verified, as the real one does.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { claimedDomain, provenSupportAddress, sentStaffEmail } from "@/db/schema";
import { emailCount, supportAddress, user } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { emailsToday, recordReceipt, send, type Sender } from "@/features/customer-email/customer-email";
import { handleCall } from "@/features/receiving/handle-call";
import { forwardedTest } from "@/features/receiving/test-notices";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { UnverifiedSender } from "@/lib/hand-over";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases } from "@/test/databases";
import { testDomains } from "@/test/domains";
import { testFileStore } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { emailSettings } from "./email-settings";
import { addOwnDomain, checkOwnDomain, checkOwnDomains, ownDomain, refuseOwnDomain, removeOwnDomain } from "./own-domain";
import { tellOwner } from "./own-domain-emails";
import { addSupportAddress, removeSupportAddress, sendForwardingTest, supportAddresses } from "./support-addresses";

let main: MainDb;
let regionDbs: RegionDbs;
let workspaces: WorkspaceDirectory;
let db: WorkspaceDb;
let domains: ReturnType<typeof testDomains>;
/** What sends Acme's emails to customers, and the mail service that ChatNow's go through too. */
let service: TestSender;
/** Every email that was handed to the mail service, and those it took. */
let tries: Mail[];
let mails: Mail[];
/** The mail service takes none from the built-in address. */
let builtInIsDown: boolean;

const BUILT_IN = "acme@mail.chatnow.help";
const FROM_BUILT_IN = `Acme Support <${BUILT_IN}>`;
const FROM_SUPPORT = "Acme Support <support@acme.com>";
const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk"] }));
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  db = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com" },
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", role: "agent" },
  ]);
});

const store = testFileStore();
function startService() {
  builtInIsDown = false;
  const refusal = ({ from }: Mail) => {
    if (builtInIsDown && from === FROM_BUILT_IN) return new Error("down");
    const domain = from?.match(/@([^>]+)>?$/)?.[1];
    return domain && domains.registered.get(`uk/${domain}`)?.verified === false ? new UnverifiedSender("refused") : null;
  };
  service = testSender(db, { workspace: inWorkspace().workspace, store, refusal });
  ({ tries, mails } = service);
}
const deps = () => ({ main, regionDbs, workspaces, store, service: domains.service, dns: domains.dns, chatNow: testChatNowMail(regionDbs, { through: service.mailer }).chatNow });
const inWorkspace = () => ({ db, workspace: { id: "w-acme", slug: "acme", region: "uk" } });
const owner = () => ({ staff: { role: "owner" }, ...inWorkspace() });
const by = (): Sender => ({ ...service, domainRefused: async (_, domain) => {
  const news = await refuseOwnDomain(deps(), inWorkspace(), domain);
  return news && (() => tellOwner(deps(), news));
} });
const daily = () => checkOwnDomains(deps());
const shown = async () => (await ownDomain(owner()))!.domain!;
const replyAddress = async () => (await emailSettings(owner()))!.replyAddress;
const toOwner = () => mails.filter(({ from }) => from === undefined);
const subjects = () => toOwner().map(({ to, subject }) => `${to}: ${subject}`);
const BROKE = "priya@example.com: acme.com is no longer verified for Acme's helpdesk";
const WORKS = "priya@example.com: acme.com is verified again";

/** The business's DNS records are there, and so the mail service takes the domain as proven; or neither. */
const recordsAre = (there: boolean) => {
  if (there) domains.addRecords("acme.com");
  else domains.removeRecords("acme.com");
  domains.say("uk", "acme.com", there);
};

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await db.execute(sql`truncate own_domain, unproven_domain, support_address, forwarding_test, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, email_count cascade`);
  for (const region of ["eu", "uk"]) {
    await (await regionDbs(region)).delete(claimedDomain);
    await (await regionDbs(region)).delete(provenSupportAddress);
  }
  domains = testDomains();
  startService();
  // Acme's emails come from support@acme.com.
  await addOwnDomain(deps(), owner(), "acme.com");
  recordsAre(true);
  await checkOwnDomain(deps(), owner());
  await addSupportAddress(deps(), owner(), "support@acme.com");
  await sendForwardingTest(deps(), owner(), (await supportAddresses(owner()))![0].id);
  await handleCall(deps(), (await forwardedTest(deps(), BUILT_IN, "support@acme.com"))!.call);
  expect(await replyAddress()).toBe("support@acme.com");
  // Without the emails of all that.
  startService();
  await (await regionDbs("uk")).delete(sentStaffEmail); // that test email's
});

async function newTicket(): Promise<string> {
  const made = await createTicket(db, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  return made.id;
}
async function reply(id: string) {
  const added = await addMessage(db, priya, id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not recorded");
  return send(by(), added.email);
}

it("isn't news when a domain is verified for the first time, checked again or removed", async () => {
  await checkOwnDomain(deps(), owner());
  await daily();
  await removeOwnDomain(deps(), owner());
  expect(mails).toEqual([]);
});

describe.each([
  ["Check now", () => checkOwnDomain(deps(), owner())],
  ["the daily job", daily],
])("a domain that %s finds no longer verified", (_, look) => {
  it("sends from the built-in address, 100 a day, and says which records are missing", async () => {
    domains.removeRecords("acme.com");
    domains.addRecords("acme.com", 1);
    domains.say("uk", "acme.com", false);
    await look();
    const domain = await shown();
    expect(domain).toMatchObject({ verified: false, broken: true, daysLeft: null });
    expect(domain.records.map(({ found }) => found)).toEqual([true, false, false]);
    expect(await replyAddress()).toBeNull();
    expect((await emailsToday(db)).limit).toBe(100);
    expect(await reply(await newTicket())).toBe(true);
    expect(mails.at(-1)).toMatchObject({ to: "tom@example.com", from: FROM_BUILT_IN, replyTo: BUILT_IN });
  });

  it("emails the owner once, and once when it works again, and is back as it was", async () => {
    recordsAre(false);
    await look();
    await look();
    await daily();
    expect(subjects()).toEqual([BROKE]);

    recordsAre(true);
    await look();
    await look();
    expect(subjects()).toEqual([BROKE, WORKS]);
    expect(await replyAddress()).toBe("support@acme.com");
    expect((await emailsToday(db)).limit).toBe(1000);
    await reply(await newTicket());
    expect(mails.at(-1)).toMatchObject({ from: FROM_SUPPORT, replyTo: "support@acme.com" });

    // The next break is another.
    recordsAre(false);
    await look();
    expect(subjects()).toEqual([BROKE, WORKS, BROKE]);
  });
});

describe("the emails to the owner", () => {
  const words = () => toOwner().at(-1)!.text.split("\n\n");

  it("say what happened, from ChatNow", async () => {
    recordsAre(false);
    await daily();
    expect(words()).toEqual([
      "ChatNow can no longer send email as acme.com, because its DNS records have changed.",
      "Until they are back, Acme's emails to customers come from acme@mail.chatnow.help, at most 100 a day. Settings shows which record is missing.",
      expect.stringMatching(/\/settings\/email$/),
    ]);
    expect(toOwner()[0].html).toContain("Open email settings");
    expect(toOwner()[0].region).toBe("uk");

    recordsAre(true);
    await daily();
    expect(words()).toEqual(["Acme's emails to customers come from support@acme.com again."]);
  });

  it("say what is missing when it works again but there is no reply address (owner, 29 Dec 2026)", async () => {
    recordsAre(false);
    await daily();
    await removeSupportAddress(deps(), owner(), (await supportAddresses(owner()))![0].id);
    recordsAre(true);
    await daily();
    expect(subjects()).toEqual([BROKE, WORKS]);
    expect(words()).toEqual([
      "To send Acme's emails to customers from it, add a support address at acme.com and send it a test email.",
      expect.stringMatching(/\/settings\/email$/),
    ]);
    expect(toOwner().at(-1)!.html).toContain("Open email settings");
  });

  describe.each(["removed", "broke", "works"] as const)("when it %s", (what) => {
    const at = new Date("2027-01-01T12:00:00Z");
    const tell = () => tellOwner(deps(), { ...inWorkspace(), domain: "acme.com", what, at });
    const accountEmails = async () => (await db.select().from(emailCount).where(eq(emailCount.kind, "account"))).map(({ emails }) => emails);
    const remembered = async () => (await (await regionDbs("uk")).select().from(sentStaffEmail)).map(({ serviceId }) => serviceId).sort();

    it("each owner has one of their own, marked as automatic, counted as an account email and remembered for its bounce", async () => {
      await db.update(user).set({ role: "owner" }).where(eq(user.id, "u-aisha"));
      try {
        await tell();
      } finally {
        await db.update(user).set({ role: "agent" }).where(eq(user.id, "u-aisha"));
      }
      const byAddress = [...mails].sort((a, b) => a.to.localeCompare(b.to));
      expect(byAddress).toMatchObject([
        { to: "aisha@example.com", idempotencyKey: `domain-${what}/u-aisha/acme.com/${at.getTime()}`, headers: { "Auto-Submitted": "auto-generated" } },
        { to: "priya@example.com", idempotencyKey: `domain-${what}/u-priya/acme.com/${at.getTime()}`, headers: { "Auto-Submitted": "auto-generated" } },
      ]);
      expect(await accountEmails()).toEqual([2]);
      expect(await remembered()).toEqual(["service-1", "service-2"]);
    });

    it("one that the mail service doesn't take isn't counted or remembered, and breaks nothing", async () => {
      service.failNext(Infinity);
      await tell();
      expect(tries).toHaveLength(3);
      expect(await accountEmails()).toEqual([]);
      expect(await remembered()).toEqual([]);
    });
  });

  it("go once when two checks meet", async () => {
    recordsAre(false);
    await Promise.all([daily(), checkOwnDomain(deps(), owner()), checkOwnDomain(deps(), owner())]);
    expect(subjects()).toEqual([BROKE]);
  });

  it("don't stop anything when they can't go", async () => {
    recordsAre(false);
    service.failNext(Infinity);
    expect(await daily()).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown()).toMatchObject({ verified: false });
  });
});

it("changes nothing when the mail service can't say or can't be reached", async () => {
  domains.removeRecords("acme.com");
  domains.say("uk", "acme.com", null);
  await daily();
  domains.is.down = true;
  expect(await daily()).toEqual({ removedDomains: 0, failedDomainChecks: 1 });
  expect(await replyAddress()).toBe("support@acme.com");
  expect(mails).toEqual([]);
});

it("is found verified by the daily job when it never was, without an email", async () => {
  await removeOwnDomain(deps(), owner());
  await addOwnDomain(deps(), owner(), "acme.com");
  recordsAre(true);
  await daily();
  expect(await shown()).toMatchObject({ verified: true });
  expect(mails).toEqual([]);
});

describe("an email that the mail service refuses because of the domain", () => {
  it("goes out from the built-in address in the same try, and marks the domain not verified", async () => {
    const id = await newTicket();
    recordsAre(false); // and nobody has looked yet
    expect(await reply(id)).toBe(true);
    const toTom = () => tries.filter(({ to }) => to === "tom@example.com").map(({ from }) => from);
    // Not tried three times: it would be refused again.
    expect(toTom()).toEqual([FROM_SUPPORT, FROM_BUILT_IN]);
    // The customer doesn't wait for the email to the owner.
    expect(mails.map(({ to }) => to)).toEqual(["tom@example.com", "priya@example.com"]);
    expect(mails.find(({ to }) => to === "tom@example.com")).toMatchObject({ from: FROM_BUILT_IN, replyTo: BUILT_IN, subject: "Re: Where is my parcel [#1]" });
    const domain = await shown();
    expect(domain).toMatchObject({ verified: false, daysLeft: null });
    expect(domain.records.map(({ found }) => found)).toEqual([false, false, false]);
    expect(subjects()).toEqual([BROKE]);

    // The next is from the built-in address at once, and the daily job has no more news.
    await reply(id);
    expect(toTom()).toHaveLength(3);
    await daily();
    expect(subjects()).toEqual([BROKE]);
    // Its bounce is told of by the address it really came from.
    expect((await getTicket(db, id))!.thread.filter((line) => line.kind === "message" && line.delivery?.state === "sent")).toHaveLength(2);
  });

  it("goes out though more than 100 went today, while the next is stopped at 100", async () => {
    const id = await newTicket();
    await emailsIn(db, "sent", 150, { repliesOn: id });
    recordsAre(false);
    expect(await reply(id)).toBe(true);
    expect(await reply(id)).toBe(false);
    const thread = (await getTicket(db, id))!.thread;
    expect(thread.filter((line) => line.kind === "message").at(-1)).toMatchObject({ delivery: { state: "limit", left: 0, dayLimit: 100 } });
  });

  it("is the same for one that goes by itself", async () => {
    const id = await newTicket();
    const receipt = await db.transaction((tx) => recordReceipt(tx, id, "tom@example.com", new Date()));
    recordsAre(false);
    expect(await send(by(), receipt)).toBe(true);
    expect(mails.find(({ to }) => to === "tom@example.com")).toMatchObject({ from: FROM_BUILT_IN });
  });

  it("two at once give the owner one email", async () => {
    const id = await newTicket();
    recordsAre(false);
    expect(await Promise.all([reply(id), reply(id)])).toEqual([true, true]);
    expect(subjects()).toEqual([BROKE]);
  });

  it("isn't sent when the mail service is down for the built-in address too", async () => {
    const id = await newTicket();
    recordsAre(false);
    builtInIsDown = true;
    const added = await addMessage(db, priya, id, { kind: "reply", body: "Hi", status: "pending" });
    if (!added.ok || !added.email) throw new Error("not recorded");
    expect(await send(by(), added.email)).toBe(false);
    // The owner is told all the same.
    expect(subjects()).toEqual([BROKE]);
  });
});

it("a customer's answer to a reply sent from the built-in address meanwhile joins its ticket", async () => {
  const id = await newTicket();
  recordsAre(false);
  await reply(id);
  const answer: IncomingEmail = {
    messageId: "<answer-1@example.com>",
    to: [BUILT_IN],
    toList: [{ name: null, address: BUILT_IN }],
    ccList: [],
    from: { name: "Tom Baker", address: "tom@example.com" },
    subject: "Re: Where is my parcel [#1]",
    text: "Thank you!",
    html: "",
    files: [],
    answers: [],
    automatic: null,
    verdict: null,
  };
  await handleCall(deps(), { state: "received", email: answer });
  const thread = (await getTicket(db, id))!.thread;
  expect(thread).toContainEqual(expect.objectContaining({ kind: "message", body: "Thank you!" }));
  expect(await db.$count(supportAddress, eq(supportAddress.address, "support@acme.com"))).toBe(1);
});
