// A customer's forgotten password (#483), through the module's interface: one answer whoever asks, a link that works once for 60
// minutes, and a reset that signs every other browser out and this one in. Real Postgres (PGlite, in memory), captured emails and a
// clock the test moves.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { customer, customerVerification, emailCount, outgoingEmail } from "@/db/workspace-schema";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signIn, signUp } from "./customer-logins";
import { requestPasswordReset, resetLinkWorks, resetPassword } from "./password-reset";

const start = new Date("2027-01-04T09:00:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

let auth: CustomerAuth;
let by: TestSender;

cleanAcmeEachTest({ staff: [] });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  auth = createCustomerAuth(acme, { nextjs: false });
  by = testSender(acme);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const email = "tom@example.com";
const password = "correct-horse-1";
const newPassword = "brand-new-horse-2";
const deadLink = { ok: false, reason: "invalid-link" };
const leakedPasswords = fixedLeakedPasswords(["password1234"]);

const linkOf = (mail: { text: string }) => new URL(mail.text.match(/https?:\/\/\S+/)![0]);

/** Someone signs up, here and with the sender and logins of the moment. Their link's token. */
async function signedUp(address = email) {
  const result = await signUp(
    { db: by.db, leakedPasswords, botCheck: async () => "passed", ip: "203.0.113.9" },
    { firstName: "Tom", surname: "Baker", email: address, password, botCheck: STAND_IN_PASS },
  );
  await emailSignUpLink(by, result.ok ? result.signUpId : "");
  return linkOf(by.mails.at(-1)!).searchParams.get("token")!;
}

/** A customer with a login, and nobody signed in. */
async function withLogin(address = email) {
  expect(await openSignUpLink({ db: by.db, auth }, { token: await signedUp(address) })).toMatchObject({ outcome: "confirmed" });
}

/** Asks for a link. The email that then went, and its token; both null when none did. */
async function asked(address = email) {
  const before = by.mails.length;
  expect(await requestPasswordReset({ by, auth }, { email: address })).toEqual({ ok: true });
  const mail = by.mails.slice(before).at(0) ?? null;
  return { mail, token: mail && linkOf(mail).searchParams.get("token")! };
}

const reset = (token: string | null, { browser = testBrowser(), to = newPassword }: { browser?: TestBrowser; to?: string } = {}) =>
  resetPassword({ db: acme, auth: browser.at(auth), headers: browser.headers(), leakedPasswords }, { token: token ?? "", password: to });
const signInWith = (secret: string, browser = testBrowser(), address = email) => signIn({ db: acme, auth: browser.at(auth), headers: browser.headers() }, { email: address, password: secret });
const whoIsIn = (browser: TestBrowser) => signedInCustomer({ db: by.db, auth: browser.at(auth), headers: browser.headers() });

it("takes a customer from a forgotten password to signed in with a new one", async () => {
  await withLogin();
  const browser = testBrowser();
  const { token } = await asked();
  expect(await reset(token, { browser })).toEqual({ ok: true });
  expect(await whoIsIn(browser)).toMatchObject({ name: "Tom Baker", email });
  expect(await signInWith(password)).toEqual({ ok: false, error: "wrong" });
  expect(await signInWith(newPassword)).toEqual({ ok: true });
});

describe("asking for a link", () => {
  it("answers the same whoever asks, and sends only a login that may be emailed anything", async () => {
    await withLogin();
    await withLogin("sue@example.com");
    await acme.update(customer).set({ suspendedAt: start }).where(eq(customer.email, "sue@example.com"));
    await withLogin("max@example.com");
    await acme.update(customer).set({ suspendedAt: start, email: "max@new.example" }).where(eq(customer.email, "max@example.com"));
    await signedUp("ann@example.com"); // and never opens the link
    const [tries, recorded] = [by.tries.length, await acme.$count(outgoingEmail)];
    for (const address of ["nobody@example.com", "ann@example.com", "sue@example.com", "max@example.com", "sample.customer@example.com"]) {
      expect((await asked(address)).mail, address).toBeNull();
    }
    expect(by.tries).toHaveLength(tries);
    expect(await acme.$count(outgoingEmail)).toBe(recorded);
    expect(await acme.$count(customerVerification)).toBe(0);
    expect((await asked()).mail).toMatchObject({ to: email });
  });

  it("sends nothing to an address that staff have since changed on the customer: someone else may have that mailbox", async () => {
    await withLogin();
    await acme.update(customer).set({ email: "Tom@New.example" }).where(eq(customer.email, email));
    expect((await asked()).mail).toBeNull();
    expect((await asked("tom@new.example")).mail).toBeNull();
    await acme.update(customer).set({ email: "Tom@Example.com" }).where(eq(customer.email, "Tom@New.example"));
    expect((await asked()).mail).toMatchObject({ to: email });
  });

  it("answers before it looks the email up, so the time it takes tells nothing", async () => {
    await withLogin();
    const before = by.tries.length;
    const later: (() => Promise<void>)[] = [];
    for (const address of [email, "nobody@example.com"]) {
      expect(await requestPasswordReset({ by, auth, afterwards: (work) => void later.push(work) }, { email: address })).toEqual({ ok: true });
    }
    expect(by.tries).toHaveLength(before);
    for (const work of later) await work();
    expect(by.tries).toHaveLength(before + 1);
  });

  it("takes the email in any case and with a space around it, and asks for a valid one", async () => {
    await withLogin();
    expect((await asked(" Tom@Example.com ")).mail).toMatchObject({ to: email });
    for (const wrong of ["", "tom@"]) {
      expect(await requestPasswordReset({ by, auth }, { email: wrong })).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
    }
  });

  it("sends a login one email a minute at most, and the link already sent goes on working", async () => {
    await withLogin();
    await withLogin("ann@example.com");
    const { token } = await asked();
    at(MINUTE - 1);
    expect((await asked()).mail).toBeNull();
    expect((await asked("ann@example.com")).mail).not.toBeNull();
    expect(await resetLinkWorks({ auth }, token!)).toBe(true);
    at(MINUTE);
    expect((await asked()).mail).not.toBeNull();
  });

  it("sends one email for two presses at once", async () => {
    await withLogin();
    const before = by.mails.length;
    await Promise.all([1, 2].map(() => requestPasswordReset({ by, auth }, { email })));
    expect(by.mails).toHaveLength(before + 1);
  });

  it("keeps the minute after the link was used", async () => {
    await withLogin();
    expect(await reset((await asked()).token)).toEqual({ ok: true });
    at(MINUTE - 1);
    expect((await asked()).mail).toBeNull();
  });

  it("lets the next ask send at once when an email couldn't be handed over in three tries, and keeps the link before it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await withLogin();
    const { token } = await asked();
    at(MINUTE);
    const before = by.tries.length;
    by.failNext(3);
    expect((await asked()).mail).toBeNull();
    expect(by.tries).toHaveLength(before + 3);
    expect(await resetLinkWorks({ auth }, token!)).toBe(true);
    expect(await acme.$count(customerVerification)).toBe(1);
    expect((await asked()).mail).not.toBeNull();
  });
});

