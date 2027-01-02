// "End this customer's login" (#487), through the module's interface. Real Postgres (PGlite, in memory) and captured emails.
import { eq, sql } from "drizzle-orm";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { customer, customerAccount, customerLogin, customerSession, customerVerification } from "@/db/workspace-schema";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { testBrowser } from "@/test/browser";
import { testCustomerLogins } from "@/test/customer-logins";
import { loginSince } from "./customer-logins";
import { endLogin } from "./end-login";

const tom = "tom@example.com";
const ann = "ann@example.com";

let logins: ReturnType<typeof testCustomerLogins>;

cleanAcmeEachTest({ staff: [] });
beforeEach(() => {
  logins = testCustomerLogins(acme);
});

const idOf = async (email: string) => (await acme.select({ id: customer.id }).from(customer).where(eq(customer.email, email)))[0].id;
const loginRows = () => Promise.all([customerLogin, customerAccount, customerSession, customerVerification].map((table) => acme.$count(table)));

it("ends the password, every session and every link, leaves the customer, and emails nobody", async () => {
  const signUpLink = await logins.withLogin(tom);
  const [laptop, phone] = [await logins.signedIn(tom), await logins.signedIn(tom)];
  const resetLink = await logins.resetLink(tom);
  const [before, sent] = [await acme.select().from(customer), logins.mails.length];

  await endLogin(acme, await idOf(tom));

  expect(await logins.signIn(testBrowser(), tom)).toEqual({ ok: false, error: "wrong" });
  for (const browser of [laptop, phone]) expect(await logins.whoIsIn(browser)).toBeNull();
  expect(await logins.resetLinkWorks(resetLink)).toBe(false);
  expect(await logins.reset(resetLink)).toEqual({ ok: false, reason: "invalid-link" });
  expect(await logins.openLink(signUpLink)).toEqual({ outcome: "gone" });
  expect(await loginSince(acme, await idOf(tom))).toBeNull();
  expect(await loginRows()).toEqual([0, 0, 0, 0]);
  expect(await acme.select().from(customer)).toEqual(before);
  expect(logins.mails).toHaveLength(sent);
});

it("leaves every other customer's login as it was, and does nothing for a customer without one", async () => {
  await logins.withLogin(tom);
  await logins.withLogin(ann);
  const anns = await logins.signedIn(ann);
  const resetLink = await logins.resetLink(ann);

  await endLogin(acme, await idOf(tom));
  await endLogin(acme, await idOf(tom));

  expect(await logins.whoIsIn(anns)).toMatchObject({ email: ann });
  expect(await logins.resetLinkWorks(resetLink)).toBe(true);
  expect(await logins.signIn(testBrowser(), ann)).toEqual({ ok: true });
});

it("leaves the customer free to sign up again, as the same customer", async () => {
  await logins.withLogin(tom);
  const id = await idOf(tom);
  await endLogin(acme, id);
  await logins.withLogin(tom);
  expect(await logins.whoIsIn(await logins.signedIn(tom))).toMatchObject({ id, email: tom });
});

// The link is kept a moment after the login was found, so an end in between can't delete it.
it("leaves no working link behind when a reset was asked for at that moment", async () => {
  await logins.withLogin(tom);
  const { internalAdapter } = await logins.auth.$context;
  const keepLink = internalAdapter.createVerificationValue;
  vi.spyOn(internalAdapter, "createVerificationValue").mockImplementationOnce(async (link) => {
    await endLogin(acme, await idOf(tom));
    return keepLink(link);
  });
  const resetLink = await logins.resetLink(tom);
  expect(await logins.resetLinkWorks(resetLink)).toBe(false);
  expect(await logins.reset(resetLink)).toEqual({ ok: false, reason: "invalid-link" });
});

// The trigger changes the address between the moment the link finds its customer and the moment it makes the login.
it("makes no login for a customer whose address staff change as the sign-up's link is opened", async () => {
  await acme.insert(customer).values({ email: tom });
  await acme.execute(sql`create function change_address() returns trigger language plpgsql as $$ begin new.email := 'tom@new.example'; return new; end $$`);
  onTestFinished(async () => void (await acme.execute(sql`drop function change_address cascade`)));
  await acme.execute(sql`create trigger change_address before update on customer for each row execute function change_address()`);
  await expect(logins.withLogin(tom)).rejects.toThrow("gone");
  expect(await loginRows()).toEqual([0, 0, 0, 0]);
});
