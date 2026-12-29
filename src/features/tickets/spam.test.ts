// Mark as spam and its Undo (#187, baseline §1l) against real Postgres: PGlite in memory.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { suspendCustomer } from "@/features/customers/customers";
import { heldList, liftSuspension } from "@/features/held-messages/held-messages";
import { receiveEmail } from "@/features/receiving/receiving";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { markAsSpam, undoDelete } from "./spam";
import { changeCustomer, changeTicket, createTicket, deletedTicket, deleteTicket, getTicket, inboxList, makeSampleTicket, restoreTicket } from "./tickets";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

const priya = { staffId: "u-priya", role: "owner" };
const staff = [{ id: "u-priya", name: "Priya Shah" }];
const DAY = 24 * 60 * 60 * 1000;

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
});

/** A ticket of Tom Baker's, made by Priya. */
async function create(db: WorkspaceDb, subject = "Cheap watches") {
  const made = await createTicket(db, { staffId: "u-priya", staff }, { email: "tom@example.com", name: "Tom Baker", subject, message: "Hello.", priority: "high", assignee: "u-priya" });
  if (!made.ok) throw new Error("not made");
  return made;
}

let sent = 0;
/** An email from Tom arrives at Acme; answers: the number of the ticket it answers. */
const email = (subject: string, answers: number[] = []) =>
  receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<spam-${++sent}@example.com>`,
      to: ["acme@mail.chatnow.help"],
      from: { name: "Tom Baker", address: "tom@example.com" },
      subject: answers.length ? `Re: ${subject} [#${answers[0]}]` : subject,
      text: `About ${subject}.`,
      html: "",
      answers: [],
      automatic: null, toList: [], ccList: [], files: [], verdict: null,
    },
  );

const tom = async () => (await acme.select().from(customer).where(eq(customer.email, "tom@example.com")))[0];
const deletedRows = async () => (await inboxList(acme, staff, { status: "deleted" })).rows;
const subjects = async () => (await inboxList(acme, staff)).rows.map((row) => row.subject).sort();

describe("marking a ticket as spam", () => {
  it("deletes it and suspends its customer, whose other tickets stay as they are", async () => {
    const other = await create(acme, "Where is my parcel");
    const { id, number } = await create(acme);
    const before = await getTicket(acme, other.id);

    expect(await markAsSpam(acme, priya, id)).toEqual({ ok: true });

    expect(await getTicket(acme, id)).toBeNull();
    expect((await tom()).suspendedAt).toBeInstanceOf(Date);
    expect(await deletedTicket(acme, id)).toMatchObject({ number, daysLeft: 30, spam: true, suspended: "Tom Baker" });
    expect(await deletedRows()).toMatchObject([{ id, spam: true }]);
    const after = (await getTicket(acme, other.id))!;
    expect({ ...after, customer: null }).toEqual({ ...before, customer: null });
  });

  it("names a customer without a name by their email", async () => {
    const { id } = await create(acme);
    await acme.update(customer).set({ name: null });
    await markAsSpam(acme, priya, id);
    expect(await deletedTicket(acme, id)).toMatchObject({ suspended: "tom@example.com" });
  });

  it("leaves one who was suspended already as they were, and doesn't say it suspended them", async () => {
    const { id } = await create(acme);
    await suspendCustomer(acme, priya, (await tom()).id);
    const { suspendedAt } = await tom();
    expect(await markAsSpam(acme, priya, id)).toEqual({ ok: true });
    expect((await tom()).suspendedAt).toEqual(suspendedAt);
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: true, suspended: null });
  });

  it("no longer says they are suspended once that is lifted", async () => {
    const { id } = await create(acme);
    await markAsSpam(acme, priya, id);
    await liftSuspension(acme, files, priya, (await tom()).id);
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: true, suspended: null });
  });

  it("of a ticket already deleted changes nothing: it isn't spam, and nobody is suspended", async () => {
    const { id } = await create(acme);
    await deleteTicket(acme, priya, id);
    expect(await markAsSpam(acme, priya, id)).toEqual({ ok: true });
    expect((await tom()).suspendedAt).toBeNull();
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: false, suspended: null });
    expect(await deletedRows()).toMatchObject([{ id, spam: false }]);
  });

  it("is refused for anyone but the owner, for the sample ticket, and for a ticket that isn't here", async () => {
    const sample = (await makeSampleTicket(acme, { ownerId: "u-priya" }))!;
    const { id } = await create(acme);
    for (const role of ["admin", "member", ""]) {
      expect(await markAsSpam(acme, { staffId: "u-ben", role }, id)).toEqual({ ok: false, status: 403 });
    }
    expect(await markAsSpam(acme, priya, sample.id)).toEqual({ ok: false, status: 400 });
    // Nor once it is moved to a real customer, nor another ticket moved to the sample customer.
    const { customerId } = (await getTicket(acme, sample.id))!;
    await changeCustomer(acme, priya, sample.id, { customerId: (await tom()).id });
    expect(await markAsSpam(acme, priya, sample.id)).toEqual({ ok: false, status: 400 });
    const moved = await create(acme, "Moved");
    await changeCustomer(acme, priya, moved.id, { customerId });
    expect(await markAsSpam(acme, priya, moved.id)).toEqual({ ok: false, status: 400 });
    const theirs = await create(bolt);
    for (const wrong of [theirs.id, "nope"]) expect(await markAsSpam(acme, priya, wrong)).toEqual({ ok: false, status: 404 });

    expect(await getTicket(acme, id)).not.toBeNull();
    expect(await getTicket(acme, sample.id)).not.toBeNull();
    expect(await getTicket(bolt, theirs.id)).not.toBeNull();
    expect((await acme.select().from(customer)).every((c) => c.suspendedAt === null)).toBe(true);
  });
});

