// Customer email (#142, baseline §1k) against real Postgres: PGlite in memory, with a mail service that records what
// it is given and can be told to fail.
import { desc, eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, message, outgoingEmail, settings, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { getCustomer, suspendCustomer } from "@/features/customers/customers";
import { liftSuspension } from "@/features/held-messages/held-messages";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { addMessage, changeCustomer, createTicket, deleteTicket, getTicket, makeSampleTicket, type StaffMember } from "@/features/tickets/tickets";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testFiles } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { emailsToday, recordAgain, send } from "./customer-email";

const files = testFiles("w-acme");

const MINUTE = 60_000;
const staff: StaffMember[] = [{ id: "u-aisha", name: "Aisha Khan" }];
const aisha = { staffId: "u-aisha", staff };

let main: MainDb;
let acme: WorkspaceDb;
let openBolt: () => Promise<WorkspaceDb>;
let by: TestSender;
/** How many of the day's emails are used up. */
const usedToday = async (now?: Date, db = acme) => (await emailsToday(db, now)).used;

// Starting databases is the slow part, so they are opened once and the workspace is emptied before each test.
beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" },
    { id: "u-ben", name: "Ben Ode", email: "ben@example.com", firstName: "Ben", surname: "Ode" },
  ]);
  await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
  openBolt = () => workspaces.open("w-bolt");
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  await acme.update(settings).set({ name: "Acme", senderName: null, poweredByOnEmails: true });
  by = testSender(acme);
});

async function newTicket(values: Partial<{ email: string; subject: string }> = {}): Promise<string> {
  const made = await createTicket(acme, aisha, {
    email: "tom@example.com",
    name: "Tom Baker",
    subject: "Where is my parcel",
    message: "It was due on Monday.",
    priority: "normal",
    assignee: "",
    ...values,
  });
  if (!made.ok) throw new Error("refused");
  return made.id;
}

/** Adds a public reply, without sending its email yet. */
async function reply(id: string, body = "It's on its way.", staffId = "u-aisha", now?: Date) {
  const result = await addMessage(acme, { staffId }, id, { kind: "reply", body, status: "pending" }, { now });
  if (!result.ok || !result.email) throw new Error("refused");
  return result.email;
}

/** The delivery of each public reply on the ticket, oldest first. */
const deliveries = async (id: string, now?: Date) =>
  (await getTicket(acme, id, now))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []));
const replyId = async (id: string) => (await acme.select().from(message).where(eq(message.ticketId, id))).find((m) => m.kind === "reply")!.id;

/** Presses "Send again" on the ticket's first reply. Refused as "nothing" when there is nothing to send again. */
async function sendAgain(id: string, now?: Date) {
  const email = await recordAgain(acme, { reply: await replyId(id) }, now);
  await send(by, email);
  return email;
}

