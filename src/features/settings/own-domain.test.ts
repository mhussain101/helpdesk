// The own domain (#205, baseline §1k, §1l) against real Postgres (PGlite, in memory): Acme in the UK and Bolt in the EU, each with its
// own database, with a mail service and a DNS whose answers a test can change (src/test/domains.ts), and the test mail service of
// ChatNow email (#460).
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { claimedDomain } from "@/db/schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { handleCall } from "@/features/receiving/handle-call";
import type { Mail } from "@/lib/mailer";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { recordsFor, testDomains } from "@/test/domains";
import { testFileStore } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { addOwnDomain, checkOwnDomain, checkOwnDomains, ownDomain, removeOwnDomain } from "./own-domain";

const DAY = 24 * 60 * 60_000;
const noon = new Date("2026-12-26T12:00:00Z");
const after = (ms: number) => new Date(noon.getTime() + ms);

let main: MainDb;
let regionDbs: RegionDbs;
let workspaces: WorkspaceDirectory;
let acmeDb: WorkspaceDb;
let boltDb: WorkspaceDb;
let domains: ReturnType<typeof testDomains>;
let chatNow: TestChatNowMail["chatNow"];
let failNext: TestChatNowMail["failNext"];
let mails: Mail[];

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk"] }));
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  acmeDb = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com" },
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", role: "agent" },
  ]);
  boltDb = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt", dataRegion: "eu" }, [{ id: "u-ben", name: "Ben", email: "ben@example.com" }]);
});

beforeEach(async () => {
  for (const db of [acmeDb, boltDb]) await db.execute(sql`truncate own_domain, unproven_domain, email_count`);
  for (const region of ["eu", "uk"]) await (await regionDbs(region)).delete(claimedDomain);
  domains = testDomains();
  ({ chatNow, failNext, mails } = testChatNowMail(regionDbs));
});

