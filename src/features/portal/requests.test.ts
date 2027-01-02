// What a signed-in customer sees of their requests (#518, docs/requirements/later/portal.md), through the portal's interface. Customers,
// logins and tickets are made through the modules that make them. Real Postgres (PGlite, in memory) and a clock the test moves.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb } from "@/db/client";
import { customer, ticket, ticketFile } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { send } from "@/features/customer-email/customer-email";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signUp, type SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { suspendCustomer } from "@/features/customers/customers";
import { leftOutLine } from "@/features/files/file-rules";
import { sortIncoming, storingFiles } from "@/features/files/incoming-files";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { place, type EmailMessage } from "@/features/tickets/place";
import { addMessage, changeCustomer, changeTicket, createTicket, deleteTicket, getTicket, reopenUndelivered, restoreTicket, type NewMessage, type TicketChange } from "@/features/tickets/tickets";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { readLocalFile } from "@/lib/local-file-store";
import { testBrowser } from "@/test/browser";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { testDatabases, type TestDatabases } from "@/test/databases";
import { bytes, CONTENT, testFiles, upload } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import * as portal from "./requests";
import { openFile, openRequest, type PortalCustomer } from "./requests";
import { nothingIn, requestsFoundLine, requestsHref, requestsView, type RequestsAsked } from "./requests-view";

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

/** What a file of this name has in it. */
const contentOf = (name: string) => CONTENT[name.split(".").at(-1) as keyof typeof CONTENT];
/** Files with these names, uploaded by Priya. */
const attached = async (...names: string[]) => ({ ...files, chosen: await Promise.all(names.map((name) => upload(files, name, contentOf(name)))) });

/** Typed in by Priya. attach: the names of the files on it. */
async function typedIn(subject: string, { email = "tom@example.com", name = "Tom Baker", db = acme, attach = [] as string[] } = {}): Promise<Made> {
  const made = await createTicket(db, priya, { email, name, subject, message: `About: ${subject}`, priority: "normal", assignee: "" }, await attached(...attach));
  if (!made.ok) throw new Error(`Refused: ${JSON.stringify(made)}`);
  return made;
}

const placed = async (message: Parameters<typeof place>[2], came: ReturnType<typeof sortIncoming> = { kept: [], leftOut: [] }): Promise<Made> => {
  const { ticketId: id, number } = await storingFiles(files, (deps) => acme.transaction((tx) => place(tx, { ...deps, arrived: came.kept, leftOut: came.leftOut }, message, { now: new Date(), provesAddress: true })));
  return { id, number };
};
const byWebForm = (subject: string) => placed({ by: "web_form", email: "tom@example.com", name: "Tom Baker", subject, body: `About: ${subject}` });
/** An email to Acme, which answers this ticket if one is given. attach: the names of the files on it. */
function byEmail(subject: string, { from = "tom@example.com", name = "Tom Baker", body = `About: ${subject}`, answers, attach = [] }: { from?: string; name?: string | null; body?: string; answers?: Made; attach?: string[] } = {}) {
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
  return placed(message, sortIncoming(attach.map((name) => ({ name, type: "", inline: false, content: bytes(contentOf(name)) }))));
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

/** My requests, as the page shows them at an address that asks for this. */
const myRequests = (reader: PortalCustomer, asked: RequestsAsked = {}) => portal.myRequests(reader, requestsView(asked));
const subjects = async (reader = tom, asked: RequestsAsked = {}) => (await myRequests(reader, asked)).requests.map(({ subject }) => subject);
/** The subjects of the requests that Tom finds with this search, in order. */
const found = (q: string, status?: string) => subjects(tom, { q, status });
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
    const second = await myRequests(tom, { show: String(first.showMore) });
    expect(second.requests).toHaveLength(40);
    expect(second.requests.slice(0, 20)).toEqual(first.requests);
    const third = await myRequests(tom, { show: String(second.showMore) });
    expect(third.requests).toHaveLength(41);
    expect(third.showMore).toBeNull();
  });

  it("has no Show more with exactly 20, and shows 20 when asked for nonsense", async () => {
    for (let n = 1; n <= 20; n++) await typedIn(`Request ${n}`);
    expect((await myRequests(tom)).showMore).toBeNull();
    await typedIn("One more");
    for (const asked of ["", "0", "-20", "abc", "1e9", "99999999999999999999", "7"]) expect((await myRequests(tom, { show: asked })).requests, asked).toHaveLength(20);
  });
});

