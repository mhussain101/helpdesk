// The Held list (#147, EML-04, baseline §1k) against real Postgres: PGlite in memory. Requests are held as the web form
// holds them, with a mail service that records what it is given.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { customer, heldMessage, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { deleteTicket, getTicket } from "@/features/tickets/tickets";
import { confirmRequest, sendRequest, type RequestDeps, type Submission } from "@/features/web-form/requests";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import type { Mail } from "@/lib/mailer";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { deleteExpiredHeldMessages, deleteHeldMessage, heldList, openHeldMessage, ticketFromHeldMessage } from "./held-messages";

const files = testFiles("w-acme");

const start = new Date("2026-12-24T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const after = (ms: number) => new Date(start.getTime() + ms);

const priya = { staffId: "u-priya", role: "owner" };
const agent = { staffId: "u-sam", role: "member" };

let regionDb: RegionDb;
let main: MainDb;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let mails: Mail[];
let deps: RequestDeps;

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" });
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
  mails = [];
  deps = {
    regionDb,
    ip: null,
    botCheck: async () => "passed",
    db: acme,
    workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true },
    mailer: {
      async send(mail) {
        mails.push(mail);
        return { id: `service-${mails.length}` };
      },
    },
    pause: async () => {},
  };
});

const tom: Submission = {
  firstName: "Tom",
  surname: "Baker",
  email: "tom@example.com",
  subject: "Where is my parcel",
  message: "It was due on Monday.\nIs it lost?",
  botCheck: "a-token",
  trap: "",
};

/** Holds a request, and returns its ID and the token of its emailed link. */
async function hold(values: Partial<Submission> = {}, now = start) {
  const result = await sendRequest(deps, { ...tom, ...values }, now);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  const [{ id }] = await acme.select({ id: heldMessage.id }).from(heldMessage).where(eq(heldMessage.receivedAt, now));
  const token = mails.at(-1)?.text.match(/token=(\S+)/)?.[1] ?? "";
  return { id, token };
}

const held = () => acme.select().from(heldMessage);
const tickets = () => acme.select().from(ticket);
const now = after(MINUTE);

describe("the Held list", () => {
  it("shows each waiting message's subject, time, sender, reason and days left, the newest first", async () => {
    const first = await hold();
    const second = await hold({ firstName: "Ann", surname: "Lee", email: "ann@example.com", subject: "Refund" }, after(DAY));
    expect(await heldList(acme, priya, undefined, after(DAY + MINUTE))).toEqual({
      rows: [
        { id: second.id, subject: "Refund", senderName: "Ann Lee", senderEmail: "ann@example.com", reason: "unconfirmed", receivedAt: after(DAY), daysLeft: 7 },
        { id: first.id, subject: "Where is my parcel", senderName: "Tom Baker", senderEmail: "tom@example.com", reason: "unconfirmed", receivedAt: start, daysLeft: 6 },
      ],
      page: 1,
      from: 1,
      to: 2,
      total: 2,
      previous: null,
      next: null,
    });
  });

  it("counts the days down to 1, and leaves a message out the moment its days are up", async () => {
    await hold();
    const daysLeft = async (ms: number) => (await heldList(acme, priya, undefined, after(ms)))!.rows.map((row) => row.daysLeft);
    expect(await daysLeft(0)).toEqual([7]);
    expect(await daysLeft(6 * DAY)).toEqual([1]);
    expect(await daysLeft(7 * DAY - 1)).toEqual([1]);
    expect(await daysLeft(7 * DAY)).toEqual([]);
  });

  it("loses a request once its sender confirms it", async () => {
    const { token } = await hold();
    await confirmRequest(acme, files, token, now);
    expect(await heldList(acme, priya, undefined, now)).toMatchObject({ rows: [], total: 0, from: 0, to: 0 });
  });

  it("has 50 to a page; a page past the end is the last, and anything else the first", async () => {
    await acme.insert(heldMessage).values(
      Array.from({ length: 51 }, (_, n) => ({
        reason: "unconfirmed" as const,
        senderName: "A B",
        senderEmail: "a@example.com",
        subject: `Request ${n}`,
        body: "b",
        tokenHash: `hash-${n}`,
        receivedAt: after(n * 1000),
        expiresAt: after(7 * DAY),
      })),
    );
    const first = (await heldList(acme, priya, undefined, now))!;
    expect(first).toMatchObject({ page: 1, from: 1, to: 50, total: 51, previous: null, next: 2 });
    expect(first.rows[0].subject).toBe("Request 50");
    const last = (await heldList(acme, priya, "2", now))!;
    expect(last).toMatchObject({ page: 2, from: 51, to: 51, total: 51, previous: 1, next: null });
    expect(last.rows.map((row) => row.subject)).toEqual(["Request 0"]);
    expect(await heldList(acme, priya, "9", now)).toEqual(last);
    expect(await heldList(acme, priya, "x", now)).toEqual(first);
  });
});