const as = (role: string, bolt = false) => ({
  staff: { role },
  workspace: bolt ? { id: "w-bolt", region: "eu" } : { id: "w-acme", region: "uk" },
  get db() {
    return bolt ? boltDb : acmeDb;
  },
});
const acme = as("owner");
const bolt = as("owner", true);
const deps = () => ({
  main,
  regionDbs,
  workspaces,
  service: domains.service,
  dns: domains.dns,
  chatNow,
});
const add = (typed: string, asking = acme, now = noon) => addOwnDomain(deps(), asking, typed, now);
const check = (now = noon, asking = acme) => checkOwnDomain(deps(), asking, now);
const remove = (asking = acme) => removeOwnDomain(deps(), asking);
const shown = async (now = noon, asking = acme) => (await ownDomain(asking, now))!.domain;
const found = async () => (await shown())!.records.map((record) => record.found);
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("adding a domain", () => {
  it("shows its 3 records, none found yet, and 7 days left", async () => {
    expect(await shown()).toBeNull();
    expect(await add("acme.com")).toEqual({ ok: true });
    expect(await shown()).toEqual({
      domain: "acme.com",
      verified: false, broken: false,
      records: recordsFor("acme.com").map((record) => ({ ...record, found: false })),
      noDmarc: true,
      checkedAt: null,
      daysLeft: 7,
    });
  });

  it.each([
    ["", "Enter a domain, like acme.com"],
    ["   ", "Enter a domain, like acme.com"],
    ["acme", "That isn't a domain. Enter it like acme.com"],
    ["https://acme.com", "That isn't a domain. Enter it like acme.com"],
    ["support@acme.com", "That isn't a domain. Enter it like acme.com"],
    ["acme.com/help", "That isn't a domain. Enter it like acme.com"],
    ["-acme.com", "That isn't a domain. Enter it like acme.com"],
    ["acme..com", "That isn't a domain. Enter it like acme.com"],
    ["192.168.0.1", "That isn't a domain. Enter it like acme.com"],
    [`${"a".repeat(64)}.com`, "That isn't a domain. Enter it like acme.com"],
    ["gmail.com", "Free email domains like gmail.com can't be used. Enter a domain your business owns."],
    ["Outlook.com", "Free email domains like gmail.com can't be used. Enter a domain your business owns."],
    // Ours: nobody may ever send as ChatNow.
    ["chatnow.help", "Another helpdesk already uses that domain"],
    ["uk.mail.chatnow.help", "Another helpdesk already uses that domain"],
    ["bolt.chatnow.help", "Another helpdesk already uses that domain"],
  ])("refuses %j", async (typed, error) => {
    expect(await add(typed)).toEqual({ ok: false, error });
    expect(await shown()).toBeNull();
    expect(domains.registered.size).toBe(0);
  });

  it.each([
    [" Help.ACME.com. ", "help.acme.com"],
    ["müller.example", "xn--mller-kva.example"],
  ])("takes %j as %s", async (typed, domain) => {
    expect(await add(typed)).toEqual({ ok: true });
    expect((await shown())!.domain).toBe(domain);
  });

  it("registers a UK workspace's in London's region and an EU one's in Frankfurt's", async () => {
    await add("acme.com");
    await add("bolt.example", bolt);
    expect([...domains.registered.keys()]).toEqual(["uk/acme.com", "eu/bolt.example"]);
  });

  it("refuses one that another helpdesk has, in the other data region too", async () => {
    await add("acme.com");
    expect(await add("ACME.com", bolt)).toEqual({ ok: false, error: "Another helpdesk already uses that domain" });
    expect(await shown(noon, bolt)).toBeNull();
    expect([...domains.registered.keys()]).toEqual(["uk/acme.com"]);
  });

  it("gives a domain to one of two helpdesks that add it at once", async () => {
    const answers = await Promise.all([add("acme.com"), add("acme.com", bolt)]);
    expect(answers.map((answer) => answer!.ok).sort()).toEqual([false, true]);
    expect(domains.registered.size).toBe(1);
  });

  it("keeps the one there is when a second is added, as from another tab", async () => {
    await add("acme.com");
    expect(await add("other.example")).toEqual({ ok: true });
    expect((await shown())!.domain).toBe("acme.com");
    expect([...domains.registered.keys()]).toEqual(["uk/acme.com"]);
    expect(await add("other.example", bolt)).toEqual({ ok: true });
  });

  it("when two are added at once, keeps one and lets go of the other", async () => {
    await Promise.all([add("acme.com"), add("other.example")]);
    const { domain } = (await shown())!;
    expect([...domains.registered.keys()]).toEqual([`uk/${domain}`]);
    expect(await (await regionDbs("uk")).select().from(claimedDomain)).toMatchObject([{ domain, workspaceId: "w-acme" }]);
  });

  it("when the mail service is down, says so and keeps nobody else from the domain", async () => {
    const logged = quiet();
    domains.is.down = true;
    expect(await add("acme.com")).toEqual({ ok: false, error: "We couldn't add the domain. Try again in a moment." });
    expect(await shown()).toBeNull();
    domains.is.down = false;
    expect(await add("acme.com", bolt)).toEqual({ ok: true });
    expect(logged).toHaveBeenCalled();
  });
});

