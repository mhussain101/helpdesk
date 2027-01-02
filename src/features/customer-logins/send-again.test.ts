// "Send the email again" on a customer's "Check your email" (#486, docs/requirements/later/portal.md "Their limits"): a minute after each email,
// at most 3 emails to an address in 24 hours and 5 presses an hour from one IP address. Through the module's interface, on real Postgres
// (PGlite, in memory), with captured emails and a clock the test moves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, customerLogin, customerResendPressByIp, customerSignUpEmails } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { ACME, acme as acmeDb, cleanAcmeEachTest, dbs } from "@/test/acme";
import { testBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { makeWorkspace } from "@/test/workspaces";
import { createCustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, sendAgain, signedInCustomer, signUp, waitingSignUp } from "./customer-logins";
import { endLogin } from "./end-login";
import { nextSignUpEmail } from "./sign-up-emails";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

const HOME = "203.0.113.7";
const OTHER = "198.51.100.20";
const TOM = "tom@example.com";
const CONFIRM = "Confirm your email address for Acme Support";
const EXISTS = "You already have a login for Acme Support";

const ready = { state: "ready" };
const limit = { state: "limit" };
const tooMany = { state: "too-many" };
/** next: when the page's button comes back. */
const sentThen = (next: object) => ({ state: "sent", signUpId: expect.any(String), next });
const sent = sentThen({ state: "wait", ms: MINUTE });
const sentTheLast = sentThen(limit);
const gone = { outcome: "gone" };

cleanAcmeEachTest({ staff: [] });

let acme: TestSender;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  acme = testSender(acmeDb, { workspace: { id: ACME.id, slug: ACME.slug, region: "uk" } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const tokenIn = ({ text }: { text: string }) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const tokens = (by = acme) => by.mails.map(tokenIn);

/** Signs up, with the email that then goes, if any, as the page's action does. The browser's cookie. */
async function signsUp(email = TOM, by = acme): Promise<string> {
  const result = await signUp(
    { db: by.db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: HOME },
    { firstName: "Tom", surname: "Baker", email, password: "correct-horse-1", botCheck: STAND_IN_PASS },
  );
  if (!result.ok) throw new Error("Refused");
  if (result.emailDue) await emailSignUpLink(by, result.signUpId);
  return result.waiting;
}

/** Presses the button, with the email that then goes, if any, as the page's action does. */
async function press(waiting: string | undefined, { ip = HOME, by = acme }: { ip?: string | null; by?: TestSender } = {}) {
  const result = await sendAgain({ db: by.db, ip }, waiting);
  if (result.state === "sent") await emailSignUpLink(by, result.signUpId);
  return result;
}

const open = (token: string, waiting?: string, browser = testBrowser()) => {
  const auth = createCustomerAuth(acme.db, { nextjs: false });
  return openSignUpLink({ db: acme.db, auth: browser.at(auth), headers: browser.headers() }, { token, waiting });
};
const addSuspended = (db: WorkspaceDb, email: string) => db.insert(customer).values({ email, suspendedAt: start });

describe("the button", () => {
  it("is there one minute after each email, and not before", async () => {
    const waiting = await signsUp();
    expect(await nextSignUpEmail(acme.db, TOM)).toEqual({ state: "wait", ms: MINUTE });
    at(MINUTE - 1);
    expect(await press(waiting)).toEqual({ state: "wait", ms: 1 });
    expect(acme.mails).toHaveLength(1);
    at(MINUTE);
    expect(await nextSignUpEmail(acme.db, TOM)).toEqual(ready);
    expect(await press(waiting)).toEqual(sent);
    expect(acme.mails.map(({ to, subject }) => [to, subject])).toEqual(Array(2).fill([TOM, CONFIRM]));
    expect(await nextSignUpEmail(acme.db, TOM)).toEqual({ state: "wait", ms: MINUTE });
  });

  it("sends the link to an address whose login has ended since its sign-up (#489)", async () => {
    await signsUp();
    await open(tokens()[0]);
    const waiting = await signsUp();
    const [{ customerId }] = await acme.db.select().from(customerLogin);
    await endLogin(acme.db, customerId);
    at(MINUTE);
    await press(waiting);
    expect(acme.mails.map(({ subject }) => subject)).toEqual([CONFIRM, EXISTS, CONFIRM]);
    expect(await open(tokenIn(acme.mails[2]), waiting)).toEqual({ outcome: "signed-in" });
  });

  it("sends one email when it is pressed twice at the same moment", async () => {
    const waiting = await signsUp();
    at(MINUTE);
    const answers = await Promise.all([press(waiting), press(waiting)]);
    expect(answers.map(({ state }) => state).toSorted()).toEqual(["sent", "wait"]);
    expect(acme.mails).toHaveLength(2);
  });

  it("does nothing in a browser that waits on no sign-up, or on one that is finished", async () => {
    const waiting = await signsUp();
    at(MINUTE);
    for (const other of [undefined, "", "made-up"]) expect(await press(other)).toEqual({ state: "not-waiting" });
    await open(tokens()[0]);
    expect(await press(waiting)).toEqual({ state: "not-waiting" });
    expect(acme.mails).toHaveLength(1);
  });
});

describe("the links", () => {
  it("of earlier emails no longer work, and the newest signs the browser in", async () => {
    const waiting = await signsUp();
    for (const ms of [MINUTE, 2 * MINUTE]) {
      at(ms);
      await press(waiting);
    }
    const [first, second, newest] = tokens();
    for (const earlier of [first, second]) expect(await open(earlier, waiting)).toEqual(gone);
    expect(await acme.db.$count(customerLogin)).toBe(0);
    const browser = testBrowser();
    expect(await open(newest, waiting, browser)).toEqual({ outcome: "signed-in" });
    const auth = createCustomerAuth(acme.db, { nextjs: false });
    expect(await signedInCustomer({ db: acme.db, auth: browser.at(auth), headers: browser.headers() })).toMatchObject({ email: TOM });
    // The earlier ones stay dead once there is a login.
    expect(await open(first, waiting)).toEqual(gone);
  });

  it("of another sign-up for the address still work", async () => {
    const waiting = await signsUp();
    await signsUp();
    at(MINUTE);
    await press(waiting);
    expect(await open(tokens()[1])).toEqual({ outcome: "confirmed", email: TOM });
  });

  it("work for 24 hours from their own email, and the browser that pressed waits as long", async () => {
    const waiting = await signsUp();
    at(23 * HOUR);
    await press(waiting);
    at(47 * HOUR - 1000);
    expect(await waitingSignUp(acme.db, waiting)).toMatchObject({ email: TOM });
    expect(await open(tokens()[1], waiting)).toEqual({ outcome: "signed-in" });
  });

  it("stay as they were when the new email can't be sent, as when it is past the day's 200", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const waiting = await signsUp();
    at(MINUTE);
    acme.failNext(Infinity);
    expect(await press(waiting)).toEqual(sent);
    acme.failNext(0);
    at(2 * MINUTE);
    await emailsIn(acme.db, "sent", 200, { kind: "login_confirm" });
    expect(await press(waiting)).toEqual(sentTheLast);
    expect(acme.mails).toHaveLength(1);
    expect(await open(tokens()[0], waiting)).toEqual({ outcome: "signed-in" });
  });
});

describe("3 emails to one address in 24 hours", () => {
  it("are all that one sign-up's presses get, until 24 hours after the first", async () => {
    const waiting = await signsUp();
    at(MINUTE);
    expect(await press(waiting)).toEqual(sent);
    at(2 * MINUTE);
    expect(await press(waiting)).toEqual(sentTheLast);
    for (const ms of [3 * MINUTE, DAY - 1]) {
      at(ms);
      expect(await press(waiting)).toEqual(limit);
      expect(await nextSignUpEmail(acme.db, TOM)).toEqual(limit);
    }
    expect(acme.mails).toHaveLength(3);
    at(DAY);
    expect(await press(waiting)).toEqual(sentTheLast);
    expect(acme.mails).toHaveLength(4);
  });

  it("are shared by every sign-up for it, each of whose first emails waits for no minute", async () => {
    const first = await signsUp();
    await signsUp(" Tom@Example.com ");
    await signsUp();
    expect(acme.mails).toHaveLength(3);
    const fourth = await signsUp();
    expect(await waitingSignUp(acme.db, fourth)).toMatchObject({ email: TOM });
    expect(await nextSignUpEmail(acme.db, TOM)).toEqual(limit);
    at(MINUTE);
    for (const waiting of [first, fourth]) expect(await press(waiting)).toEqual(limit);
    expect(acme.mails).toHaveLength(3);
    // Another address has its own.
    await signsUp("ann@example.com");
    expect(acme.mails).toHaveLength(4);
  });

  it("are sent to sign-ups at nearly the same moment, when a server whose clock is ahead was first", async () => {
    at(50);
    await signsUp();
    at(0);
    await signsUp();
    expect(acme.mails).toHaveLength(2);
  });

  it("aren't passed by sign-ups at the same moment", async () => {
    await Promise.all(Array.from({ length: 5 }, () => signsUp()));
    expect(acme.mails).toHaveLength(3);
  });

  it("are confirm emails and those that say there is a login already, together", async () => {
    await signsUp();
    await open(tokens()[0]);
    const waiting = await signsUp();
    at(MINUTE);
    expect(await press(waiting)).toEqual(sentTheLast);
    await signsUp();
    at(2 * MINUTE);
    expect(await press(waiting)).toEqual(limit);
    expect(acme.mails.map(({ subject }) => subject)).toEqual([CONFIRM, EXISTS, EXISTS]);
  });

  it("are counted alike for an address with a login, a suspended customer's, and one past the day's 200, and the page is the same", async () => {
    await open((await signsUp(), tokens()[0]));
    await addSuspended(acme.db, "Sue@Example.com");
    at(DAY);
    await emailsIn(acme.db, "sent", 196, { kind: "login_confirm" });
    const course = async (email: string) => {
      const waiting = await signsUp(email);
      const answers: string[] = [(await nextSignUpEmail(acme.db, email)).state];
      for (const minutes of [0, 1, 2, 3]) {
        at(DAY + minutes * MINUTE);
        answers.push((await press(waiting, { ip: null })).state);
      }
      answers.push((await nextSignUpEmail(acme.db, email)).state);
      at(DAY);
      return answers;
    };
    const before = acme.mails.length;
    // Tom gets three of the last four of the 200, Ann the last, and Bob none.
    for (const email of [TOM, "sue@example.com", "ann@example.com", "bob@example.com"]) {
      expect(await course(email), email).toEqual(["wait", "wait", "sent", "sent", "limit", "limit"]);
    }
    expect(acme.mails.slice(before).map(({ to, subject }) => [to, subject])).toEqual([...Array(3).fill([TOM, EXISTS]), ["ann@example.com", CONFIRM]]);
  });

  it("are forgotten, with the address, by the next email once 24 hours have passed", async () => {
    await signsUp();
    at(DAY);
    await signsUp("ann@example.com");
    expect((await acme.db.select().from(customerSignUpEmails)).map(({ email }) => email)).toEqual(["ann@example.com"]);
  });
});

describe("5 presses an hour from one IP address", () => {
  /** This many browsers, each waiting on a sign-up for an address of its own, a minute after their emails. */
  async function waitingBrowsers(count: number, by = acme) {
    at(0);
    const browsers: string[] = [];
    for (let n = 0; n < count; n++) browsers.push(await signsUp(`c-${n}@example.com`, by));
    at(MINUTE);
    return browsers;
  }

  it("are all that send an email, until an hour after the first", async () => {
    const browsers = await waitingBrowsers(6);
    for (const waiting of browsers.slice(0, 5)) expect(await press(waiting)).toEqual(sent);
    at(MINUTE + HOUR - 1);
    expect(await press(browsers[5])).toEqual(tooMany);
    expect(acme.mails).toHaveLength(11);
    at(MINUTE + HOUR);
    expect(await press(browsers[5])).toEqual(sent);
  });

  it("don't include one that sends nothing, which is told why as ever", async () => {
    const [first, ...others] = await waitingBrowsers(6);
    expect(await press(first)).toEqual(sent);
    for (let i = 0; i < 5; i++) expect(await press(first)).toMatchObject({ state: "wait" });
    at(2 * MINUTE);
    expect(await press(first)).toEqual(sentTheLast);
    at(3 * MINUTE);
    for (let i = 0; i < 5; i++) expect(await press(first)).toEqual(limit);
    for (const waiting of others.slice(0, 3)) expect(await press(waiting)).toEqual(sent);
    expect(await press(others[3])).toEqual(tooMany);
    expect(await press(first)).toEqual(limit);
    // Refused, it used up nothing of its address's.
    expect(await press(others[3], { ip: OTHER })).toEqual(sent);
  });

  it("include one for a suspended customer, as the sixth would tell otherwise", async () => {
    const browsers = await waitingBrowsers(6);
    await addSuspended(acme.db, "c-0@example.com");
    for (const waiting of browsers.slice(0, 5)) expect(await press(waiting)).toEqual(sent);
    expect(await press(browsers[5])).toEqual(tooMany);
  });

  it("are counted for each business by itself, and not for an address that isn't known", async () => {
    const beta = testSender(await makeWorkspace(dbs, { id: "w-beta", name: "Beta", slug: "beta" }), { workspace: { id: "w-beta", slug: "beta", region: "uk" } });
    const [here, there] = [await waitingBrowsers(6), await waitingBrowsers(1, beta)];
    for (const waiting of here.slice(0, 5)) await press(waiting);
    expect(await press(here[5])).toEqual(tooMany);
    expect(await press(there[0], { by: beta })).toEqual(sent);
    expect(await press(here[5], { ip: null })).toEqual(sent);
    expect(await acme.db.select().from(customerResendPressByIp)).toEqual([{ ip: HOME, presses: 5, windowStartedAt: new Date(start.getTime() + MINUTE) }]);
  });
});
