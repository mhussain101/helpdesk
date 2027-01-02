// The two checks of ADR 0015 (#479): Better Auth set up twice over one workspace database, once for staff and once for customers, each
// through its own interface. Run them on every upgrade of Better Auth. Real Postgres (PGlite, in memory).
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { account, customer, customerAccount, customerLogin, customerSession, customerVerification, session, signInEvent, user, verification } from "@/db/workspace-schema";
import { requestPasswordReset as requestStaffReset, resetPassword as resetStaffPassword } from "@/features/auth/password-reset";
import { signIn as staffSignIn } from "@/features/auth/sign-in";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import type { Mail } from "@/lib/mailer";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { saveCustomer } from "@/features/customers/customers";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signIn, signOut, signUp } from "./customer-logins";
import { requestPasswordReset, resetLinkWorks, resetPassword } from "./password-reset";
import { signOutEverywhere } from "./sign-out-everywhere";

const email = "priya@example.com";
const staffPassword = "staff-password-1";
const customerPassword = "customer-password-1";

let dbs: TestDatabases;
let acme: VerifiedOwner;
let customers: CustomerAuth;
let by: TestSender;
/** What staff logins have emailed. */
let staffMails: Mail[];

/** The token of the link in the newest of these emails to customers. */
const tokenIn = (mails: { text: string }[]) => new URL(mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;

/** Opens the link of a sign-up with this address at Acme, which makes the login. */
async function makeCustomerLogin(browser: TestBrowser, address = email) {
  const made = await signUp(
    { db: acme.db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Priya", surname: "Shah", email: address, password: customerPassword, botCheck: STAND_IN_PASS },
  );
  if (!made.ok) throw new Error("Refused");
  await emailSignUpLink(by, made.signUpId);
  return openSignUpLink({ db: acme.db, auth: browser.at(customers), headers: browser.headers() }, { token: tokenIn(by.mails), waiting: made.waiting });
}

const asStaff = (browser: TestBrowser, password = staffPassword) =>
  staffSignIn({ ...dbs, staffAuth: browser.at(acme.auth), subdomain: "acme", headers: browser.headers() }, { email, password });
const asCustomer = (browser: TestBrowser, password = customerPassword) => signIn({ db: acme.db, auth: browser.at(customers), headers: browser.headers() }, { email, password });

const staffIn = async (browser: TestBrowser) => (await browser.at(acme.auth).api.getSession({ headers: browser.headers() }))?.user.email ?? null;
const customerIn = async (browser: TestBrowser) => (await signedInCustomer({ db: acme.db, auth: browser.at(customers), headers: browser.headers() }))?.email ?? null;

const staffRows = async () => ({
  logins: await acme.db.select().from(user),
  sessions: await acme.db.select().from(session),
  passwords: await acme.db.select().from(account),
  links: await acme.db.select().from(verification),
  history: await acme.db.select().from(signInEvent),
});
const customerRows = async () => ({
  logins: await acme.db.select().from(customerLogin),
  sessions: await acme.db.select().from(customerSession),
  passwords: await acme.db.select().from(customerAccount),
  links: await acme.db.select().from(customerVerification),
});

beforeEach(async () => {
  dbs = await testDatabases();
  acme = await verifiedOwner(dbs, { email, password: staffPassword, workspaceAddress: "acme" });
  staffMails = acme.chat.mails;
  by = testSender(acme.db);
  customers = createCustomerAuth(acme.db, { nextjs: false });
});

describe("one email with a staff login and a customer login", () => {
  it("has a password for each, and each sign-in refuses the other's", async () => {
    await makeCustomerLogin(testBrowser());
    const browser = testBrowser();
    expect(await asCustomer(browser, staffPassword)).toEqual({ ok: false, error: "wrong" });
    expect(await asStaff(browser, customerPassword)).toEqual({ ok: false, error: "wrong" });
    expect(browser.cookieNames()).toEqual([]);

    expect(await asCustomer(browser)).toEqual({ ok: true });
    expect(await staffIn(browser)).toBeNull();
    const another = testBrowser();
    expect(await asStaff(another)).toEqual({ ok: true, verified: true });
    expect(await customerIn(another)).toBeNull();
  });
});

describe("one browser signed in as staff and as a customer", () => {
  it.each([
    ["old", email, "priya@new.example"],
    ["new", "someone@example.com", email],
  ])("leaves the staff login with the %s address alone when the customer's email is changed, which ends their login (#487)", async (_, from, to) => {
    const browser = testBrowser();
    await asStaff(browser);
    await makeCustomerLogin(browser, from);
    const [{ id, name }] = await acme.db.select().from(customer).where(eq(customer.email, from));
    const before = await staffRows();

    expect(await saveCustomer(acme.db, id, { email: to, name: name!, country: "GB", number: "" }, { toldLoginEnds: true })).toEqual({ ok: true });

    expect(await customerIn(browser)).toBeNull();
    expect(await staffIn(browser)).toBe(email);
    expect(await staffRows()).toEqual(before);
    expect(await asStaff(testBrowser())).toEqual({ ok: true, verified: true });
  });

  it("leaves the staff login of the same email signed in when staff sign the customer out everywhere (#512)", async () => {
    const browser = testBrowser();
    await asStaff(browser);
    await makeCustomerLogin(browser);
    const [{ id }] = await acme.db.select().from(customer).where(eq(customer.email, email));
    const before = await staffRows();
    expect(before.sessions).toHaveLength(1);

    expect(await signOutEverywhere(acme.db, { role: "owner" }, id)).toEqual({ ok: true, hadLogin: true });

    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, null]);
    expect(await staffRows()).toEqual(before);
  });

  it("leaves the staff login, its sessions and its history as they were through everything a customer does", async () => {
    const browser = testBrowser();
    await asStaff(browser);
    const before = await staffRows();
    expect(before.sessions).toHaveLength(1);

    expect(await makeCustomerLogin(browser)).toEqual({ outcome: "signed-in" });
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, email]);
    await signOut({ auth: browser.at(customers), headers: browser.headers() });
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, null]);
    await asCustomer(browser, "wrong-password-1");
    await asCustomer(browser);
    await signOut({ auth: browser.at(customers), headers: browser.headers() });

    expect(await staffRows()).toEqual(before);
    expect(await staffIn(browser)).toBe(email);
  });

  it("leaves the customer's login and sessions as they were through a staff sign-in and sign-out", async () => {
    const browser = testBrowser();
    await makeCustomerLogin(browser);
    const before = await customerRows();
    expect(before.sessions).toHaveLength(1);

    await asStaff(browser, "wrong-password-1");
    await asStaff(browser);
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, email]);
    await browser.at(acme.auth).api.signOut({ headers: browser.headers() });

    expect(await customerRows()).toEqual(before);
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([null, email]);
  });
});