describe("checking a domain", () => {
  beforeEach(() => add("acme.com"));

  it("turns records to found as they are, and the domain to verified only when the mail service says so", async () => {
    domains.addRecords("acme.com", 1);
    expect(await check(after(60_000))).toEqual({ ok: true, verified: false });
    expect(await shown()).toMatchObject({ verified: false, checkedAt: after(60_000) });
    expect(await found()).toEqual([true, false, false]);

    domains.addRecords("acme.com");
    await check(after(120_000));
    expect(await shown()).toMatchObject({ verified: false });
    expect(await found()).toEqual([true, true, true]);

    domains.say("uk", "acme.com", true);
    expect(await check(after(180_000))).toEqual({ ok: true, verified: true });
    expect(await shown()).toMatchObject({ verified: true, checkedAt: after(180_000), daysLeft: null });
  });

  it("turns a record that is gone back to not found", async () => {
    domains.addRecords("acme.com");
    await check();
    domains.removeRecords("acme.com");
    await check();
    expect(await found()).toEqual([false, false, false]);
  });

  it("advises a DMARC record only while there is none", async () => {
    await check();
    expect(await shown()).toMatchObject({ noDmarc: true });
    domains.dmarc.add("acme.com");
    await check();
    expect(await shown()).toMatchObject({ noDmarc: false });
  });

  it("gives no advice when it couldn't look for one", async () => {
    await remove();
    domains.is.dnsDown = true;
    await add("acme.com");
    expect(await shown()).toMatchObject({ noDmarc: false });
  });

  it("changes nothing of what was found when the DNS or the mail service can't say", async () => {
    domains.addRecords("acme.com");
    domains.dmarc.add("acme.com");
    domains.say("uk", "acme.com", true);
    await check();
    domains.is.dnsDown = true;
    domains.say("uk", "acme.com", null);
    expect(await check(after(DAY))).toEqual({ ok: true, verified: true });
    expect(await shown()).toMatchObject({ verified: true, noDmarc: false, checkedAt: after(DAY) });
    expect(await found()).toEqual([true, true, true]);
  });

  it("says so when the mail service can't be reached, and changes nothing", async () => {
    const logged = quiet();
    domains.is.down = true;
    expect(await check(after(DAY))).toEqual({ ok: false, error: "We couldn't check the domain. Try again in a moment." });
    expect(await shown()).toMatchObject({ checkedAt: null });
    expect(logged).toHaveBeenCalled();
  });

  it("shows a verified domain that no longer is as not verified, with no days left to count: it stays", async () => {
    domains.addRecords("acme.com");
    domains.say("uk", "acme.com", true);
    await check();
    domains.removeRecords("acme.com");
    domains.say("uk", "acme.com", false);
    await check(after(30 * DAY));
    expect(await shown(after(30 * DAY))).toMatchObject({ verified: false, daysLeft: null });
    expect(await found()).toEqual([false, false, false]);
  });

  it("doesn't bring a domain back that is removed during it", async () => {
    await add("acme.com");
    const look = domains.service.look;
    let removing: ReturnType<typeof remove> | undefined;
    domains.service.look = async (...asked) => {
      removing = remove();
      await new Promise((resolve) => setTimeout(resolve, 100));
      return look(...asked);
    };
    await check();
    expect(await removing).toEqual({ ok: true });
    expect(await shown()).toBeNull();
    expect(domains.registered.size).toBe(0);
  });

  it("does nothing once the domain is removed", async () => {
    await remove();
    expect(await check()).toEqual({ ok: true, verified: false });
    expect(await shown()).toBeNull();
  });
});

it("counts the days left down to 1 on the last day", async () => {
  await add("acme.com");
  const left = async (ms: number) => (await shown(after(ms)))!.daysLeft;
  expect(await left(1)).toBe(7);
  expect(await left(2 * DAY)).toBe(5);
  expect(await left(6 * DAY)).toBe(1);
  expect(await left(7 * DAY - 1)).toBe(1);
  // Until the daily job comes round.
  expect(await left(7 * DAY + 60_000)).toBe(1);
});

describe("removing a domain", () => {
  it("lets this helpdesk, or another, add it again", async () => {
    await add("acme.com");
    expect(await remove()).toEqual({ ok: true });
    expect(await shown()).toBeNull();
    expect(domains.registered.size).toBe(0);
    expect(await add("acme.com")).toEqual({ ok: true });
    await remove();
    expect(await add("acme.com", bolt)).toEqual({ ok: true });
  });

  it("keeps it when the mail service is down, to try again", async () => {
    const logged = quiet();
    await add("acme.com");
    domains.is.down = true;
    expect(await remove()).toEqual({ ok: false, error: "We couldn't remove the domain. Try again in a moment." });
    expect(await shown()).not.toBeNull();
    domains.is.down = false;
    expect(await remove()).toEqual({ ok: true });
    expect(logged).toHaveBeenCalled();
  });

  it("does nothing when there is none", async () => {
    expect(await remove()).toEqual({ ok: true });
  });
});

