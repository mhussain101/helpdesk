// Signing in with the email and password of a sign-up whose link isn't opened yet (#490, docs/requirements/later/portal.md "An unfinished
// sign-up"): it leads to "Check your email". Through the module's interface, on real Postgres (PGlite, in memory), with captured emails and a
// clock the test moves.
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customerSignInFailureByIp, customerSignUpBrowser } from "@/db/workspace-schema";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { testSender, type TestSender } from "@/test/customer-emails";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, sendAgain, signedInCustomer, signIn, signUp, waitingSignUp } from "./customer-logins";
import { requestPasswordReset } from "./password-reset";

// Only watched: the real hashing still runs.
vi.mock("better-auth/crypto", { spy: true });

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60 * 1000;
const HOME = "203.0.113.7";

const email = "tom@example.com";
const password = "correct-horse-1";
const signedIn = { ok: true };
const unconfirmed = { ok: false, error: "unconfirmed", waiting: expect.any(String) };
const wrong = { ok: false, error: "wrong" };
const tooMany = { ok: false, error: "too-many" };

let auth: CustomerAuth;
let by: TestSender;

cleanAcmeEachTest({ staff: [] });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  auth = createCustomerAuth(acme, { nextjs: false });
  by = testSender(acme);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const newestToken = () => new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;