describe("a lock on one login of an email with both", () => {
  it("of the customer leaves the staff login as it was, and it still signs in", async () => {
    await makeCustomerLogin(testBrowser());
    const [before, mails] = [await staffRows(), staffMails.length];
    for (let i = 0; i < 5; i++) await asCustomer(testBrowser(), "wrong-password-1");
    expect(await asCustomer(testBrowser())).toMatchObject({ ok: false, error: "locked" });
    expect(await staffRows()).toEqual(before);
    expect(staffMails).toHaveLength(mails);
    expect(await asStaff(testBrowser())).toEqual({ ok: true, verified: true });
  });

  it("of staff leaves the customer's login as it was, and it still signs in", async () => {
    await makeCustomerLogin(testBrowser());
    const [before, mails] = [await customerRows(), by.mails.length];
    for (let i = 0; i < 5; i++) await asStaff(testBrowser(), "wrong-password-1");
    expect(await asStaff(testBrowser())).toEqual({ ok: false, error: "locked" });
    expect(await customerRows()).toEqual(before);
    expect(by.mails).toHaveLength(mails);
    expect(await asCustomer(testBrowser())).toEqual({ ok: true });
  });
});

describe("a password reset for an email with both logins", () => {
  const changed = "changed-password-2";
  /** Asks for a link for each login, and returns the two tokens. */
  async function bothAsk() {
    await requestPasswordReset({ by, auth: customers }, { email });
    await requestStaffReset({ workspace: { auth: acme.auth, db: acme.db } }, { email });
    return { customerToken: tokenIn(by.mails), staffToken: acme.chat.resetLinkTo(email).token };
  }
  const resetCustomer = (browser: TestBrowser, token: string) =>
    resetPassword({ db: acme.db, auth: browser.at(customers), headers: browser.headers(), leakedPasswords: fixedLeakedPasswords([]) }, { token, password: changed });
  const resetStaff = (browser: TestBrowser, token: string) =>
    resetStaffPassword({ auth: browser.at(acme.auth), db: acme.db, headers: browser.headers() }, { token, password: changed });

  it("by the customer leaves the staff login's sessions, password and reset link as they were", async () => {
    const browser = testBrowser();
    await makeCustomerLogin(browser);
    await asStaff(browser);
    const { customerToken, staffToken } = await bothAsk();
    const before = await staffRows();
    expect(before.sessions).toHaveLength(1);

    expect(await resetStaff(browser, customerToken)).toEqual({ ok: false, reason: "invalid-link" });
    expect(await resetCustomer(browser, customerToken)).toEqual({ ok: true });

    expect(await staffRows()).toEqual(before);
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, email]);
    expect(await asStaff(testBrowser(), changed)).toEqual({ ok: false, error: "wrong" });
    expect(await resetStaff(testBrowser(), staffToken)).toEqual({ ok: true });
  });

  it("by staff leaves the customer's sessions, password and reset link as they were", async () => {
    const browser = testBrowser();
    await makeCustomerLogin(browser);
    await asStaff(browser);
    const { customerToken, staffToken } = await bothAsk();
    const before = await customerRows();
    expect([before.sessions.length, before.links.length]).toEqual([1, 1]);

    expect(await resetCustomer(browser, staffToken)).toEqual({ ok: false, reason: "invalid-link" });
    expect(await resetStaff(browser, staffToken)).toEqual({ ok: true });

    expect(await customerRows()).toEqual(before);
    expect([await staffIn(browser), await customerIn(browser)]).toEqual([email, email]);
    expect(await asCustomer(testBrowser(), changed)).toEqual({ ok: false, error: "wrong" });
    expect(await resetLinkWorks({ auth: customers }, customerToken)).toBe(true);
  });
});