describe("adding a domain again that wasn't proven (owner, 29 Dec 2026)", () => {
  const daily = (now: Date) => checkOwnDomains(deps(), now);
  const wait = (words: string) => ({ ok: false, error: `acme.com wasn't verified within 7 days. You can add it again in ${words}.` });

  it("waits 7 days after the daily job removed it, while any other helpdesk can add it at once", async () => {
    await add("acme.com");
    await daily(after(9 * DAY)); // two days late
    expect(await add("ACME.com", acme, after(9 * DAY))).toEqual(wait("7 days"));
    expect(await add("acme.com", acme, after(16 * DAY - 1))).toEqual(wait("1 day"));
    expect(domains.registered.size).toBe(0);
    expect(await add("other.example", acme, after(9 * DAY))).toEqual({ ok: true });
    expect(await add("acme.com", bolt, after(9 * DAY))).toEqual({ ok: true });
  });

  it("starts 7 new days once the wait is over", async () => {
    await add("acme.com");
    await daily(after(7 * DAY));
    expect(await add("acme.com", acme, after(14 * DAY))).toEqual({ ok: true });
    expect(await shown(after(14 * DAY))).toMatchObject({ daysLeft: 7 });
  });

  it("goes on with its 7 days when the owner removed it and adds it again, so that nobody can keep a domain by doing so", async () => {
    await add("acme.com");
    await remove();
    expect(await add("acme.com", acme, after(6 * DAY))).toEqual({ ok: true });
    expect(await shown(after(6 * DAY))).toMatchObject({ daysLeft: 1 });
    await remove();
    expect(await add("acme.com", acme, after(8 * DAY))).toEqual(wait("6 days"));
  });

  it("has no wait and 7 new days for one that was verified", async () => {
    await add("acme.com");
    await remove();
    await add("acme.com", acme, after(DAY));
    domains.addRecords("acme.com");
    domains.say("uk", "acme.com", true);
    await check(after(DAY));
    await remove();
    expect(await add("acme.com", acme, after(8 * DAY))).toEqual({ ok: true });
    expect(await shown(after(8 * DAY))).toMatchObject({ daysLeft: 7 });
  });
});

it("is only for the owner", async () => {
  await add("acme.com");
  const agent = as("agent");
  expect(await ownDomain(agent)).toBeNull();
  expect(await add("other.example", agent)).toBeNull();
  expect(await check(noon, agent)).toBeNull();
  expect(await remove(agent)).toBeNull();
  expect((await shown())!.domain).toBe("acme.com");
});

