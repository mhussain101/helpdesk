// Customers (#82, baseline §1d, §1j) against real Postgres: PGlite in memory for the main database and for each
// workspace's own database, as the app makes them (ADR-0002). No mocks.
import { sql } from "drizzle-orm";
import { describe, expect, it, onTestFinished } from "vitest";
import { customer, ticket, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { acme, bolt, cleanAcmeEachTest, PRIYA } from "@/test/acme";
import { testBrowser } from "@/test/browser";
import { testCustomerLogins } from "@/test/customer-logins";
import { testFiles } from "@/test/files";
import { loginSince } from "@/features/customer-logins/customer-logins";
import { createTicket } from "@/features/tickets/new-ticket";
import { addCustomer, customerList, customerName, customerSince, customersHref, getCustomer, customerForm, customerTime, PAGE_SIZE, saveCustomer, suspendCustomer } from "./customers";
import { liftSuspension } from "@/features/held-messages/held-messages";
import { suspensionLifted } from "./suspension-lifted";

const files = testFiles("w-acme");

cleanAcmeEachTest({ staff: [], bolt: {} });

const blank = { email: "", name: "Priya Shah", country: "GB", number: "" };

/** Adds a customer that must be accepted, and returns its id. */
async function add(db: WorkspaceDb, values: Partial<typeof blank>) {
  const result = await addCustomer(db, { ...blank, ...values });
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.fieldErrors)}`);
  return result.id;
}

/** A customer from before names were required (#82), when one could be saved with only an email. */
async function addNameless(db: WorkspaceDb, email: string) {
  const [added] = await db.insert(customer).values({ email }).returning({ id: customer.id });
  return added.id;
}

const count = async (db: WorkspaceDb) => (await db.select().from(customer)).length;

describe("adding a customer", () => {
  it("saves the trimmed email in lower case, the trimmed name and the phone in international form", async () => {
    const id = await add(acme, { email: "  Priya@Example.com ", name: "  Priya Shah ", number: "020 7946 0000" });
    expect(await getCustomer(acme, id)).toMatchObject({
      id,
      email: "priya@example.com",
      name: "Priya Shah",
      phone: "+442079460000",
    });
  });

  it("needs an email and a name: an empty number is saved as none, an empty name is refused", async () => {
    const id = await add(acme, { email: "sam@example.com", name: "Sam Lee" });
    expect(await getCustomer(acme, id)).toMatchObject({ email: "sam@example.com", name: "Sam Lee", phone: null });
    expect(await addCustomer(acme, { ...blank, email: "priya@example.com", name: "   " })).toEqual({
      ok: false,
      fieldErrors: { name: "Enter a name" },
    });
    expect(await count(acme)).toBe(1);
  });

  it("refuses an email another customer has, ignoring case, and says which customer has it", async () => {
    const priya = await add(acme, { email: "priya@example.com" });
    expect(await addCustomer(acme, { ...blank, email: "Priya@example.com", name: "Someone else" })).toEqual({
      ok: false,
      fieldErrors: { email: "Another customer has that email." },
      sameEmail: priya,
    });
    expect(await count(acme)).toBe(1);
  });

  it("lets only one of two requests racing with the same email add it, and the database refuses it too", async () => {
    const results = await Promise.all([
      addCustomer(acme, { ...blank, email: "priya@example.com" }),
      addCustomer(acme, { ...blank, email: "PRIYA@example.com" }),
    ]);
    const added = results.filter((r) => r.ok);
    expect(added).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ sameEmail: added[0].ok && added[0].id });
    // Even written past the feature's own check, a second email differing only in case is refused.
    await expect(acme.insert(customer).values({ email: "Priya@Example.com" })).rejects.toThrow();
    expect(await count(acme)).toBe(1);
  });

  it("keeps the same email in two workspaces as two separate customers", async () => {
    const inAcme = await add(acme, { email: "priya@example.com", name: "Priya at Acme" });
    const inBolt = await add(bolt, { email: "priya@example.com", name: "Priya at Bolt" });
    expect(inAcme).not.toBe(inBolt);
    expect(await getCustomer(acme, inAcme)).toMatchObject({ name: "Priya at Acme" });
    expect(await getCustomer(bolt, inBolt)).toMatchObject({ name: "Priya at Bolt" });
  });

  it("refuses an empty or badly formed email, a name over 101 characters and a bad phone, each under its field", async () => {
    expect(await addCustomer(acme, { email: "  ", name: "a".repeat(102), country: "GB", number: "030 1234567" })).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address",
        name: "Use 100 characters or fewer",
        number: "Enter a valid phone number",
      },
    });
    expect(await addCustomer(acme, { ...blank, email: "priya-at-example.com" })).toEqual({
      ok: false,
      fieldErrors: { email: "Enter a valid email address" },
    });
    expect(await count(acme)).toBe(0);
    // 101 characters is allowed, and a number is checked against the country chosen with it.
    await add(acme, { email: "priya@example.com", name: "a".repeat(101), country: "DE", number: "030 1234567" });
  });
});

describe("the customers list", () => {
  it("is sorted by name, ignoring case, with the email standing in when there's no name", async () => {
    await add(acme, { email: "zoe@example.com", name: "zoe Adams" });
    await addNameless(acme, "bob@example.com");
    await add(acme, { email: "amir@example.com", name: "Amir Khan" });
    await add(acme, { email: "carla@example.com", name: "Carla Diaz" });
    const list = await customerList(acme, {});
    expect(list.rows.map((row) => [customerName(row), row.email])).toEqual([
      ["Amir Khan", "amir@example.com"],
      ["bob@example.com", "bob@example.com"],
      ["Carla Diaz", "carla@example.com"],
      ["zoe Adams", "zoe@example.com"],
    ]);
    expect(list).toMatchObject({ page: 1, from: 1, to: 4, total: 4, previous: null, next: null });
  });

  it("has 50 a page: page 2 of 51 customers shows one row, Previous and no Next", async () => {
    for (let i = 1; i <= 51; i++) await add(acme, { email: `c${String(i).padStart(2, "0")}@example.com` });
    const first = await customerList(acme, { page: "1" });
    expect(PAGE_SIZE).toBe(50);
    expect(first).toMatchObject({ page: 1, from: 1, to: 50, total: 51, previous: null, next: 2 });
    expect(first.rows).toHaveLength(50);
    const second = await customerList(acme, { page: "2" });
    expect(second).toMatchObject({ page: 2, from: 51, to: 51, total: 51, previous: 1, next: null });
    expect(second.rows.map((row) => row.email)).toEqual(["c51@example.com"]);
    // A page past the end shows the last one; nonsense shows the first.
    expect(await customerList(acme, { page: "9" })).toMatchObject({ page: 2 });
    expect(await customerList(acme, { page: "x" })).toMatchObject({ page: 1 });
  });

  it("opens on the page of the selected customer when no page is asked for", async () => {
    for (let i = 1; i <= 51; i++) await add(acme, { email: `c${String(i).padStart(2, "0")}@example.com` });
    const last = await add(acme, { email: "zz@example.com" });
    expect(await customerList(acme, { selected: last })).toMatchObject({ page: 2, from: 51, to: 52 });
    expect(await customerList(acme, { selected: last, page: "1" })).toMatchObject({ page: 1 });
  });

  it("is empty for a workspace with no customers", async () => {
    await add(bolt, { email: "priya@example.com" });
    expect(await customerList(acme, {})).toEqual({ rows: [], page: 1, from: 0, to: 0, total: 0, previous: null, next: null });
  });
});

describe("a customer's page", () => {
  it("is found only in the customer's own workspace", async () => {
    const priya = await add(acme, { email: "priya@example.com" });
    expect(await getCustomer(acme, priya)).not.toBeNull();
    expect(await getCustomer(bolt, priya)).toBeNull();
    expect(await getCustomer(acme, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await getCustomer(acme, "not-an-id")).toBeNull();
  });

  it("says since when, in the workspace's time zone, with the year only when it isn't this year", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    expect(customerSince(new Date("2026-12-21T10:00:00Z"), "Europe/London", now)).toBe("Customer since 21 Dec");
    // 23:30 in London is already the next day in Tokyo.
    expect(customerSince(new Date("2026-10-02T23:30:00Z"), "Asia/Tokyo", now)).toBe("Customer since 3 Oct");
    expect(customerSince(new Date("2025-10-03T10:00:00Z"), "Europe/London", now)).toBe("Customer since 3 Oct 2025");
  });
});

describe("editing a customer", () => {
  it("saves a new name, email and phone with New customer's rules, and moves Updated", async () => {
    const id = await add(acme, { email: "priya@example.com", name: "Priya" });
    const before = (await getCustomer(acme, id))!;
    expect(await saveCustomer(acme, id, { email: " Priya.Shah@Example.com ", name: " Priya Shah ", country: "GB", number: "020 7946 0000" })).toEqual({ ok: true });
    const after = (await getCustomer(acme, id))!;
    expect(after).toMatchObject({ email: "priya.shah@example.com", name: "Priya Shah", phone: "+442079460000", createdAt: before.createdAt });
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect((await customerList(acme, {})).rows).toEqual([{ id, name: "Priya Shah", email: "priya.shah@example.com", suspendedAt: null }]);
  });

  it("refuses another customer's email, ignoring case, and accepts the customer's own in another case", async () => {
    const priya = await add(acme, { email: "priya@example.com", name: "Priya Shah" });
    const sam = await add(acme, { email: "sam@example.com" });
    expect(await saveCustomer(acme, sam, { ...blank, email: "PRIYA@example.com" })).toEqual({
      ok: false,
      fieldErrors: { email: "Another customer has that email." },
      sameEmail: priya,
    });
    expect(await getCustomer(acme, sam)).toMatchObject({ email: "sam@example.com" });
    expect(await saveCustomer(acme, priya, { ...blank, email: "Priya@EXAMPLE.com", name: "Priya Shah" })).toEqual({ ok: true });
    expect(await getCustomer(acme, priya)).toMatchObject({ email: "priya@example.com" });
  });

  it("removes a cleared phone, but refuses a cleared name and saves nothing", async () => {
    const id = await add(acme, { email: "priya@example.com", name: "Priya Shah", number: "020 7946 0000" });
    expect(await saveCustomer(acme, id, { ...blank, email: "priya@example.com", name: "  " })).toEqual({
      ok: false,
      fieldErrors: { name: "Enter a name" },
    });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "Priya Shah", phone: "+442079460000" });
    expect(await saveCustomer(acme, id, { ...blank, email: "priya@example.com" })).toEqual({ ok: true });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "Priya Shah", phone: null });
  });

  it("asks for the name of a customer saved before names were required, who shows by email until then", async () => {
    const id = await addNameless(acme, "ana@example.com");
    expect(customerName((await getCustomer(acme, id))!)).toBe("ana@example.com");
    const phone = { ...blank, email: "ana@example.com", number: "020 7946 0000" };
    expect(await saveCustomer(acme, id, { ...phone, name: "" })).toEqual({ ok: false, fieldErrors: { name: "Enter a name" } });
    expect(await saveCustomer(acme, id, { ...phone, name: "Ana Diaz" })).toEqual({ ok: true });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "Ana Diaz", phone: "+442079460000" });
  });

  it("refuses bad fields under each one and saves nothing", async () => {
    const id = await add(acme, { email: "priya@example.com", name: "Priya Shah" });
    expect(await saveCustomer(acme, id, { email: "priya-at-example.com", name: "a".repeat(102), country: "GB", number: "030 1234567" })).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address",
        name: "Use 100 characters or fewer",
        number: "Enter a valid phone number",
      },
    });
    expect(await getCustomer(acme, id)).toMatchObject({ email: "priya@example.com", name: "Priya Shah" });
    expect(await saveCustomer(acme, id, { email: "priya@example.com", name: "a".repeat(101), country: "GB", number: "" })).toEqual({ ok: true });
  });

  it("refuses another workspace's customer, or anything that isn't an ID, as a bad request (400)", async () => {
    const inBolt = await add(bolt, { email: "priya@example.com", name: "Priya at Bolt" });
    const values = { ...blank, email: "taken@example.com", name: "Taken" };
    expect(await saveCustomer(acme, inBolt, values)).toEqual({ ok: false, status: 400 });
    expect(await saveCustomer(acme, "not-an-id", values)).toEqual({ ok: false, status: 400 });
    expect(await getCustomer(bolt, inBolt)).toMatchObject({ email: "priya@example.com", name: "Priya at Bolt" });
    expect(await count(acme)).toBe(0);
  });

  it("opens the form with the saved values, a saved phone with its own country", async () => {
    const id = await add(acme, { email: "anna@example.com", name: "Anna", country: "DE", number: "030 1234567" });
    expect(customerForm((await getCustomer(acme, id))!, "GB")).toEqual({
      email: "anna@example.com",
      name: "Anna",
      country: "DE",
      number: "030 1234567",
    });
    // With no phone, the visitor's country is chosen.
    const sam = await addNameless(acme, "sam@example.com");
    expect(customerForm((await getCustomer(acme, sam))!, "FR")).toEqual({ email: "sam@example.com", name: "", country: "FR", number: "" });
  });

  it("shows Created and Updated times in the workspace's time zone", () => {
    expect(customerTime(new Date("2026-12-22T09:05:00Z"), "Europe/London")).toBe("22 Dec 2026, 09:05");
    expect(customerTime(new Date("2026-12-22T23:30:00Z"), "Asia/Tokyo")).toBe("23 Dec 2026, 08:30");
  });
});

describe("changing the email address of a customer who has a login (#487)", () => {
  const [old, changed] = ["tom@example.com", "tom@new.example"];
  const details = { email: old, name: "Tom Baker", country: "GB", number: "020 7946 0000" };
  const told = { toldLoginEnds: true };

  /** Tom, with a phone number, a login, and a browser signed in to it. */
  async function tomWithLogin() {
    const id = await add(acme, details);
    const logins = testCustomerLogins(acme);
    await logins.withLogin(old);
    return { id, logins, browser: await logins.signedIn(old) };
  }

  it("ends the login, and keeps the customer and their tickets, with nobody emailed", async () => {
    const { id, logins, browser } = await tomWithLogin();
    await acme.insert(user).values({ ...PRIYA, role: "owner", emailVerified: true });
    const by = { staffId: PRIYA.id, staff: [{ id: PRIYA.id, name: PRIYA.name }] };
    expect(await createTicket(acme, by, { email: old, name: "", subject: "Where is my parcel?", message: "Please help.", priority: "normal", assignee: "" })).toMatchObject({ ok: true });
    const tickets = await acme.select().from(ticket);
    const resetLink = await logins.resetLink(old);
    const sent = logins.mails.length;

    expect(await saveCustomer(acme, id, { ...details, email: changed }, told)).toEqual({ ok: true });

    expect(await loginSince(acme, id)).toBeNull();
    for (const email of [old, changed]) expect(await logins.signIn(testBrowser(), email)).toEqual({ ok: false, error: "wrong" });
    expect(await logins.whoIsIn(browser)).toBeNull();
    expect(await logins.resetLinkWorks(resetLink)).toBe(false);
    expect(await getCustomer(acme, id)).toMatchObject({ email: changed, name: "Tom Baker", phone: "+442079460000" });
    expect(await acme.select().from(ticket)).toEqual(tickets);
    expect(logins.mails).toHaveLength(sent);
  });

  it("ties a new login, by a sign-up with the new address, to the same customer", async () => {
    const { id, logins } = await tomWithLogin();
    await saveCustomer(acme, id, { ...details, email: changed }, told);
    await logins.withLogin(changed);
    expect(await logins.whoIsIn(await logins.signedIn(changed))).toMatchObject({ id, email: changed });
    expect(await count(acme)).toBe(1);
  });

  it("leaves the login alone when only the name, the phone or the address's case is different", async () => {
    const { id, logins, browser } = await tomWithLogin();
    expect(await saveCustomer(acme, id, { email: " Tom@Example.com ", name: "Thomas Baker", country: "GB", number: "" })).toEqual({ ok: true });
    expect(await logins.whoIsIn(browser)).toMatchObject({ id, name: "Thomas Baker" });
  });

  it("saves nothing until staff have been told, as when the login was made after they opened the page", async () => {
    const { id, logins, browser } = await tomWithLogin();
    const before = await getCustomer(acme, id);
    expect(await saveCustomer(acme, id, { ...details, name: "Thomas Baker", email: changed })).toEqual({ ok: false, fieldErrors: {}, endsLogin: true });
    expect(await getCustomer(acme, id)).toEqual(before);
    expect(await logins.whoIsIn(browser)).toMatchObject({ id, email: old });
    // Another customer's address is refused as that, whether or not they were told.
    await add(acme, { email: "sam@example.com" });
    expect(await saveCustomer(acme, id, { ...details, email: "sam@example.com" })).toMatchObject({ fieldErrors: { email: "Another customer has that email." } });
  });

  it("leaves the login alone when the change is refused", async () => {
    const { id, logins, browser } = await tomWithLogin();
    await add(acme, { email: "sam@example.com" });
    for (const email of ["sam@example.com", "tom@", ""]) expect(await saveCustomer(acme, id, { ...details, email }, told), email).toMatchObject({ ok: false });
    expect(await saveCustomer(acme, id, { ...details, email: changed, name: "" })).toMatchObject({ ok: false });
    expect(await logins.whoIsIn(browser)).toMatchObject({ id, email: old });
    expect(await logins.signIn(testBrowser(), old)).toEqual({ ok: true });
  });

  it.each([
    ["the address", "before update on customer"],
    ["the end of the login", "before delete on customer_login"],
  ])("changes nothing when saving %s fails", async (_, when) => {
    const { id, logins, browser } = await tomWithLogin();
    await acme.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
    onTestFinished(async () => void (await acme.execute(sql`drop function refuse cascade`)));
    await acme.execute(sql.raw(`create trigger refuse ${when} for each row execute function refuse()`));

    await expect(saveCustomer(acme, id, { ...details, email: changed }, told)).rejects.toThrow();

    expect(await getCustomer(acme, id)).toMatchObject({ email: old });
    expect(await logins.whoIsIn(browser)).toMatchObject({ id, email: old });
  });
});

describe("a Customers link", () => {
  it("carries the open customer, and a search beside the page it goes back to (#91)", () => {
    expect(customersHref({})).toBe("/customers");
    expect(customersHref({ page: "2", q: "a&b" }, "c-1")).toBe("/customers/c-1?page=2&q=a%26b");
    expect(customersHref({ q: "" }, "c-1")).toBe("/customers/c-1");
  });
});

describe("suspending a customer (#185)", () => {
  const owner = { staffId: "u-priya", role: "owner" };
  const nothingHeld = { ok: true, placed: [] };
  const suspended = async (id: string) => (await getCustomer(acme, id))!.suspendedAt !== null;

  it("marks them suspended, on their page and in the list, until it is lifted, and leaves their details alone", async () => {
    const id = await add(acme, { email: "tom@example.com", name: "Tom Baker" });
    const other = await add(acme, { email: "zoe@example.com", name: "Zoe Hall" });
    const before = (await getCustomer(acme, id))!;

    expect(await suspendCustomer(acme, owner, id)).toEqual({ ok: true });
    const after = (await getCustomer(acme, id))!;
    expect(after.suspendedAt).toBeInstanceOf(Date);
    expect(after).toEqual({ ...before, suspendedAt: after.suspendedAt });
    const inList = (await customerList(acme, {})).rows.map((row) => [row.name, row.suspendedAt !== null]);
    expect(inList).toEqual([["Tom Baker", true], ["Zoe Hall", false]]);
    expect(await suspended(other)).toBe(false);

    expect(await liftSuspension(acme, files, owner, id)).toEqual(nothingHeld);
    expect(await getCustomer(acme, id)).toEqual(before);
  });

  it("stays as it is when pressed twice, such as from another tab", async () => {
    const id = await add(acme, { email: "tom@example.com" });
    await suspendCustomer(acme, owner, id);
    const since = (await getCustomer(acme, id))!.suspendedAt;
    expect(await suspendCustomer(acme, owner, id)).toEqual({ ok: true });
    expect((await getCustomer(acme, id))!.suspendedAt).toEqual(since);
    await liftSuspension(acme, files, owner, id);
    expect(await liftSuspension(acme, files, owner, id)).toEqual(nothingHeld);
    expect(await suspended(id)).toBe(false);
  });

  it("is refused for anyone who may not delete tickets, both ways", async () => {
    const id = await add(acme, { email: "tom@example.com" });
    for (const role of ["admin", "member"]) expect(await suspendCustomer(acme, { role }, id)).toEqual({ ok: false, status: 403 });
    expect(await suspended(id)).toBe(false);
    await suspendCustomer(acme, owner, id);
    for (const role of ["admin", "member"]) expect(await liftSuspension(acme, files, { staffId: "u-sam", role }, id)).toEqual({ ok: false, status: 403 });
    expect(await suspended(id)).toBe(true);
  });

  it("says on lifting how many held messages became tickets (#186)", () => {
    expect([0, 1, 2].map((tickets) => suspensionLifted("Tom Baker", tickets))).toEqual([
      "Suspension lifted.",
      "Suspension lifted. 1 held message from Tom Baker is now a ticket.",
      "Suspension lifted. 2 held messages from Tom Baker are now tickets.",
    ]);
  });

  it("is refused for the sample customer", async () => {
    const id = await add(acme, { email: "Sample.Customer@example.com", name: "Sample customer" });
    expect(await suspendCustomer(acme, owner, id)).toEqual({ ok: false, status: 400 });
    expect(await suspended(id)).toBe(false);
  });

  it("is refused for an unknown customer, one of another workspace, and something that isn't an ID", async () => {
    const inBolt = await add(bolt, { email: "tom@example.com" });
    for (const id of [inBolt, "00000000-0000-4000-8000-000000000000", "not-an-id"]) {
      expect(await suspendCustomer(acme, owner, id)).toEqual({ ok: false, status: 404 });
      expect(await liftSuspension(acme, files, owner, id)).toEqual({ ok: false, status: 404 });
    }
    expect((await getCustomer(bolt, inBolt))!.suspendedAt).toBeNull();
  });
});
