// Emails that come in through Amazon (#189), from the notice it calls us with to what becomes of them, against real Postgres:
// one UK and one EU workspace. Amazon itself is stood in for (src/test/amazon.ts).
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { subdomainChange } from "@/db/main-schema";
import { outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { heldList } from "@/features/held-messages/held-messages";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { sendReply } from "@/features/workspace-mail/workspace-mail";
import { findPublicWorkspace } from "@/features/workspaces/workspaces";
import { readWebhook } from "@/lib/mail-service";
import type { Mail } from "@/lib/mailer";
import { amazonCall, amazonNetwork, bounced, bounceTopicIn, received, sampleEmail } from "@/test/amazon";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { receiveBounce } from "./bounces";
import { receiveEmail } from "./receiving";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer(), uk: memoryServer() } });
  const staff = (id: string) => [{ id, name: "Priya Shah", firstName: "Priya", surname: "Shah", email: `${id}@example.com` }];
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, staff("u-acme"));
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt", dataRegion: "eu" }, staff("u-bolt"));
  // Acme left "parcels" a month ago, and Bolt left "bolts".
  const changedAt = new Date(Date.now() - 30 * 24 * 60 * 60_000);
  await main.insert(subdomainChange).values([
    { workspaceId: "w-acme", oldSubdomain: "parcels", changedAt },
    { workspaceId: "w-bolt", oldSubdomain: "bolts", changedAt },
  ]);
});
beforeEach(() => void vi.stubEnv("MAIL_SERVICE", "amazon"));
afterEach(async () => {
  vi.unstubAllEnvs();
  for (const db of [acme, bolt]) await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
});

/** Amazon calls about an email it stored, which is received as the webhook does. */
async function comesIn(values: Parameters<typeof received>[0] = {}, raw = sampleEmail("gmail")) {
  const call = await readWebhook(amazonCall(received(values), { region: values.region }), amazonNetwork(raw).options);
  if (call.state !== "received") throw new Error(call.state);
  return receiveEmail({ main, regionDbs, workspaces, store: files.store }, call.email);
}
const tickets = (db: WorkspaceDb) => db.select({ id: ticket.id, number: ticket.number, subject: ticket.subject, status: ticket.status }).from(ticket).orderBy(ticket.number);
const UK = "uk.mail.chatnow.help";
const EU = "eu.mail.chatnow.help";

it("an ordinary email becomes a ticket in its own workspace, once, however often Amazon calls", async () => {
  expect(await comesIn()).toMatchObject([{ workspace: { slug: "acme" }, number: 1, again: false, receipt: expect.anything() }]);
  expect(await comesIn()).toMatchObject([{ workspace: { slug: "acme" }, number: 1, again: true, receipt: null }]);
  const [made, ...more] = await tickets(acme);
  expect([more, await tickets(bolt)]).toEqual([[], []]);
  expect(await getTicket(acme, made.id)).toMatchObject({
    subject: "Where is my parcel? It was £20",
    source: "email",
    customer: { name: "Zoë Baker", email: "zoe.baker@gmail.com" },
    thread: [{ body: "It was due on Monday, and I paid £20 for next-day delivery to a very long address.\n\nZoë" }, { kind: "created" }, { kind: "copied_in", ccs: ["orders@acme.example", "Søren Lee"] }],
  });
});