describe("the daily job", () => {
  const daily = (now: Date) => checkOwnDomains(deps(), now);

  it("removes a domain not verified for 7 days, and emails the owner once", async () => {
    await add("acme.com");
    expect(await daily(after(7 * DAY - 1))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(mails).toEqual([]);

    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 0 });
    expect(await shown()).toBeNull();
    expect(domains.registered.size).toBe(0);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "priya@example.com", subject: "acme.com was removed from Acme's helpdesk", region: "uk" });
    expect(mails[0].from).toBeUndefined();
    expect(mails[0].text.split("\n\n")).toEqual([
      "acme.com wasn't verified within 7 days, so we removed it. Acme's emails to customers still come from acme@mail.chatnow.help.",
      "You can add it again after 7 days.",
      expect.stringMatching(/\/settings\/email$/),
    ]);
    expect(mails[0].html).toContain("Open email settings");

    expect(await daily(after(8 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(mails).toHaveLength(1);
    expect(await add("acme.com", bolt)).toEqual({ ok: true });
  });

  it("looks first, so it keeps one that was proven without anyone pressing Check now", async () => {
    await add("acme.com");
    domains.addRecords("acme.com");
    domains.say("uk", "acme.com", true);
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown()).toMatchObject({ verified: true });
    expect(mails).toEqual([]);
  });

  it("waits one day more for the mail service when all 3 records are there", async () => {
    await add("acme.com");
    domains.addRecords("acme.com");
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown(after(7 * DAY))).toMatchObject({ verified: false, daysLeft: 1 });
    expect(await daily(after(8 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 0 });
    expect(mails).toHaveLength(1);
  });

  it("keeps one that turns out verified just before it is removed", async () => {
    await add("acme.com");
    const look = domains.service.look;
    let verifying: Promise<unknown> | undefined;
    domains.service.look = async (...asked) => {
      verifying = Promise.resolve(acmeDb.execute(sql`update own_domain set verified = true, prove_by = null`));
      return look(...asked);
    };
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    await verifying;
    expect(await shown()).toMatchObject({ verified: true });
    expect(domains.registered.size).toBe(1);
    expect(mails).toEqual([]);
  });

  it("lets go of a domain whose adding broke off half way, once it can't still be going on", async () => {
    await (await regionDbs("uk")).insert(claimedDomain).values({ domain: "acme.com", workspaceId: "w-acme", claimedAt: noon });
    domains.say("uk", "acme.com", false);
    await add("other.example");
    await daily(after(60_000));
    expect(await add("acme.com", bolt)).toEqual({ ok: false, error: "Another helpdesk already uses that domain" });

    expect(await daily(after(DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect([...domains.registered.keys()]).toEqual(["uk/other.example"]);
    expect(await add("acme.com", bolt)).toEqual({ ok: true });
    expect((await shown())!.domain).toBe("other.example");
    expect(mails).toEqual([]);
  });

  it("leaves a verified domain alone, however long ago it was added", async () => {
    await add("acme.com");
    domains.say("uk", "acme.com", true);
    await check();
    expect(await daily(after(100 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown()).toMatchObject({ verified: true });
  });

  it("never removes one that was verified once, though it no longer is", async () => {
    await add("acme.com");
    domains.say("uk", "acme.com", true);
    await check();
    domains.say("uk", "acme.com", false);
    await check();
    expect(await daily(after(100 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown()).toMatchObject({ verified: false });
    expect(mails.filter(({ subject }) => subject.includes("removed"))).toEqual([]);
  });

  it("when the mail service can't be reached, removes nothing, emails nobody and tries again tomorrow", async () => {
    const logged = quiet();
    await add("acme.com");
    domains.is.down = true;
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 1 });
    expect(await shown()).not.toBeNull();
    expect(mails).toEqual([]);
    domains.is.down = false;
    expect(await daily(after(8 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 0 });
    expect(mails).toHaveLength(1);
    expect(logged).toHaveBeenCalled();
  });

  it("goes on to the next workspace after one that failed", async () => {
    quiet();
    await add("acme.com");
    await add("bolt.example", bolt);
    const look = domains.service.look;
    domains.service.look = async (region, ...rest) => (region === "uk" ? Promise.reject(new Error("down")) : look(region, ...rest));
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 1 });
    expect(mails.map(({ to }) => to)).toEqual(["ben@example.com"]);
  });

  it("goes on to the next region after one whose database is down", async () => {
    quiet();
    await add("acme.com");
    const euIsDown: RegionDbs = (region) => (region === "eu" ? Promise.reject(new Error("down")) : regionDbs(region));
    expect(await checkOwnDomains({ ...deps(), regionDbs: euIsDown }, after(7 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 1 });
  });

  it("removes it though its email can't go", async () => {
    const logged = quiet();
    await add("acme.com");
    failNext(Infinity);
    expect(await daily(after(7 * DAY))).toEqual({ removedDomains: 1, failedDomainChecks: 0 });
    expect(await shown()).toBeNull();
    expect(logged).toHaveBeenCalled();
  });

  it("emails the owner once when two runs of the job meet", async () => {
    await add("acme.com");
    const both = await Promise.all([daily(after(7 * DAY)), daily(after(7 * DAY))]);
    expect(both.map(({ removedDomains }) => removedDomains).sort()).toEqual([0, 1]);
    expect(mails).toHaveLength(1);
  });

  it("does nothing where the mail service has no own domains", async () => {
    await add("acme.com");
    expect(await checkOwnDomains({ ...deps(), service: null }, after(7 * DAY))).toEqual({ removedDomains: 0, failedDomainChecks: 0 });
    expect(await shown()).not.toBeNull();
  });
});

it("the test page switches a domain between verified and not, through the handler of what the mail service says", async () => {
  await add("acme.com");
  const say = (domain: string, verified: boolean) => handleCall({ main, regionDbs, workspaces, store: testFileStore() }, { state: "domain", domain, verified });
  expect((await say("acme.com", true)).domain).toEqual({ workspace: "Acme", change: null });
  expect(await shown()).toMatchObject({ verified: true });
  expect(await found()).toEqual([true, true, true]);
  expect((await say("acme.com", false)).domain).toMatchObject({ workspace: "Acme", change: { domain: "acme.com", what: "broke" } });
  expect(await shown()).toMatchObject({ verified: false });
  expect(await found()).toEqual([false, false, false]);
  expect((await say("nobody.example", true)).domain).toBeNull();
});
