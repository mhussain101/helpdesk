// Whom customer email refuses to email by itself (#304), whatever its caller does: a suspended customer (#185) and the sample
// customer. Each kind is recorded through the module's own functions, against real Postgres: PGlite in memory.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, heldMessage, outgoingEmail, settings, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { emailsAre, emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { emailsToday, lateConfirmEmails, recordAgain, recordConfirm, recordDetails, recordLoginConfirm, recordLoginLocked, recordLoginReset, recordReceipt, send, type CustomerEmail } from "./customer-email";

const now = new Date("2026-12-24T09:00:00Z");
const nextDay = new Date("2026-12-25T09:00:00Z");
const SAMPLE = "sample.customer@example.com";

let acme: WorkspaceDb;
let by: TestSender;

beforeAll(async () => {
  const { main, workspaces } = await testDatabases();
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" });
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  by = testSender(acme);
});

/** A customer with this address, a ticket of theirs, and a web form request held from it. */
async function known(email: string, suspendedAt: Date | null = null) {
  const [{ id: customerId }] = await acme.insert(customer).values({ email, suspendedAt }).returning();
  const [{ id: ticketId }] = await acme.insert(ticket).values({ number: 1, customerId, subject: "Where is my parcel", status: "new", priority: "normal" }).returning();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60_000);
  const [{ id: heldId }] = await acme
    .insert(heldMessage)
    .values({ reason: "unconfirmed", senderName: "Tom Baker", senderEmail: email.toLowerCase(), subject: "Refund", body: "Please help.", tokenHash: "hash", receivedAt: now, expiresAt })
    .returning();
  return { customerId, ticketId, heldId };
}
type Known = Awaited<ReturnType<typeof known>>;

const KINDS: [string, (about: Known, to: string) => Promise<CustomerEmail>][] = [
  ["receipt", ({ ticketId }, to) => recordReceipt(acme, ticketId, to, now)],
  ["confirm", ({ heldId }) => recordConfirm(acme, heldId, now)],
  ["details", ({ customerId }) => recordDetails(acme, { customerId, tokenHash: "hash" }, now)],
  ["login_confirm", (_, to) => recordLoginConfirm(acme, to, now)],
  ["login_reset", (_, to) => recordLoginReset(acme, to, now)],
  ["login_locked", (_, to) => recordLoginLocked(acme, to, now)],
];

describe.each(KINDS)("a %s email", (kind, record) => {
  it("to a suspended customer is refused, whatever the case of their address, and leaves nothing behind", async () => {
    expect(await record(await known("Tom@Example.com", now), "tom@example.com")).toEqual({ kind, refused: "suspended" });
    expect(await acme.$count(outgoingEmail)).toBe(0);
  });

  it("to the sample customer's address is refused, and leaves nothing behind", async () => {
    expect(await record(await known(SAMPLE), SAMPLE)).toEqual({ kind, refused: "sample" });
    expect(await acme.$count(outgoingEmail)).toBe(0);
  });

  it("to anyone else is recorded", async () => {
    expect(await record(await known("tom@example.com"), "tom@example.com")).toEqual({ kind, id: expect.any(String), attempt: 1 });
  });

  it("past the day's limit is refused", async () => {
    const about = await known("tom@example.com");
    await emailsIn(acme, "sent", 100, { repliesOn: about.ticketId }, now);
    await emailsIn(acme, "sent", 200, { kind: "confirm" }, now);
    await emailsIn(acme, "sent", 200, { kind: "login_confirm" }, now);
    expect(await record(about, "tom@example.com")).toEqual({ kind, refused: "limit" });
  });
});