/** Signs up a moment after the last, with the email that then goes, if any, as the page's action does. Its ID, and its link's token. */
async function signsUp(secret = password, address = email) {
  vi.setSystemTime(Date.now() + 1);
  const result = await signUp(
    { db: acme, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Tom", surname: "Baker", email: address, password: secret, botCheck: STAND_IN_PASS },
  );
  if (!result.ok) throw new Error("Refused");
  if (result.emailDue) await emailSignUpLink(by, result.signUpId);
  return { id: result.signUpId, token: newestToken() };
}
const open = (token: string, waiting?: string, browser = testBrowser()) =>
  openSignUpLink({ db: acme, auth: browser.at(auth), headers: browser.headers() }, { token, waiting });
async function withLogin(secret = password) {
  expect(await open((await signsUp(secret)).token)).toMatchObject({ outcome: "confirmed" });
}

const attempt = (secret: string, { address = email, ip = HOME, browser = testBrowser() } = {}) => {
  const headers = browser.headers();
  headers.set("x-forwarded-for", ip);
  return signIn({ db: acme, auth: browser.at(auth), headers }, { email: address, password: secret });
};
/** A sign-in that leads to "Check your email": the sign-up that this browser then waits on, and its cookie. */
async function leadsToSignUp(secret: string, options?: Parameters<typeof attempt>[1]) {
  const result = await attempt(secret, options);
  expect(result).toEqual(unconfirmed);
  const waiting = "waiting" in result ? result.waiting : "";
  return { waiting, id: (await waitingSignUp(acme, waiting))?.id };
}
const whoIsIn = (browser: TestBrowser) => signedInCustomer({ db: acme, auth: browser.at(auth), headers: browser.headers() });
const failures = async () => (await acme.select().from(customerSignInFailureByIp)).map((row) => row.failures);

describe("the email and password of an unfinished sign-up", () => {
  it("have another browser wait on it: it can send the email again, and the link signs it in", async () => {
    const { id } = await signsUp();
    const browser = testBrowser();
    const { waiting, id: waitsOn } = await leadsToSignUp(password, { address: " Tom@Example.com ", browser });
    expect(waitsOn).toBe(id);
    expect(await whoIsIn(browser)).toBeNull();

    vi.setSystemTime(Date.now() + MINUTE);
    expect(await sendAgain({ db: acme, ip: HOME }, waiting)).toMatchObject({ state: "sent", signUpId: id });
    await emailSignUpLink(by, id);
    expect(await open(newestToken(), waiting, browser)).toEqual({ outcome: "signed-in" });
    expect(await whoIsIn(browser)).toMatchObject({ name: "Tom Baker", email });
  });

  it("lead to that sign-up, of two for the address, and the link sent from there confirms it", async () => {
    const first = await signsUp("first-horse-1");
    const second = await signsUp("second-horse-2");
    expect((await leadsToSignUp("second-horse-2")).id).toBe(second.id);
    const { id, waiting } = await leadsToSignUp("first-horse-1");
    expect(id).toBe(first.id);
    vi.setSystemTime(Date.now() + MINUTE);
    expect(await sendAgain({ db: acme, ip: HOME }, waiting)).toMatchObject({ state: "sent", signUpId: first.id });
    await emailSignUpLink(by, first.id);
    expect(await open(newestToken(), waiting)).toEqual({ outcome: "signed-in" });
    expect(await attempt("first-horse-1")).toEqual(signedIn);
    expect(await attempt("second-horse-2")).toEqual(wrong);
  });

  it("are looked for in the address's newest 3 sign-ups", async () => {
    for (const n of [1, 2, 3, 4]) await signsUp(`horse-number-${n}`);
    expect(await attempt("horse-number-1")).toEqual(wrong);
    for (const n of [2, 3, 4]) expect(await attempt(`horse-number-${n}`), `${n}`).toEqual(unconfirmed);
  });

  it("count nothing for the IP address", async () => {
    await signsUp();
    for (let i = 0; i < 21; i++) expect(await attempt(password)).toEqual(unconfirmed);
    expect(await failures()).toEqual([]);
  });

  it("are refused when other tries use up the IP address's limit at that moment", async () => {
    await signsUp();
    vi.mocked(verifyPassword).mockImplementationOnce(async () => {
      for (let i = 0; i < 20; i++) await attempt("wrong-horse-9", { address: "nobody@example.com" });
      return true;
    });
    expect(await attempt(password)).toEqual(tooMany);
    expect(await attempt(password, { ip: "198.51.100.20" })).toEqual(unconfirmed);
  });

  it("are refused when its link is opened elsewhere at that moment", async () => {
    const { token } = await signsUp();
    vi.mocked(verifyPassword).mockImplementationOnce(async () => {
      await open(token);
      return true;
    });
    expect(await attempt(password)).toEqual(wrong);
    expect(await acme.$count(customerSignUpBrowser)).toBe(0);
    expect(await attempt(password)).toEqual(signedIn);
  });
});

describe("a wrong password for an address with only an unfinished sign-up", () => {
  it("locks nothing and sends no email, however often, and counts for the IP address", async () => {
    await signsUp();
    const sent = by.tries.length;
    for (let i = 1; i <= 10; i++) {
      expect(await attempt("wrong-horse-9")).toEqual(wrong);
      expect(await failures()).toEqual([i]);
    }
    expect(await attempt(password)).toEqual(unconfirmed);
    expect(by.tries).toHaveLength(sent);
    for (let i = 0; i < 10; i++) await attempt("wrong-horse-9");
    expect(await attempt(password)).toEqual(tooMany);
  });

  it("isn't the way to a reset link: Forgot password answers as always and sends nothing", async () => {
    await signsUp();
    const sent = by.tries.length;
    expect(await requestPasswordReset({ by, auth }, { email })).toEqual({ ok: true });
    expect(by.tries).toHaveLength(sent);
  });
});

describe("an address with a login and an unfinished sign-up", () => {
  beforeEach(async () => {
    await withLogin();
    await signsUp("sign-up-horse-2");
  });

  it("has the login tried first, and each password leads to its own", async () => {
    const browser = testBrowser();
    expect(await attempt(password, { browser })).toEqual(signedIn);
    expect(await whoIsIn(browser)).toMatchObject({ email });
    expect(await attempt("sign-up-horse-2")).toEqual(unconfirmed);
    expect(await attempt("wrong-horse-9")).toEqual(wrong);
  });

  it("is signed in by a password that is both's", async () => {
    await signsUp(password);
    expect(await attempt(password)).toEqual(signedIn);
  });

  it("has the sign-up's password counted as a wrong one for the login, or signing up with guesses would get round its lock and the IP address's limit", async () => {
    for (let i = 0; i < 4; i++) expect(await attempt("sign-up-horse-2")).toEqual(unconfirmed);
    expect(await attempt("sign-up-horse-2")).toEqual({ ok: false, error: "locked", newLock: expect.any(String) });
    for (const secret of [password, "sign-up-horse-2"]) expect(await attempt(secret)).toEqual({ ok: false, error: "locked", newLock: null });
    // As for any wrong password: the five count, and the tries during the lock don't.
    expect(await failures()).toEqual([5]);
  });
});

it("does the same password work for a login, unfinished sign-ups and neither, so that all take as long", async () => {
  await withLogin();
  await signsUp("sign-up-horse-2");
  for (const n of [1, 2, 3, 4]) await signsUp(`horse-number-${n}`, "ann@example.com");
  await signsUp(password, "sue@example.com");
  const { password: hashing } = await auth.$context;
  const watched = [vi.spyOn(hashing, "hash"), vi.spyOn(hashing, "verify"), vi.mocked(hashPassword), vi.mocked(verifyPassword)];
  for (const [address, secret, answer] of [
    [email, "wrong-horse-9", wrong],
    [email, "sign-up-horse-2", unconfirmed],
    ["ann@example.com", "wrong-horse-9", wrong],
    ["ann@example.com", "horse-number-4", unconfirmed],
    ["sue@example.com", "wrong-horse-9", wrong],
    ["sue@example.com", password, unconfirmed],
    ["nobody@example.com", password, wrong],
  ] as const) {
    for (const spy of watched) spy.mockClear();
    expect(await attempt(secret, { address }), `${address} ${secret}`).toEqual(answer);
    expect(watched.reduce((work, spy) => work + spy.mock.calls.length, 0), `${address} ${secret}`).toBe(4);
  }
});
