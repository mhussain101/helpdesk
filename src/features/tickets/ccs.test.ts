// The CCs of a ticket (#192, TKT-05, baseline §1k, §1l) against real Postgres: PGlite in memory.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { suspendCustomer } from "@/features/customers/customers";
import { makeWorkspace } from "@/test/workspaces";
import { addCc, removeCc } from "./ccs";
import { changeCustomer, createTicket, customerTickets, deleteTicket, getTicket, makeSampleTicket, otherTickets } from "./tickets";

const priya = { staffId: "u-priya", role: "owner", staff: [{ id: "u-priya", name: "Priya Shah" }] };

let main: MainDb;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_message`);
  }
});

/** A ticket Priya made for this customer. */
async function newTicket(email = "tom@example.com", name = "Tom Baker", db = acme): Promise<string> {
  const made = await createTicket(db, priya, { email, name, subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "" });
  if (!made.ok) throw new Error("refused");
  return made.id;
}

const add = (id: string, email: string, db = acme) => addCc({ main, db, workspace: { slug: "acme", region: "eu" } }, priya, id, email);
const refused = (error: string) => ({ ok: false, error });
const open = async (id: string) => (await getTicket(acme, id))!;
const ccs = async (id: string) => (await open(id)).ccs.map(({ name, email }) => name ?? email);
const idOf = async (email: string) => (await acme.select().from(customer).where(eq(customer.email, email)))[0].id;
/** The history lines about CCs, oldest first. */
const history = async (id: string) =>
  (await open(id)).thread.flatMap((entry) => (entry.kind === "cc_added" || entry.kind === "cc_removed" ? [`${entry.actorId} ${entry.kind} ${entry.cc}`] : []));

describe("adding a CC", () => {
  it("adds a known customer, found whatever the capitals, with a history line at the ticket's new updated time", async () => {
    await newTicket("sam@example.com", "Sam Lee");
    const id = await newTicket();
    const before = await open(id);
    expect(before.ccs).toEqual([]);

    expect(await add(id, " Sam@Example.com ")).toEqual({ ok: true });

    const after = await open(id);
    expect(after.ccs).toEqual([{ id: await idOf("sam@example.com"), name: "Sam Lee", email: "sam@example.com", suspended: false }]);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(after.thread.at(-1)).toEqual({ kind: "cc_added", id: expect.any(String), actorId: "u-priya", cc: "Sam Lee", at: after.updatedAt });
    expect(after.status).toBe("new");
  });

  it("makes a new address a customer with no name, shown by its address", async () => {
    const id = await newTicket();
    expect(await add(id, "ana@example.com")).toEqual({ ok: true });
    expect((await acme.select().from(customer).where(eq(customer.email, "ana@example.com")))[0]).toMatchObject({ name: null, phone: null });
    expect(await history(id)).toEqual(["u-priya cc_added ana@example.com"]);
  });

  it("keeps the CCs in the order they were added", async () => {
    const id = await newTicket();
    for (const name of ["zoe", "ana", "sam"]) await add(id, `${name}@example.com`);
    expect(await ccs(id)).toEqual(["zoe@example.com", "ana@example.com", "sam@example.com"]);
  });

  it("refuses, in words, everyone who can't be one, and saves nothing", async () => {
    await makeSampleTicket(acme, { ownerId: "u-priya" });
    await newTicket("sam@example.com", "Sam Lee");
    await newTicket("ana@example.com", "Ana Diaz");
    await suspendCustomer(acme, priya, await idOf("ana@example.com"));
    const id = await newTicket();
    await add(id, "sam@example.com");
    const before = await open(id);
    const customers = await acme.$count(customer);

    expect(await add(id, "")).toEqual(refused("Enter a valid email address"));
    expect(await add(id, "sam@")).toEqual(refused("Enter a valid email address"));
    expect(await add(id, "TOM@example.com")).toEqual(refused("Tom Baker is this ticket's customer"));
    expect(await add(id, "sam@example.com")).toEqual(refused("Sam Lee is already a CC"));
    expect(await add(id, "Priya@example.com")).toEqual(refused("A staff member can't be a CC"));
    expect(await add(id, "acme@mail.chatnow.help")).toEqual(refused("That's one of your helpdesk's own addresses"));
    expect(await add(id, "ana@example.com")).toEqual(refused("Ana Diaz is suspended, so they can't be a CC"));
    expect(await add(id, "sample.customer@example.com")).toEqual(refused("The sample customer can't be a CC"));

    expect(await open(id)).toEqual(before);
    expect(await acme.$count(customer)).toBe(customers);
  });

  it("allows another helpdesk's address", async () => {
    const id = await newTicket();
    expect(await add(id, "bolt@mail.chatnow.help")).toEqual({ ok: true });
  });

  it("stops at 10, also when two are added at once, and an 11th becomes no customer", async () => {
    const id = await newTicket();
    for (let i = 1; i <= 9; i++) await add(id, `cc${i}@example.com`);
    const full = refused("A ticket can have at most 10 CCs");
    const together = await Promise.all([add(id, "cc10@example.com"), add(id, "cc11@example.com")]);
    expect(together).toContainEqual({ ok: true });
    expect(together).toContainEqual(full);
    expect(await add(id, "cc12@example.com")).toEqual(full);
    expect(await ccs(id)).toHaveLength(10);
    expect(await acme.$count(customer)).toBe(11);
    // Someone who is one already is told so, not that it is full.
    expect(await add(id, "cc1@example.com")).toEqual(refused("cc1@example.com is already a CC"));
  });

  it("adds the same person once when it is pressed twice at once", async () => {
    const id = await newTicket();
    await Promise.all([add(id, "sam@example.com"), add(id, "sam@example.com")]);
    expect(await ccs(id)).toEqual(["sam@example.com"]);
    expect(await history(id)).toHaveLength(1);
  });

  it("is refused on a deleted, unknown or another workspace's ticket", async () => {
    const id = await newTicket();
    await deleteTicket(acme, priya, id);
    expect(await add(id, "sam@example.com")).toEqual({ ok: false, status: 410 });
    expect(await add("not-an-id", "sam@example.com")).toEqual({ ok: false, status: 404 });
    expect(await add(await newTicket("tom@example.com", "Tom Baker", bolt), "sam@example.com")).toEqual({ ok: false, status: 404 });
  });

  it("is refused on the sample ticket, whoever it was moved to, and on a ticket of the sample customer's", async () => {
    const { id: sample } = (await makeSampleTicket(acme, { ownerId: "u-priya" }))!;
    expect(await add(sample, "sam@example.com")).toEqual({ ok: false, status: 400 });
    await changeCustomer(acme, priya, sample, { email: "tom@example.com", name: "Tom Baker" });
    expect(await add(sample, "sam@example.com")).toEqual({ ok: false, status: 400 });
    expect(await add(await newTicket("sample.customer@example.com", ""), "sam@example.com")).toEqual({ ok: false, status: 400 });
  });
});

describe("removing a CC", () => {
  it("takes them off with a history line, and they stay a customer", async () => {
    const id = await newTicket();
    await newTicket("sam@example.com", "Sam Lee");
    await add(id, "sam@example.com");
    await add(id, "ana@example.com");
    const sam = await idOf("sam@example.com");

    expect(await removeCc(acme, priya, id, sam)).toEqual({ ok: true });

    const after = await open(id);
    expect(await ccs(id)).toEqual(["ana@example.com"]);
    expect(after.thread.at(-1)).toEqual({ kind: "cc_removed", id: expect.any(String), actorId: "u-priya", cc: "Sam Lee", at: after.updatedAt });
    expect(await idOf("sam@example.com")).toBe(sam);
  });

  it("changes nothing for someone who isn't one, as when it is pressed twice", async () => {
    const id = await newTicket();
    await add(id, "sam@example.com");
    const sam = await idOf("sam@example.com");
    await Promise.all([removeCc(acme, priya, id, sam), removeCc(acme, priya, id, sam)]);
    const before = await open(id);
    expect(before.thread.filter((entry) => entry.kind === "cc_removed")).toHaveLength(1);
    expect(await removeCc(acme, priya, id, sam)).toEqual({ ok: true });
    expect(await open(id)).toEqual(before);
  });

  it("is refused on a deleted or unknown ticket", async () => {
    const id = await newTicket();
    await add(id, "sam@example.com");
    const sam = await idOf("sam@example.com");
    await deleteTicket(acme, priya, id);
    expect(await removeCc(acme, priya, id, sam)).toEqual({ ok: false, status: 410 });
    expect(await removeCc(acme, priya, "not-an-id", sam)).toEqual({ ok: false, status: 404 });
    expect(await removeCc(bolt, priya, id, sam)).toEqual({ ok: false, status: 404 });
  });
});

it("a CC who is suspended later stays on the ticket, and shows as suspended", async () => {
  const id = await newTicket();
  await add(id, "sam@example.com");
  await suspendCustomer(acme, priya, await idOf("sam@example.com"));
  expect((await open(id)).ccs).toMatchObject([{ email: "sam@example.com", suspended: true }]);
});

it("changing a ticket's customer to one of its CCs takes them off the CCs", async () => {
  const id = await newTicket();
  await add(id, "sam@example.com");
  await add(id, "ana@example.com");
  await changeCustomer(acme, priya, id, { customerId: await idOf("sam@example.com") });
  const after = await open(id);
  expect(after.customer.email).toBe("sam@example.com");
  expect(await ccs(id)).toEqual(["ana@example.com"]);
});

it("a customer's page lists the tickets they are CC'd on among their own, and an open ticket's panel only their own", async () => {
  const toms = await newTicket();
  const sams = await newTicket("sam@example.com", "Sam Lee");
  const deleted = await newTicket();
  await newTicket();
  await add(toms, "sam@example.com");
  await add(deleted, "sam@example.com");
  await deleteTicket(acme, priya, deleted);
  const sam = await idOf("sam@example.com");

  expect((await customerTickets(acme, sam)).map(({ id, cc }) => ({ id, cc }))).toEqual([
    { id: sams, cc: false },
    { id: toms, cc: true },
  ]);
  expect((await customerTickets(acme, await idOf("tom@example.com"))).map(({ cc }) => cc)).toEqual([false, false]);
  expect(await otherTickets(acme, { id: sams, customerId: sam })).toEqual([]);
});