describe("the emails about customers' logins and the automatic ones", () => {
  it("have 200 a day each: those about logins used up leave receipts, confirm emails and the 100 by staff going", async () => {
    const { customerId, ticketId, heldId } = await known("tom@example.com");
    await emailsIn(acme, "sent", 200, { kind: "login_confirm" }, now);
    expect(await recordReceipt(acme, ticketId, "tom@example.com", now)).toMatchObject({ attempt: 1 });
    expect(await recordConfirm(acme, heldId, now)).toMatchObject({ attempt: 1 });
    expect(await emailsToday(acme, now)).toEqual({ used: 0, limit: 100 });
    expect(await recordDetails(acme, { customerId, tokenHash: "hash" }, now)).toMatchObject({ attempt: 1 });
  });

  it("and the automatic ones and the 100 by staff used up leave those about logins going", async () => {
    const { ticketId } = await known("tom@example.com");
    await emailsIn(acme, "sent", 200, { kind: "confirm" }, now);
    await emailsIn(acme, "sent", 100, { repliesOn: ticketId }, now);
    expect(await recordLoginConfirm(acme, "tom@example.com", now)).toMatchObject({ attempt: 1 });
  });
});

describe("a confirm email that failed", () => {
  /** One to Tom, which the mail service refused. */
  async function failed() {
    const { heldId, customerId } = await known("tom@example.com");
    const email = await recordConfirm(acme, heldId, now);
    by.failNext(3);
    expect(await send(by, email, { link: "https://example.com" })).toBe(false);
    return { heldId, customerId, email };
  }

  it("is late the next day, goes once with the link it is then given, and its first attempt sends nothing more", async () => {
    const { heldId, email } = await failed();
    expect(await lateConfirmEmails(acme, nextDay)).toEqual([{ confirm: heldId }]);
    const again = await recordAgain(acme, { confirm: heldId }, nextDay);
    expect(again).toMatchObject({ attempt: 2 });
    expect(await send(by, email, { link: "https://example.com/first" })).toBe(false);
    expect(await send(by, again, { link: "https://example.com/second" })).toBe(true);
    expect(by.mails).toHaveLength(1);
    expect(by.mails[0].text).toContain("https://example.com/second");
    expect(await lateConfirmEmails(acme, nextDay)).toEqual([]);
    expect(await recordAgain(acme, { confirm: heldId }, nextDay)).toEqual({ kind: "confirm", refused: "nothing" });
  });

  it("is refused again to a customer suspended since, and stays for when that is lifted", async () => {
    const { heldId, customerId } = await failed();
    await acme.update(customer).set({ suspendedAt: now }).where(eq(customer.id, customerId));
    expect(await lateConfirmEmails(acme, nextDay)).toEqual([]);
    expect(await recordAgain(acme, { confirm: heldId }, nextDay)).toEqual({ kind: "confirm", refused: "suspended" });
    await acme.update(customer).set({ suspendedAt: null });
    expect(await recordAgain(acme, { confirm: heldId }, nextDay)).toMatchObject({ attempt: 2 });
  });
});

it("one that was refused sends nothing", async () => {
  expect(await send(by, { kind: "receipt", refused: "limit" })).toBe(false);
  expect(by.tries).toEqual([]);
});

it("a mail service that is down is a failed email, not an error", async () => {
  const { ticketId } = await known("tom@example.com");
  const email = await recordReceipt(acme, ticketId, "tom@example.com", now);
  by.failNext(Infinity);
  expect(await send(by, email)).toBe(false);
  expect(by.tries).toHaveLength(3);
  await emailsAre(acme, "sending");
  by.failNext(0);
  expect(await send(by, email)).toBe(true);
});

it("so is a workspace whose sender name can't be read as the email goes", async () => {
  const { ticketId } = await known("tom@example.com");
  const email = await recordReceipt(acme, ticketId, "tom@example.com", now);
  const [saved] = await acme.delete(settings).returning();
  try {
    expect(await send(by, email)).toBe(false);
  } finally {
    await acme.insert(settings).values(saved);
  }
  expect(by.tries).toEqual([]);
  expect(await acme.select({ state: outgoingEmail.state }).from(outgoingEmail)).toEqual([{ state: "failed" }]);
});
