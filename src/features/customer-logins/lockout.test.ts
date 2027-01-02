// A customer's login locks for 15 minutes after 5 wrong passwords in a row (#485, docs/requirements/later/portal.md "Sign-in protection"),
// and they are emailed. Through the module's interface, on real Postgres (PGlite, in memory), with captured emails and a clock the test moves.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, emailCount } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signIn, signUp } from "./customer-logins";
import { emailLocked } from "./lockout";
import { requestPasswordReset, resetPassword } from "./password-reset";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60 * 1000;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

const email = "tom@example.com";
const password = "correct-horse-1";
const signedIn = { ok: true };
const wrong = { ok: false, error: "wrong" };
const locked = { ok: false, error: "locked" };

let acme: WorkspaceDb;
let auth: CustomerAuth;
let by: TestSender;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  acme = await makeWorkspace(await testDatabases(), { id: "w-acme", name: "Acme", slug: "acme" });
  auth = createCustomerAuth(acme, { nextjs: false });
  by = testSender(acme);
  await withLogin(email);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Makes a login with this address, and empties the list of emails. */
async function withLogin(address: string) {
  const result = await signUp(
    { db: acme, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Tom", surname: "Baker", email: address, password, botCheck: STAND_IN_PASS },
  );
  await emailSignUpLink(by, result.ok ? result.signUpId : "");
  const token = new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  expect(await openSignUpLink({ db: acme, auth }, { token })).toMatchObject({ outcome: "confirmed" });
  by.mails.length = by.tries.length = 0;
}

/** One try at signing in. */
async function attempt(secret: string, { address = email, browser = testBrowser(), through = auth, ip = "" } = {}) {
  const headers = browser.headers();
  if (ip) headers.set("x-forwarded-for", ip);
  return signIn({ db: acme, auth: browser.at(through), headers }, { email: address, password: secret });
}
async function wrongPasswords(count: number, address = email) {
  for (let i = 0; i < count; i++) expect(await attempt("wrong-horse-9", { address })).toEqual(wrong);
}
/** Five wrong passwords, of which the last locks the login. What that try answers. */
async function locks(address = email) {
  await wrongPasswords(4, address);
  const fifth = await attempt("wrong-horse-9", { address });
  expect(fifth).toEqual({ ...locked, newLock: expect.any(String) });
  return fifth as { newLock: string };
}

describe("five wrong passwords in a row", () => {
  it("lock the login on the fifth, even against the right password", async () => {
    await wrongPasswords(4);
    expect(await attempt("wrong-horse-9")).toMatchObject(locked);
    expect(await attempt(password)).toMatchObject(locked);
  });

  it("are counted from nothing again after a success", async () => {
    for (let round = 0; round < 2; round++) {
      await wrongPasswords(4);
      expect(await attempt(password)).toEqual(signedIn);
    }
  });

  it("lock it for 15 minutes from the fifth, which tries meanwhile don't lengthen, and are counted from nothing after", async () => {
    await locks();
    at(15 * MINUTE - 1);
    for (const secret of ["wrong-horse-9", password]) expect(await attempt(secret)).toMatchObject(locked);
    at(15 * MINUTE);
    await wrongPasswords(4);
    expect(await attempt(password)).toEqual(signedIn);
    await locks();
  });

  it("lock that login alone, and an address without one never locks", async () => {
    await withLogin("ann@example.com");
    await locks();
    expect(await attempt(password, { address: "ann@example.com" })).toEqual(signedIn);
    await wrongPasswords(6, "nobody@example.com");
  });

  it("lock it once when they come at the same moment", async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => attempt("wrong-horse-9")));
    expect(answers.filter((answer) => "newLock" in answer && answer.newLock !== null)).toHaveLength(1);
    // Only the four before the lock say that the password is wrong: after it, a wrong one and the right one are answered alike.
    expect(answers.filter((answer) => !answer.ok && answer.error === "wrong")).toHaveLength(4);
    expect(await attempt(password)).toMatchObject(locked);
  });

  it("refuse the right password that was being checked as they locked it, and sign nobody in", async () => {
    const browser = testBrowser();
    const signInEmail = (async (input: Parameters<CustomerAuth["api"]["signInEmail"]>[0]) => {
      const answer = await auth.api.signInEmail(input);
      await locks();
      return answer;
    }) as CustomerAuth["api"]["signInEmail"];
    expect(await attempt(password, { browser, through: { ...auth, api: { ...auth.api, signInEmail } } })).toMatchObject(locked);
    expect(await signedInCustomer({ db: acme, auth: browser.at(auth), headers: browser.headers() })).toBeNull();
    expect(await attempt(password)).toMatchObject(locked);
  });
});

