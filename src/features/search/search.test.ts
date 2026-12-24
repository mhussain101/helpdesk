// Search (#91, TKT-08, baseline §1d) against real Postgres: PGlite in memory for the accounts database and for each
// workspace's own database, as the app makes them (ADR-0002). No mocks.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb } from "@/db/client";
import { organization } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { addCustomer } from "@/features/customers/customers";
import { addMessage, changeTicket, createTicket, deleteTicket, restoreTicket } from "@/features/tickets/tickets";
import { search } from "./search";

let acme: WorkspaceDb;
let bolt: WorkspaceDb;

// Starting databases is the slow part, so the two workspaces are opened once and emptied before each test.
beforeAll(async () => {
  const accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
  ]);
  const workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  acme = await workspaces.open("w-acme");
  bolt = await workspaces.open("w-bolt");
});

beforeEach(async () => {
  for (const db of [acme, bolt]) await db.execute(sql`truncate customer, ticket, ticket_counter, message, ticket_event, outgoing_email`);
});

const by = { staffId: "u-aisha", staff: [{ id: "u-aisha", name: "Aisha Khan" }], timezone: "Europe/London" };

/** Makes a ticket from Sam Lee, unless told otherwise, and returns its ID. */
async function ticket(db: WorkspaceDb, subject: string, message = "Please help.", customer = { email: "sam@example.com", name: "Sam Lee" }) {
  const made = await createTicket(db, by, { ...customer, subject, message, priority: "normal", assignee: "" });
  if (!made.ok) throw new Error(`refused: ${JSON.stringify(made)}`);
  return made.id;
}

/** The subjects of the tickets a search finds, in order. */
const found = async (db: WorkspaceDb, query: string) => (await search(db, query)).tickets.rows.map((row) => row.subject);

describe("finding tickets by their words", () => {
  it("finds a word that is only in a subject, a customer's message, a reply or an internal note", async () => {
    await ticket(acme, "Parcel missing");
    await ticket(acme, "In the message", "Where is my umbrella?");
    await addMessage(acme, by, await ticket(acme, "In a reply"), { kind: "reply", body: "Try the lighthouse.", status: "pending" });
    await addMessage(acme, by, await ticket(acme, "In a note"), { kind: "note", body: "Suspected fraudster" });
    expect(await found(acme, "parcel")).toEqual(["Parcel missing"]);
    expect(await found(acme, "UMBRELLA")).toEqual(["In the message"]);
    expect(await found(acme, "lighthouse")).toEqual(["In a reply"]);
    expect(await found(acme, "fraudster")).toEqual(["In a note"]);
  });

  it("needs every word, in any order and anywhere in the ticket, and the start of a word is enough", async () => {
    const parcel = await ticket(acme, "Refund for my order", "It never arrived.");
    await addMessage(acme, by, parcel, { kind: "note", body: "Courier lost it" });
    await ticket(acme, "Refund, please", "It arrived broken.");
    expect(await found(acme, "refund")).toEqual(["Refund, please", "Refund for my order"]);
    expect(await found(acme, "courier  ORDER refu")).toEqual(["Refund for my order"]);
    expect(await found(acme, "refund courier umbrella")).toEqual([]);
    expect(await found(acme, "fund")).toEqual([]);
  });

  it("finds words next to symbols, in curly quotes, with accents, and ones every text has", async () => {
    await ticket(acme, "Order-1042/B", "It cost €50 and she said “cracked”. Don’t ask me🙂again");
    await ticket(acme, "Éclair für Zoë", "the");
    for (const query of ["1042", "order-1042", "50", "€50", "cracked", "don't", "don’t", "again", "(cracked)"]) {
      expect(await found(acme, query), query).toEqual(["Order-1042/B"]);
    }
    for (const query of ["éclair", "ÉCLAIR", "FÜR", "zoë", "the"]) expect(await found(acme, query), query).toEqual(["Éclair für Zoë"]);
  });
});

