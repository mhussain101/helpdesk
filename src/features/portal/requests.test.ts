// What a signed-in customer sees of their requests (#518, docs/requirements/later/portal.md), through the portal's interface. Customers,
// logins and tickets are made through the modules that make them. Real Postgres (PGlite, in memory) and a clock the test moves.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb } from "@/db/client";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { send } from "@/features/customer-email/customer-email";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signUp, type SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { suspendCustomer } from "@/features/customers/customers";
import { storingFiles } from "@/features/files/incoming-files";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { place, type EmailMessage } from "@/features/tickets/place";
import { addMessage, changeCustomer, changeTicket, createTicket, deleteTicket, getTicket, reopenUndelivered, restoreTicket, type NewMessage, type TicketChange } from "@/features/tickets/tickets";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { CONTENT, testFiles, upload } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import * as portal from "./requests";
import { myRequests, openRequest, type PortalCustomer } from "./requests";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60_000;

const priya = { staffId: "u-priya", role: "owner", staff: [{ id: "u-priya", name: "Priya Shah" }] };
const files = testFiles("w-acme");

let dbs: TestDatabases;
let main: MainDb;
let acme: WorkspaceDb;
let by: TestSender;
let tom: PortalCustomer;

/** A minute passes, and it is this time. */
function later(): Date {
  vi.setSystemTime(Date.now() + MINUTE);
  return new Date();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  dbs = await testDatabases();
  ({ main } = dbs);
  acme = await makeWorkspace(dbs, { id: "w-acme", name: "Acme", slug: "acme" }, [
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com", firstName: "Priya", surname: "Shah" },
  ]);
  by = testSender(acme);
  tom = await signedInAs("Tom", "Baker");
});
afterEach(() => {
  vi.useRealTimers();
});

