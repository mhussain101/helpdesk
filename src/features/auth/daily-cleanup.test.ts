// Daily cleanup (#47, D65, baseline §1b): unfinished sign-ups are deleted 7 days after their first submit, every
// expired session gets its idle sign-out row, deleted tickets are erased after 30 days (#93), and what customers' logins leave
// behind goes (#488). Real Postgres (PGlite, in memory), the test mail service and a fake clock, through the real sign-up,
// change-email, sign-in and ticket paths.
import { eq, getTableName, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { emailsSentToAddress, signingUpBrowser, unfinishedSignUp, verifiedStaffEmail } from "@/db/schema";
import {
  account, customer, customerAccount, customerLogin, customerResendPressByIp, customerResetPressByIp, customerSession, customerSignInFailureByIp, customerSignUp,
  customerSignUpBrowser, customerSignUpEmails, customerVerification, forwardingTest, heldMessage, message, outgoingEmail, session, signInEvent, ticket, ticketEvent,
  user as staffLogin, verification,
} from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import { databaseNameFor, type DatabaseServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, sendAgain, signedInCustomer, signIn as customerSignIn, signUp as customerSignUpWith } from "@/features/customer-logins/customer-logins";
import { requestPasswordReset as requestCustomerReset, resetLinkWorks, resetPassword as resetCustomerPassword } from "@/features/customer-logins/password-reset";
import { deleteTicket, restoreTicket } from "@/features/tickets/deleted-tickets";
import { createTicket } from "@/features/tickets/new-ticket";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testChatNowMail } from "@/test/chatnow-emails";
import { ACME } from "@/test/acme";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { testSender } from "@/test/customer-emails";
import { testDatabases, type MemoryServer } from "@/test/databases";
import { makeWorkspace, verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { testFileStore } from "@/test/files";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { cleanUpRegions, runDailyCleanup } from "./daily-cleanup";
import { requestPasswordReset as requestStaffReset } from "./password-reset";
import { closeEveryExpiredSession } from "./sign-in-audit";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let eu: MemoryServer;
let workspaces: WorkspaceDirectory;
let chatNow: ChatNowMail;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The daily job in the data regions, and how many sign-ups it deleted. */
async function deleteUnfinishedSignUps() {
  const { deletedSignUps, failedRegions } = await cleanUpRegions(regionDbs, main);
  expect(failedRegions).toBe(0);
  return deletedSignUps;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  const dbs = await testDatabases({ regions: ["eu", "uk"] });
  ({ main, regionDbs, workspaces } = dbs);
  eu = dbs.servers.eu;
  db = await regionDbs("eu");
  ({ chatNow } = testChatNowMail(regionDbs));
});
afterEach(() => vi.useRealTimers());

const password = "correct-horse-1";
const deps = () => ({ db, region: "eu", chatNow });