describe("finding a ticket by its number", () => {
  it("finds #12 by 12 and by #12, above tickets that only mention 12, and not #1 or #2", async () => {
    for (let n = 1; n <= 12; n++) await ticket(acme, `Ticket ${"abcdefghijkl"[n - 1]}`);
    await ticket(acme, "I ordered 12 lamps");
    for (const query of ["12", "#12", " #12 "]) expect(await found(acme, query), query).toEqual(["Ticket l", "I ordered 12 lamps"]);
    expect(await found(acme, "#1")).toEqual(["Ticket a", "I ordered 12 lamps"]);
  });

  it("finds nothing by a number no ticket has, however long", async () => {
    await ticket(acme, "Refund");
    for (const query of ["7", "#0", "99999999999999999999"]) expect(await found(acme, query), query).toEqual([]);
  });
});

/** The names of the customers a search finds, in order. */
const people = async (db: WorkspaceDb, query: string) => (await search(db, query)).customers.rows.map((row) => row.name);

async function person(db: WorkspaceDb, name: string, email: string) {
  const added = await addCustomer(db, { name, email, country: "GB", number: "" });
  if (!added.ok) throw new Error(`refused: ${JSON.stringify(added)}`);
}

describe("finding customers", () => {
  it("finds any part of a name or an email, ignoring case, A to Z", async () => {
    await person(acme, "Priya Shah", "priya@example.com");
    await person(acme, "ashar Ali", "ashar@shop.example");
    expect(await people(acme, "SHA")).toEqual(["ashar Ali", "Priya Shah"]);
    expect(await people(acme, "shop.ex")).toEqual(["ashar Ali"]);
    expect(await people(acme, "shah priya@")).toEqual(["Priya Shah"]);
    expect(await people(acme, "priya ali")).toEqual([]);
  });
});

describe("symbols in a search", () => {
  it("are only text: %, _, quotes and the rest match themselves and never cause an error", async () => {
    await ticket(acme, "Refund");
    await person(acme, "100% Cotton", "a_b@example.com");
    await person(acme, "Back\\slash O'Neil", "o.neil@example.com");
    expect(await people(acme, "%")).toEqual(["100% Cotton"]);
    expect(await people(acme, "_")).toEqual(["100% Cotton"]);
    expect(await people(acme, "\\")).toEqual(["Back\\slash O'Neil"]);
    expect(await people(acme, "o'n")).toEqual(["Back\\slash O'Neil"]);
    for (const query of ["%", "_", "'", '"', "\\", "&", "|", "!", "()", ":*", "#", "<->", "--", ";", "🙂", "\u0000"]) {
      expect(await found(acme, query), query).toEqual([]);
    }
    for (const query of ["'refund", "refund:*", "refund & !", "refund \\", "ref\u0000", "refund'); drop table ticket; --"]) {
      expect((await search(acme, query)).tickets.rows.length, query).toBeLessThanOrEqual(1);
    }
    expect(await found(acme, "'refund:*' & !")).toEqual(["Refund"]);
  });
});

describe("what is never found", () => {
  it("is anything from another workspace", async () => {
    await ticket(bolt, "Refund", "umbrella", { email: "zoe@example.com", name: "Zoe Adams" });
    for (const query of ["refund", "umbrella", "1", "#1", "zoe"]) {
      expect(await found(acme, query), query).toEqual([]);
      expect(await people(acme, query), query).toEqual([]);
      expect((await search(bolt, query)).tickets.rows.length + (await search(bolt, query)).customers.rows.length, query).toBeGreaterThan(0);
    }
  });

  it("is a deleted ticket, by its number, subject or messages, until it is restored (#92)", async () => {
    const owner = { staffId: "u-aisha", role: "owner" };
    const id = await ticket(acme, "Refund", "Where is my umbrella?");
    await addMessage(acme, by, id, { kind: "reply", body: "Try the lighthouse.", status: "pending" });
    await addMessage(acme, by, id, { kind: "note", body: "Suspected fraudster" });
    const kept = await ticket(acme, "Refund too");
    const queries = ["1", "#1", "umbrella", "lighthouse", "fraudster", "refund umbrella"];
    for (const query of queries) expect(await found(acme, query), query).toEqual(["Refund"]);
    await deleteTicket(acme, owner, id);
    for (const query of queries) expect((await search(acme, query)).tickets, query).toEqual({ total: 0, rows: [] });
    const { tickets } = await search(acme, "refund");
    expect([tickets.total, tickets.rows.map((row) => row.id)]).toEqual([1, [kept]]);
    // Their customer is still theirs to find.
    expect(await people(acme, "sam")).toEqual(["Sam Lee"]);
    await restoreTicket(acme, owner, id);
    for (const query of queries) expect(await found(acme, query), query).toEqual(["Refund"]);
  });

  it("is anything at all for a search with no text", async () => {
    await ticket(acme, "Refund");
    for (const query of ["", "   "]) {
      expect(await found(acme, query)).toEqual([]);
      expect(await people(acme, query)).toEqual([]);
    }
  });
});

