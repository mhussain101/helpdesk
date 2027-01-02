// Customers' logins (#479, ADR 0015), through the module's interface: a customer signs up, opens the emailed link and is signed in,
// then signs out. Real Postgres (PGlite, in memory), captured emails and a clock the test moves.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, customerAccount, customerLogin, customerSession, customerSignUp, customerSignUpBrowser, emailCount, outgoingEmail } from "@/db/workspace-schema";
import { STAND_IN_PASS, type BotCheckResult } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { acme, cleanAcmeEachTest, dbs } from "@/test/acme";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { makeWorkspace } from "@/test/workspaces";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, loginLine, loginSince, openSignUpLink, signedInCustomer, signIn, signOut, signUp, waitingSignUp } from "./customer-logins";

const start = new Date("2027-01-04T09:00:00Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

let auth: CustomerAuth;
let by: TestSender;
let botCheck: BotCheckResult;

cleanAcmeEachTest({ staff: [] });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  auth = createCustomerAuth(acme, { nextjs: false });
  by = testSender(acme);
  botCheck = "passed";
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const tom = { firstName: "Tom", surname: "Baker", email: "tom@example.com", password: "correct-horse-1", botCheck: STAND_IN_PASS };
const names = { name: "Tom Baker", email: "tom@example.com" };
const confirmed = { outcome: "confirmed", email: "tom@example.com" };
const gone = { outcome: "gone" };
const signedIn = { outcome: "signed-in" };

const submit = (input: Partial<typeof tom> = {}) =>
  signUp({ db: by.db, leakedPasswords: fixedLeakedPasswords(["password1234"]), botCheck: async () => botCheck, ip: "203.0.113.9" }, { ...tom, ...input });

/** Signs up, with the email that then goes, if any. browser: its waiting cookie. token: its link's, or null when no email went. */
async function signedUp(input: Partial<typeof tom> = {}) {
  const result = await submit(input);
  if (!result.ok) throw new Error(`Refused: ${JSON.stringify(result)}`);
  const before = by.mails.length;
  await emailSignUpLink(by, result.signUpId);
  const mail = by.mails.slice(before).at(0) ?? null;
  return { ...result, mail, token: mail && new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")! };
}

const open = (token: string | null, { waiting, browser = testBrowser() }: { waiting?: string; browser?: TestBrowser } = {}) =>
  openSignUpLink({ db: by.db, auth: browser.at(auth), headers: browser.headers() }, { token: token ?? "", waiting });
const whoIsIn = (browser: TestBrowser) => signedInCustomer({ db: by.db, auth: browser.at(auth), headers: browser.headers() });

/** Tom with a login, and nobody signed in. */
async function tomWithLogin(input: Partial<typeof tom> = {}) {
  expect(await open((await signedUp(input)).token)).toMatchObject({ outcome: "confirmed" });
}

describe("signing up", () => {
  it("ends on 'Check your email', with an email from the business and nothing else made", async () => {
    const result = await signedUp({ email: " Tom@Example.com " });
    expect(result).toMatchObject({ ok: true });
    expect(await waitingSignUp(acme, result.waiting)).toMatchObject({ email: "tom@example.com" });
    expect(await acme.$count(customer)).toBe(0);
    expect(await acme.$count(customerLogin)).toBe(0);
  });

  it("refuses every empty or wrong field at once, each with its own words, and keeps nothing", async () => {
    expect(await submit({ firstName: " ", surname: "", email: "tom@", password: "short", botCheck: "" })).toEqual({
      ok: false,
      fieldErrors: {
        firstName: "Enter your first name",
        surname: "Enter your surname",
        email: "Enter a valid email address",
        password: "Use at least 10 characters",
        botCheck: "Tick the box to show you're not a robot",
      },
    });
    expect(await acme.$count(customerSignUp)).toBe(0);
  });

  it("refuses a leaked password before the bot check is used up", async () => {
    botCheck = "refused";
    expect(await submit({ password: "password1234" })).toEqual({
      ok: false,
      fieldErrors: { password: "This password has appeared in a data breach. Choose a different password" },
    });
  });

  it("names a leaked password and an unticked box at once", async () => {
    expect(await submit({ password: "password1234", botCheck: "" })).toEqual({
      ok: false,
      fieldErrors: {
        password: "This password has appeared in a data breach. Choose a different password",
        botCheck: "Tick the box to show you're not a robot",
      },
    });
  });

  it("refuses a bot check that didn't pass, or couldn't be made", async () => {
    botCheck = "refused";
    expect(await submit()).toEqual({ ok: false, fieldErrors: { botCheck: "Tick the box to show you're not a robot" } });
    botCheck = "unreachable";
    expect(await submit()).toEqual({ ok: false, problem: "We couldn't check you're not a robot. Try again in a moment." });
    expect(await acme.$count(customerSignUp)).toBe(0);
  });

  it("answers the same for a suspended customer's address, with a login or without, and the sample customer's, and sends them nothing", async () => {
    await tomWithLogin();
    await acme.update(customer).set({ suspendedAt: start });
    await acme.insert(customer).values({ email: "Sue@Example.com", suspendedAt: start });
    const [before, counted] = [by.tries.length, await acme.$count(outgoingEmail)];
    for (const email of ["tom@example.com", "sue@example.com", "sample.customer@example.com"]) {
      const result = await signedUp({ email });
      expect(result).toEqual({ ok: true, signUpId: expect.any(String), emailDue: true, waiting: expect.any(String), mail: null, token: null });
      expect(await waitingSignUp(acme, result.waiting)).toMatchObject({ email });
    }
    expect(by.tries).toHaveLength(before);
    expect(await acme.$count(outgoingEmail)).toBe(counted);
  });
});

describe("signing up with an address that already has a login (#489)", () => {
  const again = { firstName: "Mallory", surname: "Moss", password: "another-horse-2" };

  it("ends as any sign-up does, and tells the owner of the address, with no link that signs anyone in", async () => {
    await tomWithLogin();
    const result = await signedUp({ ...again, email: " Tom@Example.com " });
    expect(result).toMatchObject({ ok: true, signUpId: expect.any(String), emailDue: true, waiting: expect.any(String), token: null });
    expect(await waitingSignUp(acme, result.waiting)).toMatchObject({ email: "tom@example.com" });
    expect(by.mails.map(({ subject }) => subject)).toEqual(["Confirm your email address for Acme Support", "You already have a login for Acme Support"]);
    expect(result.mail).toMatchObject({ to: "tom@example.com", from: "Acme Support <acme@mail.chatnow.help>", headers: { "Auto-Submitted": "auto-generated" } });
    expect(result.mail!.text).toBe(
      [
        "Someone, probably you, tried to sign up with this email address. It already has a login for Acme Support, so nothing has changed.",
        "http://acme.localhost:3000/portal/sign-in",
        "Forgotten your password? Choose a new one.\nhttp://acme.localhost:3000/portal/forgot-password",
        "If this wasn't you, you can ignore this email.",
        "Powered by ChatNow: https://chatnow.help",
      ].join("\n\n"),
    );
    expect(result.mail!.html).toMatch(/<a href="http:\/\/acme\.localhost:3000\/portal\/sign-in" style="[^"]+">Sign in<\/a>/);
    expect(result.mail!.html).toContain('Forgotten your password? <a href="http://acme.localhost:3000/portal/forgot-password">Choose a new one</a>.');
    expect(await acme.select().from(emailCount).where(eq(emailCount.kind, "login_exists"))).toEqual([{ day: "2027-01-04", kind: "login_exists", emails: 1 }]);
  });

  it("leaves the password, the open sessions and the customer's record as they were", async () => {
    await tomWithLogin();
    const browser = testBrowser();
    expect(await signIn({ db: acme, auth: browser.at(auth), headers: browser.headers() }, tom)).toEqual({ ok: true });
    const kept = async () => [await acme.select().from(customer), await acme.select().from(customerLogin), await acme.select().from(customerAccount), await acme.select().from(customerSession)];
    const before = await kept();
    at(HOUR);
    const { signUpId, waiting } = await signedUp(again);
    // Nothing that looks like its link works either.
    expect(await open(`${signUpId}.made-up`, { waiting })).toEqual(gone);
    expect(await kept()).toEqual(before);
    expect(await whoIsIn(browser)).toMatchObject(names);
    expect(await signIn({ db: acme, auth }, { email: tom.email, password: again.password })).toMatchObject({ ok: false, error: "unconfirmed" });
    expect(await signIn({ db: acme, auth }, tom)).toEqual({ ok: true });
  });

  it("is tried three times, and no more", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await tomWithLogin();
    by.failNext(Infinity);
    await signedUp(again);
    expect(by.tries.slice(1).map(({ subject }) => subject)).toEqual(Array(3).fill("You already have a login for Acme Support"));
  });

  // Who is emailed about their login: ./may-be-emailed.
  it("sends nothing to the old or the new address of a customer whose login is from before it changed", async () => {
    await tomWithLogin();
    await acme.update(customer).set({ email: "tom@new.example" });
    for (const email of ["tom@example.com", "tom@new.example"]) expect((await signedUp({ email })).mail, email).toBeNull();
  });
});

describe("the email that confirms the address", () => {
  it("is from the business, marked as automatic, with its link bare on a line of its own, and counted", async () => {
    const { mail } = await signedUp();
    expect(mail).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      subject: "Confirm your email address for Acme Support",
      headers: { "Auto-Submitted": "auto-generated" },
    });
    const lines = mail!.text.split("\n\n");
    expect(lines[0]).toBe(
      "You asked for a login to see your requests to Acme Support and reply to them. Before we open it, we need to know that this email address is yours.",
    );
    expect(lines[1]).toMatch(/^http:\/\/acme\.localhost:3000\/portal\/confirm\?token=[\w.-]+$/);
    expect(lines[2]).toBe("The link works for 24 hours. If you didn't ask for a login, you can ignore this email: nothing will be opened in your name.");
    expect(mail!.html).toContain(">Confirm my email address</a>");
    expect(await acme.select().from(emailCount)).toEqual([{ day: "2027-01-04", kind: "login_confirm", emails: 1 }]);
  });

  it("is tried three times, and no more", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(Infinity);
    await signedUp();
    expect(by.tries).toHaveLength(3);
    expect(await acme.select({ kind: outgoingEmail.kind, state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ kind: "login_confirm", state: "failed" }]);
  });

  it("leaves neither its link nor the browser's secret readable in the database", async () => {
    const { token, waiting } = await signedUp();
    const kept = JSON.stringify([await acme.select().from(customerSignUp), await acme.select().from(customerSignUpBrowser), await acme.select().from(outgoingEmail)]);
    expect(kept).not.toContain(token!.split(".")[1]);
    expect(kept).not.toContain(waiting);
    expect(kept).not.toContain(tom.password);
  });
});