describe("Undo after marking as spam", () => {
  it("brings the ticket back as it was, with its two history lines, and lifts the suspension", async () => {
    const { id } = await create(acme);
    await changeTicket(acme, { staffId: "u-priya", staff }, id, { field: "status", value: "on_hold" });
    const { thread: threadBefore, ...before } = (await getTicket(acme, id))!;
    await markAsSpam(acme, priya, id);

    expect(await undoDelete(acme, files, priya, id)).toEqual({ ok: true, placed: [] });

    const { thread, ...after } = (await getTicket(acme, id))!;
    expect(after).toEqual(before);
    expect(thread.slice(0, threadBefore.length)).toEqual(threadBefore);
    expect(thread.slice(threadBefore.length)).toMatchObject([
      { kind: "marked_as_spam", actorId: "u-priya" },
      { kind: "restored", actorId: "u-priya" },
    ]);
    expect(await deletedRows()).toEqual([]);
  });

  it("lets through what was held from the customer meanwhile, a reply to that ticket included", async () => {
    const { id, number } = await create(acme);
    await markAsSpam(acme, priya, id);
    await email("Refund");
    await email("Cheap watches", [number]);
    expect((await heldList(acme, priya, undefined))!.total).toBe(2);

    const undone = await undoDelete(acme, files, priya, id);

    expect(undone).toMatchObject({ ok: true, placed: [{ joined: false, news: { kind: "new_ticket" } }, { joined: true, ticketId: id }] });
    expect(await subjects()).toEqual(["Cheap watches", "Refund"]);
    expect((await getTicket(acme, id))!.thread.at(-1)).toMatchObject({ kind: "message", body: "About Cheap watches." });
    expect((await heldList(acme, priya, undefined))!.total).toBe(0);
  });

  it("leaves a customer suspended who was before, or who was lifted and suspended again since", async () => {
    const first = await create(acme);
    await suspendCustomer(acme, priya, (await tom()).id);
    await markAsSpam(acme, priya, first.id);
    await email("Refund");
    expect(await undoDelete(acme, files, priya, first.id)).toEqual({ ok: true, placed: [] });
    expect(await getTicket(acme, first.id)).not.toBeNull();
    expect((await tom()).suspendedAt).not.toBeNull();
    expect((await heldList(acme, priya, undefined))!.total).toBe(1);

    await liftSuspension(acme, files, priya, (await tom()).id);
    await markAsSpam(acme, priya, first.id);
    await liftSuspension(acme, files, priya, (await tom()).id);
    await suspendCustomer(acme, priya, (await tom()).id);
    await undoDelete(acme, files, priya, first.id);
    expect((await tom()).suspendedAt).not.toBeNull();
  });

  it("pressed twice at once restores once; on a ticket that was only deleted, it restores that", async () => {
    const { id } = await create(acme);
    await markAsSpam(acme, priya, id);
    await Promise.all([undoDelete(acme, files, priya, id), undoDelete(acme, files, priya, id)]);
    await deleteTicket(acme, priya, id);
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: false, suspended: null });
    await undoDelete(acme, files, priya, id);
    expect((await getTicket(acme, id))!.thread.map((entry) => entry.kind)).toEqual(["message", "created", "marked_as_spam", "restored", "deleted", "restored"]);
  });

  it("is refused for anyone but the owner, and once the 30 days are up", async () => {
    const { id } = await create(acme);
    await markAsSpam(acme, priya, id);
    expect(await undoDelete(acme, files, { staffId: "u-ben", role: "member" }, id)).toEqual({ ok: false, status: 403 });
    expect(await undoDelete(acme, files, priya, id, new Date(Date.now() + 30 * DAY + 60_000))).toEqual({ ok: false, status: 404 });
    for (const wrong of [(await create(bolt)).id, "nope"]) expect(await undoDelete(acme, files, priya, wrong)).toEqual({ ok: false, status: 404 });
    expect((await tom()).suspendedAt).not.toBeNull();
    expect((await acme.select().from(ticket))[0].deletedAt).not.toBeNull();
  });
});