describe("the results", () => {
  it("hold Solved tickets too, the most recently updated first", async () => {
    const first = await ticket(acme, "Refund one");
    await ticket(acme, "Refund two");
    await changeTicket(acme, by, first, { field: "status", value: "solved" });
    const { tickets } = await search(acme, "refund");
    expect(tickets.rows).toMatchObject([
      { subject: "Refund one", status: "solved", number: 1, customer: { name: "Sam Lee", email: "sam@example.com" } },
      { subject: "Refund two", status: "new", number: 2 },
    ]);
  });

  it("are the first 50 tickets and the first 50 customers, with how many there are", async () => {
    for (let n = 1; n <= 51; n++) {
      await ticket(acme, `Refund ${n}`, "Please help.", { email: `c${String(n).padStart(2, "0")}@refund.example`, name: `Refund ${String(n).padStart(2, "0")}` });
    }
    const { tickets, customers } = await search(acme, "refund");
    expect([tickets.total, tickets.rows.length, tickets.rows[0].subject, tickets.rows[49].subject]).toEqual([51, 50, "Refund 51", "Refund 2"]);
    expect([customers.total, customers.rows.length, customers.rows[0].name, customers.rows[49].name]).toEqual([51, 50, "Refund 01", "Refund 50"]);
  });
});

describe("the matching words", () => {
  /** Each ticket found, with the words shown under it: none when its subject or number says why it was found. */
  const shown = async (query: string) =>
    (await search(acme, query)).tickets.rows.map((row) => [row.subject, row.excerpt?.map((part) => (part.match ? `[${part.text}]` : part.text)).join("") ?? null]);

  it("come from the message that has them, notes included, and not when the subject has them all", async () => {
    const lamp = await ticket(acme, "Broken lamp", "It arrived in pieces.");
    await addMessage(acme, by, lamp, { kind: "note", body: "Offer a refund" });
    await addMessage(acme, by, lamp, { kind: "reply", body: "Sorry about that.", status: "pending" });
    await ticket(acme, "Refund", "I want a refund.");
    expect(await shown("refund")).toEqual([
      ["Refund", null],
      ["Broken lamp", "Offer a [refund]"],
    ]);
    expect(await shown("lamp refund")).toEqual([["Broken lamp", "Offer a [refund]"]]);
    expect(await shown("lamp")).toEqual([["Broken lamp", null]]);
  });

  it("come from the message with the most of them, the newest if two tie", async () => {
    const id = await ticket(acme, "Question", "A refund for the parcel");
    await addMessage(acme, by, id, { kind: "note", body: "A refund, then" });
    await new Promise((later) => setTimeout(later, 5)); // the in-memory clock ticks in milliseconds
    await addMessage(acme, by, id, { kind: "note", body: "No refund yet" });
    expect(await shown("parcel refund")).toEqual([["Question", "A [refund] for the [parcel]"]]);
    expect(await shown("refund")).toEqual([["Question", "No [refund] yet"]]);
  });

  it("aren't shown for the ticket whose number was asked for", async () => {
    await ticket(acme, "Lamps", "I ordered 1 lamp");
    expect(await shown("#1")).toEqual([["Lamps", null]]);
  });
});