describe("opening a held message", () => {
  it("gives the whole message", async () => {
    const { id } = await hold();
    expect(await openHeldMessage(acme, priya, id, now)).toEqual({
      state: "held",
      message: {
        id,
        subject: "Where is my parcel",
        senderName: "Tom Baker",
        senderEmail: "tom@example.com",
        reason: "unconfirmed",
        receivedAt: start,
        daysLeft: 7,
        body: "It was due on Monday.\nIs it lost?",
        byEmail: false, files: [], leftOut: [],
      },
    });
  });

  it("gives the ticket it became, and nothing for one that is deleted, past its days, another workspace's or no ID", async () => {
    const { id, token } = await hold();
    expect(await openHeldMessage(bolt, priya, id, now)).toEqual({ state: "gone" });
    expect(await openHeldMessage(acme, priya, id, after(7 * DAY))).toEqual({ state: "gone" });
    expect(await openHeldMessage(acme, priya, "nonsense", now)).toEqual({ state: "gone" });
    await confirmRequest(acme, files, token, now);
    expect(await openHeldMessage(acme, priya, id, now)).toEqual({ state: "ticket", ticketId: (await tickets())[0].id });
    const other = await hold({}, after(MINUTE));
    await deleteHeldMessage(acme, files, priya, other.id, now);
    expect(await openHeldMessage(acme, priya, other.id, now)).toEqual({ state: "gone" });
  });
});

describe("Make a ticket", () => {
  it("makes the ticket confirming would, with its receipt, and a history line that says who made it", async () => {
    const { id, token } = await hold();
    const made = await ticketFromHeldMessage(acme, files, priya, id, now);
    const [{ id: ticketId }] = await tickets();
    expect(made).toEqual({ ok: true, ticketId, receipt: { id: expect.any(String), attempt: 1 }, news: { kind: "new_ticket", ticketId, by: "u-priya" } });
    if (made.ok) await sendReceipt(deps, made.receipt!);

    expect(await getTicket(acme, ticketId)).toMatchObject({
      number: 1,
      subject: "Where is my parcel",
      status: "new",
      priority: "normal",
      assigneeId: null,
      createdBy: null,
      source: "web_form",
      customer: { name: "Tom Baker", email: "tom@example.com" },
      thread: [
        { kind: "message", type: "customer", body: "It was due on Monday.\nIs it lost?", addedBy: null },
        { kind: "created", actorId: null, customer: "Tom Baker" },
        { kind: "let_through", actorId: "u-priya" },
      ],
    });
    expect(mails.map((mail) => mail.subject)).toEqual(["Confirm your request to Acme Support", "Where is my parcel [#1]"]);

    // It leaves the list, and its sender's link says so and makes nothing.
    expect((await heldList(acme, priya, undefined, now))!.total).toBe(0);
    expect(await confirmRequest(acme, files, token, now)).toEqual({ state: "already", number: 1 });
    expect(await tickets()).toHaveLength(1);
  });

  it("pressed twice, or as the sender opens their link, makes one ticket and one receipt, and gives that ticket", async () => {
    const { id, token } = await hold();
    const [one, two] = await Promise.all([
      ticketFromHeldMessage(acme, files, priya, id, now),
      ticketFromHeldMessage(acme, files, priya, id, now),
      confirmRequest(acme, files, token, now),
    ]);
    const [{ id: ticketId }, ...others] = await tickets();
    expect(others).toEqual([]);
    expect([one, two]).toEqual([expect.objectContaining({ ok: true, ticketId }), expect.objectContaining({ ok: true, ticketId })]);
    expect(await ticketFromHeldMessage(acme, files, priya, id, now)).toEqual({ ok: true, ticketId, receipt: null, news: null });
    expect(await acme.$count(outgoingEmail, eq(outgoingEmail.kind, "receipt"))).toBe(1);
  });

  it("makes nothing of a message that is deleted, past its days or another workspace's", async () => {
    const { id } = await hold();
    const nothing = { ok: true, ticketId: null, receipt: null, news: null };
    expect(await ticketFromHeldMessage(bolt, files, priya, id, now)).toEqual(nothing);
    expect(await ticketFromHeldMessage(acme, files, priya, id, after(7 * DAY))).toEqual(nothing);
    expect(await ticketFromHeldMessage(acme, files, priya, "nonsense", now)).toEqual(nothing);
    await deleteHeldMessage(acme, files, priya, id, now);
    expect(await ticketFromHeldMessage(acme, files, priya, id, now)).toEqual(nothing);
    expect(await tickets()).toEqual([]);
    expect(await acme.select().from(customer)).toEqual([]);
  });
});

