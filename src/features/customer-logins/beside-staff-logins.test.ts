// The two checks of ADR 0015 (#479): Better Auth set up twice over one workspace database, once for staff and once for customers, each
// through its own interface. Run them on every upgrade of Better Auth. Real Postgres (PGlite, in memory).
import { beforeEach, describe, expect, it } from "vitest";
import { account, customerAccount, customerLogin, customerSession, customerVerification, session, signInEvent, user, verification } from "@/db/workspace-schema";
import { signIn as staffSignIn } from "@/features/auth/sign-in";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testBrowser, type TestBrowser } from "@/test/browser";
import { testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { createCustomerAuth, type CustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signIn, signOut, signUp } from "./customer-logins";

const email = "priya@example.com";
const staffPassword = "staff-password-1";
const customerPassword = "customer-password-1";

let dbs: TestDatabases;
let acme: VerifiedOwner;
let customers: CustomerAuth;
let by: TestSender;

/** Opens the link of a sign-up with this email at Acme, which makes the login. */
async function makeCustomerLogin(browser: TestBrowser) {
  const made = await signUp(
    { db: acme.db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Priya", surname: "Shah", email, password: customerPassword, botCheck: STAND_IN_PASS },
  );
  if (!made.ok) throw new Error("Refused");
  await emailSignUpLink(by, made.signUpId);
  const token = new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  return openSignUpLink({ db: acme.db, auth: browser.at(customers), headers: browser.headers() }, { token, waiting: made.waiting });
}

const asStaff = (browser: TestBrowser, password = staffPassword) =>
  staffSignIn({ ...dbs, staffAuth: browser.at(acme.auth), subdomain: "acme", headers: browser.headers() }, { email, password });
const asCustomer = (browser: TestBrowser, password = customerPassword) => signIn({ auth: browser.at(customers), headers: browser.headers() }, { email, password });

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
  acme = await verifiedOwner({ ...dbs, mailer: { send: async () => ({ id: "sent" }) } }, { email, password: staffPassword, workspaceAddress: "acme" });
  by = testSender(acme.db);
  customers = createCustomerAuth(acme.db, { nextjs: false });
});

describe("one email with a staff login and a customer login", () => {
  it("has a password for each, and each sign-in refuses the other's", async () => {
    await makeCustomerLogin(testBrowser());
    const browser = testBrowser();
    expect(await asCustomer(browser, staffPassword)).toEqual({ ok: false });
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