describe("the limit of 200 emails a day about customers' logins", () => {
  const MIDNIGHT = 15 * HOUR;
  const used = (count: number, state: "sent" | "failed" = "sent") => emailsIn(acme, state, count, { kind: "login_confirm" }, start);

  it("lets a sign-up past it end as always, with no email then or later, until midnight UTC", async () => {
    await used(199);
    expect((await signedUp()).mail).not.toBeNull();
    for (const ms of [0, MIDNIGHT - 1]) {
      at(ms);
      const past = await signedUp({ email: "ann@example.com" });
      expect(past).toEqual({ ok: true, signUpId: expect.any(String), emailDue: true, waiting: expect.any(String), mail: null, token: null });
      expect(await waitingSignUp(acme, past.waiting)).toMatchObject({ email: "ann@example.com" });
    }
    expect(await acme.$count(outgoingEmail)).toBe(200);
    expect(by.tries).toHaveLength(1);
    at(MIDNIGHT);
    expect((await signedUp({ email: "ann@example.com" })).mail).toMatchObject({ to: "ann@example.com" });
  });

  it("isn't passed by two sign-ups at the same moment", async () => {
    await used(199);
    const both = [await submit(), await submit({ email: "ann@example.com" })];
    await Promise.all(both.map((result) => emailSignUpLink(by, result.ok ? result.signUpId : "")));
    expect(by.mails).toHaveLength(1);
  });

  it("counts an email that couldn't be sent, as the automatic emails' limit does", async () => {
    await used(200, "failed");
    expect((await signedUp()).mail).toBeNull();
  });
});

