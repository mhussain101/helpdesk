// The limit per IP address on customers' sign-in (#484, docs/requirements/later/portal.md "Sign-in protection"): after 20 failed sign-ins
// in 15 minutes at one workspace, every customer sign-in there from that address is refused, even with the right password. Through the
// module's interface, on real Postgres (PGlite, in memory), with a clock the test moves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customerSignInFailureByIp } from "@/db/workspace-schema";
import { signIn as staffSignIn } from "@/features/auth/sign-in";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { createCustomerAuth } from "./auth";
import { emailSignUpLink, openSignUpLink, signIn, signUp } from "./customer-logins";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60 * 1000;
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
  const made = await verifiedOwner({ ...dbs, mailer: { send: async () => ({ id: "sent" }) } }, { ...priya, workspaceAddress: subdomain });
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