it("restoring it from Deleted tickets leaves the customer suspended", async () => {
  const { id } = await create(acme);
  await markAsSpam(acme, priya, id);
  expect(await restoreTicket(acme, priya, id)).toEqual({ ok: true });
  expect(await getTicket(acme, id)).not.toBeNull();
  expect((await tom()).suspendedAt).not.toBeNull();
});

// Undo and the bar tell that marking a ticket as spam suspended its customer by the two times being the same. PGlite
// reads this clock, so with it stopped everything here happens in the same millisecond.
describe("in the same millisecond", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());

  it("a customer suspended just before their ticket is marked as spam isn't said to be suspended by it, and Undo leaves them so", async () => {
    const { id } = await create(acme);
    await suspendCustomer(acme, priya, (await tom()).id);
    await markAsSpam(acme, priya, id);
    await email("Refund");
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: true, suspended: null });
    expect(await undoDelete(acme, files, priya, id)).toEqual({ ok: true, placed: [] });
    expect((await tom()).suspendedAt).not.toBeNull();
    expect((await heldList(acme, priya, undefined))!.total).toBe(1);
  });

  it("nor is one who was lifted and suspended again just after", async () => {
    const { id } = await create(acme);
    await markAsSpam(acme, priya, id);
    await liftSuspension(acme, files, priya, (await tom()).id);
    await suspendCustomer(acme, priya, (await tom()).id);
    expect(await deletedTicket(acme, id)).toMatchObject({ spam: true, suspended: null });
    await undoDelete(acme, files, priya, id);
    expect((await tom()).suspendedAt).not.toBeNull();
  });

  it("nor by a second ticket marked as spam: only Undo on the first lifts it", async () => {
    const first = await create(acme);
    const second = await create(acme, "More watches");
    await markAsSpam(acme, priya, first.id);
    await markAsSpam(acme, priya, second.id);
    await undoDelete(acme, files, priya, second.id);
    expect((await tom()).suspendedAt).not.toBeNull();
    await undoDelete(acme, files, priya, first.id);
    expect((await tom()).suspendedAt).toBeNull();
  });

  it("Undo on a ticket that was only deleted leaves a customer suspended just before", async () => {
    const { id } = await create(acme);
    await suspendCustomer(acme, priya, (await tom()).id);
    await deleteTicket(acme, priya, id);
    await undoDelete(acme, files, priya, id);
    expect((await tom()).suspendedAt).not.toBeNull();
  });
});