it("a reply joins its ticket and reopens it by the ID Amazon gave our email, with no number in its subject", async () => {
  await comesIn({}, "From: Tom Baker <tom@icloud.com>\r\nMessage-ID: <new@icloud.com>\r\nSubject: Where is my parcel\r\n\r\nHello");
  const [{ id }] = await tickets(acme);
  const added = await addMessage(acme, { staffId: "u-acme" }, id, { kind: "reply", body: "Is this the right address?", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not emailed");
  const { workspace } = (await findPublicWorkspace({ main, workspaces }, "acme"))!;
  const mailer = { send: async (mail: Mail) => ({ id: mail && "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000" }) };
  await sendReply({ db: acme, workspace, mailer }, added.email);

  const answer = sampleEmail("apple-mail").replace("Subject: Re: Where is my parcel [#1]", "Subject: Hello again").replace("References: <first@icloud.com>", "References: <unknown@icloud.com>");
  expect(await comesIn({}, answer)).toMatchObject([{ number: 1, joined: true, receipt: null }]);
  expect(await tickets(acme)).toMatchObject([{ number: 1, status: "open" }]);
  const said = (await getTicket(acme, id))!.thread.filter((entry) => entry.kind === "message").at(-1);
  expect(said).toMatchObject({ body: "Yes, that’s the right address. A photo of the card is below." });
});

it.each([
  ["a UK workspace's at the EU's domain", "eu", `acme@${EU}`],
  ["an EU workspace's at the UK's domain", "uk", `bolt@${UK}`],
  ["a UK workspace's old one at the EU's domain", "eu", `parcels@${EU}`],
  ["one at the domain from before", "uk", "acme@mail.chatnow.help"],
  ["nobody's", "uk", `nobody@${UK}`],
])("an email to an address that is %s reaches no workspace", async (_, region, to) => {
  expect(await comesIn({ region, to: [to] })).toEqual([]);
  expect([await tickets(acme), await tickets(bolt)]).toEqual([[], []]);
});

it("an old subdomain's address still works at its own region's domain", async () => {
  expect(await comesIn({ to: [`parcels@${UK}`] })).toMatchObject([{ workspace: { slug: "acme" }, number: 1 }]);
  expect(await comesIn({ region: "eu", to: [`Bolts@${EU}`] })).toMatchObject([{ workspace: { slug: "bolt" }, number: 1 }]);
});

it("a sender at another region's mail domain isn't the workspace itself", async () => {
  const from = (address: string) => `From: ${address}\r\nMessage-ID: <${address}>\r\n\r\nHello`;
  expect(await comesIn({}, from(`acme@${UK}`))).toMatchObject([{ held: "own_address" }]);
  expect(await comesIn({}, from(`acme@${EU}`))).toMatchObject([{ held: null }]);
});

it("a bounce is a workspace's only at its own region's domain", async () => {
  await acme.insert(outgoingEmail).values({ kind: "confirm", to: "tom@example.com", mailMessageId: "<1@x>", serviceId: "s-1", state: "sent" });
  expect(await receiveBounce({ main, workspaces }, { serviceId: "s-1", from: `acme@${EU}`, failed: [] })).toBeNull();
  expect(await receiveBounce({ main, workspaces }, { serviceId: "s-1", from: `acme@${UK}`, failed: [] })).toMatchObject({ again: false });
});

it.each([
  [{ virus: "FAIL" }, "virus"],
  [{ spam: "FAIL" }, "spam"],
  [{ virus: "FAIL", spam: "FAIL" }, "virus"],
])("an email with the verdict %j is held once, as %s, with no receipt", async (verdict, reason) => {
  expect(await comesIn(verdict)).toMatchObject([{ held: reason, again: false, receipt: null, news: null }]);
  expect(await comesIn(verdict)).toMatchObject([{ held: reason, again: true }]);
  expect(await tickets(acme)).toEqual([]);
  expect((await heldList(acme, { staffId: "u-acme", role: "owner" }, undefined))!.rows).toMatchObject([{ reason, senderEmail: "zoe.baker@gmail.com", daysLeft: 14 }]);
});

describe("a bounce that Amazon tells of", () => {
  const ID = "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000";

  /** Ticket #1 in Acme, left Pending by a reply that Amazon took. */
  async function replied(): Promise<string> {
    const made = await createTicket(acme, { staffId: "u-acme", staff: [{ id: "u-acme", name: "Priya Shah" }] }, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "Hello", priority: "normal", assignee: "u-acme" });
    if (!made.ok) throw new Error("refused");
    const { id } = made;
    const added = await addMessage(acme, { staffId: "u-acme" }, id, { kind: "reply", body: "It's on its way.", status: "pending" });
    if (!added.ok || !added.email) throw new Error("not emailed");
    const { workspace } = (await findPublicWorkspace({ main, workspaces }, "acme"))!;
    await sendReply({ db: acme, workspace, mailer: { send: async () => ({ id: ID }) } }, added.email);
    return id;
  }
  const comesBack = (values: Parameters<typeof bounced>[0] = {}) =>
    readWebhook(amazonCall(bounced(values), { values: { TopicArn: bounceTopicIn("uk") } }), amazonNetwork("").options);

  it("marks the reply, reopens the ticket and is news for its assignee, once", async () => {
    const id = await replied();
    const call = await comesBack({ failed: ["tom@example.com", "ana@example.com"] });
    if (call.state !== "undelivered") throw new Error(call.state);
    expect(await receiveBounce({ main, workspaces }, call.email)).toMatchObject({ to: "tom@example.com", again: false, news: { kind: "undelivered", ticketId: id, reopened: true } });
    expect(await receiveBounce({ main, workspaces }, call.email)).toMatchObject({ again: true, news: null });
    const { status, thread } = (await getTicket(acme, id))!;
    expect(status).toBe("open");
    expect(thread.filter((entry) => entry.kind === "undelivered")).toMatchObject([{ from: "pending", to: "open" }]);
    expect(thread).toContainEqual(expect.objectContaining({ body: "It's on its way.", delivery: { state: "bounced", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: [], failed: ["tom@example.com", "ana@example.com"], asLinks: false } }));
    expect(await acme.select({ failed: outgoingEmail.failed }).from(outgoingEmail).where(eq(outgoingEmail.serviceId, ID))).toEqual([{ failed: ["tom@example.com", "ana@example.com"] }]);
  });

  it("changes nothing when it isn't for good, or isn't of an email we sent", async () => {
    const id = await replied();
    const before = await getTicket(acme, id);
    expect((await comesBack({ type: "Transient", subType: "MailboxFull" })).state).toBe("undelivered-now");
    const call = await comesBack({ id: "someone-elses" });
    if (call.state !== "undelivered") throw new Error(call.state);
    expect(await receiveBounce({ main, workspaces }, call.email)).toBeNull();
    expect(await getTicket(acme, id)).toEqual(before);
  });
});