/** A customer who signs up at this workspace, opens the emailed link, and is signed in there. */
async function signedInAs(firstName: string, surname: string, at: TestSender = by): Promise<PortalCustomer & { customer: SignedInCustomer }> {
  const email = `${firstName.toLowerCase()}@example.com`;
  const { db } = at;
  const asked = await signUp(
    { db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName, surname, email, password: "correct-horse-1", botCheck: STAND_IN_PASS },
  );
  if (!asked.ok) throw new Error(`Refused: ${JSON.stringify(asked)}`);
  await emailSignUpLink(at, asked.signUpId);
  const token = new URL(at.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  const browser = testBrowser();
  const auth = browser.at(createCustomerAuth(db, { nextjs: false }));
  await openSignUpLink({ db, auth, headers: browser.headers() }, { token, waiting: asked.waiting });
  return { db, customer: (await signedInCustomer({ db, auth, headers: browser.headers() }))! };
}

type Made = { id: string; number: number };

/** Typed in by Priya. */
async function typedIn(subject: string, { email = "tom@example.com", name = "Tom Baker", db = acme } = {}): Promise<Made> {
  const made = await createTicket(db, priya, { email, name, subject, message: `About: ${subject}`, priority: "normal", assignee: "" });
  if (!made.ok) throw new Error(`Refused: ${JSON.stringify(made)}`);
  return made;
}

const placed = async (message: Parameters<typeof place>[2]): Promise<Made> => {
  const { ticketId: id, number } = await storingFiles(files, (deps) => acme.transaction((tx) => place(tx, deps, message, { now: new Date(), provesAddress: true })));
  return { id, number };
};
const byWebForm = (subject: string) => placed({ by: "web_form", email: "tom@example.com", name: "Tom Baker", subject, body: `About: ${subject}` });
/** An email to Acme, which answers this ticket if one is given. */
function byEmail(subject: string, { from = "tom@example.com", name = "Tom Baker", body = `About: ${subject}`, answers }: { from?: string; name?: string | null; body?: string; answers?: Made } = {}) {
  const asTicket = { name: name ?? "", subject, body };
  const message: EmailMessage = {
    by: "email",
    from: { address: from, name },
    mailMessageId: `<${randomUUID()}@example.com>`,
    writtenTo: null,
    copied: [],
    asTicket,
    answers: answers ? { tickets: { mailMessageIds: [], numbers: [answers.number] }, reply: body, asTicket } : null,
  };
  return placed(message);
}

async function change(of: Made, field: TicketChange["field"], value: string) {
  expect(await changeTicket(acme, priya, of.id, { field, value })).toMatchObject({ ok: true });
}
async function add(to: Made, message: NewMessage, more: Parameters<typeof addMessage>[4] = {}) {
  const added = await addMessage(acme, priya, to.id, message, more);
  if (!added.ok) throw new Error(`Refused: ${JSON.stringify(added)}`);
  return added;
}
const reply = (to: Made, body: string, status = "pending") => add(to, { kind: "reply", body, status });
async function copyIn(on: Made, email: string) {
  expect(await addCc({ main, db: acme, workspace: by.workspace }, priya, on.id, email)).toEqual({ ok: true });
}
const idOf = async (email: string) => (await acme.select().from(customer).where(eq(customer.email, email)))[0].id;

const subjects = async (reader = tom) => (await myRequests(reader)).requests.map(({ subject }) => subject);
const only = async () => (await myRequests(tom)).requests[0];
const page = async (of: Made, reader = tom) => (await openRequest(reader, String(of.number)))!;

describe("My requests", () => {
  it("has each request with its subject, reference, last update and status, however it came, the last updated first", async () => {
    const form = await byWebForm("Cracked kettle lid");
    const mailedAt = later();
    const mail = await byEmail("Where is my parcel");
    const typedAt = later();
    const typed = await typedIn("Two cups missing");
    const formAt = later();
    await reply(form, "A new lid is on its way.");

    expect(await myRequests(tom)).toEqual({
      requests: [
        { number: form.number, subject: "Cracked kettle lid", status: "awaiting_reply", lastUpdate: formAt },
        { number: typed.number, subject: "Two cups missing", status: "open", lastUpdate: typedAt },
        { number: mail.number, subject: "Where is my parcel", status: "open", lastUpdate: mailedAt },
      ],
      showMore: null,
    });
  });

  it("is empty for someone who has sent none", async () => {
    expect(await myRequests(tom)).toEqual({ requests: [], showMore: null });
  });

  it("leaves out a deleted request until it is restored", async () => {
    const lid = await typedIn("Lid");
    later();
    await typedIn("Cups");
    await deleteTicket(acme, priya, lid.id);
    expect(await subjects()).toEqual(["Cups"]);
    await restoreTicket(acme, priya, lid.id);
    expect(await subjects()).toEqual(["Cups", "Lid"]);
  });

  it("leaves out other customers' requests, also those they are copied in on", async () => {
    await copyIn(await typedIn("Sam's own", { email: "sam@example.com", name: "Sam Lee" }), "tom@example.com");
    await typedIn("Tom's own");
    expect(await subjects()).toEqual(["Tom's own"]);
  });

  it("follows a request that staff move to another customer", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid");
    expect(await changeCustomer(acme, priya, lid.id, { customerId: await idOf("sam@example.com") })).toMatchObject({ changed: true });
    expect(await subjects()).toEqual([]);
    expect(await subjects(sam)).toEqual(["Lid"]);
  });

  it("shows 20, and 20 more each time it is asked", async () => {
    for (let n = 1; n <= 41; n++) {
      later();
      await typedIn(`Request ${n}`);
    }
    const first = await myRequests(tom);
    expect(first.requests.map(({ subject }) => subject)).toEqual(Array.from({ length: 20 }, (_, i) => `Request ${41 - i}`));
    expect(first.showMore).toBe(40);
    const second = await myRequests(tom, String(first.showMore));
    expect(second.requests).toHaveLength(40);
    expect(second.requests.slice(0, 20)).toEqual(first.requests);
    const third = await myRequests(tom, String(second.showMore));
    expect(third.requests).toHaveLength(41);
    expect(third.showMore).toBeNull();
  });

  it("has no Show more with exactly 20, and shows 20 when asked for nonsense", async () => {
    for (let n = 1; n <= 20; n++) await typedIn(`Request ${n}`);
    expect((await myRequests(tom)).showMore).toBeNull();
    await typedIn("One more");
    for (const asked of ["", "0", "-20", "abc", "1e9", "99999999999999999999", "7"]) expect((await myRequests(tom, asked)).requests, asked).toHaveLength(20);
  });
});