describe("a public reply's email", () => {
  it("comes from the built-in address, holds only the reply and its sign-off, and is recorded as sent", async () => {
    const id = await newTicket();
    const email = await reply(id, "It's on its way.\nTrack it <here> & relax.");
    expect(await deliveries(id)).toMatchObject([{ state: "sending", to: "tom@example.com" }]);
    await send(by, email);

    expect(by.tries).toHaveLength(1);
    const [mail] = by.tries;
    expect(mail).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Re: Where is my parcel [#1]",
      text: "It's on its way.\nTrack it <here> & relax.\n\nAisha\nAcme Support\n\nPowered by ChatNow: https://chatnow.help",
    });
    expect(mail.html).toContain("It&#39;s on its way.<br>Track it &lt;here&gt; &amp; relax.");
    expect(mail.html).toContain("Aisha<br>Acme Support");
    expect(mail.html).toContain('Powered by <a href="https://chatnow.help"');
    expect(mail.html).toContain("-apple-system, &quot;Segoe UI&quot;, Roboto, sans-serif");
    expect(mail.html + mail.text).not.toContain("It was due on Monday.");

    const [row] = await acme.select().from(outgoingEmail);
    expect(row).toMatchObject({ ticketId: id, state: "sent", to: "tom@example.com", serviceId: "service-1" });
    expect(row.mailMessageId).toMatch(/^<[0-9a-f-]{36}@mail\.chatnow\.help>$/);
    expect(mail.headers).toEqual({ "Message-ID": row.mailMessageId });
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
  });

  it("comes from the sender name saved in Settings, and is signed with it (#153)", async () => {
    await acme.update(settings).set({ senderName: "Acme Customer Care" });
    await send(by, await reply(await newTicket(), "Hello"));
    expect(by.tries[0].from).toBe("Acme Customer Care <acme@mail.chatnow.help>");
    expect(by.tries[0].text).toBe("Hello\n\nAisha\nAcme Customer Care\n\nPowered by ChatNow: https://chatnow.help");
    expect(by.tries[0].html).toContain("Aisha<br>Acme Customer Care");
  });

  it("has no \"Powered by ChatNow\" with the switch off (#153)", async () => {
    await acme.update(settings).set({ poweredByOnEmails: false });
    await send(by, await reply(await newTicket(), "Hello"));
    expect(by.tries[0].text).toBe("Hello\n\nAisha\nAcme Support");
    expect(by.tries[0].html).not.toMatch(/powered by|https:\/\/chatnow\.help/i);
  });

  it("is signed by whoever wrote the reply, and quotes a workspace name an address can't hold bare", async () => {
    await acme.update(settings).set({ name: 'Acme, "Best" Ltd.' });
    await send(by, await reply(await newTicket(), "Hello", "u-ben"));
    expect(by.tries[0].from).toBe('"Acme, \\"Best\\" Ltd. Support" <acme@mail.chatnow.help>');
    expect(by.tries[0].text).toContain('\n\nBen\nAcme, "Best" Ltd. Support\n\n');
    expect(by.tries[0].html).toContain("Acme, &quot;Best&quot; Ltd. Support");
  });

  it("each has its own Message-ID", async () => {
    const id = await newTicket();
    await send(by, await reply(id));
    await send(by, await reply(id, "And another thing"));
    expect(new Set(by.tries.map((mail) => mail.headers!["Message-ID"])).size).toBe(2);
  });

  it("is tried three times, as the same email, and counts as sent if the third works", async () => {
    const id = await newTicket();
    by.failNext(2);
    await send(by, await reply(id));
    expect(by.tries).toHaveLength(3);
    // One key for the three, so a try that was taken but timed out isn't delivered twice.
    expect(by.tries[0].idempotencyKey).toBeTruthy();
    expect(by.tries[1]).toEqual(by.tries[0]);
    expect(by.tries[2]).toEqual(by.tries[0]);
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
  });

  it("after three failures the reply and its status stay, and it says it wasn't sent", async () => {
    const id = await newTicket();
    by.failNext(3);
    await send(by, await reply(id));
    expect(by.tries).toHaveLength(3);
    const open = (await getTicket(acme, id))!;
    expect(open.status).toBe("pending");
    expect(open.thread.map((entry) => entry.kind)).toEqual(["message", "created", "message", "changed"]);
    expect(await deliveries(id)).toMatchObject([{ state: "failed", to: "tom@example.com" }]);
  });

  it("is not sent a second time by a repeated call", async () => {
    const email = await reply(await newTicket());
    await send(by, email);
    await send(by, email);
    expect(by.tries).toHaveLength(1);
  });
});