describe("the email", () => {
  it("is from the business, marked as automatic, with its link bare on a line of its own, and counted", async () => {
    await withLogin();
    const { mail } = await asked();
    expect(mail).toMatchObject({
      to: email,
      from: "Acme Support <acme@mail.chatnow.help>",
      subject: "Choose a new password for Acme Support",
      headers: { "Auto-Submitted": "auto-generated" },
    });
    const lines = mail!.text.split("\n\n");
    expect(lines[0]).toBe("You asked to choose a new password for your login to Acme Support.");
    expect(lines[1]).toMatch(/^http:\/\/acme\.localhost:3000\/portal\/reset-password\?token=[\w-]+$/);
    expect(lines[2]).toBe("The link works for 60 minutes, once. If you didn't ask, you can ignore this email: your password stays as it is.");
    expect(mail!.html).toContain(">Choose a new password</a>");
    expect(await acme.select().from(emailCount).where(eq(emailCount.kind, "login_reset"))).toEqual([{ day: "2027-01-04", kind: "login_reset", emails: 1 }]);
  });

  it("is one of the 200 a day about logins: past them none goes, and the minute isn't spent", async () => {
    await withLogin(); // the day's first
    await emailsIn(acme, "sent", 99, { kind: "login_confirm" }, start);
    await emailsIn(acme, "sent", 100, { kind: "login_reset" }, start);
    at(15 * 60 * MINUTE - 1); // a moment before midnight UTC
    expect((await asked()).mail).toBeNull();
    at(15 * 60 * MINUTE);
    expect((await asked()).mail).not.toBeNull();
  });

  it("has its link nowhere in the database, in a form that could be turned back into it", async () => {
    await withLogin();
    const { token } = await asked();
    const kept = JSON.stringify([await acme.select().from(customerVerification), await acme.select().from(outgoingEmail)]);
    expect(kept).not.toContain(token);
  });
});

