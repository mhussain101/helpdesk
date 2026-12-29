// What a suspended customer sends (#186, EML-04, baseline §1l "Suspending") against real Postgres: PGlite in memory, with
// a mail service that records what it is given.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { customer, heldMessage, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { saveCustomer, suspendCustomer } from "@/features/customers/customers";
import { receiveEmail } from "@/features/receiving/receiving";
import { changeTicket, getTicket } from "@/features/tickets/tickets";
import { asksForPhone, confirmRequest, sendLateConfirmEmails, sendRequest, type RequestDeps, type Submission } from "@/features/web-form/requests";
import { sendReceipt } from "@/features/customer-email/customer-email";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { deleteExpiredHeldMessages, heldList, liftSuspension, openHeldMessage, ticketFromHeldMessage } from "./held-messages";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

const start = new Date("2026-12-24T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const after = (ms: number) => new Date(start.getTime() + ms);
const priya = { staffId: "u-priya", role: "owner" };
const staff = [{ id: "u-priya", name: "Priya Shah" }];

let regionDb: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let mails: Mail[];
let down: boolean;
let deps: RequestDeps;

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
  mails = [];
  down = false;
  deps = {
    regionDb,
    ip: null,
    botCheck: async () => "passed",
    db: acme,
    workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true },
    mailer: {
      async send(mail) {
        if (down) throw new Error("The mail service is down");
        mails.push(mail);
        return { id: `service-${mails.length}` };
      },
    },
    pause: async () => {},
  };
});

const form: Submission = {
  firstName: "Tom",
  surname: "Baker",
  email: "Tom@example.com",
  subject: "Refund",
  message: "Please help.",
  botCheck: "a-token",
  trap: "",
};