describe("Send again", () => {
  it("sends the same reply once more and updates its line, leaving the ticket as it was", async () => {
    const id = await newTicket();
    by.failNext(3);
    await send(by, await reply(id));
    const before = (await getTicket(acme, id))!;
    expect(await sendAgain(id)).toMatchObject({ attempt: 2 });
    expect(by.tries).toHaveLength(4);
    expect(by.tries[3]).toEqual({ ...by.tries[0], idempotencyKey: by.tries[3].idempotencyKey });
    expect(by.tries[3].idempotencyKey).not.toBe(by.tries[0].idempotencyKey);
    const after = (await getTicket(acme, id))!;
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("does nothing for a reply that was sent or is being sent, and pressed twice at once sends once", async () => {
    const id = await newTicket();
    const email = await reply(id);
    expect(await sendAgain(id)).toMatchObject({ refused: "nothing" });
    by.failNext(3);
    await send(by, email);
    const presses = await Promise.all([sendAgain(id), sendAgain(id)]);
    expect(presses.filter(({ refused }) => !refused)).toHaveLength(1);
    expect(by.tries).toHaveLength(4);
    expect(await sendAgain(id)).toMatchObject({ refused: "nothing" });
    expect(by.tries).toHaveLength(4);
  });

  it("goes to the customer's address now: a corrected one, or the ticket's new customer's", async () => {
    const id = await newTicket();
    by.failNext(6);
    await send(by, await reply(id));
    await acme.update(customer).set({ email: "tom.baker@example.com" });
    await sendAgain(id);
    expect(await deliveries(id)).toMatchObject([{ state: "failed", to: "tom.baker@example.com" }]);
    await changeCustomer(acme, aisha, id, { email: "sam@example.com", name: "Sam Lee" });
    await sendAgain(id);
    expect(by.tries.at(-1)!.to).toBe("sam@example.com");
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "sam@example.com" }]);
  });

  it("is refused on a deleted ticket, for an unknown reply, and from another workspace", async () => {
    const id = await newTicket();
    by.failNext(3);
    await send(by, await reply(id));
    const failed = await replyId(id);
    const refused = { kind: "reply", refused: "nothing" };
    expect(await recordAgain(await openBolt(), { reply: failed })).toEqual(refused);
    expect(await recordAgain(acme, { reply: "not-an-id" })).toEqual(refused);
    await deleteTicket(acme, { staffId: "u-aisha", role: "owner" }, id);
    expect(await recordAgain(acme, { reply: failed })).toEqual(refused);
  });
});