describe("opening the link", () => {
  it("in the browser that signed up makes the customer and their login, and signs that browser in", async () => {
    const browser = testBrowser();
    const { token, waiting } = await signedUp();
    expect(await open(token, { waiting, browser })).toEqual(signedIn);
    expect(await whoIsIn(browser)).toEqual({ id: expect.any(String), ...names, initials: "TB", timezone: null });
    expect(await acme.select({ name: customer.name, email: customer.email, knownEmail: customer.knownEmail }).from(customer)).toEqual([{ ...names, knownEmail: "tom@example.com" }]);
    expect(await waitingSignUp(acme, waiting)).toBeNull();
    expect(await acme.$count(customerSignUp)).toBe(0);
  });

  it("in another browser makes the login and signs nobody in", async () => {
    const { token } = await signedUp();
    const other = testBrowser();
    expect(await open(token, { browser: other })).toEqual(confirmed);
    expect(await whoIsIn(other)).toBeNull();
    expect(await acme.$count(customerSession)).toBe(0);
    expect(await signIn({ db: acme, auth }, tom)).toEqual({ ok: true });
  });

  it("in a browser that waits on another sign-up signs nobody in", async () => {
    const browser = testBrowser();
    const { waiting } = await signedUp({ email: "ann@example.com" });
    expect(await open((await signedUp()).token, { waiting, browser })).toEqual(confirmed);
    expect(await whoIsIn(browser)).toBeNull();
  });

  it("gives the login to the customer who has that address, whatever its case, and fills in an empty name only", async () => {
    const [known] = await acme.insert(customer).values({ email: "Tom@Example.com", name: "Thomas B" }).returning();
    const [nameless] = await acme.insert(customer).values({ email: "ann@example.com" }).returning();
    await tomWithLogin();
    await tomWithLogin({ email: "ann@example.com", firstName: "Ann", surname: "Lee" });
    const saved = await acme
      .select({ id: customer.id, name: customer.name, knownEmail: customer.knownEmail })
      .from(customerLogin)
      .innerJoin(customer, eq(customer.id, customerLogin.customerId))
      .orderBy(customerLogin.email);
    expect(saved).toEqual([
      { id: nameless.id, name: "Ann Lee", knownEmail: "ann@example.com" },
      { id: known.id, name: "Thomas B", knownEmail: "tom@example.com" },
    ]);
    expect(await acme.$count(customer)).toBe(2);
  });

  it("of one of two sign-ups for an address ends the other, and its password is the login's", async () => {
    const first = await signedUp({ password: "first-password-1" });
    const second = await signedUp({ password: "second-password-2" });
    expect(await open(second.token)).toEqual(confirmed);
    expect(await open(first.token, { waiting: first.waiting })).toEqual(gone);
    expect(await waitingSignUp(acme, first.waiting)).toBeNull();
    expect(await signIn({ db: acme, auth }, { email: tom.email, password: "first-password-1" })).toEqual({ ok: false, error: "wrong" });
    expect(await signIn({ db: acme, auth }, { email: tom.email, password: "second-password-2" })).toEqual({ ok: true });
  });

  it("twice at the same moment, or those of two sign-ups, makes one login", async () => {
    const [first, second] = [await signedUp({ password: "first-password-1" }), await signedUp({ password: "second-password-2" })];
    const answers = await Promise.all([open(first.token), open(first.token), open(second.token)]);
    // The one link gets the same answer twice; the other sign-up's gets the other one, whichever came first.
    const [one, again, other] = answers.map((answer) => answer.outcome);
    expect(again).toBe(one);
    expect([one, other].toSorted()).toEqual(["confirmed", "gone"]);
    expect(await acme.$count(customerLogin)).toBe(1);
    expect(await acme.$count(customer)).toBe(1);
  });

  it("works for 24 hours and no longer, as does waiting for it", async () => {
    const { token, waiting } = await signedUp();
    const late = await signedUp({ email: "ann@example.com" });
    at(24 * HOUR - 1000);
    expect(await waitingSignUp(acme, waiting)).toMatchObject({ email: "tom@example.com" });
    expect(await open(token)).toEqual(confirmed);
    at(24 * HOUR);
    expect(await waitingSignUp(acme, late.waiting)).toBeNull();
    expect(await open(late.token, late)).toEqual(gone);
    // The link that made a login is too old now too.
    expect(await open(token)).toEqual(gone);
    expect(await acme.$count(customerLogin)).toBe(1);
  });

  it("that is made up, or whose address got a login since, makes nothing", async () => {
    const { token, signUpId } = await signedUp();
    for (const wrong of ["", "nonsense", `${signUpId}.nonsense`, `${crypto.randomUUID()}.${token!.split(".")[1]}`]) expect(await open(wrong), wrong).toEqual(gone);
    expect(await acme.$count(customer)).toBe(0);

    // Staff then give that address to a customer who has a login.
    await tomWithLogin({ email: "ann@example.com" });
    await acme.update(customer).set({ email: "tom@example.com" });
    expect(await open(token)).toEqual(gone);
    expect(await acme.$count(customerLogin)).toBe(1);
  });

  it("again, after it made the login, answers as in another browser and signs nobody in", async () => {
    const browser = testBrowser();
    const { token, waiting } = await signedUp();
    expect(await open(token, { waiting, browser })).toEqual(signedIn);
    at(23 * HOUR);
    for (const again of [testBrowser(), testBrowser()]) {
      expect(await open(token, { waiting, browser: again })).toEqual(confirmed);
      expect(await whoIsIn(again)).toBeNull();
    }
    expect(await acme.$count(customerSession)).toBe(1);
    expect(await acme.$count(customerLogin)).toBe(1);
  });
});