describe("the status a customer sees", () => {
  it.each([
    ["new", "open"],
    ["open", "open"],
    ["on_hold", "open"],
    ["pending", "awaiting_reply"],
    ["solved", "solved"],
  ])("of a ticket that is %s is %s, in the list and on its page", async (status, shown) => {
    const lid = await typedIn("Lid");
    if (status !== "new") await change(lid, "status", status);
    expect((await only()).status).toBe(shown);
    expect((await page(lid)).status).toBe(shown);
  });

  it("of a closed ticket is solved", async () => {
    const lid = await typedIn("Lid");
    // Nothing in the app closes a ticket yet.
    await acme.update(ticket).set({ status: "closed" }).where(eq(ticket.id, lid.id));
    expect((await only()).status).toBe("solved");
    expect((await page(lid)).status).toBe("solved");
  });
});

describe("the last update", () => {
  it("isn't moved by what the customer can't see, nor is the request's place in the list", async () => {
    const lid = await typedIn("Lid");
    const cupsAt = later();
    await typedIn("Cups");
    const before = await myRequests(tom);
    expect(before.requests[0]).toMatchObject({ subject: "Cups", lastUpdate: cupsAt });

    later();
    await add(lid, { kind: "note", body: "Ask the warehouse" });
    await change(lid, "assignee", "u-priya");
    await change(lid, "priority", "urgent");
    await copyIn(lid, "sam@example.com");
    // New, Open and On-hold are all "Open" to them.
    await change(lid, "status", "open");
    await change(lid, "status", "on_hold");
    expect(await myRequests(tom)).toEqual(before);
  });

  it.each<[string, (lid: Made) => Promise<unknown>]>([
    ["a public reply", (lid) => reply(lid, "On its way.", "new")],
    ["a message from the customer", (lid) => byEmail("Lid", { answers: lid })],
    ["a change of the status they are shown", (lid) => change(lid, "status", "solved")],
  ])("is moved by %s, which brings the request to the top", async (_, happens) => {
    const lid = await typedIn("Lid");
    later();
    await typedIn("Cups");
    expect(await subjects()).toEqual(["Cups", "Lid"]);
    const at = later();
    await happens(lid);
    expect(await subjects()).toEqual(["Lid", "Cups"]);
    expect((await only()).lastUpdate).toEqual(at);
  });

  it("is moved by a reply that bounced, when that opens the request again, and not by an unseen change after it", async () => {
    const lid = await typedIn("Lid");
    later();
    await reply(lid, "On its way.");
    const at = later();
    await acme.transaction((tx) => reopenUndelivered(tx, lid.id));
    later();
    await change(lid, "status", "on_hold");
    expect(await only()).toMatchObject({ status: "open", lastUpdate: at });
  });
});