async function signUp(email: string, workspaceAddress: string) {
  const result = await signUpOwner({ regionDbs, main, chatNow }, { email, password, workspaceName: "Acme", workspaceAddress, timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error(`sign-up failed: ${JSON.stringify(result.fieldErrors)}`);
  return { ...result, signUpId: result.workspaceId };
}

const newOwner = (email: string, workspaceAddress: string) =>
  verifiedOwner({ regionDbs, main, workspaces }, { email, password, workspaceAddress });

/** Whether a new sign-up can take this workspace address. */
async function addressIsFree(workspaceAddress: string): Promise<boolean> {
  const result = await signUpOwner({ regionDbs, main, chatNow }, {
    email: `new-${workspaceAddress}@example.com`,
    password,
    workspaceName: "New",
    workspaceAddress,
    timezone: "Europe/London",
    dataRegion: "eu",
  });
  return result.ok;
}

/** Every row the cleanup should leave behind for this sign-up: none, once deleted. */
const rowsOf = async (signUpId: string, email: string) => ({
  signUps: await db.$count(unfinishedSignUp, eq(unfinishedSignUp.id, signUpId)),
  browsers: await db.$count(signingUpBrowser, eq(signingUpBrowser.signUpId, signUpId)),
  sent: await db.$count(emailsSentToAddress, eq(emailsSentToAddress.email, email)),
  holds: (await list.entry(main, signUpId)) ? 1 : 0,
});

const none = { signUps: 0, browsers: 0, sent: 0, holds: 0 };

describe("an unfinished sign-up", () => {
  it("is deleted 7 days after it was first submitted, with everything it left, and its address is freed", async () => {
    const email = "priya@example.com";
    const { signUpId } = await signUp(email, "acme");
    at(2 * MINUTE);
    await resendFromHoldingPage(deps(), signUpId);
    expect(await rowsOf(signUpId, email)).toMatchObject({ signUps: 1, browsers: 1, sent: 1, holds: 1 });

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps()).toBe(1);

    expect(await rowsOf(signUpId, email)).toEqual(none);
    expect(await addressIsFree("acme")).toBe(true);
  });

  it("survives until 7 days have passed, even if its address was changed and the email resent since", async () => {
    const { signUpId } = await signUp("priya@exmaple.com", "acme");
    at(6 * DAY);
    await changeEmail(deps(), signUpId, { email: "priya@example.com" });
    at(6 * DAY + 2 * MINUTE);
    await resendFromHoldingPage(deps(), signUpId);

    at(7 * DAY - MINUTE);
    expect(await deleteUnfinishedSignUps()).toBe(0);
    expect(await rowsOf(signUpId, "priya@example.com")).toMatchObject({ signUps: 1, holds: 1 });

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps()).toBe(1);
    expect(await rowsOf(signUpId, "priya@example.com")).toEqual(none);
    // The address it changed away from has no record of its emails left either.
    expect(await db.select().from(emailsSentToAddress)).toEqual([]);
  });

  it("is never deleted once verified, nor is its workspace", async () => {
    const { db: own } = await newOwner("priya@example.com", "acme");
    at(30 * DAY);
    expect(await deleteUnfinishedSignUps()).toBe(0);
    expect(await list.at(main, "acme")).toMatchObject({ workspace: { subdomain: "acme" } });
    expect(await db.select({ email: verifiedStaffEmail.email }).from(verifiedStaffEmail)).toEqual([{ email: "priya@example.com" }]);
    expect(await own.select({ email: staffLogin.email }).from(staffLogin)).toEqual([{ email: "priya@example.com" }]);
  });

  it("leaves other people's sign-ups alone", async () => {
    const { signUpId: early } = await signUp("early@example.com", "early");
    at(3 * DAY);
    const { signUpId: late } = await signUp("late@example.com", "late");

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps()).toBe(1);
    expect((await rowsOf(early, "early@example.com")).signUps).toBe(0);
    expect(await rowsOf(late, "late@example.com")).toMatchObject({ signUps: 1, holds: 1 });
  });
});

describe("two unfinished sign-ups with one email (#216)", () => {
  it("each go 7 days after their own first submit, and the address's record of emails with the last", async () => {
    const email = "priya@example.com";
    const { signUpId: first } = await signUp(email, "acme");
    at(7 * DAY - HOUR);
    const { signUpId: second } = await signUp(email, "beta");

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps()).toBe(1);
    expect(await rowsOf(first, email)).toMatchObject({ signUps: 0, holds: 0 });
    expect(await rowsOf(second, email)).toEqual({ signUps: 1, browsers: 1, sent: 1, holds: 1 });

    at(14 * DAY);
    expect(await deleteUnfinishedSignUps()).toBe(1);
    expect(await rowsOf(second, email)).toEqual(none);
  });
});

describe("a subdomain held with no sign-up behind it (#216)", () => {
  const hold = (id: string) => list.hold(main, { id, subdomain: id, region: "eu" });

  it("is let go after 8 days", async () => {
    await hold("half-way");
    at(8 * DAY - MINUTE);
    await deleteUnfinishedSignUps();
    expect(await list.isFree(main, "half-way")).toBe(false);
    at(8 * DAY + MINUTE);
    await deleteUnfinishedSignUps();
    expect(await addressIsFree("half-way")).toBe(true);
  });

  it("is never one with a workspace", async () => {
    await makeWorkspace({ main, workspaces }, ACME);
    at(100 * DAY);
    await deleteUnfinishedSignUps();
    expect(await list.workspaces(main)).toMatchObject([{ id: "w-acme" }]);
  });
});