describe("signed in", () => {
  it("stays so for 30 days without a visit, pushed out by each day's use", async () => {
    await tomWithLogin();
    const [visits, stays] = [testBrowser(), testBrowser()];
    for (const browser of [visits, stays]) await signIn({ db: acme, auth: browser.at(auth) }, tom);
    at(29 * DAY);
    expect(await whoIsIn(visits)).toMatchObject(names);
    at(30 * DAY + 1000);
    expect(await whoIsIn(stays)).toBeNull();
    at(58 * DAY);
    expect(await whoIsIn(visits)).toMatchObject(names);
    at(88 * DAY + 1000);
    expect(await whoIsIn(visits)).toBeNull();
  });

  it("does the same password work for a wrong password and an address without a login, so both take as long", async () => {
    await tomWithLogin();
    const { password: hashing } = await auth.$context;
    const [hash, verify] = [vi.spyOn(hashing, "hash"), vi.spyOn(hashing, "verify")];
    for (const email of [tom.email, "nobody@example.com"]) {
      hash.mockClear();
      verify.mockClear();
      expect(await signIn({ db: acme, auth }, { email, password: "wrong-password-1" })).toEqual({ ok: false, error: "wrong" });
      expect(hash.mock.calls.length + verify.mock.calls.length).toBe(1);
    }
  });

  it("lasts until this browser signs out, which leaves their other browsers signed in", async () => {
    await tomWithLogin();
    const [phone, laptop] = [testBrowser(), testBrowser()];
    for (const browser of [phone, laptop]) expect(await signIn({ db: acme, auth: browser.at(auth) }, { email: " Tom@Example.com ", password: tom.password })).toEqual({ ok: true });
    await signOut({ auth: phone.at(auth), headers: phone.headers() });
    expect(await whoIsIn(phone)).toBeNull();
    expect(phone.cookieNames()).toEqual([]);
    expect(await whoIsIn(laptop)).toMatchObject(names);
  });

  it("refuses a wrong password and an address without a login alike", async () => {
    await tomWithLogin();
    expect(await signIn({ db: acme, auth }, { email: tom.email, password: "wrong-password-1" })).toEqual({ ok: false, error: "wrong" });
    expect(await signIn({ db: acme, auth }, { email: "nobody@example.com", password: tom.password })).toEqual({ ok: false, error: "wrong" });
    expect(await signIn({ db: acme, auth }, { email: "nonsense", password: "" })).toEqual({ ok: false, error: "wrong" });
  });

  it("shows the customer's name of the day, and the initials of its first and last words", async () => {
    await tomWithLogin();
    const browser = testBrowser();
    await signIn({ db: acme, auth: browser.at(auth) }, tom);
    for (const [name, initials] of [["Thomas van der Baker", "TB"], ["émile", "É"]]) {
      await acme.update(customer).set({ name });
      expect(await whoIsIn(browser)).toMatchObject({ name, initials });
    }
  });
});

