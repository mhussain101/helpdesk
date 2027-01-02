// The limits per IP address on customers' logins, each at one workspace (docs/requirements/later/portal.md). Sign-in (#484, "Sign-in
// protection"): after 20 failed sign-ins in 15 minutes every customer sign-in there from that address is refused, even with the right password.
// Forgot password (#555, "Forgot password per IP address"): 5 presses an hour. Through the modules' interfaces, on real Postgres (PGlite, in
// memory), with a clock the test moves.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, customerResetPressByIp, customerSignInFailureByIp } from "@/db/workspace-schema";
import { requestPasswordReset as staffPasswordReset } from "@/features/auth/password-reset";
import { signIn as staffSignIn } from "@/features/auth/sign-in";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { createCustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signIn, signUp } from "./customer-logins";
import { requestPasswordReset } from "./password-reset";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

const HOME = "203.0.113.7";
const OTHER = "198.51.100.20";
const from = (ip: string) => new Headers({ "x-forwarded-for": ip });

// Tom is a customer of both businesses, and Priya owns both.
const tom = { email: "tom@example.com", password: "correct-horse-1" };
const priya = { email: "priya@example.com", password: "staff-password-1" };
const wrong = { ok: false, error: "wrong" };
const tooMany = { ok: false, error: "too-many" };

let dbs: TestDatabases;
let acme: VerifiedOwner;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  dbs = await testDatabases();
  acme = await helpdesk("acme");
});
afterEach(() => vi.useRealTimers());