describe("expired sessions", () => {
  const email = "priya@example.com";
  const CHROME_MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const browser = new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": CHROME_MAC });

  const signInAt = (owner: VerifiedOwner) =>
    signIn({ regionDbs, main, staffAuth: owner.auth, subdomain: owner.subdomain, headers: browser }, { email, password });
  const idleRows = ({ db: own, userId }: VerifiedOwner) =>
    own.select().from(signInEvent).where(eq(signInEvent.userId, userId)).then((rows) => rows.filter((r) => r.event === "idle"));

  it("each get one idle sign-out row, timed when they expired, and are closed", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    const [opened] = await owner.db.select().from(session).where(eq(session.userId, owner.userId));

    at(13 * HOUR);
    expect(await closeEveryExpiredSession(owner.db)).toBe(1);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);

    expect(await owner.db.select().from(session)).toEqual([]);
    const rows = await idleRows(owner);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ at: opened.expiresAt, sessionId: opened.id, ipAddress: "203.0.113.7", userAgent: CHROME_MAC });
  });

  it("leave sessions that haven't expired alone", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(11 * HOUR);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);
    expect(await owner.db.select().from(session).where(eq(session.userId, owner.userId))).toHaveLength(1);
    expect(await idleRows(owner)).toEqual([]);
  });

  it("get only one row when the next sign-in reaches them first", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(13 * HOUR);
    await signInAt(owner);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);
    expect(await idleRows(owner)).toHaveLength(1);
  });

  it("get only one row when the job reaches them before the next sign-in", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(13 * HOUR);
    await closeEveryExpiredSession(owner.db);
    await signInAt(owner);
    expect(await idleRows(owner)).toHaveLength(1);
  });
});

describe("deleted tickets (#93)", () => {
  const owner = { staffId: "u-aisha", role: "owner" };

  /** A new workspace's own database. Each is made a second after the last, so the job visits them in this order. */
  async function workspace(id: string, dataRegion: "eu" | "uk" = "eu"): Promise<WorkspaceDb> {
    const opened = await makeWorkspace({ main, workspaces }, { id, name: id, slug: id, dataRegion });
    vi.setSystemTime(Date.now() + 1000);
    return opened;
  }

  async function newTicket(own: WorkspaceDb, subject: string) {
    const made = await createTicket(
      own,
      { staffId: "u-aisha", staff: [{ id: "u-aisha", name: "Aisha Khan" }] },
      { email: "sam@example.com", name: "Sam Lee", subject, message: "Hello", priority: "normal", assignee: "" },
    );
    if (!made.ok) throw new Error("ticket refused");
    return made;
  }

  const left = async (own: WorkspaceDb) => ({
    tickets: (await own.select().from(ticket)).map((t) => t.subject),
    messages: (await own.select().from(message)).length,
    events: (await own.select().from(ticketEvent)).length,
    customers: (await own.select().from(customer)).length,
  });

  it("are erased in every workspace, in either data region, 30 days after they were deleted; one deleted 29 days ago can still be restored", async () => {
    const own = [await workspace("w-acme"), await workspace("w-bolt", "uk")];
    const recent: string[] = [];
    at(0);
    for (const its of own) await deleteTicket(its, owner, (await newTicket(its, "Old")).id);
    at(DAY + MINUTE);
    for (const its of own) {
      const { id } = await newTicket(its, "Recent");
      await deleteTicket(its, owner, id);
      recent.push(id);
    }

    at(30 * DAY + MINUTE);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ erasedTickets: 2, failedWorkspaces: 0 });
    for (const [i, its] of own.entries()) {
      // Recent's message, and its "created" and "deleted" lines.
      expect(await left(its)).toEqual({ tickets: ["Recent"], messages: 1, events: 2, customers: 1 });
      expect(await restoreTicket(its, owner, recent[i])).toEqual({ ok: true });
    }
  });

  it("so are held messages, in every workspace, once their days are up (#147)", async () => {
    const own = [await workspace("w-acme"), await workspace("w-bolt", "uk")];
    const held = (subject: string, expiresAt: Date) => ({
      reason: "unconfirmed" as const,
      senderName: "Tom Baker",
      senderEmail: "tom@example.com",
      subject,
      body: "Hello",
      tokenHash: subject,
      expiresAt,
    });
    at(7 * DAY);
    const now = Date.now();
    for (const its of own) await its.insert(heldMessage).values([held("Old", new Date(now)), held("Recent", new Date(now + DAY))]);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ deletedHeldMessages: 2, failedWorkspaces: 0 });
    for (const its of own) expect((await its.select().from(heldMessage)).map((row) => row.subject)).toEqual(["Recent"]);
  });

  it("so are forwarding tests, in every workspace, 30 days after they were sent (#203)", async () => {
    const own = [await workspace("w-acme"), await workspace("w-bolt", "uk")];
    at(40 * DAY);
    const sent = (id: string, days: number) => ({ id, address: "support@acme.com", sentAt: new Date(Date.now() - days * DAY) });
    for (const its of own) await its.insert(forwardingTest).values([sent("old", 30), sent("recent", 29)]);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ failedWorkspaces: 0 });
    for (const its of own) expect((await its.select().from(forwardingTest)).map((row) => row.id)).toEqual(["recent"]);
  });

  it("are still erased in the others when one workspace's database fails, and the failure is counted and logged", async () => {
    const own = [];
    for (const id of ["w-acme", "w-bolt", "w-cafe"]) own.push(await workspace(id));
    for (const its of own) await deleteTicket(its, owner, (await newTicket(its, "Old")).id);
    await signUp("unfinished@example.com", "unfinished");

    at(31 * DAY);
    const down = databaseNameFor("w-bolt");
    const server: DatabaseServer = { ...eu, open: (name) => (name === down ? Promise.reject(new Error("Neon is down")) : eu.open(name)) };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { workspaces: broken } = await testDatabases({ main, servers: { eu: server } });
    const result = await runDailyCleanup({ regionDbs, main, workspaces: broken, store: testFileStore() });

    expect(result).toEqual({ deletedSignUps: 1, failedRegions: 0, releasedSubdomains: 0, idleSignOuts: 0, erasedTickets: 2, deletedHeldMessages: 0, failedWorkspaces: 1 });
    expect((await Promise.all(own.map(left))).map((l) => l.tickets)).toEqual([[], ["Old"], []]);
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(String), "w-bolt", expect.stringContaining("Neon is down"));
    error.mockRestore();
    // The next day's job gets the one that was missed.
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ erasedTickets: 1, failedWorkspaces: 0 });
  });
});

