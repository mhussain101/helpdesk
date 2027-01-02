// A customer's own details in Profile (#528, docs/requirements/later/portal.md), through the portal's interface. Customers and logins are made
// through the modules that make them. Real Postgres (PGlite, in memory).
import { beforeEach, describe, expect, it } from "vitest";
import { settings } from "@/db/workspace-schema";
import { send } from "@/features/customer-email/customer-email";
import { getCustomer, saveCustomer, suspendCustomer } from "@/features/customers/customers";
import { addMessage } from "@/features/tickets/staff-changes";
import { acme, cleanAcmeEachTest, PRIYA } from "@/test/acme";
import { testSender } from "@/test/customer-emails";
import { testCustomerLogins } from "@/test/customer-logins";
import { tomsTicket } from "@/test/replied-ticket";
import { myDetails, saveMyDetails, type DetailsInput } from "./profile";
import type { PortalCustomer } from "./requests";

const EMAIL = "tom@example.com";

let logins: ReturnType<typeof testCustomerLogins>;
let tom: PortalCustomer;

cleanAcmeEachTest();
beforeEach(async () => {
  logins = testCustomerLogins(acme);
  tom = await signedInAs(EMAIL);
});

/** A customer called Tom Baker, signed in at Acme. */
async function signedInAs(email: string): Promise<PortalCustomer> {
  await logins.withLogin(email);
  return { db: acme, customer: (await logins.whoIsIn(await logins.signedIn(email)))! };
}

const details = (different: Partial<DetailsInput> = {}): DetailsInput => ({ name: "Tom Baker", country: "GB", number: "", timezone: null, ...different });
const save = (different: Partial<DetailsInput>, who = tom) => saveMyDetails(who, details(different));
/** What staff see on the customer's page. */
const toStaff = async (who = tom) => (await getCustomer(acme, who.customer.id))!;
/** As they are at their next page. */
const timezoneNow = async () => (await logins.whoIsIn(await logins.signedIn(EMAIL)))!.timezone;

describe("opening Profile", () => {
  it("has the name, the email and no phone number, with the visitor's country chosen", async () => {
    expect(await myDetails(tom, "DE")).toEqual({ name: "Tom Baker", email: EMAIL, country: "DE", number: "" });
  });

  it("has the phone number that staff saved, with its own country", async () => {
    await saveCustomer(acme, tom.customer.id, { email: EMAIL, name: "Thomas Baker", country: "GB", number: "02079460000" });
    expect(await myDetails(tom, "DE")).toEqual({ name: "Thomas Baker", email: EMAIL, country: "GB", number: "020 7946 0000" });
  });
});

describe("saving Your details", () => {
  it("puts the name and the phone number on the customer record, and moves Updated", async () => {
    const before = await toStaff();
    expect(await save({ name: "  Thomas Baker ", number: "020 7946 0000" })).toEqual({ ok: true });
    const after = await toStaff();
    expect(after).toEqual({ ...before, name: "Thomas Baker", phone: "+442079460000", updatedAt: expect.any(Date) });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("removes the phone number, also one that staff saved", async () => {
    await saveCustomer(acme, tom.customer.id, { email: EMAIL, name: "Tom Baker", country: "GB", number: "020 7946 0000" });
    expect(await save({ number: " " })).toEqual({ ok: true });
    expect((await toStaff()).phone).toBeNull();
  });

  it("keeps the login: they stay signed in, and sign in as before", async () => {
    const phone = await logins.signedIn(EMAIL);
    await save({ name: "Thomas Baker" });
    expect(await logins.whoIsIn(phone)).toMatchObject({ name: "Thomas Baker", initials: "TB", email: EMAIL });
  });

  it("refuses every wrong field at once, each with its own words, and saves nothing", async () => {
    const before = await toStaff();
    expect(await save({ name: " ", number: "12", timezone: "Mars/Olympus" })).toEqual({
      ok: false,
      fieldErrors: { name: "Enter your name", number: "Enter a valid phone number", timezone: "Choose a timezone from the list" },
    });
    expect(await save({ name: "a".repeat(102), timezone: "Asia/Tokyo" })).toEqual({ ok: false, fieldErrors: { name: "Use 100 characters or fewer" } });
    expect(await save({ name: "Thomas", timezone: "UTC" })).toEqual({ ok: false, fieldErrors: { timezone: "Choose a timezone from the list" } });
    expect(await toStaff()).toEqual(before);
    expect(await timezoneNow()).toBeNull();
  });

  it("is real for a suspended customer, who stays suspended", async () => {
    await suspendCustomer(acme, { role: "owner" }, tom.customer.id);
    expect(await save({ name: "Thomas Baker", number: "020 7946 0000", timezone: "Asia/Tokyo" })).toEqual({ ok: true });
    expect(await toStaff()).toMatchObject({ name: "Thomas Baker", phone: "+442079460000", suspendedAt: expect.any(Date) });
    expect(await timezoneNow()).toBe("Asia/Tokyo");
  });

  it("changes nobody else's details", async () => {
    const ann = await signedInAs("ann@example.com");
    const before = await toStaff(ann);
    await save({ name: "Thomas Baker", number: "020 7946 0000" });
    expect(await toStaff(ann)).toEqual(before);
  });
});

describe("the time zone in Your details", () => {
  it("is kept once it is chosen, as the list spells it", async () => {
    expect(await save({ timezone: "america/new_york" })).toEqual({ ok: true });
    expect(await timezoneNow()).toBe("America/New_York");
  });

  // Decision 528.1: the menu starts on the browser's, which correcting a name doesn't choose.
  it("stays as it was when none is chosen with the other fields", async () => {
    await save({ name: "Thomas Baker" });
    expect(await timezoneNow()).toBeNull();
    await save({ timezone: "Asia/Tokyo" });
    await save({ name: "Tom Baker" });
    expect(await timezoneNow()).toBe("Asia/Tokyo");
  });

  it("is not for emails, which keep the workspace's", async () => {
    await acme.update(settings).set({ timezone: "Europe/London" });
    await save({ timezone: "Pacific/Auckland" });
    const by = testSender(acme);
    // 18:00 in London, and the next day in Auckland. The link works for 4 days.
    const now = new Date("2026-12-31T18:00:00Z");
    const replied = await addMessage(acme, { staffId: PRIYA.id }, await tomsTicket(acme), { kind: "reply", body: "Send us a video.", status: "pending", withUploadLink: true }, { now });
    if (!replied.ok) throw new Error(`Refused: ${JSON.stringify(replied)}`);
    await send(by, replied.email!, { now });
    expect(by.mails[0].text).toContain("until 4 Jan 2027, or");
  });
});
