// Placing (#307, EML-04, baseline §1k) against real Postgres: PGlite in memory. What each way in reads, checks and holds is
// tested with it (receiving, web-form, held-messages); here, what becomes of a message once it is let in.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { customer, heldMessage, outgoingEmail, ticket } from "@/db/workspace-schema";
import { suspendCustomer } from "@/features/customers/customers";
import { storeHeldFiles, storingFiles, type NewFile } from "@/features/files/incoming-files";
import { acme, cleanAcmeEachTest } from "@/test/acme";
import { bytes, CONTENT, testFiles } from "@/test/files";
import { place, type EmailMessage, type Message, type MessageFiles } from "./place";
import { deleteTicket } from "./deleted-tickets";
import { getTicket } from "./open-ticket";

const files = testFiles("w-acme");
const priya = { staffId: "u-priya", role: "owner" };
const now = new Date("2026-12-29T09:00:00Z");

cleanAcmeEachTest();
const text = { name: "Tom Baker", subject: "Broken lid", body: "The lid is broken." };
const request: Message = { by: "web_form", email: "tom@example.com", ...text };
let sent = 0;
const email = (more: Partial<EmailMessage> = {}): EmailMessage => ({
  by: "email",
  from: { address: "tom@example.com", name: "Tom Baker" },
  mailMessageId: `<tom-${++sent}@example.com>`,
  writtenTo: "acme@mail.chatnow.help",
  copied: [],
  asTicket: text,
  answers: null,
  ...more,
});
/** What an email that names ticket #number says there, or on a ticket of its own. */
const answering = (number: number): EmailMessage["answers"] => ({ tickets: { mailMessageIds: [], numbers: [number] }, reply: "Any news?", asTicket: { ...text, subject: "Lid again", body: "Any news?" } });

const picture = (): NewFile => ({ id: randomUUID(), name: "lid.png", type: "image/png", size: CONTENT.png.length, content: bytes(CONTENT.png) });

type How = Partial<Parameters<typeof place>[3]>;
const placed = (message: Message, how: How = {}, its: Omit<MessageFiles, "store" | "workspace"> = {}) =>
  storingFiles(files, (deps) => acme.transaction((tx) => place(tx, { ...deps, ...its }, message, { now, provesAddress: true, ...how })));

/** A held message's row, with these files kept with it. */
async function heldRow(kept: NewFile[] = []): Promise<string> {
  const [{ id }] = await acme
    .insert(heldMessage)
    .values({ reason: "unconfirmed", senderName: "Tom Baker", senderEmail: "tom@example.com", subject: "s", body: "b", tokenHash: randomUUID(), expiresAt: now })
    .returning({ id: heldMessage.id });
  await storeHeldFiles(acme, files, id, kept);
  return id;
}
const letIn = async (by: string | null) => ({ held: { id: await heldRow(), by, receivedAt: new Date() } });

const open = async (id: string) => (await getTicket(acme, id))!;
const tom = async () => (await acme.select().from(customer).where(eq(customer.email, "tom@example.com")))[0];
const kinds = async (id: string) => (await open(id)).thread.map((entry) => entry.kind);
const messages = async (id: string) => (await open(id)).thread.flatMap((entry) => (entry.kind === "message" ? [entry] : []));

describe("a message that answers no ticket", () => {
  it.each([
    ["web_form", request],
    ["email", email()],
  ])("by %s makes a New, Normal, Unassigned ticket from its sender, and news of it", async (source, message) => {
    const made = await placed(message);
    expect(made).toMatchObject({ number: 1, joined: false, news: { kind: "new_ticket", ticketId: made.ticketId, by: null } });
    expect(await open(made.ticketId)).toMatchObject({ subject: "Broken lid", source, status: "new", priority: "normal", assigneeId: null, customer: { name: "Tom Baker", email: "tom@example.com" } });
    expect(await messages(made.ticketId)).toMatchObject([{ id: made.messageId, body: "The lid is broken.", byEmail: source === "email" }]);
  });

  it("fills in its sender's missing name, and never replaces one", async () => {
    await acme.insert(customer).values({ email: "tom@example.com" });
    await placed(request);
    expect((await tom()).name).toBe("Tom Baker");
    await placed(email({ from: { address: "tom@example.com", name: "Thomas" } }));
    expect((await tom()).name).toBe("Tom Baker");
  });

  it("leaves a known customer nameless when the email gives no name of its own", async () => {
    await acme.insert(customer).values({ email: "tom@example.com" });
    await placed(email({ from: { address: "tom@example.com", name: null }, asTicket: { ...text, name: "tom" } }));
    expect((await tom()).name).toBeNull();
  });
});