describe("Delete", () => {
  it("deletes the message at once, and its sender's link no longer works", async () => {
    const { id, token } = await hold();
    const other = await hold({ subject: "Refund" }, after(MINUTE));
    expect(await deleteHeldMessage(acme, files, priya, id, now)).toEqual({ ok: true, ticketId: null });
    expect((await held()).map((row) => row.id)).toEqual([other.id]);
    expect(await confirmRequest(acme, files, token, now)).toEqual({ state: "gone" });
    expect(await deleteHeldMessage(acme, files, priya, id, now)).toEqual({ ok: true, ticketId: null });
  });

  it("deletes nothing once the message is a ticket, and gives the ticket, even one deleted since", async () => {
    const { id, token } = await hold();
    await confirmRequest(acme, files, token, now);
    const [{ id: ticketId }] = await tickets();
    expect(await deleteHeldMessage(acme, files, priya, id, now)).toEqual({ ok: true, ticketId });
    await deleteTicket(acme, priya, ticketId);
    expect(await deleteHeldMessage(acme, files, priya, id, now)).toEqual({ ok: true, ticketId });
    expect(await confirmRequest(acme, files, token, now)).toEqual({ state: "already", number: 1 });
  });

  it("doesn't free the 3 confirm emails an address gets in 24 hours", async () => {
    for (let n = 0; n < 3; n++) {
      const { id } = await hold({}, after(n));
      await deleteHeldMessage(acme, files, priya, id, now);
    }
    expect(mails).toHaveLength(3);
    await hold({}, now);
    expect(mails).toHaveLength(3);
    // Nothing of the deleted messages but the address and when it was emailed, and that only for a day.
    expect(await acme.$count(outgoingEmail)).toBe(4);
    await deleteExpiredHeldMessages(acme, files, after(DAY + 2));
    expect(await acme.$count(outgoingEmail)).toBe(1);
  });
});

describe("anyone but the owner", () => {
  it("is refused everything, and nothing changes", async () => {
    const { id } = await hold();
    expect(await heldList(acme, agent, undefined, now)).toBeNull();
    expect(await openHeldMessage(acme, agent, id, now)).toBeNull();
    expect(await ticketFromHeldMessage(acme, files, agent, id, now)).toEqual({ ok: false, status: 403 });
    expect(await deleteHeldMessage(acme, files, agent, id, now)).toEqual({ ok: false, status: 403 });
    expect(await held()).toMatchObject([{ id, ticketId: null }]);
    expect(await tickets()).toEqual([]);
  });
});

describe("the daily job", () => {
  it("deletes a form request held 7 days, and leaves one held 6", async () => {
    await hold({ subject: "Old" });
    const recent = await hold({ subject: "Recent" }, after(DAY));
    expect(await deleteExpiredHeldMessages(acme, files, after(7 * DAY - 1))).toBe(0);
    expect(await deleteExpiredHeldMessages(acme, files, after(7 * DAY))).toBe(1);
    expect((await held()).map((row) => row.id)).toEqual([recent.id]);
  });

  it("deletes a message kept 14 days on its 14th, not its 13th", async () => {
    const { id } = await hold();
    await acme.update(heldMessage).set({ expiresAt: after(14 * DAY) });
    expect(await deleteExpiredHeldMessages(acme, files, after(13 * DAY))).toBe(0);
    expect((await heldList(acme, priya, undefined, after(MINUTE)))!.rows).toMatchObject([{ id, daysLeft: 14 }]);
    expect(await deleteExpiredHeldMessages(acme, files, after(14 * DAY))).toBe(1);
    expect(await held()).toEqual([]);
  });

  it("forgets a request that became a ticket after its 7 days too, and keeps the ticket", async () => {
    const { token } = await hold();
    await confirmRequest(acme, files, token, now);
    expect(await deleteExpiredHeldMessages(acme, files, after(7 * DAY))).toBe(1);
    expect(await held()).toEqual([]);
    expect(await tickets()).toHaveLength(1);
  });
});