describe("the limit per IP address and the lock", () => {
  const ip = "203.0.113.7";

  it("the address is refused first, and then counts nothing for the login", async () => {
    for (let i = 0; i < 20; i++) await attempt(password, { address: "nobody@example.com", ip });
    for (let i = 0; i < 5; i++) expect(await attempt("wrong-horse-9", { ip })).toEqual({ ok: false, error: "too-many" });
    expect(await attempt(password)).toEqual(signedIn);
  });

  it("a locked login is refused before its password is looked at, and then counts nothing for the address", async () => {
    await locks();
    for (let i = 0; i < 20; i++) expect(await attempt("wrong-horse-9", { ip })).toMatchObject(locked);
    expect(await attempt("wrong-horse-9", { address: "nobody@example.com", ip })).toEqual(wrong);
  });
});

describe("the email about a lock", () => {
  /** Locks the login, and sends what follows from it as the action does. Whether an email went. */
  async function lockedAndTold() {
    const { newLock } = await locks();
    const before = by.mails.length;
    await emailLocked(by, newLock);
    return by.mails.length > before;
  }

  it("comes from the business, marked as automatic, with a button to choose a new password, and is counted", async () => {
    expect(await lockedAndTold()).toBe(true);
    const [mail] = by.mails;
    expect(mail).toMatchObject({
      to: email,
      from: "Acme Support <acme@mail.chatnow.help>",
      subject: "Your login for Acme Support was locked",
      headers: { "Auto-Submitted": "auto-generated" },
    });
    expect(mail.text.split("\n\n").slice(0, 3)).toEqual([
      "Someone entered the wrong password for your login 5 times, so we locked it for 15 minutes. If this wasn't you, choose a new password:",
      "http://acme.localhost:3000/portal/forgot-password",
      "If it was you, wait 15 minutes and sign in again.",
    ]);
    expect(mail.html).toContain(">Choose a new password</a>");
    expect(await acme.select().from(emailCount).where(eq(emailCount.kind, "login_locked"))).toEqual([{ day: "2027-01-04", kind: "login_locked", emails: 1 }]);
  });

  it("goes once for each lock: tries during one have nothing to send", async () => {
    await lockedAndTold();
    for (const secret of ["wrong-horse-9", password]) expect(await attempt(secret)).toEqual({ ...locked, newLock: null });
    at(15 * MINUTE);
    expect(await lockedAndTold()).toBe(true);
    expect(by.mails).toHaveLength(2);
  });

  it("isn't sent to a suspended customer, whose login locks all the same", async () => {
    await acme.update(customer).set({ suspendedAt: start });
    expect(await lockedAndTold()).toBe(false);
    expect(by.tries).toEqual([]);
    expect(await attempt(password)).toMatchObject(locked);
  });

  it("isn't sent to an address that staff have since changed on the customer: someone else may have that mailbox", async () => {
    await acme.update(customer).set({ email: "tom@new.example" });
    expect(await lockedAndTold()).toBe(false);
  });

  it("is tried three times, and the lock stays when it can't be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(Infinity);
    expect(await lockedAndTold()).toBe(false);
    expect(by.tries).toHaveLength(3);
    expect(await attempt(password)).toMatchObject(locked);
  });

  it("is one of the 200 a day about logins, past which the login locks with no email", async () => {
    await emailsIn(acme, "sent", 198, { kind: "login_reset" }, start); // and the sign-up's
    expect(await lockedAndTold()).toBe(true);
    at(15 * MINUTE);
    expect(await lockedAndTold()).toBe(false);
    expect(await attempt(password)).toMatchObject(locked);
  });
});

describe("choosing a new password", () => {
  const newPassword = "brand-new-horse-2";
  async function linkToken() {
    await requestPasswordReset({ by, auth }, { email });
    return new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  }
  const choose = (token: string) => resetPassword({ db: acme, auth, leakedPasswords: fixedLeakedPasswords([]) }, { token, password: newPassword });
  const reset = async () => expect(await choose(await linkToken())).toEqual({ ok: true });

  it("ends the lock at once", async () => {
    await locks();
    await reset();
    await wrongPasswords(4);
    expect(await attempt(newPassword)).toEqual(signedIn);
  });

  // Decision 215: a reset happens whole or not at all.
  it("isn't done when the lock can't be ended: the link still works, and the old password is still the login's", async () => {
    await locks();
    const token = await linkToken();
    await acme.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    await acme.execute(sql`create trigger refuse before update on customer_login for each row execute function refuse()`);
    await expect(choose(token)).rejects.toThrow();
    await acme.execute(sql`drop trigger refuse on customer_login`);
    expect(await attempt(password)).toMatchObject(locked);
    at(15 * MINUTE);
    expect(await attempt(password)).toEqual(signedIn);
    expect(await choose(token)).toEqual({ ok: true });
  });

  it("starts the count again", async () => {
    await wrongPasswords(4);
    await reset();
    await wrongPasswords(4);
    expect(await attempt(newPassword)).toEqual(signedIn);
  });
});
