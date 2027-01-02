// The time zone of a customer's login (#528, decision 167), through the module's interface. Real Postgres (PGlite, in memory).
import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { customer } from "@/db/workspace-schema";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { testCustomerLogins } from "@/test/customer-logins";
import { chooseTimezone } from "./customer-logins";
import { endLogin } from "./end-login";

const tom = "tom@example.com";
const ann = "ann@example.com";

let logins: ReturnType<typeof testCustomerLogins>;

cleanAcmeEachTest({ staff: [] });
beforeEach(() => {
  logins = testCustomerLogins(acme);
});

const idOf = async (email: string) => (await acme.select({ id: customer.id }).from(customer).where(eq(customer.email, email)))[0].id;

it("is none until they choose one, and then the same in every browser they sign in from", async () => {
  await logins.withLogin(tom);
  const phone = await logins.signedIn(tom);
  expect(await logins.whoIsIn(phone)).toMatchObject({ timezone: null });

  await chooseTimezone(acme, await idOf(tom), "America/New_York");
  expect(await logins.whoIsIn(phone)).toMatchObject({ timezone: "America/New_York" });
  expect(await logins.whoIsIn(await logins.signedIn(tom))).toMatchObject({ timezone: "America/New_York" });

  await chooseTimezone(acme, await idOf(tom), "Asia/Tokyo");
  expect(await logins.whoIsIn(phone)).toMatchObject({ timezone: "Asia/Tokyo" });
});

it("is their own: another customer's stays as it was", async () => {
  await logins.withLogin(tom);
  await logins.withLogin(ann);
  await chooseTimezone(acme, await idOf(tom), "Asia/Tokyo");
  expect(await logins.whoIsIn(await logins.signedIn(ann))).toMatchObject({ timezone: null });
});

it("goes when the login ends, and a login made again has none", async () => {
  await logins.withLogin(tom);
  const id = await idOf(tom);
  await chooseTimezone(acme, id, "Asia/Tokyo");
  await endLogin(acme, id);
  await logins.withLogin(tom);
  expect(await logins.whoIsIn(await logins.signedIn(tom))).toMatchObject({ id, timezone: null });
});