describe("searching My requests", () => {
  it("finds every word, in any order, by its start, in the subject and the public messages together", async () => {
    const lid = await byWebForm("Cracked kettle lid");
    await reply(lid, "Could you send a photograph?");
    await copyIn(lid, "sam@example.com");
    await byEmail("Re: lid", { from: "sam@example.com", name: "Sam Lee", body: "The saucer broke too.", answers: lid });
    await typedIn("Kettle too loud");
    for (const q of ["kett lid", "LID  cracked", "photogr", "saucer", "photo kettle", "(lid)"]) expect(await found(q), q).toEqual(["Cracked kettle lid"]);
    for (const q of ["kettel", "ettle", "lid loud", "!?"]) expect(await found(q), q).toEqual([]);
    expect(await found("  ")).toHaveLength(2);
  });

  it("puts the request with that reference first, above ones updated later that only mention it", async () => {
    const lid = await typedIn("Lid");
    later();
    await typedIn(`Invoice ${lid.number}`);
    later();
    await typedIn(`Order ${lid.number}`);
    for (const q of [`${lid.number}`, `#${lid.number}`]) expect(await found(q), q).toEqual(["Lid", `Order ${lid.number}`, `Invoice ${lid.number}`]);
    for (const q of ["4040", "99999999999999999999"]) expect(await found(q), q).toEqual([]);
  });

  it("finds nothing by a word that is only in an internal note", async () => {
    const lid = await typedIn("Lid");
    await add(lid, { kind: "note", body: "Suspected fraudster" });
    expect(await found("fraudster")).toEqual([]);
    expect(await found("lid fraudster")).toEqual([]);
    expect(await found("lid")).toEqual(["Lid"]);
  });

  it("finds nothing by a word in another customer's request, a deleted one or one they are copied in on", async () => {
    await typedIn("Hers umbrella", { email: "ana@example.com", name: "Ana Diaz" });
    const copied = await typedIn("Copied umbrella", { email: "sam@example.com", name: "Sam Lee" });
    await copyIn(copied, "tom@example.com");
    await byEmail("Re: umbrella", { body: "My umbrella too", answers: copied });
    await deleteTicket(acme, priya, (await typedIn("Deleted umbrella")).id);
    expect(await found("umbrella")).toEqual([]);
    await typedIn("His umbrella");
    expect(await found("umbrella")).toEqual(["His umbrella"]);
  });

  it("has the last updated first, by what the customer can see, 20 at a time", async () => {
    const first = await typedIn("Kettle 1");
    for (let n = 2; n <= 21; n++) {
      later();
      await typedIn(`Kettle ${n}`);
    }
    await typedIn("Cups");
    later();
    await add(first, { kind: "note", body: "Ask the warehouse" });
    const some = await myRequests(tom, { q: "kettle" });
    expect(some.requests.map(({ subject }) => subject)).toEqual(Array.from({ length: 20 }, (_, i) => `Kettle ${21 - i}`));
    expect(some.showMore).toBe(40);
    const all = await myRequests(tom, { q: "kettle", show: "40" });
    expect(all.requests).toHaveLength(21);
    expect(all.showMore).toBeNull();
  });
});