describe("customers' logins (#488)", () => {
  const HOME = "203.0.113.7";
  const OFFICE = "198.51.100.20";
  const leakedPasswords = fixedLeakedPasswords([]);
  const run = (directory = workspaces) => runDailyCleanup({ regionDbs, main, workspaces: directory, store: testFileStore() });

  /** A business's customer pages, and what they have emailed. */
  function pagesOf(own: WorkspaceDb) {
    const by = testSender(own);
    const auth = createCustomerAuth(own, { nextjs: false });
    const tokenInLast = () => new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    const visit = (browser: TestBrowser) => ({ db: own, auth: browser.at(auth), headers: browser.headers() });
    return {
      own, by,
      /** Signs up, and is sent the link. */
      async signUp(email: string) {
        const made = await customerSignUpWith({ db: own, leakedPasswords, botCheck: async () => "passed", ip: null }, { firstName: "Tom", surname: "Baker", email, password, botCheck: STAND_IN_PASS });
        if (!made.ok) throw new Error("sign-up refused");
        await emailSignUpLink(by, made.signUpId);
        return { waiting: made.waiting, token: tokenInLast() };
      },
      async sendAgain(waiting: string, ip: string | null = null) {
        const pressed = await sendAgain({ db: own, ip }, waiting);
        if (pressed.state !== "sent") throw new Error(`not sent: ${pressed.state}`);
        await emailSignUpLink(by, pressed.signUpId);
        return { waiting, token: tokenInLast() };
      },
      open: (link: { token: string; waiting?: string }, browser = testBrowser()) => openSignUpLink(visit(browser), link),
      /** In a new browser unless one is given. ip: an address to count a failure for. */
      async signIn(email: string, { browser = testBrowser(), secret = password, ip }: { browser?: TestBrowser; secret?: string; ip?: string } = {}) {
        const { headers, ...rest } = visit(browser);
        if (ip) headers.set("x-forwarded-for", ip);
        return customerSignIn({ ...rest, headers }, { email, password: secret });
      },
      whoIsIn: async (browser: TestBrowser) => (await signedInCustomer(visit(browser)))?.email ?? null,
      async askForReset(email: string, ip: string | null = null) {
        expect(await requestCustomerReset({ by, auth, ip }, { email })).toEqual({ ok: true });
        return by.mails.length > 0 ? tokenInLast() : "";
      },
      resetWorks: (token: string) => resetLinkWorks({ auth }, token),
      reset: (token: string) => resetCustomerPassword({ ...visit(testBrowser()), leakedPasswords }, { token, password: "brand-new-horse-2" }),
    };
  }
  const acmePages = async () => pagesOf(await makeWorkspace({ main, workspaces }, ACME));
  /** Presses "Send the email again" every 23 hours after its sign-up, as far as until (both from the start): a browser waits 24 hours from each press. */
  async function keepSendingAgain(pages: ReturnType<typeof pagesOf>, waiting: string, { signedUp, until }: { signedUp: number; until: number }) {
    let link = { waiting, token: "" };
    for (let ms = signedUp + 23 * HOUR; ms < until; ms += 23 * HOUR) {
      at(ms);
      link = await pages.sendAgain(waiting);
    }
    return link;
  }
  const emailsOf = async (own: WorkspaceDb) => (await own.select({ email: customerSignUp.email }).from(customerSignUp)).map(({ email }) => email);

  it("an unfinished sign-up goes 7 days after it was first sent, with its browsers, in every workspace; one of 6 days stays and still confirms", async () => {
    const acme = await acmePages();
    const bolt = pagesOf(await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt", dataRegion: "uk" }));
    for (const pages of [acme, bolt]) await pages.signUp("old@example.com");
    at(DAY);
    const recent = [];
    for (const pages of [acme, bolt]) recent.push({ pages, link: await pages.signUp("recent@example.com") });
    for (const each of recent) each.link = await keepSendingAgain(each.pages, each.link.waiting, { signedUp: DAY, until: 7 * DAY });

    at(7 * DAY);
    const sent = [acme, bolt].map(({ by }) => by.tries.length);
    expect(await run()).toMatchObject({ failedWorkspaces: 0 });
    expect([acme, bolt].map(({ by }) => by.tries.length)).toEqual(sent);
    for (const { pages, link } of recent) {
      expect(await emailsOf(pages.own)).toEqual(["recent@example.com"]);
      expect(await pages.own.$count(customerSignUpBrowser)).toBe(1);
      expect(await pages.open(link)).toEqual({ outcome: "signed-in" });
    }
  });

  it("a sign-up whose email was sent again yesterday goes all the same, and not a minute before its 7 days", async () => {
    const acme = await acmePages();
    const { waiting } = await acme.signUp("tom@example.com");
    await keepSendingAgain(acme, waiting, { signedUp: 0, until: 7 * DAY });
    at(7 * DAY - MINUTE);
    await run();
    expect(await emailsOf(acme.own)).toEqual(["tom@example.com"]);
    at(7 * DAY);
    await run();
    expect(await emailsOf(acme.own)).toEqual([]);
    expect(await acme.own.$count(customerSignUpBrowser)).toBe(0);
  });

  it("reset links that were used or are past their 60 minutes go; one that still works stays and works", async () => {
    const acme = await acmePages();
    for (const email of ["used@example.com", "old@example.com", "new@example.com"]) await acme.open(await acme.signUp(email));
    const used = await acme.askForReset("used@example.com");
    expect(await acme.reset(used)).toEqual({ ok: true });
    await acme.askForReset("old@example.com");
    at(MINUTE);
    const works = await acme.askForReset("new@example.com");
    expect(await acme.own.$count(customerVerification)).toBe(2);

    at(HOUR);
    await run();
    expect(await acme.own.$count(customerVerification)).toBe(1);
    expect(await acme.resetWorks(works)).toBe(true);
    expect(await acme.reset(works)).toEqual({ ok: true });
  });

  it("a session with no visit for 30 days goes; one with a visit yesterday stays and is still signed in", async () => {
    const acme = await acmePages();
    // Opened in another browser, which signs nobody in.
    await acme.open({ token: (await acme.signUp("tom@example.com")).token });
    const [idle, visited] = [testBrowser(), testBrowser()];
    for (const browser of [idle, visited]) expect(await acme.signIn("tom@example.com", { browser })).toEqual({ ok: true });
    at(29 * DAY);
    expect(await acme.whoIsIn(visited)).toBe("tom@example.com");

    at(30 * DAY - MINUTE);
    await run();
    expect(await acme.own.$count(customerSession)).toBe(2);
    at(30 * DAY);
    await run();
    expect(await acme.own.$count(customerSession)).toBe(1);
    expect(await acme.whoIsIn(visited)).toBe("tom@example.com");
    expect(await acme.whoIsIn(idle)).toBeNull();
  });

  it("an IP address goes 15 minutes after its first failed sign-in; one still in its 15 minutes stays, with its count", async () => {
    const acme = await acmePages();
    await acme.signIn("nobody@example.com", { ip: HOME });
    at(MINUTE);
    for (let i = 0; i < 2; i++) await acme.signIn("nobody@example.com", { ip: OFFICE });
    at(15 * MINUTE);
    await run();
    expect(await acme.own.select().from(customerSignInFailureByIp)).toEqual([{ ip: OFFICE, failures: 2, windowStartedAt: new Date(start.getTime() + MINUTE) }]);
  });

  it("so do those of Send the email again and Forgot password after their hour, and an address with no sign-up email for 24 hours", async () => {
    const acme = await acmePages();
    const old = await acme.signUp("old@example.com");
    at(23 * HOUR);
    const recent = await acme.signUp("recent@example.com");
    at(23 * HOUR + MINUTE);
    await acme.sendAgain(old.waiting, HOME);
    await acme.askForReset("nobody@example.com", HOME);
    at(23 * HOUR + 2 * MINUTE);
    await acme.sendAgain(recent.waiting, OFFICE);
    await acme.askForReset("nobody@example.com", OFFICE);

    at(24 * HOUR + MINUTE);
    await run();
    for (const table of [customerResendPressByIp, customerResetPressByIp]) expect((await acme.own.select().from(table)).map(({ ip }) => ip)).toEqual([OFFICE]);
    const counted = async () => (await acme.own.select({ email: customerSignUpEmails.email }).from(customerSignUpEmails)).map(({ email }) => email);
    expect((await counted()).sort()).toEqual(["old@example.com", "recent@example.com"]);
    at(47 * HOUR + MINUTE);
    await run();
    expect(await counted()).toEqual(["recent@example.com"]);
  });

  it("every login and customer, and every staff login, session and link, stays as it was, and nobody is emailed", async () => {
    const owner = await newOwner("priya@example.com", "acme");
    const acme = pagesOf(owner.db);
    await acme.open(await acme.signUp("tom@example.com"));
    await acme.signUp("unfinished@example.com");
    // The staff reset link is too old by the time of the job, which leaves it all the same.
    at(31 * DAY - 2 * HOUR);
    await requestStaffReset({ workspace: { auth: owner.auth, db: owner.db }, ip: null }, { email: "priya@example.com" });
    at(31 * DAY);
    await owner.auth.api.signInEmail({ body: { email: "priya@example.com", password } });
    const kept = () => Promise.all([customerLogin, customerAccount, customer, staffLogin, account, session, verification, signInEvent, outgoingEmail].map(async (table) => [getTableName(table), await owner.db.select().from(table)]));
    const before = await kept();
    const mails = [acme.by.tries.length, owner.chat.mails.length];
    for (const [name, rows] of before) expect(rows, String(name)).not.toEqual([]);

    await run();
    expect(await kept()).toEqual(before);
    expect([acme.by.tries.length, owner.chat.mails.length]).toEqual(mails);
    expect(await emailsOf(owner.db)).toEqual([]);
  });

  it("a workspace where this fails is logged with no name or address, and the others are cleaned", async () => {
    const acme = await acmePages();
    vi.setSystemTime(Date.now() + 1000);
    const bolt = pagesOf(await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }));
    for (const pages of [acme, bolt]) {
      await pages.signUp("tom@example.com");
      await pages.signIn("nobody@example.com", { ip: HOME });
    }
    await acme.own.execute(sql`alter table customer_sign_up rename to customer_sign_up_away`);

    at(8 * DAY);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await run()).toMatchObject({ failedWorkspaces: 1 });
    const logged = error.mock.calls.map((call) => call.join(" "));
    error.mockRestore();
    expect(logged).toEqual([expect.stringContaining("w-acme")]);
    for (const personal of ["tom@", "baker", "example.com", HOME]) expect(logged[0].toLowerCase()).not.toContain(personal);
    expect(await emailsOf(bolt.own)).toEqual([]);

    // The next day's job gets the one that was missed.
    await acme.own.execute(sql`alter table customer_sign_up_away rename to customer_sign_up`);
    expect(await run()).toMatchObject({ failedWorkspaces: 0 });
    expect(await emailsOf(acme.own)).toEqual([]);
  });
});

describe("the daily cleanup", () => {
  it("deletes sign-ups and closes sessions, and says how many of each", async () => {
    await signUp("unfinished@example.com", "unfinished");
    // The same email's session at each of two workspaces, in two data regions (#215).
    for (const [workspaceAddress, dataRegion] of [["acme", "eu"], ["bolt", "uk"]]) {
      const owner = await verifiedOwner({ regionDbs, main, workspaces }, { email: "priya@example.com", password, workspaceAddress, dataRegion });
      await owner.auth.api.signInEmail({ body: { email: "priya@example.com", password } });
    }

    at(7 * DAY + MINUTE);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toEqual({ deletedSignUps: 1, failedRegions: 0, releasedSubdomains: 0, idleSignOuts: 2, erasedTickets: 0, deletedHeldMessages: 0, failedWorkspaces: 0 });
  });
});