describe("an email that names a ticket", () => {
  it("joins its sender's own, with the people it copies in, and gets no receipt", async () => {
    const first = await placed(request);
    const reply = await placed(email({ answers: answering(1), copied: [{ name: "Sam Lee", address: "sam@example.com" }] }));
    expect(reply).toEqual({
      ticketId: first.ticketId,
      number: 1,
      messageId: expect.any(String),
      joined: true,
      receipt: null,
      news: { kind: "customer_reply", ticketId: first.ticketId, messageId: reply.messageId, by: null },
    });
    expect((await messages(first.ticketId)).map(({ body }) => body)).toEqual(["The lid is broken.", "Any news?"]);
    expect((await open(first.ticketId)).ccs).toMatchObject([{ name: "Sam Lee" }]);
  });

  it("makes a ticket that says which one it answered, when that is someone else's or deleted", async () => {
    const first = await placed(request);
    const fromSam = await placed(email({ from: { address: "sam@example.com", name: "Sam Lee" }, answers: answering(1) }));
    expect(fromSam).toMatchObject({ number: 2, joined: false, receipt: { kind: "receipt" }, news: { kind: "new_ticket" } });
    expect(await open(fromSam.ticketId)).toMatchObject({ subject: "Lid again" });
    expect(await kinds(fromSam.ticketId)).toContain("in_reply_to");

    await deleteTicket(acme, priya, first.ticketId);
    expect(await placed(email({ answers: answering(1) }))).toMatchObject({ number: 3, joined: false });
  });

  it("is a ticket as it was written when there is no such ticket", async () => {
    const made = await placed(email({ answers: answering(99) }));
    expect(await open(made.ticketId)).toMatchObject({ subject: "Broken lid" });
    expect(await kinds(made.ticketId)).not.toContain("in_reply_to");
  });
});

describe("a message's files", () => {
  it("that just arrived are on its message, which also says what was left out", async () => {
    const { ticketId } = await placed(email(), {}, { arrived: [picture()], leftOut: [{ name: "run.exe", reason: "type" }] });
    expect(await messages(ticketId)).toMatchObject([{ files: [{ name: "lid.png" }], leftOut: [{ name: "run.exe", reason: "type" }] }]);
  });

  it("that were kept while it was held are too, on a ticket it joins as well", async () => {
    await placed(request);
    const held = { id: await heldRow([picture()]), by: "u-priya", receivedAt: new Date() };
    const { ticketId, joined } = await placed(email({ answers: answering(1) }), { held });
    expect(joined).toBe(true);
    expect((await messages(ticketId)).map((message) => message.files.map(({ name }) => name))).toEqual([[], ["lid.png"]]);
  });
});