describe("a request's page", () => {
  it("has the public messages, oldest first, each under who wrote it, and who is copied in", async () => {
    const lid = await byWebForm("Cracked kettle lid");
    await copyIn(lid, "sam@example.com");
    await copyIn(lid, "ana@example.com");
    const times = [start, later()];
    await reply(lid, "Could you send a photo?");
    times.push(later());
    await byEmail("Re: lid", { from: "sam@example.com", name: "Sam Lee", body: "I have one.", answers: lid });
    times.push(later());
    await byEmail("Re: lid", { from: "ana@example.com", name: null, body: "So do I.", answers: lid });

    expect(await page(lid)).toEqual({
      number: lid.number,
      subject: "Cracked kettle lid",
      status: "open",
      copiedIn: ["sam@example.com", "ana@example.com"],
      messages: [
        { id: expect.any(String), by: "you", name: "You", body: "About: Cracked kettle lid", at: times[0] },
        { id: expect.any(String), by: "staff", name: "Priya · Acme Support", body: "Could you send a photo?", at: times[1] },
        { id: expect.any(String), by: "cc", name: "Sam Lee", body: "I have one.", at: times[2] },
        { id: expect.any(String), by: "cc", name: "ana@example.com", body: "So do I.", at: times[3] },
      ],
    });
  });

  it("heads what staff typed in for the customer with 'You'", async () => {
    expect((await page(await typedIn("Lid"))).messages).toMatchObject([{ by: "you", name: "You" }]);
  });

  it("keeps the messages of a CC who was taken off, and of a customer it belonged to before, under their names", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid");
    await copyIn(lid, "ana@example.com");
    later();
    await byEmail("Re: lid", { from: "ana@example.com", name: "Ana Diaz", answers: lid });
    await removeCc(acme, priya, lid.id, await idOf("ana@example.com"));
    await changeCustomer(acme, priya, lid.id, { customerId: await idOf("sam@example.com") }, { main, workspace: by.workspace, keepAsCc: true });
    later();
    await byEmail("Re: lid", { from: "sam@example.com", answers: lid });

    const { copiedIn, messages } = await page(lid, sam);
    expect(copiedIn).toEqual(["tom@example.com"]);
    expect(messages.map(({ by, name }) => [by, name])).toEqual([["cc", "Tom Baker"], ["cc", "Ana Diaz"], ["you", "You"]]);
  });

  it("heads with 'You' what the customer before wrote, when they weren't kept as a CC", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid");
    await typedIn("Cups", { email: "sam@example.com", name: "Sam Lee" });
    await changeCustomer(acme, priya, lid.id, { customerId: await idOf("sam@example.com") }, { main, workspace: by.workspace, keepAsCc: false });
    expect(await page(lid, sam)).toMatchObject({ copiedIn: [], messages: [{ by: "you", name: "You" }] });
  });

  it("is there for a suspended customer, as is the list", async () => {
    const lid = await typedIn("Lid");
    const before = [await myRequests(tom), await page(lid)];
    expect(await suspendCustomer(acme, priya, tom.customer.id)).toMatchObject({ ok: true });
    expect([await myRequests(tom), await page(lid)]).toEqual(before);
  });

  it("has a public reply whose email failed, and one past the day's limit", async () => {
    const lid = await typedIn("Lid");
    later();
    by.failNext(Infinity);
    const { email } = await add(lid, { kind: "reply", body: "First try", status: "open" });
    if (!email || email.refused) throw new Error("Refused before it was tried");
    await send(by, email);
    await emailsIn(acme, "sent", 100, { repliesOn: (await typedIn("Cups", { email: "sam@example.com", name: "Sam Lee" })).id });
    later();
    expect((await add(lid, { kind: "reply", body: "Second try", status: "open" })).email).toMatchObject({ refused: "limit" });
    expect((await page(lid)).messages.map(({ body }) => body)).toEqual(["About: Lid", "First try", "Second try"]);
  });

  it("names only the business for a reply by someone who is no longer on the staff", async () => {
    const lid = await typedIn("Lid");
    later();
    await addMessage(acme, { staffId: "u-gone" }, lid.id, { kind: "reply", body: "Hello", status: "open" });
    expect((await page(lid)).messages[1]).toMatchObject({ by: "staff", name: "Acme Support" });
  });
});

