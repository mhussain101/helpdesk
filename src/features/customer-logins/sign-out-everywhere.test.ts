// "Sign out everywhere" on a customer's page (#512), through the module's interface. Real Postgres (PGlite, in memory) and captured emails.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { customer } from "@/db/workspace-schema";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { testBrowser } from "@/test/browser";
import { testCustomerLogins } from "@/test/customer-logins";
import { loginSince } from "./customer-logins";
import { endLogin } from "./end-login";
import { signOutEverywhere } from "./sign-out-everywhere";

const tom = "tom@example.com";
const ann = "ann@example.com";
const owner = { role: "owner" };

let logins: ReturnType<typeof testCustomerLogins>;

cleanAcmeEachTest({ staff: [] });
beforeEach(() => {
  logins = testCustomerLogins(acme);
});

const idOf = async (email: string) => (await acme.select({ id: customer.id }).from(customer).where(eq(customer.email, email)))[0].id;

it("signs the customer out of every browser, and they sign in again with the same password", async () => {
  await logins.withLogin(tom);
  const [laptop, phone] = [await logins.signedIn(tom), await logins.signedIn(tom)];

  expect(await signOutEverywhere(acme, owner, await idOf(tom))).toEqual({ ok: true, hadLogin: true });

  for (const browser of [laptop, phone]) expect(await logins.whoIsIn(browser)).toBeNull();
  expect(await logins.signIn(laptop, tom)).toEqual({ ok: true });
  expect(await logins.whoIsIn(laptop)).toMatchObject({ email: tom });
});

it("leaves the login, since when they have it and its reset link, and emails nobody", async () => {
  await logins.withLogin(tom);
  await logins.signedIn(tom);
  const resetLink = await logins.resetLink(tom);
  const id = await idOf(tom);
  const [since, sent] = [await loginSince(acme, id), logins.mails.length];

  await signOutEverywhere(acme, owner, id);

  expect(since).not.toBeNull();
  expect(await loginSince(acme, id)).toEqual(since);
  expect(logins.mails).toHaveLength(sent);
  expect(await logins.resetLinkWorks(resetLink)).toBe(true);
  expect(await logins.reset(resetLink)).toEqual({ ok: true });
});

it("leaves every other customer signed in", async () => {
  await logins.withLogin(tom);
  await logins.withLogin(ann);
  const anns = await logins.signedIn(ann);
  await signOutEverywhere(acme, owner, await idOf(tom));
  expect(await logins.whoIsIn(anns)).toMatchObject({ email: ann });
});

it("works for a suspended customer, whose login stays too", async () => {
  await logins.withLogin(tom);
  const browser = await logins.signedIn(tom);
  await acme.update(customer).set({ suspendedAt: new Date() });
  expect(await signOutEverywhere(acme, owner, await idOf(tom))).toEqual({ ok: true, hadLogin: true });
  expect(await logins.whoIsIn(browser)).toBeNull();
});

it("changes nothing for a customer who isn't signed in anywhere, or whose login has just gone", async () => {
  await logins.withLogin(tom);
  const id = await idOf(tom);
  expect(await signOutEverywhere(acme, owner, id)).toEqual({ ok: true, hadLogin: true });
  expect(await logins.signIn(testBrowser(), tom)).toEqual({ ok: true });

  await endLogin(acme, id);
  const before = await acme.select().from(customer);
  expect(await signOutEverywhere(acme, owner, id)).toEqual({ ok: true, hadLogin: false });
  expect(await loginSince(acme, id)).toBeNull();
  expect(await acme.select().from(customer)).toEqual(before);
});

it("refuses a staff member who may not suspend customers, and a customer who isn't in this workspace", async () => {
  await logins.withLogin(tom);
  const browser = await logins.signedIn(tom);
  expect(await signOutEverywhere(acme, { role: "agent" }, await idOf(tom))).toEqual({ ok: false, status: 403 });
  expect(await signOutEverywhere(acme, owner, randomUUID())).toEqual({ ok: false, status: 404 });
  expect(await signOutEverywhere(acme, owner, "not-an-id")).toEqual({ ok: false, status: 404 });
  expect(await logins.whoIsIn(browser)).toMatchObject({ email: tom });
});