describe("choosing a status", () => {
  beforeEach(async () => {
    for (const status of ["new", "open", "on_hold", "pending", "solved"]) {
      const made = await typedIn(`Kettle ${status}`);
      if (status !== "new") await change(made, "status", status);
      later();
    }
    // Nothing in the app closes a ticket yet.
    await acme.update(ticket).set({ status: "closed" }).where(eq(ticket.id, (await typedIn("Cups closed")).id));
  });

  it.each([
    ["open", ["Kettle on_hold", "Kettle open", "Kettle new"]],
    ["awaiting-reply", ["Kettle pending"]],
    ["solved", ["Cups closed", "Kettle solved"]],
  ])("shows those the customer reads as %s", async (status, shown) => {
    expect(await subjects(tom, { status })).toEqual(shown);
  });

  it("narrows a search too, one by its reference as well", async () => {
    expect(await found("kettle", "solved")).toEqual(["Kettle solved"]);
    expect(await found("cups", "open")).toEqual([]);
    const { number } = (await myRequests(tom, { q: "pending" })).requests[0];
    expect(await found(`#${number}`, "awaiting-reply")).toEqual(["Kettle pending"]);
    expect(await found(`#${number}`, "solved")).toEqual([]);
  });

  it.each([undefined, "", "all", "pending", "toString"])("shows every status for %j", async (status) => {
    expect(await subjects(tom, { status })).toHaveLength(6);
  });
});

describe("the page's address", () => {
  it("keeps the search, the status and how many show, and leaves out what is as usual", () => {
    expect(requestsHref(requestsView({}))).toBe("/portal");
    const href = requestsHref(requestsView({ q: "  kett   lid ", status: "awaiting-reply", show: "40" }));
    expect(href).toBe("/portal?q=kett+lid&status=awaiting-reply&show=40");
    expect(requestsHref(requestsView(Object.fromEntries(new URL(href, "https://acme.test").searchParams)))).toBe(href);
  });
});

it.each<[RequestsAsked, string]>([
  [{}, "You haven't sent a request yet."],
  [{ status: "open" }, "No open requests."],
  [{ status: "awaiting-reply" }, "No requests awaiting your reply."],
  [{ status: "solved" }, "No solved requests."],
  [{ q: " kettel " }, 'No requests match "kettel".'],
  [{ q: "kettel", status: "solved" }, 'No requests match "kettel".'],
])("explains an empty list: %j", (asked, line) => {
  expect(nothingIn(requestsView(asked))).toBe(line);
});