describe("the link", () => {
  it("works for 60 minutes and no longer", async () => {
    await withLogin();
    const { token } = await asked();
    at(60 * MINUTE);
    expect(await resetLinkWorks({ auth }, token!)).toBe(true);
    at(60 * MINUTE + SECOND);
    expect(await resetLinkWorks({ auth }, token!)).toBe(false);
    expect(await reset(token)).toEqual(deadLink);
    expect(await signInWith(password)).toEqual({ ok: true });
  });

  it("works once, also for two presses at the same moment", async () => {
    await withLogin();
    const { token } = await asked();
    const answers = await Promise.all([reset(token), reset(token, { to: "another-horse-3" })]);
    expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
    expect(answers).toContainEqual(deadLink);
    expect(await resetLinkWorks({ auth }, token!)).toBe(false);
    expect(await reset(token)).toEqual(deadLink);
  });

  it("stops working once a newer one is sent, for that login only", async () => {
    await withLogin();
    await withLogin("ann@example.com");
    const [first, anns] = [await asked(), await asked("ann@example.com")];
    at(MINUTE);
    const second = await asked();
    expect(await reset(first.token)).toEqual(deadLink);
    expect(await resetLinkWorks({ auth }, anns.token!)).toBe(true);
    expect(await reset(second.token)).toEqual({ ok: true });
  });

  it("that is made up does nothing", async () => {
    await withLogin();
    await asked();
    const [{ identifier }] = await acme.select().from(customerVerification);
    for (const wrong of ["", "nonsense", identifier]) {
      expect(await resetLinkWorks({ auth }, wrong), wrong).toBe(false);
      expect(await reset(wrong), wrong).toEqual(deadLink);
    }
  });
});

describe("the new password", () => {
  it("is held to the sign-up rule, leaked passwords included, and a refused one leaves the link working", async () => {
    await withLogin();
    const { token } = await asked();
    for (const [to, words] of [
      ["short-123", "Use at least 10 characters"],
      ["x".repeat(129), "Use 128 characters or fewer"],
      ["password1234", "This password has appeared in a data breach. Choose a different password"],
    ]) {
      expect(await reset(token, { to }), to).toEqual({ ok: false, fieldErrors: { password: words } });
    }
    expect(await signInWith(password)).toEqual({ ok: true });
    expect(await reset(token)).toEqual({ ok: true });
  });

  it("signs out every other browser of that login, and of no other", async () => {
    await withLogin();
    await withLogin("ann@example.com");
    const [laptop, phone, anns, here] = [testBrowser(), testBrowser(), testBrowser(), testBrowser()];
    for (const browser of [laptop, phone, here]) await signInWith(password, browser);
    await signInWith(password, anns, "ann@example.com");
    expect(await reset((await asked()).token, { browser: here })).toEqual({ ok: true });
    for (const browser of [laptop, phone]) expect(await whoIsIn(browser)).toBeNull();
    expect(await whoIsIn(here)).toMatchObject({ email });
    expect(await whoIsIn(anns)).toMatchObject({ email: "ann@example.com" });
    expect(await signInWith(password, testBrowser(), "ann@example.com")).toEqual({ ok: true });
  });

  // A sign-in adds its session only after it has checked the password, so a reset in between can't see that session.
  it("leaves nobody signed in with the old password, even one whose sign-in was about to finish (#554)", async () => {
    await withLogin();
    const { token } = await asked();
    const [old, here] = [testBrowser(), testBrowser()];
    const { internalAdapter } = await auth.$context;
    const addSession = internalAdapter.createSession;
    vi.spyOn(internalAdapter, "createSession").mockImplementationOnce(async (...session) => {
      expect(await reset(token, { browser: here })).toEqual({ ok: true });
      return addSession(...session);
    });

    expect(await signInWith(password, old)).toEqual({ ok: false, error: "wrong" });

    expect(await whoIsIn(old)).toBeNull();
    expect(await whoIsIn(here)).toMatchObject({ email });
  });

  // #453: a password changed while the old sessions stay would leave whoever made the customer reset it signed in.
  it.each([
    ["the sign-outs", "before delete on customer_session"],
    ["the new password", "before update on customer_account"],
  ])("isn't set when %s fail part way: the old one works, with its sessions, and so does the link", async (_, when) => {
    await withLogin();
    const laptop = testBrowser();
    await signInWith(password, laptop);
    const { token } = await asked();
    await acme.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    onTestFinished(async () => void (await acme.execute(sql`drop function refuse cascade`)));
    await acme.execute(sql.raw(`create trigger refuse ${when} for each row execute function refuse()`));

    await expect(reset(token)).rejects.toThrow();

    expect(await whoIsIn(laptop)).toMatchObject({ email });
    expect(await signInWith(newPassword)).toEqual({ ok: false, error: "wrong" });
    expect(await signInWith(password)).toEqual({ ok: true });
    expect(await resetLinkWorks({ auth }, token!)).toBe(true);
  });
});