it("shows nothing of an internal note, a file on it or a history line, in the list or on the page", async () => {
  const lid = await typedIn("Lid");
  await add(lid, { kind: "note", body: "Secret: he always complains" }, { files: { ...files, chosen: [await upload(files, "secret.pdf", CONTENT.pdf)] } });
  await change(lid, "priority", "urgent");
  await change(lid, "assignee", "u-priya");
  // All three are there, for staff.
  const { thread } = (await getTicket(acme, lid.id))!;
  expect(thread.filter((entry) => entry.kind !== "message")).toHaveLength(3);
  expect(thread.flatMap((entry) => (entry.kind === "message" ? entry.files : []))).toMatchObject([{ name: "secret.pdf" }]);

  const [list, request] = [await myRequests(tom), await page(lid)];
  expect(Object.keys(request).sort()).toEqual(["copiedIn", "messages", "number", "status", "subject"]);
  expect(request.messages.map(({ body }) => body)).toEqual(["About: Lid"]);
  expect(JSON.stringify([list, request])).not.toMatch(/secret|urgent|priority|u-priya|Shah/i);
});

describe("the wall", () => {
  /**
   * Every function of the portal, asked as Tom about the request with this reference: what it gives when the request is his, and the
   * one answer it gives when it isn't. A function that isn't here fails the first test below.
   */
  const portalFunctions: Record<keyof typeof portal, { ask: (reference: string) => Promise<unknown>; his: unknown; refused: unknown }> = {
    myRequests: {
      ask: async (reference) => (await myRequests(tom, "1000")).requests.filter(({ number }) => String(number) === reference),
      his: [expect.objectContaining({ subject: "His" })],
      refused: [],
    },
    openRequest: { ask: (reference) => openRequest(tom, reference), his: expect.objectContaining({ subject: "His" }), refused: null },
  };

  /** Requests that aren't Tom's to see, each by its reference. */
  const cases: [string, () => Promise<string>][] = [
    ["another customer's", async () => String((await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" })).number)],
    [
      "a deleted one",
      async () => {
        const lid = await typedIn("Lid");
        await deleteTicket(acme, priya, lid.id);
        return String(lid.number);
      },
    ],
    ["one that never existed", async () => "4040"],
    [
      "one he is only copied in on",
      async () => {
        const hers = await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
        await copyIn(hers, "tom@example.com");
        await byEmail("Re: hers", { answers: hers });
        return String(hers.number);
      },
    ],
  ];

  it("has every function of the portal in its table", () => {
    expect(Object.keys(portalFunctions).sort()).toEqual(Object.keys(portal).sort());
  });

  describe.each(Object.entries(portalFunctions))("%s", (_, { ask, his, refused }) => {
    it("answers about his own", async () => {
      expect(await ask(String((await typedIn("His")).number))).toEqual(his);
    });

    it.each(cases)("gives its one refusal for %s", async (_, made) => {
      await typedIn("His");
      expect(await ask(await made())).toEqual(refused);
    });
  });

  it.each(["", "0", "abc", "1.0", " 1", "01", "+1", "-1", "99999999999999999999", "1;2"])("takes %j for no request at all", async (reference) => {
    await typedIn("His");
    expect(await openRequest(tom, reference)).toBeNull();
  });

  it("stands between two businesses where one person is a customer", async () => {
    const bolt = await makeWorkspace(dbs, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
    const there = await signedInAs("Tom", "Baker", testSender(bolt, { workspace: { ...by.workspace, id: "w-bolt", slug: "bolt" } }));
    const atAcme = await typedIn("At Acme");
    await typedIn("At Bolt", { db: bolt });
    expect(await subjects()).toEqual(["At Acme"]);
    expect(await subjects(there)).toEqual(["At Bolt"]);
    expect(await page(atAcme)).toMatchObject({ subject: "At Acme" });
    // Who they are at one is nobody at the other.
    expect(await myRequests({ db: bolt, customer: tom.customer })).toEqual({ requests: [], showMore: null });
    expect(await openRequest({ db: bolt, customer: tom.customer }, "1")).toBeNull();
  });
});