describe("a reply left Sending", () => {
  it("for over a minute shows Not sent, and can be sent again", async () => {
    const id = await newTicket();
    const lost = await reply(id);
    const soon = new Date(Date.now() + MINUTE / 2);
    const later = new Date(Date.now() + MINUTE + 5_000);
    expect(await deliveries(id, soon)).toMatchObject([{ state: "sending", to: "tom@example.com" }]);
    expect(await sendAgain(id, soon)).toMatchObject({ refused: "nothing" });
    expect(await deliveries(id, later)).toMatchObject([{ state: "failed", to: "tom@example.com" }]);
    expect(await sendAgain(id, later)).toMatchObject({ attempt: 2 });
    expect(await deliveries(id, later)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
    // The first press, should it wake up now, sends nothing.
    await send(by, lost);
    expect(by.tries).toHaveLength(1);
  });
});

describe("what is never emailed", () => {
  it("a reply from before replies were emailed", async () => {
    const id = await newTicket();
    await acme.insert(message).values({ ticketId: id, kind: "reply", addedBy: "u-aisha", body: "An old one" });
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toMatchObject({ refused: "nothing" });
  });

  it("a reply to the sample customer, on the sample ticket or any other", async () => {
    const { id } = (await makeSampleTicket(acme, { ownerId: "u-aisha" }))!;
    expect(await reply(id)).toEqual({ kind: "reply", refused: "sample" });
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toMatchObject({ refused: "nothing" });
    expect(await reply(await newTicket({ email: "Sample.Customer@example.com" }))).toEqual({ kind: "reply", refused: "sample" });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("a failed reply on a ticket since moved to the sample customer", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const id = await newTicket();
    by.failNext(3);
    await send(by, await reply(id));
    await changeCustomer(acme, aisha, id, { email: "sample.customer@example.com", name: "" });
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toEqual({ kind: "reply", refused: "sample" });
  });

  it("an internal note", async () => {
    const id = await newTicket();
    expect(await addMessage(acme, aisha, id, { kind: "note", body: "Known bug" })).toEqual({ ok: true });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("a reply that was refused", async () => {
    const id = await newTicket();
    expect(await addMessage(acme, aisha, id, { kind: "reply", body: " ", status: "pending" })).toMatchObject({ ok: false });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("nothing is left behind when the ticket is erased", async () => {
    const id = await newTicket();
    await reply(id);
    await acme.delete(ticket).where(eq(ticket.id, id));
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });
});

describe("a suspended customer (#185)", () => {
  const owner = { staffId: "u-priya", role: "owner" };
  const customerOf = async (id: string) => (await getTicket(acme, id))!.customer;
  const suspend = async (id: string) => suspendCustomer(acme, owner, (await customerOf(id)).id);
  const lift = async (id: string) => liftSuspension(acme, files, owner, (await customerOf(id)).id);

  it("is emailed nothing: the reply is saved, sets the status as chosen, and says why", async () => {
    const id = await newTicket();
    const before = await getTicket(acme, id);
    await suspend(id);
    // Their tickets stay exactly as they were.
    expect(await getTicket(acme, id)).toEqual({ ...before, customer: { ...before!.customer, suspendedAt: expect.any(Date) } });

    expect(await reply(id)).toEqual({ kind: "reply", refused: "suspended" });
    expect(await deliveries(id)).toMatchObject([{ state: "suspended", to: "tom@example.com" }]);
    expect((await getTicket(acme, id))!.status).toBe("pending");
    expect(await sendAgain(id)).toEqual({ kind: "reply", refused: "suspended" });
    expect(await deliveries(id)).toMatchObject([{ state: "suspended", to: "tom@example.com" }]);
    expect(by.tries).toEqual([]);
    expect(await usedToday()).toBe(0);
  });

  it("gets the reply by Send again once the suspension is lifted, and later replies as usual", async () => {
    const id = await newTicket();
    await suspend(id);
    await reply(id, "It's on its way.");
    await lift(id);
    // Lifting sends nothing by itself.
    expect(await deliveries(id)).toMatchObject([{ state: "suspended", to: "tom@example.com" }]);
    expect(by.tries).toEqual([]);

    await sendAgain(id);
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
    expect(by.tries.map((mail) => mail.text.split("\n")[0])).toEqual(["It's on its way."]);
    expect(await usedToday()).toBe(1);
    await send(by, await reply(id, "It has arrived."));
    expect(by.tries).toHaveLength(2);
  });

  it("isn't sent a reply that failed before they were suspended, until it is lifted", async () => {
    const id = await newTicket();
    by.failNext(3);
    await send(by, await reply(id));
    await suspend(id);
    expect(await sendAgain(id)).toEqual({ kind: "reply", refused: "suspended" });
    expect(await deliveries(id)).toMatchObject([{ state: "failed", to: "tom@example.com" }]);
    expect(by.tries).toHaveLength(3);
    await lift(id);
    await sendAgain(id);
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
  });

  it("isn't sent a reply that was waiting to go when they were suspended", async () => {
    const id = await newTicket();
    const email = await reply(id);
    await suspend(id);
    await send(by, email);
    expect(by.tries).toEqual([]);
    expect(await deliveries(id)).toMatchObject([{ state: "suspended", to: "tom@example.com" }]);
    await lift(id);
    await sendAgain(id);
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com" }]);
  });

  it("stops only their own emails: a ticket moved to someone else can send its reply again", async () => {
    const id = await newTicket();
    const tom = (await customerOf(id)).id;
    await suspend(id);
    await reply(id);
    await changeCustomer(acme, aisha, id, { email: "ana@example.com", name: "Ana Diaz" });
    await sendAgain(id);
    expect(by.tries.map((mail) => mail.to)).toEqual(["ana@example.com"]);
    expect((await getCustomer(acme, tom))!.suspendedAt).not.toBeNull();
  });
});

describe("the limit of 100 a day (#143)", () => {
  /** Writes this many replies at this moment and sends each one that may be. Gives back the message ID of each. */
  async function replies(id: string, count: number, now: Date): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const email = await reply(id, `Reply ${i + 1}`, "u-aisha", now);
      await send(by, email);
      ids.push((await acme.select({ id: message.id }).from(message).orderBy(desc(message.createdAt)).limit(1))[0].id);
    }
    return ids;
  }
  const again = async (messageId: string, now: Date) => send(by, await recordAgain(acme, { reply: messageId }, now));
  const states = async (id: string, now?: Date) => (await deliveries(id, now)).map((delivery) => delivery?.state);
  const noon = new Date("2027-03-10T12:00:00Z");
  const limited = { state: "limit", to: "tom@example.com" };

  it("sends the 100th reply of a day, and saves the 101st with its status without trying to send it", async () => {
    const id = await newTicket();
    await emailsIn(acme, "sent", 99, { repliesOn: id }, noon);
    expect(await usedToday(noon)).toBe(99);
    await replies(id, 1, noon);
    expect(by.tries).toHaveLength(1);
    expect(await usedToday(noon)).toBe(100);

    const other = await newTicket();
    await replies(other, 1, noon);
    expect(by.tries).toHaveLength(1);
    expect(await deliveries(other, noon)).toMatchObject([limited]);
    expect((await getTicket(acme, other))!.status).toBe("pending");
    expect(await usedToday(noon)).toBe(100);
    // Each workspace has its own 100.
    expect(await usedToday(noon, await openBolt())).toBe(0);
  });

  it("starts again at midnight UTC", async () => {
    const id = await newTicket();
    const midnight = new Date("2027-03-11T00:00:00Z");
    const lastMoment = new Date(midnight.getTime() - 1);
    await emailsIn(acme, "sent", 50, { repliesOn: id }, new Date("2027-03-10T00:00:00Z"));
    await emailsIn(acme, "sent", 50, { repliesOn: id }, lastMoment);
    const [over] = await replies(id, 1, lastMoment);
    expect((await states(id)).at(-1)).toBe("limit");

    // Send again says the same until the day has turned, then sends.
    await again(over, lastMoment);
    expect((await states(id)).at(-1)).toBe("limit");
    expect(by.tries).toEqual([]);
    expect(await usedToday(midnight)).toBe(0);
    await again(over, midnight);
    expect((await states(id)).at(-1)).toBe("sent");
    expect(by.tries).toHaveLength(1);
    expect(by.tries[0].text).toMatch(/^Reply 1\n/);
    // Sent on the new day, so it counts there, once.
    expect(await usedToday(midnight)).toBe(1);
  });

  it("doesn't count a reply that failed, which gets the limit's line when it is sent again too late", async () => {
    const id = await newTicket();
    by.failNext(3);
    const [failed] = await replies(id, 1, noon);
    expect(await usedToday(noon)).toBe(0);
    await emailsIn(acme, "sent", 99, { repliesOn: await newTicket() }, noon);
    await replies(id, 1, noon);
    expect(await states(id)).toEqual(["failed", "sent"]);

    await again(failed, noon);
    expect((await deliveries(id))[0]).toMatchObject(limited);
    expect(by.tries).toHaveLength(4);
  });

  it("counts a reply being sent, so replies sent together can't pass 100, but not one left Sending", async () => {
    const id = await newTicket();
    await emailsIn(acme, "sent", 99, { repliesOn: id }, noon);
    const together = await Promise.all([1, 2, 3].map(() => reply(id, "At once", "u-aisha", noon)));
    expect(together.filter(({ refused }) => !refused)).toHaveLength(1);
    expect(await usedToday(noon)).toBe(100);
    // Whatever was sending it has stopped: a minute later it says "Not sent", and its place is free.
    expect(await usedToday(new Date(noon.getTime() + MINUTE + 1_000))).toBe(99);
  });

  it("doesn't count replies to the sample customer or internal notes", async () => {
    const { id: sample } = (await makeSampleTicket(acme, { ownerId: "u-aisha" }))!;
    await replies(sample, 1, noon);
    await addMessage(acme, aisha, await newTicket(), { kind: "note", body: "Known bug" }, { now: noon });
    expect(await usedToday(noon)).toBe(0);
  });
});

describe("a reply on a ticket with CCs (#192)", () => {
  const owner = { staffId: "u-aisha", role: "owner" };
  const noon = new Date("2027-03-10T12:00:00Z");
  const nextDay = new Date("2027-03-11T09:00:00Z");
  const copyIn = async (id: string, ...emails: string[]) => {
    for (const email of emails) expect(await addCc({ main, db: acme, workspace: { slug: "acme", region: "eu" } }, aisha, id, email)).toEqual({ ok: true });
  };
  const idOf = async (email: string) => (await acme.select().from(customer).where(eq(customer.email, email)))[0].id;
  const withTwo = async () => {
    const id = await newTicket();
    await copyIn(id, "sam@example.com", "ana@example.com");
    return id;
  };
  /** Uses up this many of the day's 100, on a ticket of its own. */
  const useUp = async (count: number, now: Date) => {
    const other = await newTicket({ email: "ben.k@example.com" });
    await emailsIn(acme, "sent", count, { repliesOn: other }, now);
  };

  it("is one email, to the customer with the CCs on its Cc line, and counts once for each person", async () => {
    const id = await withTwo();
    await send(by, await reply(id));
    expect(by.tries).toHaveLength(1);
    expect(by.tries[0]).toMatchObject({ to: "tom@example.com", cc: ["sam@example.com", "ana@example.com"] });
    expect(await deliveries(id)).toMatchObject([{ state: "sent", to: "tom@example.com", cc: ["sam@example.com", "ana@example.com"] }]);
    expect(await usedToday()).toBe(3);
  });

  it("has no Cc line without CCs", async () => {
    await send(by, await reply(await newTicket()));
    expect(by.tries[0]).not.toHaveProperty("cc");
  });

  it("isn't sent to anyone when too few of the day's emails are left, and says how many it needs", async () => {
    await useUp(98, noon);
    const id = await withTwo();
    expect(await reply(id, "It's on its way.", "u-aisha", noon)).toEqual({ kind: "reply", refused: "limit" });
    expect(await deliveries(id, noon)).toMatchObject([{ state: "limit", cc: ["sam@example.com", "ana@example.com"], left: 2 }]);
    expect((await getTicket(acme, id))!.status).toBe("pending");
    expect(await usedToday(noon)).toBe(98);
    // A reply that needs fewer still goes.
    expect(await reply(await newTicket(), "Hello", "u-aisha", noon)).toMatchObject({ attempt: 1 });
    // Sent again too early, it counts what is left now.
    expect(await sendAgain(id, noon)).toEqual({ kind: "reply", refused: "limit" });
    expect(await deliveries(id, noon)).toMatchObject([{ state: "limit", left: 1 }]);
  });

  it("goes when exactly as many are left as it needs", async () => {
    await useUp(97, noon);
    expect(await reply(await withTwo(), "Hello", "u-aisha", noon)).toMatchObject({ attempt: 1 });
    expect(await usedToday(noon)).toBe(100);
  });

  it("goes by Send again the next day to the CCs the ticket has then", async () => {
    await useUp(98, noon);
    const id = await withTwo();
    await reply(id, "It's on its way.", "u-aisha", noon);
    await removeCc(acme, aisha, id, await idOf("sam@example.com"));
    await copyIn(id, "lee@example.com", "zoe@example.com");

    await sendAgain(id, nextDay);
    expect(by.tries).toMatchObject([{ to: "tom@example.com", cc: ["ana@example.com", "lee@example.com", "zoe@example.com"] }]);
    expect(await deliveries(id, nextDay)).toMatchObject([{ state: "sent", cc: ["ana@example.com", "lee@example.com", "zoe@example.com"] }]);
    expect(await usedToday(nextDay)).toBe(4);
  });

  it("leaves a suspended CC off the Cc line and the count, until that is lifted", async () => {
    const id = await withTwo();
    const sam = await idOf("sam@example.com");
    await suspendCustomer(acme, owner, sam);
    await send(by, await reply(id));
    expect(by.tries[0].cc).toEqual(["ana@example.com"]);
    expect(await usedToday()).toBe(2);
    await liftSuspension(acme, files, owner, sam);
    await send(by, await reply(id));
    expect(by.tries[1].cc).toEqual(["sam@example.com", "ana@example.com"]);
  });

  it("leaves off a CC suspended while it was waiting to go", async () => {
    const id = await withTwo();
    const email = await reply(id);
    await suspendCustomer(acme, owner, await idOf("sam@example.com"));
    await send(by, email);
    expect(by.tries[0].cc).toEqual(["ana@example.com"]);
    expect(await deliveries(id)).toMatchObject([{ state: "sent", cc: ["ana@example.com"] }]);
    expect(await usedToday()).toBe(2);
  });

  it("goes to nobody when the customer is suspended", async () => {
    const id = await withTwo();
    await suspendCustomer(acme, owner, await idOf("tom@example.com"));
    expect(await reply(id)).toEqual({ kind: "reply", refused: "suspended" });
    expect(await deliveries(id)).toMatchObject([{ state: "suspended" }]);
    expect(await usedToday()).toBe(0);
  });

  it("on a ticket moved to the sample customer goes to nobody", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const id = await withTwo();
    await changeCustomer(acme, aisha, id, { email: "sample.customer@example.com", name: "" });
    expect(await reply(id)).toEqual({ kind: "reply", refused: "sample" });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });
});