describe("files sent by an upload link (#506)", () => {
  /** Files that are in the ticket's folder already. */
  const kept = (...names: string[]) => names.map((name) => ({ id: randomUUID(), name, type: "image/png", size: 9 }));
  const sent = async (on: { ticketId: string; number: number }, ...names: string[]): Promise<Message> => ({ by: "upload_link", customerId: (await tom()).id, ticket: { id: on.ticketId, number: on.number }, files: kept(...names) });

  it("join their ticket as its customer's message, which reopens it, with a history line first, news and no receipt", async () => {
    const first = await placed(request);
    await acme.update(ticket).set({ status: "pending" });
    const made = await placed(await sent(first, "lid.png", "box.png"), { provesAddress: false });
    expect(made).toEqual({
      ticketId: first.ticketId,
      number: 1,
      messageId: expect.any(String),
      joined: true,
      receipt: null,
      news: { kind: "customer_reply", ticketId: first.ticketId, messageId: made.messageId, by: null },
    });
    expect((await messages(first.ticketId))[1]).toMatchObject({ body: "Sent 2 files", byEmail: false, files: [{ name: "lid.png" }, { name: "box.png" }] });
    expect((await open(first.ticketId)).status).toBe("open");
    expect((await kinds(first.ticketId)).slice(-3)).toEqual(["message", "upload_link_used", "changed"]);
    expect((await tom()).knownEmail).toBe("tom@example.com");
  });

  it("leave an address that nobody has proved as it was", async () => {
    const first = await placed(request, { provesAddress: false });
    await placed(await sent(first, "lid.png"), { provesAddress: false });
    expect((await messages(first.ticketId))[1]).toMatchObject({ body: "Sent 1 file" });
    expect((await tom()).knownEmail).toBeNull();
  });

  it("never make a ticket: on a deleted one nothing is saved", async () => {
    const first = await placed(request);
    const message = await sent(first, "lid.png");
    await deleteTicket(acme, priya, first.ticketId);
    await expect(placed(message)).rejects.toThrow("takes no files");
    expect(await acme.select().from(ticket)).toHaveLength(1);
  });
});

describe("a message that staff let through", () => {
  it("has them in the news, and in the last line of a new ticket's history", async () => {
    await placed(request);
    const made = await placed(email({ from: { address: "sam@example.com", name: null }, answers: answering(1) }), await letIn("u-priya"));
    expect(made.news).toEqual({ kind: "new_ticket", ticketId: made.ticketId, by: "u-priya" });
    expect((await kinds(made.ticketId)).slice(-2)).toEqual(["in_reply_to", "let_through"]);
  });

  it("isn't said to be when its sender's own link did it", async () => {
    const made = await placed(request, await letIn(null));
    expect(made.news).toMatchObject({ by: null });
    expect(await kinds(made.ticketId)).not.toContain("let_through");
  });
});

describe("the receipt of a new ticket", () => {
  it.each([
    ["a web form request its sender confirmed", () => request, null, true],
    ["a web form request staff let through", () => request, "u-priya", true],
    ["an email that was held", () => email(), "u-priya", false],
  ])("for %s", async (_, message, by, gets) => {
    const { receipt } = await placed(message(), await letIn(by));
    expect(receipt !== null).toBe(gets);
    expect(await acme.$count(outgoingEmail, eq(outgoingEmail.kind, "receipt"))).toBe(gets ? 1 : 0);
  });

  it("goes for an email that never was held", async () => {
    expect((await placed(email())).receipt).toMatchObject({ kind: "receipt", id: expect.any(String) });
  });

  it("is refused to a suspended customer", async () => {
    await placed(request);
    await suspendCustomer(acme, priya, (await tom()).id);
    expect((await placed(request, await letIn("u-priya"))).receipt).toEqual({ kind: "receipt", refused: "suspended" });
  });
});

it("remembers the address as its customer's only when the message proves it (#202)", async () => {
  await placed(request, { ...(await letIn("u-priya")), provesAddress: false });
  expect((await tom()).knownEmail).toBeNull();
  await placed(request, await letIn(null));
  expect((await tom()).knownEmail).toBe("tom@example.com");
});

it("saves nothing when its files can't be kept", async () => {
  const store = { ...files.store, put: async () => Promise.reject(new Error("The store is down")) };
  const placing = acme.transaction((tx) => place(tx, { ...files, store, arrived: [picture()] }, email(), { now, provesAddress: true }));
  await expect(placing).rejects.toThrow("The store is down");
  expect(await acme.$count(ticket)).toBe(0);
  expect(await acme.$count(customer)).toBe(0);
});
