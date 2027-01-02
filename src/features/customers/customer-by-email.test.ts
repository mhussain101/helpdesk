// A customer by their email (#496, docs/requirements/customers.md "Customer records", §1d), against real Postgres. No mocks.
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { customer, customerLogin } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { acme, bolt, cleanAcmeEachTest } from "@/test/acme";
import { addNameless, AISHA_BEN_AND_BOLT, create } from "@/test/tickets";
import { customerFor, customerWithEmail, emailInput, emailOf, fillName, hasEmail, knownCustomer, missingName } from "./customers";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

const all = (db: WorkspaceDb) => db.select({ email: customer.email, name: customer.name }).from(customer);

describe("an address", () => {
  it("is tidied: trimmed, and in lower case", () => {
    expect(emailOf("  Priya@Example.com ")).toBe("priya@example.com");
  });

  it("has to be a valid one", () => {
    expect(emailInput.safeParse("priya@example.com").success).toBe(true);
    expect(emailInput.safeParse("priya").error?.issues[0].message).toBe("Enter a valid email address");
  });
});

describe("the customer with an address", () => {
  it("is found whatever the case of either", async () => {
    // Nothing saves capitals today, but the table takes them.
    await acme.insert(customer).values({ email: "Priya@Example.com", name: "Priya Shah" });
    for (const written of ["priya@example.com", "PRIYA@example.COM", "Priya@Example.com"]) {
      expect(await customerWithEmail(acme, written)).toMatchObject({ name: "Priya Shah", email: "Priya@Example.com", suspendedAt: null });
    }
  });

  it("isn't found for a new address, another workspace's customer, or something that isn't an address", async () => {
    await customerFor(acme, "priya@example.com", "Priya Shah");
    expect(await customerWithEmail(acme, "sam@example.com")).toBeNull();
    expect(await customerWithEmail(bolt, "priya@example.com")).toBeNull();
    expect(await customerWithEmail(acme, "priya")).toBeNull();
  });

  it("is found in a bigger query by another table's address", async () => {
    await acme.insert(customer).values([{ email: "Priya@Example.com", name: "Priya Shah" }, { email: "sam@example.com", name: "Sam Lee" }]);
    const { id } = (await customerWithEmail(acme, "sam@example.com"))!;
    // Sam's login still has the address that Priya has now.
    await acme.insert(customerLogin).values({ customerId: id, name: "Sam Lee", email: "priya@example.com", emailVerified: true });
    const found = await acme.select({ name: customer.name }).from(customerLogin).innerJoin(customer, hasEmail(customerLogin.email));
    expect(found).toEqual([{ name: "Priya Shah" }]);
  });

  it("is looked up with the table's unique index", async () => {
    const plan = await acme.transaction(async (tx) => {
      // With next to no rows, Postgres would read them all.
      await tx.execute(sql`set local enable_seqscan = off`);
      return tx.execute(sql`explain ${tx.select({ id: customer.id }).from(customer).where(hasEmail("priya@example.com")).getSQL()}`);
    });
    expect(JSON.stringify(plan)).toContain("customer_email_unique");
  });
});

// Moved from the tests of tickets, as they were.
describe("a known customer", () => {
  it("is found by email ignoring case, with their name", async () => {
    await create(acme, { name: "Priya Shah" });
    expect(await knownCustomer(acme, "  PRIYA@example.com ")).toMatchObject({ name: "Priya Shah" });
  });

  it("with no name shows their email", async () => {
    await addNameless(acme, "priya@example.com");
    await create(acme);
    expect(await knownCustomer(acme, "priya@example.com")).toMatchObject({ name: "priya@example.com" });
  });

  it("isn't found for a new email, another workspace's customer, or something that isn't an email", async () => {
    await create(acme);
    expect(await knownCustomer(acme, "sam@example.com")).toBeNull();
    expect(await knownCustomer(bolt, "priya@example.com")).toBeNull();
    expect(await knownCustomer(acme, "priya")).toBeNull();
  });
});

describe("a name", () => {
  it("is missing for a new customer without one, and never for a known one", async () => {
    await addNameless(acme, "priya@example.com");
    expect(await missingName(acme, "sam@example.com", "")).toBe(true);
    expect(await missingName(acme, "sam@example.com", "Sam Lee")).toBe(false);
    expect(await missingName(acme, "PRIYA@example.com", "")).toBe(false);
  });

  it("is filled in when the customer has none, whatever the case of the address, and moves Updated", async () => {
    await acme.insert(customer).values({ email: "priya@example.com", updatedAt: new Date(0) });
    await fillName(acme, "PRIYA@example.com", "Priya Shah");
    const [priya] = await acme.select().from(customer).where(eq(customer.email, "priya@example.com"));
    expect(priya.name).toBe("Priya Shah");
    expect(priya.updatedAt.getTime()).toBeGreaterThan(0);
  });

  it("is never replaced once saved, nor filled in for anyone else, nor with nothing", async () => {
    await customerFor(acme, "priya@example.com", "Priya Shah");
    await addNameless(acme, "sam@example.com");
    await fillName(acme, "priya@example.com", "Someone Else");
    await fillName(acme, "sam@example.com", null);
    await fillName(acme, "sam@example.com", "");
    expect(await all(acme)).toEqual([
      { email: "priya@example.com", name: "Priya Shah" },
      { email: "sam@example.com", name: null },
    ]);
  });
});

describe("the customer for an address", () => {
  it("is made when it is new, with their name, or with none", async () => {
    const id = await customerFor(acme, "priya@example.com", "Priya Shah");
    await customerFor(acme, "sam@example.com", "");
    expect(await customerWithEmail(acme, "priya@example.com")).toMatchObject({ id, name: "Priya Shah" });
    expect(await customerWithEmail(acme, "sam@example.com")).toMatchObject({ name: null });
  });

  it("is the one who has it, ignoring case, with their name left alone", async () => {
    const id = await customerFor(acme, "priya@example.com", "Priya Shah");
    expect(await customerFor(acme, "PRIYA@example.com", "Someone Else")).toBe(id);
    expect(await all(acme)).toEqual([{ email: "priya@example.com", name: "Priya Shah" }]);
  });

  it("is one customer when two requests add the same address at once", async () => {
    const ids = await Promise.all(["Priya Shah", "P Shah"].map((name) => acme.transaction((tx) => customerFor(tx, "priya@example.com", name))));
    expect(ids[0]).toBe(ids[1]);
    expect(await all(acme)).toHaveLength(1);
  });
});