describe("whether a customer has a login, and since when", () => {
  const addTom = async () => (await acme.insert(customer).values({ email: tom.email, name: names.name }).returning())[0].id;

  it("is the moment their sign-up was confirmed, not the one they signed up at", async () => {
    const id = await addTom();
    const { token } = await signedUp();
    at(3 * HOUR);
    await open(token);
    at(2 * DAY);
    expect(await loginSince(acme, id)).toEqual(new Date(start.getTime() + 3 * HOUR));
  });

  it("is no login for a customer whose sign-up isn't finished, or beside another customer's login", async () => {
    const id = await addTom();
    await signedUp();
    await tomWithLogin({ email: "ann@example.com", firstName: "Ann", surname: "Lee" });
    expect(await loginSince(acme, id)).toBeNull();
  });

  it("is told to staff with the date, always with the year, by the workspace's clock", () => {
    expect(loginLine(new Date("2026-12-26T10:00:00Z"), "Europe/London")).toBe("Has a login since 26 Dec 2026");
    // 23:30 in London is already the next day in Tokyo.
    expect(loginLine(new Date("2026-12-31T23:30:00Z"), "Asia/Tokyo")).toBe("Has a login since 1 Jan 2027");
    expect(loginLine(null, "Europe/London")).toBe("No login");
  });
});

