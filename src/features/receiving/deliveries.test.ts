// An email that was delivered (#250, EML-03) against real Postgres: PGlite in memory, with a mail service that takes every
// email and gives each its own ID.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { outgoingEmail } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { sendReply, type Delivery } from "@/features/customer-email/customer-email";
import type { Mailer } from "@/lib/mailer";
import { makeWorkspace } from "@/test/workspaces";
import { receiveBounce, receiveDelivery } from "./bounces";

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let emails = 0;
const mailer: Mailer = { send: async () => ({ id: `service-${++emails}` }) };
const workspace = { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true };

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-priya", name: "Bo Lt", email: "bo@example.com" }]);
});

beforeEach(async () => {
  for (const db of [acme, bolt]) await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
});

const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

/** A ticket with Priya's public reply on it, saved and not sent yet. */
async function replied(db = acme) {
  const made = await createTicket(db, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  const added = await addMessage(db, priya, made.id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not emailed");
  return { id: made.id, email: added.email };
}

/** The same, sent. serviceId: the mail service's ID for its email. */
async function sent(db = acme) {
  const { id, email } = await replied(db);
  await sendReply({ db, workspace, mailer }, email);
  return { id, serviceId: `service-${emails}` };
}

const deliver = (serviceId: string, delivered = ["tom@example.com"], from = "acme@mail.chatnow.help") => receiveDelivery({ main, workspaces }, { serviceId, from, delivered });
const bounce = (serviceId: string, failed = ["tom@example.com"]) => receiveBounce({ main, workspaces }, { serviceId, from: "acme@mail.chatnow.help", failed });
const deliveryOn = async (id: string, db = acme): Promise<Delivery | null> =>
  (await getTicket(db, id))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0];

describe("a reply that was delivered", () => {
  it("says to whom, and changes nothing else on the ticket", async () => {
    const { id, serviceId } = await sent();
    const before = (await getTicket(acme, id))!;
    expect(await deliveryOn(id)).toEqual({ state: "sent", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: [], failed: [], asLinks: false });
    expect(await deliver(serviceId)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com" });
    expect(await deliveryOn(id)).toEqual({ state: "sent", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: ["tom@example.com"], failed: [], asLinks: false });
    const after = (await getTicket(acme, id))!;
    expect(after).toMatchObject({ status: "pending", updatedAt: before.updatedAt });
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("is recorded for each address once, told in one notice or in several, at once or again", async () => {
    const { id, serviceId } = await sent();
    await Promise.all([deliver(serviceId, ["tom@example.com"]), deliver(serviceId, ["ana@example.com"]), deliver(serviceId, ["tom@example.com"])]);
    await deliver(serviceId, ["ana@example.com"]);
    expect([...(await deliveryOn(id))!.delivered].sort()).toEqual(["ana@example.com", "tom@example.com"]);
  });

  it("is for the address it was sent to when the mail service names none", async () => {
    const { id, serviceId } = await sent();
    await deliver(serviceId, []);
    expect((await deliveryOn(id))!.delivered).toEqual(["tom@example.com"]);
  });

  it("stays undelivered when a bounce came first, and becomes so when one comes later", async () => {
    const first = await sent();
    await bounce(first.serviceId);
    await deliver(first.serviceId);
    expect(await deliveryOn(first.id)).toMatchObject({ state: "bounced", failed: ["tom@example.com"], delivered: [] });
    const second = await sent();
    await deliver(second.serviceId);
    await bounce(second.serviceId);
    expect(await deliveryOn(second.id)).toMatchObject({ state: "bounced", failed: ["tom@example.com"], delivered: [] });
    expect((await getTicket(acme, second.id))!.status).toBe("open");
  });
});

describe("news of a delivery that isn't this workspace's to know", () => {
  it.each([
    ["an email we never sent", "acme@mail.chatnow.help"],
    ["ChatNow's own emails", "accounts@chatnow.help"],
    ["an address no workspace has", "nobody@mail.chatnow.help"],
  ])("of %s changes nothing", async (_, from) => {
    const { id } = await sent();
    expect(await deliver("service-unknown", ["tom@example.com"], from)).toBeNull();
    expect((await deliveryOn(id))!.delivered).toEqual([]);
  });

  it("of another workspace's email changes nothing", async () => {
    const { id, serviceId } = await sent(bolt);
    expect(await deliver(serviceId)).toBeNull();
    expect((await deliveryOn(id, bolt))!.delivered).toEqual([]);
  });

  it("is refused while an email's ID isn't saved yet, so that the mail service tells us again", async () => {
    const { id, email } = await replied();
    await expect(deliver(`service-${emails + 1}`)).rejects.toThrow("being sent");
    await sendReply({ db: acme, workspace, mailer }, email);
    await deliver(`service-${emails}`);
    expect((await deliveryOn(id))!.delivered).toEqual(["tom@example.com"]);
  });
});

it("an email that went by itself is recorded as delivered, and shows nowhere", async () => {
  const { id, serviceId } = await sent();
  const [row] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.serviceId, serviceId));
  await acme.insert(outgoingEmail).values({ kind: "receipt", ticketId: row.ticketId, to: "tom@example.com", mailMessageId: "<receipt@mail.chatnow.help>", serviceId: "service-receipt", state: "sent" });
  await deliver("service-receipt");
  expect((await deliveryOn(id))!.delivered).toEqual([]);
});