/** A business with its owner, and Tom's login there. */
async function helpdesk(subdomain: string): Promise<VerifiedOwner> {
  const made = await verifiedOwner(dbs, { ...priya, workspaceAddress: subdomain });
  const by = testSender(made.db);
  const signedUp = await signUp(
    { db: made.db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Tom", surname: "Baker", ...tom, botCheck: STAND_IN_PASS },
  );
  if (!signedUp.ok) throw new Error("Refused");
  await emailSignUpLink(by, signedUp.signUpId);
  const token = new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  await openSignUpLink({ db: made.db, auth: createCustomerAuth(made.db, { nextjs: false }) }, { token });
  return made;
}

const attempt = (ip: string, input: Partial<typeof tom> = {}, { db } = acme) =>
  signIn({ db, auth: createCustomerAuth(db, { nextjs: false }), headers: from(ip) }, { ...tom, ...input });
const asStaff = (ip: string, input: Partial<typeof priya> = {}) =>
  staffSignIn({ ...dbs, staffAuth: acme.auth, subdomain: "acme", headers: from(ip) }, { ...priya, ...input });
async function failures(ip: string, n: number) {
  for (let i = 0; i < n; i++) expect(await attempt(ip, { email: `nobody-${i}@example.com` })).toEqual(wrong);
}
const counted = () => acme.db.select().from(customerSignInFailureByIp);

describe("an IP address", () => {
  it("is refused on its 21st sign-in after 20 failures, even with the right email and password, and another isn't", async () => {
    await failures(HOME, 19);
    expect(await attempt(HOME)).toEqual({ ok: true });
    await failures(HOME, 1);
    expect(await attempt(HOME)).toEqual(tooMany);
    expect(await attempt(HOME, { password: "wrong-horse-9" })).toEqual(tooMany);
    expect(await attempt(OTHER)).toEqual({ ok: true });
  });

  it("has a wrong password counted as a wrong email is, and a success neither counted nor clearing the count", async () => {
    await attempt(HOME, { password: "wrong-horse-9" });
    await attempt(HOME, { email: "nobody@example.com" });
    await attempt(HOME);
    expect(await counted()).toEqual([{ ip: HOME, failures: 2, windowStartedAt: start }]);
  });

  it("signs in again 15 minutes after its first failure, as a refused try counts nothing", async () => {
    await failures(HOME, 20);
    at(15 * MINUTE - 1);
    for (let i = 0; i < 3; i++) expect(await attempt(HOME)).toEqual(tooMany);
    expect(await counted()).toEqual([{ ip: HOME, failures: 20, windowStartedAt: start }]);
    at(15 * MINUTE);
    expect(await attempt(HOME)).toEqual({ ok: true });
  });

  it("is forgotten by the next failure once its 15 minutes have passed", async () => {
    await failures(HOME, 1);
    at(15 * MINUTE);
    await failures(OTHER, 1);
    expect((await counted()).map(({ ip }) => ip)).toEqual([OTHER]);
  });

  it("that isn't known is neither counted nor refused", async () => {
    const unknown = { db: acme.db, auth: createCustomerAuth(acme.db, { nextjs: false }) };
    for (let i = 0; i < 21; i++) await signIn(unknown, { ...tom, email: "nobody@example.com" });
    expect(await counted()).toEqual([]);
    expect(await signIn(unknown, tom)).toEqual({ ok: true });
  });
});

describe("the limit is this workspace's customer sign-in's alone", () => {
  it("so the address still signs in at another business, and as staff here", async () => {
    const beta = await helpdesk("beta");
    await failures(HOME, 20);
    expect(await attempt(HOME)).toEqual(tooMany);
    expect(await attempt(HOME, {}, beta)).toEqual({ ok: true });
    expect(await asStaff(HOME)).toEqual({ ok: true, verified: true });
  });

  it("so 20 failed agent sign-ins don't shut a customer out", async () => {
    for (let i = 0; i < 20; i++) await asStaff(HOME, { email: `nobody-${i}@example.com` });
    expect(await asStaff(HOME)).toEqual({ ok: false, error: "too-many" });
    expect(await attempt(HOME)).toEqual({ ok: true });
  });
});

describe("Forgot password (#555)", () => {
  const sent = { ok: true };
  const tooManyPresses = { ok: false, reason: "too-many" };

  /** Presses "Send link" on a business's customer pages. The answer, and whom it emailed. */
  async function press(ip: string | null, email = "nobody@example.com", { db } = acme) {
    const by = testSender(db);
    const answer = await requestPasswordReset({ by, auth: createCustomerAuth(db, { nextjs: false }), ip }, { email });
    return { answer, emailed: by.mails.map(({ to }) => to) };
  }
  async function presses(ip: string, n: number) {
    for (let i = 0; i < n; i++) expect((await press(ip, `nobody-${i}@example.com`)).answer).toEqual(sent);
  }
  const staffPress = (ip: string) => staffPasswordReset({ workspace: { auth: acme.auth, db: acme.db }, ip }, { email: "nobody@example.com" });

  it("is refused on an address's sixth press in an hour, and sends nothing, while another address still gets its email", async () => {
    await presses(HOME, 5);
    expect(await press(HOME, tom.email)).toEqual({ answer: tooManyPresses, emailed: [] });
    expect(await press(OTHER, tom.email)).toEqual({ answer: sent, emailed: [tom.email] });
  });

  it("works again an hour after the first press, however many were refused since", async () => {
    await presses(HOME, 1);
    at(30 * MINUTE);
    await presses(HOME, 4);
    at(HOUR - 1);
    for (let i = 0; i < 3; i++) expect((await press(HOME, tom.email)).answer).toEqual(tooManyPresses);
    at(HOUR);
    expect(await press(HOME, tom.email)).toEqual({ answer: sent, emailed: [tom.email] });
  });

  it("counts a press alike for a login, its next within the minute, a suspended customer's and nobody's", async () => {
    expect(await press(HOME, tom.email)).toEqual({ answer: sent, emailed: [tom.email] });
    expect(await press(HOME, tom.email)).toEqual({ answer: sent, emailed: [] });
    at(MINUTE);
    await acme.db.update(customer).set({ suspendedAt: start }).where(eq(customer.email, tom.email));
    for (const email of [tom.email, "nobody@example.com", "sample.customer@example.com"]) expect(await press(HOME, email), email).toEqual({ answer: sent, emailed: [] });
    for (const email of [tom.email, "nobody@example.com"]) expect((await press(HOME, email)).answer, email).toEqual(tooManyPresses);
  });

  it("counts nothing for an email that isn't valid, and still says so past the limit", async () => {
    const invalid = { ok: false, fieldErrors: { email: "Enter a valid email address" } };
    for (let i = 0; i < 6; i++) expect((await press(HOME, "tom@")).answer).toEqual(invalid);
    await presses(HOME, 5);
    expect((await press(HOME, "tom@")).answer).toEqual(invalid);
  });

  it("lets five of six presses at the same moment through", async () => {
    const answers = await Promise.all(Array.from({ length: 6 }, () => press(HOME)));
    expect(answers.filter(({ answer }) => answer.ok)).toHaveLength(5);
  });

  it("is counted for each business by itself, and apart from the staff page and from sign-in", async () => {
    const beta = await helpdesk("beta");
    await presses(HOME, 5);
    expect((await press(HOME)).answer).toEqual(tooManyPresses);
    expect(await press(HOME, tom.email, beta)).toEqual({ answer: sent, emailed: [tom.email] });
    expect(await staffPress(HOME)).toEqual(sent);
    expect(await attempt(HOME)).toEqual({ ok: true });
  });

  it("isn't shut by five presses on the staff page", async () => {
    for (let i = 0; i < 5; i++) expect(await staffPress(HOME)).toEqual(sent);
    expect(await staffPress(HOME)).toEqual(tooManyPresses);
    expect((await press(HOME)).answer).toEqual(sent);
  });

  it("forgets an address with the next press after its hour", async () => {
    await presses(HOME, 1);
    at(HOUR);
    await presses(OTHER, 1);
    expect(await acme.db.select().from(customerResetPressByIp)).toEqual([{ ip: OTHER, presses: 1, windowStartedAt: new Date(start.getTime() + HOUR) }]);
  });

  it("neither counts nor refuses a browser whose address isn't known", async () => {
    for (let i = 0; i < 6; i++) expect((await press(null)).answer).toEqual(sent);
    expect(await acme.db.select().from(customerResetPressByIp)).toEqual([]);
  });
});