it("a customer of two businesses has a login at each, in its own database", async () => {
  await tomWithLogin();
  const beta = await makeWorkspace(dbs, { id: "w-beta", name: "Beta", slug: "beta" });
  const betaAuth = createCustomerAuth(beta, { nextjs: false });
  expect(await beta.$count(customerLogin)).toBe(0);
  expect(await signIn({ db: beta, auth: betaAuth }, tom)).toEqual({ ok: false, error: "wrong" });

  by = testSender(beta, { workspace: { id: "w-beta", slug: "beta", region: by.workspace.region } });
  auth = betaAuth;
  await tomWithLogin({ password: "beta-password-1" });
  expect(await signIn({ db: beta, auth: betaAuth }, { email: tom.email, password: "beta-password-1" })).toEqual({ ok: true });
  expect(await signIn({ db: acme, auth: createCustomerAuth(acme, { nextjs: false }) }, { email: tom.email, password: "beta-password-1" })).toEqual({ ok: false, error: "wrong" });

  // A session of one is nobody at the other.
  const browser = testBrowser();
  await signIn({ db: beta, auth: browser.at(betaAuth) }, { email: tom.email, password: "beta-password-1" });
  expect(await signedInCustomer({ db: acme, auth: browser.at(createCustomerAuth(acme, { nextjs: false })), headers: browser.headers() })).toBeNull();
});