it("tells a screen reader how many a search found", () => {
  expect([requestsFoundLine(0, false), requestsFoundLine(1, false), requestsFoundLine(2, false), requestsFoundLine(20, true)]).toEqual([
    "No requests found",
    "1 request found",
    "2 requests found",
    "More than 20 requests found",
  ]);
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
        { id: expect.any(String), by: "you", name: "You", body: "About: Cracked kettle lid", at: times[0], files: [], leftOut: [] },
        { id: expect.any(String), by: "staff", name: "Priya · Acme Support", body: "Could you send a photo?", at: times[1], files: [], leftOut: [] },
        { id: expect.any(String), by: "cc", name: "Sam Lee", body: "I have one.", at: times[2], files: [], leftOut: [] },
        { id: expect.any(String), by: "cc", name: "ana@example.com", body: "So do I.", at: times[3], files: [], leftOut: [] },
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

describe("a request's files", () => {
  const DAY = 24 * 60 * MINUTE;
  /** The files on each message of his request. */
  const filesOf = async (of: Made, reader = tom) => (await page(of, reader)).messages.map((message) => message.files);
  /** What the store answers at a link, now unless another time is given. */
  const opened = (link: string | null, at = new Date()) => readLocalFile(files.store, new Request(new URL(link!, "http://localhost")), at);

  it("are under their own message, whoever sent it, in order", async () => {
    const lid = await typedIn("Lid", { attach: ["lid.png", "invoice.pdf"] });
    later();
    await add(lid, { kind: "reply", body: "Here it is.", status: "open" }, { files: await attached("how-to.pdf") });
    await copyIn(lid, "sam@example.com");
    later();
    await byEmail("Re: lid", { from: "sam@example.com", name: "Sam Lee", answers: lid, attach: ["mine.jpg"] });
    later();
    await byEmail("Re: lid", { answers: lid });

    const file = (name: string, picture: boolean) => ({ id: expect.any(String), name, size: contentOf(name).length, picture });
    expect(await filesOf(lid)).toEqual([[file("lid.png", true), file("invoice.pdf", false)], [file("how-to.pdf", false)], [file("mine.jpg", true)], []]);
    for (const { id, name } of (await filesOf(lid)).flat()) {
      expect(Buffer.from(await (await opened(await openFile(tom, files, id))).arrayBuffer()), name).toEqual(bytes(contentOf(name)));
    }
  });

  it("open as a picture, or download, by a link that works for 5 minutes", async () => {
    const [[lid, invoice]] = await filesOf(await typedIn("Lid", { attach: ["lid.png", "invoice.pdf"] }));
    expect((await opened(await openFile(tom, files, lid.id))).headers.get("content-disposition")).toMatch(/^inline/);
    const link = await openFile(tom, files, invoice.id);
    expect((await opened(link)).headers.get("content-disposition")).toMatch(/^attachment; filename="invoice\.pdf"/);
    expect((await opened(link, new Date(Date.now() + 6 * MINUTE))).status).toBe(403);
  });

  it("still open when they are older than an email's file links", async () => {
    const [[invoice]] = await filesOf(await typedIn("Lid", { attach: ["invoice.pdf"] }));
    vi.setSystemTime(Date.now() + 300 * DAY);
    expect((await opened(await openFile(tom, files, invoice.id))).status).toBe(200);
  });

  it("don't open when they are on an internal note, on his own request too", async () => {
    const lid = await typedIn("Lid", { attach: ["invoice.pdf"] });
    await add(lid, { kind: "note", body: "For us" }, { files: await attached("secret.pdf") });
    const [secret] = await acme.select().from(ticketFile).where(eq(ticketFile.name, "secret.pdf"));
    expect(await openFile(tom, files, secret.id)).toBeNull();
  });

  it("open for the customer the request now belongs to, and no longer for the one before", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid", { attach: ["invoice.pdf"] });
    const [[invoice]] = await filesOf(lid);
    await changeCustomer(acme, priya, lid.id, { customerId: await idOf("sam@example.com") }, { main, workspace: by.workspace, keepAsCc: true });
    expect(await openFile(tom, files, invoice.id)).toBeNull();
    expect(await filesOf(lid, sam)).toEqual([[invoice]]);
    expect((await opened(await openFile(sam, files, invoice.id))).status).toBe(200);
  });

  it("open again once a deleted request is restored", async () => {
    const lid = await typedIn("Lid", { attach: ["invoice.pdf"] });
    const [[invoice]] = await filesOf(lid);
    await deleteTicket(acme, priya, lid.id);
    expect(await openFile(tom, files, invoice.id)).toBeNull();
    await restoreTicket(acme, priya, lid.id);
    expect(await openFile(tom, files, invoice.id)).not.toBeNull();
  });

  it.each(["", "nothing", "1", "../secret", "0".repeat(36)])("takes %j for no file at all", async (id) => {
    await typedIn("Lid", { attach: ["invoice.pdf"] });
    expect(await openFile(tom, files, id)).toBeNull();
  });

  it("that weren't kept are named under their message, with why", async () => {
    const [message] = (await page(await byEmail("Lid", { attach: ["lid.png", "order.zip"] }))).messages;
    expect(message.files).toMatchObject([{ name: "lid.png" }]);
    expect(message.leftOut).toEqual([{ name: "order.zip", reason: "type" }]);
    expect(leftOutLine([{ name: "unboxing.mov", reason: "size" }, ...message.leftOut], "customer")).toBe("Left out: unboxing.mov (over 50 MB), order.zip (that type of file isn't allowed)");
  });

  it("that weren't kept because storage was full don't say so to the customer", () => {
    expect(leftOutLine([{ name: "lid.jpg", reason: "storage" }], "customer")).toBe("Left out: lid.jpg (it couldn't be attached)");
    expect(leftOutLine([{ name: "lid.jpg", reason: "storage" }], "staff")).toBe("Left out: lid.jpg (your file storage is full)");
  });
});

it("shows nothing of an internal note, a file on it or a history line, in the list or on the page", async () => {
  const lid = await typedIn("Lid");
  await add(lid, { kind: "note", body: "Secret: he always complains" }, { files: await attached("secret.pdf") });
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
  const portalFunctions: Record<keyof typeof portal | "myRequests, searching", { ask: (reference: string) => Promise<unknown>; his: unknown; refused: unknown }> = {
    myRequests: {
      ask: async (reference) => (await myRequests(tom, { show: "1000" })).requests.filter(({ number }) => String(number) === reference),
      his: [expect.objectContaining({ subject: "His" })],
      refused: [],
    },
    "myRequests, searching": {
      ask: async (reference) => (await myRequests(tom, { q: `#${reference}`, show: "1000" })).requests,
      his: [expect.objectContaining({ subject: "His" })],
      refused: [],
    },
    openRequest: { ask: (reference) => openRequest(tom, reference), his: expect.objectContaining({ subject: "His" }), refused: null },
    openFile: { ask: async (reference) => openFile(tom, files, await fileOn(reference)), his: expect.stringContaining("/api/file-store?"), refused: null },
  };

  const NEVER = "4040";
  /** Each request here has a file. */
  const attach = ["paper.pdf"];
  /** The file on the request with this reference. */
  async function fileOn(reference: string): Promise<string> {
    if (reference === NEVER) return randomUUID();
    const [{ id }] = await acme.select({ id: ticketFile.id }).from(ticketFile).innerJoin(ticket, eq(ticket.id, ticketFile.ticketId)).where(eq(ticket.number, Number(reference)));
    return id;
  }

  /** Requests that aren't Tom's to see, each by its reference. */
  const cases: [string, () => Promise<string>][] = [
    ["another customer's", async () => String((await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz", attach })).number)],
    [
      "a deleted one",
      async () => {
        const lid = await typedIn("Lid", { attach });
        await deleteTicket(acme, priya, lid.id);
        return String(lid.number);
      },
    ],
    ["one that never existed", async () => NEVER],
    [
      "one he is only copied in on",
      async () => {
        const hers = await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz", attach });
        await copyIn(hers, "tom@example.com");
        await byEmail("Re: hers", { answers: hers });
        return String(hers.number);
      },
    ],
  ];

  it("has every function of the portal in its table", () => {
    expect(Object.keys(portalFunctions)).toEqual(expect.arrayContaining(Object.keys(portal)));
  });

  describe.each(Object.entries(portalFunctions))("%s", (_, { ask, his, refused }) => {
    it("answers about his own", async () => {
      expect(await ask(String((await typedIn("His", { attach })).number))).toEqual(his);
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
    const atAcme = await typedIn("At Acme", { attach });
    await typedIn("At Bolt", { db: bolt });
    expect(await subjects()).toEqual(["At Acme"]);
    expect(await subjects(there)).toEqual(["At Bolt"]);
    expect(await page(atAcme)).toMatchObject({ subject: "At Acme" });
    // Who they are at one is nobody at the other.
    expect(await myRequests({ db: bolt, customer: tom.customer })).toEqual({ requests: [], showMore: null });
    expect(await openRequest({ db: bolt, customer: tom.customer }, "1")).toBeNull();
    const boltsFiles = testFiles("w-bolt", { store: files.store });
    expect(await openFile(there, boltsFiles, await fileOn(String(atAcme.number)))).toBeNull();
  });
});