let sent = 0;
/** Tom's email to Acme arrives, and its receipt, if any, goes. */
async function email(values: Partial<IncomingEmail> = {}, now = start) {
  const received = await receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<tom-${++sent}@example.com>`,
      to: ["acme@mail.chatnow.help"],
      from: { name: "Tom Baker", address: "Tom@Example.com" },
      subject: "Where is my parcel",
      text: "It was due on Monday.",
      html: "",
      answers: [],
      automatic: null, toList: [], ccList: [], files: [], verdict: null,
      ...values,
    },
    now,
  );
  for (const { db, receipt } of received) if (receipt) await sendReceipt({ ...deps, db }, receipt);
  return received[0];
}

/** Tom, a customer already, suspended. Returns his ID. */
async function suspendTom(name: string | null = "Tom Baker") {
  await acme.insert(customer).values({ email: "tom@example.com", name }).onConflictDoNothing();
  const [{ id }] = await acme.select().from(customer).where(eq(customer.email, "tom@example.com"));
  expect(await suspendCustomer(acme, priya, id)).toEqual({ ok: true });
  return id;
}
const isSuspended = async (id: string) => (await acme.select().from(customer).where(eq(customer.id, id)))[0].suspendedAt !== null;

const waiting = async (now = start) => (await heldList(acme, priya, undefined, now))!.rows;
const tickets = () => acme.select().from(ticket).orderBy(ticket.number);
const tokenOf = (mail: Mail) => mail.text.match(/token=(\S+)/)![1];
const lift = async (id: string, now = after(MINUTE)) => {
  const lifted = await liftSuspension(acme, files, priya, id, now);
  if (!lifted.ok) throw new Error(`refused: ${lifted.status}`);
  for (const receipt of lifted.receipts) await sendReceipt(deps, receipt);
  return lifted;
};

describe("an email from a suspended customer", () => {
  it("is held for 14 days with that reason: no ticket, and nothing is sent", async () => {
    await suspendTom();
    expect(await email()).toMatchObject({ held: "suspended_customer", again: false, receipt: null, news: null });
    const [row] = await waiting();
    expect(row).toMatchObject({ subject: "Where is my parcel", reason: "suspended_customer", senderEmail: "tom@example.com", daysLeft: 14 });
    expect(await openHeldMessage(acme, priya, row.id, start)).toMatchObject({ message: { byEmail: true } });
    expect([await tickets(), mails, await acme.$count(outgoingEmail)]).toEqual([[], [], 0]);
    expect(await deleteExpiredHeldMessages(acme, files, after(14 * DAY - 1))).toBe(0);
    expect(await deleteExpiredHeldMessages(acme, files, after(14 * DAY))).toBe(1);
  });

  it("answering their own ticket is held too, and the ticket stays as it was", async () => {
    await email();
    const [{ id }] = await tickets();
    await changeTicket(acme, { staffId: "u-priya", staff }, id, { field: "status", value: "solved" });
    await suspendTom();
    const before = await getTicket(acme, id);
    expect(await email({ subject: "Re: Where is my parcel [#1]" })).toMatchObject({ held: "suspended_customer" });
    expect(await getTicket(acme, id)).toEqual(before);
  });

  it("is held only here, and only theirs", async () => {
    await suspendTom();
    expect(await email({ to: ["bolt@mail.chatnow.help"] })).toMatchObject({ held: null, number: 1 });
    expect(await email({ from: { name: "Sam", address: "sam@example.com" } })).toMatchObject({ held: null, number: 1 });
  });

  it("has a reason after the four before it, and before too many emails", async () => {
    await suspendTom();
    await acme.insert(customer).values({ email: "priya@example.com", suspendedAt: start });
    expect(await email({ from: { name: "P", address: "priya@example.com" } })).toMatchObject({ held: "staff" });
    expect(await email({ automatic: "automatic_reply" })).toMatchObject({ held: "automatic_reply" });
    for (let i = 0; i < 20; i++) await email();
    expect(await email()).toMatchObject({ held: "suspended_customer" });
  });
});

describe("a web form request from a suspended customer", () => {
  it("looks sent to them, but is held for 14 days with that reason, and no confirm email goes", async () => {
    await suspendTom();
    expect(await sendRequest(deps, form, start)).toEqual({ ok: true, email: "tom@example.com", delayed: false });
    const [row] = await waiting();
    expect(row).toMatchObject({ subject: "Refund", senderName: "Tom Baker", reason: "suspended_customer", daysLeft: 14 });
    expect(await openHeldMessage(acme, priya, row.id, start)).toMatchObject({ message: { byEmail: false } });
    expect([await tickets(), mails, await acme.$count(outgoingEmail)]).toEqual([[], [], 0]);
  });

  // Owner, 27 Dec 2026.
  it("sent before the suspension is held when its link is opened, which looks sent each time, for 14 days from the first", async () => {
    await sendRequest(deps, form, start);
    const token = tokenOf(mails[0]);
    await suspendTom();
    expect(await confirmRequest(acme, files, token, after(6 * DAY))).toEqual({ state: "held", email: "tom@example.com" });
    expect(await confirmRequest(acme, files, token, after(7 * DAY))).toEqual({ state: "held", email: "tom@example.com" });
    expect(await asksForPhone(acme, token, after(7 * DAY))).toBe(false);
    expect(await waiting(after(6 * DAY))).toMatchObject([{ reason: "suspended_customer", daysLeft: 14 }]);
    expect(await waiting(after(20 * DAY - 1))).toHaveLength(1);
    expect(await waiting(after(20 * DAY))).toEqual([]);
    expect(await tickets()).toEqual([]);
    expect(mails).toHaveLength(1);

    // Let through, its link says which ticket, as any other's.
    const [{ id }] = await waiting(after(7 * DAY));
    await ticketFromHeldMessage(acme, files, priya, id, after(7 * DAY));
    expect(await confirmRequest(acme, files, token, after(7 * DAY))).toEqual({ state: "already", number: 1 });
  });

  it("whose confirm email couldn't go before the suspension isn't sent it by the daily job until that is lifted", async () => {
    down = true;
    await sendRequest(deps, form, start);
    down = false;
    const id = await suspendTom();
    const job = () => sendLateConfirmEmails({ ...deps, main, workspaces }, after(DAY));
    expect(await job()).toBe(0);
    expect(mails).toEqual([]);
    await lift(id);
    expect(await job()).toBe(1);
  });
});

describe("Make a ticket on what a suspended customer sent", () => {
  it("lets that one through, a request without its receipt, and they stay suspended", async () => {
    const id = await suspendTom();
    await sendRequest(deps, form, start);
    await email({}, after(MINUTE));
    const [, request] = await waiting(after(MINUTE));
    const made = await ticketFromHeldMessage(acme, files, priya, request.id, after(MINUTE));
    expect(made).toMatchObject({ ok: true, receipt: null, news: { kind: "new_ticket", by: "u-priya" } });
    expect(await tickets()).toMatchObject([{ subject: "Refund", source: "web_form", customerId: id }]);
    expect(await waiting(after(MINUTE))).toMatchObject([{ subject: "Where is my parcel" }]);
    expect(await isSuspended(id)).toBe(true);
    expect(await acme.$count(outgoingEmail)).toBe(0);
  });

  it("adds an email to the ticket it answers, and opens it again", async () => {
    await email();
    const [{ id }] = await tickets();
    await changeTicket(acme, { staffId: "u-priya", staff }, id, { field: "status", value: "solved" });
    await suspendTom();
    await email({ subject: "Re: [#1]", text: "Any news?" });
    const [{ id: heldId }] = await waiting();
    expect(await ticketFromHeldMessage(acme, files, priya, heldId, start)).toMatchObject({ ticketId: id, receipt: null });
    expect(await tickets()).toMatchObject([{ number: 1, status: "open" }]);
  });

  it("makes no receipt either for a request held before the suspension", async () => {
    await sendRequest(deps, form, start);
    await suspendTom();
    const [{ id, reason }] = await waiting();
    expect(reason).toBe("unconfirmed");
    expect(await ticketFromHeldMessage(acme, files, priya, id, start)).toMatchObject({ ticketId: expect.any(String), receipt: null });
    expect(mails).toHaveLength(1);
  });
});

describe("lifting a suspension", () => {
  it("makes tickets of everything held for it, oldest first, with a request's receipt and none for an email", async () => {
    const id = await suspendTom();
    await email({ subject: "Second" }, after(1000));
    await sendRequest(deps, { ...form, subject: "First" }, start);
    await email({ subject: "Third" }, after(2000));
    const lifted = await lift(id);
    expect(lifted.tickets).toBe(3);
    const made = await tickets();
    expect(made.map((row) => row.subject)).toEqual(["First", "Second", "Third"]);
    expect(lifted.news).toEqual(made.map((row) => ({ kind: "new_ticket", ticketId: row.id, by: "u-priya" })));
    expect((await getTicket(acme, made[0].id))!.thread.at(-1)).toMatchObject({ kind: "let_through", actorId: "u-priya" });
    expect(mails.map((mail) => mail.subject)).toEqual(["First [#1]"]);
    expect(await waiting(after(MINUTE))).toEqual([]);
    expect(await isSuspended(id)).toBe(false);

    // Pressed again, such as from another tab, there is nothing left to let through; and new mail arrives as usual.
    expect(await lift(id)).toMatchObject({ tickets: 0, receipts: [], news: [] });
    expect(await email({}, after(2 * MINUTE))).toMatchObject({ held: null, number: 4 });
  });

  it("puts replies back on their ticket in the order they came", async () => {
    await email();
    const id = await suspendTom();
    await email({ subject: "Re: [#1]", text: "One" }, after(1000));
    await email({ subject: "Re: [#1]", text: "Two" }, after(2000));
    expect((await lift(id)).tickets).toBe(2);
    const [only, ...others] = await tickets();
    expect(others).toEqual([]);
    const said = (await getTicket(acme, only.id))!.thread.flatMap((entry) => (entry.kind === "message" ? [entry.body] : []));
    expect(said).toEqual(["It was due on Monday.", "One", "Two"]);
  });

  it("leaves what is held for another reason, someone else's, and what is past its days", async () => {
    const id = await suspendTom();
    await email({ subject: "Old" }, after(-14 * DAY));
    await email({ subject: "Away", automatic: "automatic_reply" });
    const [sam] = await acme.insert(customer).values({ email: "sam@example.com" }).returning();
    await suspendCustomer(acme, priya, sam.id);
    await email({ subject: "Sam's", from: { name: "Sam", address: "sam@example.com" } }, after(1));
    expect(await lift(id)).toMatchObject({ tickets: 0 });
    expect((await waiting(after(MINUTE))).map((row) => row.subject)).toEqual(["Sam's", "Away"]);
    expect(await tickets()).toEqual([]);
  });

  it("finds what they sent from the address they had, when it was changed since", async () => {
    const id = await suspendTom();
    await email();
    expect(await saveCustomer(acme, id, { email: "tom.baker@example.com", name: "Tom Baker", country: "GB", number: "" })).toEqual({ ok: true });
    expect((await lift(id)).tickets).toBe(1);
  });

  it("is refused for anyone but the owner, and lets nothing through", async () => {
    const id = await suspendTom();
    await email();
    expect(await liftSuspension(acme, files, { staffId: "u-sam", role: "member" }, id, start)).toEqual({ ok: false, status: 403 });
    expect(await isSuspended(id)).toBe(true);
    expect(await waiting()).toHaveLength(1);
  });
});

describe("the database", () => {
  it("refuses a held message that is half an email", async () => {
    const [{ id }] = await acme.insert(customer).values({ email: "a@example.com" }).returning();
    const values = { reason: "suspended_customer", suspendedCustomerId: id, senderName: "", senderEmail: "a@example.com", subject: "s", body: "b", expiresAt: start } as const;
    await expect(acme.insert(heldMessage).values({ ...values, mailMessageId: "<a@example.com>" })).rejects.toThrow();
  });
});
