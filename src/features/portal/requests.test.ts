// What a signed-in customer sees of their requests (#518, docs/requirements/later/portal.md), through the portal's interface. Customers,
// logins and tickets are made through the modules that make them. Real Postgres (PGlite, in memory) and a clock the test moves.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, heldMessage, message, outgoingEmail, supportAddress, ticket, ticketCc, ticketFile, user } from "@/db/workspace-schema";
import { send } from "@/features/customer-email/customer-email";
import { deleteExpiredHeldMessages, deleteHeldMessage, heldList, liftSuspension, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signUp, type SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { suspendCustomer } from "@/features/customers/customers";
import { leftOutLine } from "@/features/files/file-rules";
import { sortIncoming, storingFiles } from "@/features/files/incoming-files";
import { addCc, removeCc } from "@/features/tickets/ccs";
import { place, type EmailMessage } from "@/features/tickets/place";
import { deleteTicket, restoreTicket } from "@/features/tickets/deleted-tickets";
import { reopenUndelivered } from "@/features/tickets/email-answers";
import { createTicket } from "@/features/tickets/new-ticket";
import { getTicket } from "@/features/tickets/open-ticket";
import { makeSampleTicket } from "@/features/tickets/sample-ticket";
import { addMessage, changeCustomer, changeTicket, type NewMessage, type TicketChange } from "@/features/tickets/staff-changes";
import { NOT_CHECKED, NOT_TICKED, STAND_IN_PASS, type BotCheckResult } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { readLocalFile } from "@/lib/local-file-store";
import { acme, bolt, cleanAcmeEachTest, main, PRIYA, regionDbs } from "@/test/acme";
import { testBrowser } from "@/test/browser";
import { testChatNowMail } from "@/test/chatnow-emails";
import { emailsIn, testSender, type TestSender } from "@/test/customer-emails";
import { bytes, CONTENT, testFiles, upload } from "@/test/files";
import * as portal from "./requests";
import { checkRequestUpload, copySomeoneIn, markAsSolved, openFile, openRequest, replyToRequest, sendNewRequest, startRequestUpload, type NewRequestInput, type PortalCustomer } from "./requests";
import { nothingIn, requestsFoundLine, requestsHref, requestsView, type RequestsAsked } from "./requests-view";

const start = new Date("2027-01-04T09:00:00Z");
const MINUTE = 60_000;

const priya = { staffId: "u-priya", role: "owner", staff: [{ id: "u-priya", name: "Priya Shah" }] };
const files = testFiles("w-acme");
const noFiles = { ...files, chosen: [] };

let by: TestSender;
let tom: PortalCustomer;

/** A minute passes, and it is this time. */
function later(): Date {
  vi.setSystemTime(Date.now() + MINUTE);
  return new Date();
}

cleanAcmeEachTest({ staff: [{ ...PRIYA, firstName: "Priya", surname: "Shah" }], bolt: { staff: [PRIYA] } });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  by = testSender(acme);
  tom = await signedInAs("Tom", "Baker");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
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
      solvedByYou: false,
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

/** Tom answers on the page of his request, as it stands now. */
const answer = (on: Made, body = "Any news?", reader = tom) => replyToRequest(reader, noFiles, String(on.number), body);
/** What staff have on the ticket: its status, its customer's messages, and its history in short. */
async function forStaff({ id }: Made) {
  const { status, thread } = (await getTicket(acme, id))!;
  return {
    status,
    wrote: thread.flatMap((entry) => (entry.kind === "message" && entry.type === "customer" ? [entry] : [])),
    changes: thread.flatMap((entry) => (entry.kind === "changed" ? [[entry.customer, entry.from, entry.to]] : [])),
  };
}

describe("a reply on a request's page", () => {
  it("is on the page at once, headed You, and on the ticket with nothing that says how it came", async () => {
    const lid = await byWebForm("Lid");
    const at = later();
    expect(await answer(lid, "  Any news?\r\nIt was due on Monday. ")).toMatchObject({ ok: true });
    expect((await page(lid)).messages.at(-1)).toMatchObject({ by: "you", name: "You", body: "Any news?\nIt was due on Monday.", at });
    const { wrote } = await forStaff(lid);
    expect(wrote).toMatchObject([
      { body: "About: Lid", fromPortal: false },
      { body: "Any news?\nIt was due on Monday.", addedBy: null, byEmail: false, writtenTo: null, cc: null, fromPortal: true, at },
    ]);
  });

  it.each(["pending", "on_hold", "solved"])("opens a ticket that is %s again, with the line an emailed reply writes", async (status) => {
    const [mailed, answered] = [await typedIn("By email"), await typedIn("In the portal")];
    for (const made of [mailed, answered]) await change(made, "status", status);
    later();
    await byEmail("Re: lid", { answers: mailed });
    await answer(answered);
    const after = await forStaff(answered);
    expect(after).toMatchObject({ status: "open", changes: [[null, "new", status], ["Tom Baker", status, "open"]] });
    expect(after.changes).toEqual((await forStaff(mailed)).changes);
    expect((await page(answered)).status).toBe("open");
  });

  it.each(["new", "open"])("leaves one that is %s as it is, with no line", async (status) => {
    const lid = await typedIn("Lid");
    if (status !== "new") await change(lid, "status", status);
    const before = await forStaff(lid);
    await answer(lid);
    expect(await forStaff(lid)).toMatchObject({ status, changes: before.changes });
  });

  it("is emailed to the staff who asked for that, and nothing goes to the customer", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
    const lid = await typedIn("Lid");
    await acme.update(user).set({ ticketEmails: true });
    const [mails, recorded] = [by.mails.length, await acme.$count(outgoingEmail)];
    const result = await answer(lid, "Any news?");
    if (!result.ok || !result.placed) throw new Error("Not placed");
    expect(result.placed).toMatchObject({ joined: true, receipt: null, news: { kind: "customer_reply", by: null } });
    const staffMail = testChatNowMail(regionDbs);
    await sendTicketNews({ chatNow: staffMail.chatNow, main, db: acme, workspace: by.workspace }, result.placed.news);
    expect(staffMail.mails).toMatchObject([{ to: "priya@example.com", subject: `Tom Baker replied on #${lid.number}: Lid` }]);
    expect(staffMail.mails[0].text).toContain("Any news?");
    expect([by.mails.length, await acme.$count(outgoingEmail)]).toEqual([mails, recorded]);
  });

  it.each([
    ["", "Enter a reply"],
    [" \r\n ", "Enter a reply"],
    ["x".repeat(20_001), "Keep it under 20,000 characters"],
  ])("is refused when it is empty or too long (%#), and changes nothing", async (body, error) => {
    const lid = await typedIn("Lid");
    await change(lid, "status", "solved");
    const before = await getTicket(acme, lid.id);
    expect(await answer(lid, body)).toEqual({ ok: false, error });
    expect(await getTicket(acme, lid.id)).toEqual(before);
  });

  it("may have 20,000 characters, each line break counted once", async () => {
    const lid = await typedIn("Lid");
    expect(await answer(lid, `${"x".repeat(19_998)}\r\nx`)).toMatchObject({ ok: true });
  });
});

describe("a suspended customer's reply on a request's page", () => {
  const DAY = 24 * 60 * MINUTE;
  const held = async () => (await heldList(acme, priya, undefined))!.rows;
  const suspendTom = async () => expect(await suspendCustomer(acme, priya, tom.customer.id)).toMatchObject({ ok: true });
  /** His request, Solved, and then he is suspended. */
  async function solvedThenSuspended(subject = "Lid") {
    const lid = await typedIn(subject);
    await change(lid, "status", "solved");
    await suspendTom();
    return lid;
  }

  it("is held for 14 days, which nothing tells them, and the ticket stays as it was", async () => {
    const lid = await solvedThenSuspended();
    const before = [await getTicket(acme, lid.id), await page(lid), await myRequests(tom)];
    later();
    expect(await answer(lid)).toEqual({ ok: true, placed: null });
    expect([await getTicket(acme, lid.id), await page(lid), await myRequests(tom)]).toEqual(before);
    const [row, ...others] = await held();
    expect(others).toEqual([]);
    expect(row).toMatchObject({ subject: "Lid", senderName: "Tom Baker", senderEmail: "tom@example.com", reason: "suspended_customer", daysLeft: 14 });
    expect(await openHeldMessage(acme, priya, row.id)).toMatchObject({ state: "held", message: { body: "Any news?", byEmail: false, fromPortal: true } });
  });

  it("is refused when it is empty, as anyone's is", async () => {
    const lid = await solvedThenSuspended();
    expect(await answer(lid, " ")).toEqual({ ok: false, error: "Enter a reply" });
    expect(await held()).toEqual([]);
  });

  it("joins its ticket by Make a ticket, at the time it was sent, and opens it again", async () => {
    const lid = await solvedThenSuspended();
    const sentAt = later();
    await answer(lid);
    later();
    const [{ id }] = await held();
    expect(await ticketFromHeldMessage(acme, files, priya, id)).toMatchObject({ ok: true, ticketId: lid.id, receipt: null, news: { kind: "customer_reply", by: "u-priya" } });
    const after = await forStaff(lid);
    expect(after).toMatchObject({ status: "open", changes: [[null, "new", "solved"], ["Tom Baker", "solved", "open"]] });
    expect(after.wrote.at(-1)).toMatchObject({ body: "Any news?", at: sentAt, fromPortal: true });
    expect((await page(lid)).messages.at(-1)).toMatchObject({ by: "you", body: "Any news?" });
    expect(await held()).toEqual([]);
  });

  it("is let through with their others when the suspension is lifted, the oldest first", async () => {
    const [lid, cups] = [await typedIn("Lid"), await typedIn("Cups")];
    await suspendTom();
    for (const [on, body] of [[lid, "One"], [cups, "Two"], [lid, "Three"]] as const) {
      later();
      await answer(on, body);
    }
    later();
    const lifted = await liftSuspension(acme, files, priya, tom.customer.id);
    if (!lifted.ok) throw new Error(`Refused: ${lifted.status}`);
    expect(lifted.placed.map(({ ticketId, joined, receipt }) => [ticketId, joined, receipt])).toEqual([[lid.id, true, null], [cups.id, true, null], [lid.id, true, null]]);
    expect((await page(lid)).messages.map(({ body }) => body)).toEqual(["About: Lid", "One", "Three"]);
    expect((await page(cups)).messages.map(({ body }) => body)).toEqual(["About: Cups", "Two"]);
  });

  it("joins its ticket when staff changed the customer's address meanwhile", async () => {
    const lid = await solvedThenSuspended();
    await answer(lid);
    await acme.update(customer).set({ email: "thomas@example.com" }).where(eq(customer.id, tom.customer.id));
    expect(await ticketFromHeldMessage(acme, files, priya, (await held())[0].id)).toMatchObject({ ticketId: lid.id });
  });

  // As a held email that answers such a ticket.
  it.each<[string, (lid: Made) => Promise<unknown>]>([
    ["was deleted", (lid) => deleteTicket(acme, priya, lid.id)],
    [
      "belongs to someone else by then",
      async (lid) => {
        await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
        await changeCustomer(acme, priya, lid.id, { customerId: await idOf("ana@example.com") }, { main, workspace: by.workspace, keepAsCc: false });
      },
    ],
  ])("becomes a ticket of its own, which says what it answered, when its ticket %s", async (_, happens) => {
    const lid = await solvedThenSuspended();
    await answer(lid);
    await happens(lid);
    const made = await ticketFromHeldMessage(acme, files, priya, (await held())[0].id);
    if (!made.ok || !made.ticketId) throw new Error("Not made");
    expect(made).toMatchObject({ receipt: null, news: { kind: "new_ticket" } });
    expect(made.ticketId).not.toBe(lid.id);
    const own = (await getTicket(acme, made.ticketId))!;
    expect(own).toMatchObject({ subject: "Lid", status: "new", customer: { email: "tom@example.com" } });
    expect(own.thread).toMatchObject([
      { kind: "message", body: "Any news?", fromPortal: true },
      { kind: "created", customer: "Tom Baker" },
      { kind: "in_reply_to", ticket: { number: lid.number } },
      { kind: "let_through", actorId: "u-priya" },
    ]);
  });

  it("is gone once staff delete it, or its 14 days are up", async () => {
    const lid = await solvedThenSuspended();
    await answer(lid, "One");
    await deleteHeldMessage(acme, files, priya, (await held())[0].id);
    expect(await held()).toEqual([]);
    await answer(lid, "Two");
    vi.setSystemTime(Date.now() + 14 * DAY);
    expect(await held()).toEqual([]);
    expect(await deleteExpiredHeldMessages(acme, files)).toBe(1);
    expect((await page(lid)).messages.map(({ body }) => body)).toEqual(["About: Lid"]);
  });
});

/** Tom fills in New request and presses "Send request". box: what the bot check says of his box. */
const ask = (more: Partial<NewRequestInput & { botCheck: string }> = {}, box: BotCheckResult = "passed") =>
  sendNewRequest(tom, { main, workspace: by.workspace, files, ip: null, botCheck: async () => box }, { cc: "", subject: "Cracked kettle lid", message: "It broke on Monday.", botCheck: STAND_IN_PASS, ...more });
/** The same, for one that became a ticket. */
async function asked(more?: Partial<NewRequestInput>) {
  const result = await ask(more);
  if (!result.ok || !result.placed) throw new Error(`Not placed: ${JSON.stringify(result)}`);
  return { ...result.placed, id: result.placed.ticketId };
}
/** What there is at all: nothing may be added by a request that is refused. */
const all = () => Promise.all([ticket, message, heldMessage, outgoingEmail, customer].map((table) => acme.$count(table)));

describe("a new request", () => {
  it("is first in My requests, as Open, with its message on its page", async () => {
    await typedIn("Cups");
    const at = later();
    const made = await asked({ subject: " Cracked kettle lid ", message: " It broke.\r\nOn Monday. " });
    expect((await myRequests(tom)).requests).toMatchObject([{ number: made.number, subject: "Cracked kettle lid", status: "open", lastUpdate: at }, { subject: "Cups" }]);
    expect((await page(made)).messages).toMatchObject([{ by: "you", body: "It broke.\nOn Monday.", at }]);
  });

  it("is a New ticket that nobody has yet, and nothing on it says how it came", async () => {
    const made = await asked();
    const found = (await getTicket(acme, made.id))!;
    expect(found).toMatchObject({ number: made.number, status: "new", priority: "normal", assigneeId: null, customer: { name: "Tom Baker", email: "tom@example.com" } });
    expect(found.thread).toMatchObject([
      { kind: "message", type: "customer", addedBy: null, byEmail: false, fromPortal: true },
      { kind: "created", customer: "Tom Baker" },
    ]);
    expect(found.thread).toHaveLength(2);
  });

  it("gets the usual receipt and no email to confirm, and an emailed reply to the receipt joins it", async () => {
    const mails = by.mails.length;
    const made = await asked();
    expect(await send(by, made.receipt as Exclude<typeof made.receipt, null>)).toBe(true);
    expect(by.mails.slice(mails)).toMatchObject([{ from: expect.stringMatching(/^Acme Support </), to: "tom@example.com", subject: `Cracked kettle lid [#${made.number}]` }]);
    const { mailMessageId } = (await acme.select().from(outgoingEmail).where(eq(outgoingEmail.ticketId, made.id)))[0];
    const asTicket = { name: "Tom Baker", subject: "Re: Cracked kettle lid", body: "Any news?" };
    const answered = await placed({ by: "email", from: { address: "tom@example.com", name: null }, mailMessageId: "<re@example.com>", writtenTo: null, copied: [], asTicket, answers: { tickets: { mailMessageIds: [mailMessageId], numbers: [] }, reply: "Any news?", asTicket } });
    expect(answered.id).toBe(made.id);
  });

  it("is made past the day's 200 automatic emails too, without the receipt", async () => {
    await emailsIn(acme, "sent", 200, { kind: "confirm" });
    const made = await asked();
    expect(made.receipt).toMatchObject({ refused: "limit" });
    expect(await subjects()).toEqual(["Cracked kettle lid"]);
  });

  it("is emailed to the staff who asked for that", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
    await acme.update(user).set({ ticketEmails: true });
    const made = await asked();
    expect(made.news).toMatchObject({ kind: "new_ticket", by: null });
    const staffMail = testChatNowMail(regionDbs);
    await sendTicketNews({ chatNow: staffMail.chatNow, main, db: acme, workspace: by.workspace }, made.news);
    expect(staffMail.mails).toMatchObject([{ to: "priya@example.com" }]);
    expect(staffMail.mails[0].text).toContain("It broke on Monday.");
    expect(staffMail.mails[0].text).not.toMatch(/portal|web form/i);
  });

  it.each<[string, Parameters<typeof ask>[0], object]>([
    ["nothing filled in", { subject: " ", message: " \r\n ", botCheck: "" }, { subject: "Enter a subject", message: "Enter a message", botCheck: NOT_TICKED }],
    ["a long subject", { subject: "x".repeat(251) }, { subject: "Use 250 characters or fewer" }],
    ["a long message", { message: "x".repeat(20_001) }, { message: "Keep it under 20,000 characters" }],
    ["an unticked box", { botCheck: "" }, { botCheck: NOT_TICKED }],
  ])("is refused for %s, each mistake by name, and nothing is saved", async (_, more, fieldErrors) => {
    const before = await all();
    expect(await ask(more)).toEqual({ ok: false, fieldErrors });
    expect(await all()).toEqual(before);
  });

  it("may have 250 and 20,000 characters, each line break counted once", async () => {
    expect(await ask({ subject: "x".repeat(250), message: `${"x".repeat(19_998)}\r\nx` })).toMatchObject({ ok: true });
  });

  it("is refused when the bot check is, or can't be made, and nothing is saved", async () => {
    const before = await all();
    expect(await ask({}, "refused")).toEqual({ ok: false, fieldErrors: { botCheck: NOT_TICKED } });
    expect(await ask({}, "unreachable")).toEqual({ ok: false, problem: NOT_CHECKED });
    expect(await all()).toEqual(before);
  });

  it("asks the bot check only once the fields are right", async () => {
    const botCheck = vi.fn(async () => "passed" as const);
    const send = (subject: string) => sendNewRequest(tom, { main, workspace: by.workspace, files, ip: "203.0.113.7", botCheck }, { cc: "", subject, message: "Hi", botCheck: "token" });
    await send("");
    expect(botCheck).not.toHaveBeenCalled();
    await send("Lid");
    expect(botCheck.mock.calls).toEqual([["token", "203.0.113.7"]]);
  });
});

describe("the CC field on a new request", () => {
  const ccsOn = async ({ id }: Made) => {
    const { ccs, thread } = (await getTicket(acme, id))!;
    return { ccs: ccs.map(({ email }) => email), copied: thread.flatMap((entry) => (entry.kind === "copied_in" ? [[entry.customer, ...entry.ccs]] : [])) };
  };

  it("copies in everyone named there, in order, with a history line for each, and emails them nothing", async () => {
    await typedIn("Hers", { email: "sam@example.com", name: "Sam Lee" });
    const mails = by.mails.length;
    const made = await asked({ cc: " Sam@Example.com ,ana@example.com,, sam@example.com, " });
    expect(await ccsOn(made)).toEqual({ ccs: ["sam@example.com", "ana@example.com"], copied: [["Tom Baker", "Sam Lee"], ["Tom Baker", "ana@example.com"]] });
    expect((await page(made)).copiedIn).toEqual(["sam@example.com", "ana@example.com"]);
    await send(by, made.receipt as Exclude<typeof made.receipt, null>);
    expect(by.mails.slice(mails).map(({ to, cc }) => [to, cc])).toEqual([["tom@example.com", undefined]]);
  });

  it("may be empty", async () => {
    expect(await ccsOn(await asked({ cc: " , " }))).toEqual({ ccs: [], copied: [] });
  });

  it.each<[string, string, string, (() => Promise<unknown>)?]>([
    ["one that isn't an address", "sam@example.com, ana@", "Enter a valid email address: ana@"],
    ["two without a comma between them", "sam@example.com ana@example.com", "Enter a valid email address: sam@example.com ana@example.com"],
    ["their own", "Tom@example.com", "That's your own address: tom@example.com"],
    ["a staff member's", "sam@example.com, priya@example.com", "That address can't be copied in: priya@example.com"],
    ["one of the business's own", "acme@mail.chatnow.help", "That address can't be copied in: acme@mail.chatnow.help"],
    ["the sample customer's", "sample.customer@example.com", "That address can't be copied in: sample.customer@example.com"],
    ["a suspended customer's", "ana@example.com", "That address can't be copied in: ana@example.com", async () => {
      await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
      await suspendCustomer(acme, priya, await idOf("ana@example.com"));
    }],
    ["an eleventh", Array.from({ length: 11 }, (_, n) => `cc${n}@example.com`).join(","), "A request can have at most 10 people copied in"],
  ])("refuses %s by name, and nothing is saved or sent", async (_, cc, error, first) => {
    await first?.();
    const before = await all();
    const botCheck = vi.fn(async () => "passed" as const);
    const sent = sendNewRequest(tom, { main, workspace: by.workspace, files, ip: null, botCheck }, { cc, subject: "Lid", message: "Hi", botCheck: "token" });
    expect(await sent).toEqual({ ok: false, fieldErrors: { cc: error } });
    expect(botCheck).not.toHaveBeenCalled();
    expect(await all()).toEqual(before);
  });

  it("takes 10 people, one of them named twice", async () => {
    const ten = Array.from({ length: 10 }, (_, n) => `cc${n}@example.com`);
    expect((await ccsOn(await asked({ cc: [...ten, ten[0]].join(", ") }))).ccs).toEqual(ten);
  });

  it("is refused together with the other fields", async () => {
    expect(await ask({ cc: "ana@", subject: "", botCheck: "" })).toEqual({ ok: false, fieldErrors: { cc: "Enter a valid email address: ana@", subject: "Enter a subject", botCheck: NOT_TICKED } });
  });
});

describe("a suspended customer's new request", () => {
  const DAY = 24 * 60 * MINUTE;
  const held = async () => (await heldList(acme, priya, undefined))!.rows;
  beforeEach(async () => {
    expect(await suspendCustomer(acme, priya, tom.customer.id)).toMatchObject({ ok: true });
  });

  it("is held for 14 days, with no ticket, receipt or email to staff", async () => {
    const before = await all();
    expect(await ask()).toEqual({ ok: true, placed: null });
    const [tickets, messages, heldBefore, ...rest] = before;
    expect(await all()).toEqual([tickets, messages, heldBefore + 1, ...rest]);
    const [row] = await held();
    expect(row).toMatchObject({ subject: "Cracked kettle lid", senderName: "Tom Baker", senderEmail: "tom@example.com", reason: "suspended_customer", daysLeft: 14 });
    expect(await openHeldMessage(acme, priya, row.id)).toMatchObject({ state: "held", message: { body: "It broke on Monday.", byEmail: false, fromPortal: true } });
    vi.setSystemTime(Date.now() + 14 * DAY);
    expect(await held()).toEqual([]);
  });

  it("is refused for the same mistakes as anyone's", async () => {
    expect(await ask({ subject: "" })).toEqual({ ok: false, fieldErrors: { subject: "Enter a subject" } });
    expect(await ask({}, "refused")).toEqual({ ok: false, fieldErrors: { botCheck: NOT_TICKED } });
    expect(await held()).toEqual([]);
  });

  it("becomes a New ticket by Make a ticket, at the time it was sent, without its receipt while they are suspended", async () => {
    const sentAt = later();
    await ask();
    later();
    const made = await ticketFromHeldMessage(acme, files, priya, (await held())[0].id);
    if (!made.ok || !made.ticketId) throw new Error("Not made");
    expect(made).toMatchObject({ receipt: { refused: "suspended" }, news: { kind: "new_ticket", by: "u-priya" } });
    const found = (await getTicket(acme, made.ticketId))!;
    expect(found).toMatchObject({ subject: "Cracked kettle lid", status: "new", assigneeId: null, createdAt: sentAt, customer: { email: "tom@example.com" } });
    expect(found.thread).toMatchObject([
      { kind: "message", body: "It broke on Monday.", at: sentAt, fromPortal: true },
      { kind: "created", customer: "Tom Baker", at: sentAt },
      { kind: "let_through", actorId: "u-priya" },
    ]);
    expect(await held()).toEqual([]);
  });

  it("keeps who it copies in, who are on its ticket once it is let through, and nobody before", async () => {
    await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
    const people = await acme.$count(customer);
    await ask({ cc: "sam@example.com, ana@example.com" });
    expect(await acme.$count(customer)).toBe(people);
    const letThroughAt = later();
    const made = await ticketFromHeldMessage(acme, files, priya, (await held())[0].id);
    if (!made.ok || !made.ticketId) throw new Error("Not made");
    const { ccs, thread } = (await getTicket(acme, made.ticketId))!;
    expect(ccs.map(({ email }) => email)).toEqual(["sam@example.com", "ana@example.com"]);
    expect(thread.filter((entry) => entry.kind === "copied_in")).toMatchObject([
      { customer: "Tom Baker", ccs: ["sam@example.com"], at: letThroughAt },
      { customer: "Tom Baker", ccs: ["Ana Diaz"], at: letThroughAt },
    ]);
  });

  it("keeps who it copies in when the suspension is lifted, but for one who can't be a CC by then", async () => {
    await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
    await ask({ cc: "sam@example.com, ana@example.com" });
    await suspendCustomer(acme, priya, await idOf("ana@example.com"));
    later();
    const lifted = await liftSuspension(acme, files, priya, tom.customer.id);
    if (!lifted.ok) throw new Error(`Refused: ${lifted.status}`);
    expect((await getTicket(acme, lifted.placed[0].ticketId))!.ccs.map(({ email }) => email)).toEqual(["sam@example.com"]);
  });

  it("is refused for an address in CC that can't be copied in, and isn't held", async () => {
    expect(await ask({ cc: "priya@example.com" })).toEqual({ ok: false, fieldErrors: { cc: "That address can't be copied in: priya@example.com" } });
    expect(await held()).toEqual([]);
  });

  it("is let through with the rest when the suspension is lifted, the oldest first, with its receipt", async () => {
    await ask({ subject: "One" });
    later();
    await ask({ subject: "Two" });
    later();
    const lifted = await liftSuspension(acme, files, priya, tom.customer.id);
    if (!lifted.ok) throw new Error(`Refused: ${lifted.status}`);
    const mails = by.mails.length;
    for (const { receipt } of lifted.placed) expect(await send(by, receipt as Exclude<typeof receipt, null>)).toBe(true);
    const [one, two] = lifted.placed.map(({ number }) => number);
    expect(two).toBe(one + 1);
    expect(by.mails.slice(mails).map(({ subject }) => subject)).toEqual([`One [#${one}]`, `Two [#${two}]`]);
    expect(await subjects()).toEqual(["Two", "One"]);
  });

  it("is still theirs when staff changed their address meanwhile", async () => {
    await ask();
    await acme.update(customer).set({ email: "thomas@example.com" }).where(eq(customer.id, tom.customer.id));
    await ticketFromHeldMessage(acme, files, priya, (await held())[0].id);
    expect(await subjects()).toEqual(["Cracked kettle lid"]);
  });
});

describe("Mark as solved", () => {
  const solve = (on: Made, reader = tom) => markAsSolved(reader, String(on.number));
  /** The lines of the ticket's history, as staff have them, after the one that made it. */
  const lines = async ({ id }: Made) => (await getTicket(acme, id))!.thread.filter((entry) => entry.kind !== "message" && entry.kind !== "created");

  it.each(["new", "open", "on_hold", "pending"])("solves a ticket that is %s, for the customer and for staff, with its own line", async (status) => {
    const lid = await typedIn("Lid");
    if (status !== "new") await change(lid, "status", status);
    const before = await lines(lid);
    const at = later();
    expect(await solve(lid)).toBe(true);
    expect(await page(lid)).toMatchObject({ status: "solved", solvedByYou: true });
    expect((await getTicket(acme, lid.id))!).toMatchObject({ status: "solved", updatedAt: at });
    expect(await lines(lid)).toEqual([...before, { kind: "solved_by_customer", id: expect.any(String), at }]);
  });

  it("brings the request to the top of My requests, with that time as its last update", async () => {
    const lid = await typedIn("Lid");
    later();
    await typedIn("Cups");
    const at = later();
    await solve(lid);
    expect(await subjects()).toEqual(["Lid", "Cups"]);
    expect(await only()).toMatchObject({ status: "solved", lastUpdate: at });
  });

  it("changes nothing on a request that staff solved in the meantime, nor when it is pressed twice", async () => {
    const [byStaff, twice] = [await typedIn("Lid"), await typedIn("Cups")];
    await change(byStaff, "status", "solved");
    await solve(twice);
    for (const made of [byStaff, twice]) {
      const before = [await getTicket(acme, made.id), await page(made), await myRequests(tom)];
      later();
      expect(await solve(made)).toBe(true);
      expect([await getTicket(acme, made.id), await page(made), await myRequests(tom)]).toEqual(before);
    }
    expect((await page(byStaff)).solvedByYou).toBe(false);
  });

  it("changes nothing on a closed ticket, which is solved to them", async () => {
    const lid = await typedIn("Lid");
    // Nothing in the app closes a ticket yet.
    await acme.update(ticket).set({ status: "closed" }).where(eq(ticket.id, lid.id));
    expect(await solve(lid)).toBe(true);
    expect((await acme.select().from(ticket).where(eq(ticket.id, lid.id)))[0].status).toBe("closed");
    expect(await lines(lid)).toEqual([]);
  });

  it("is undone by a reply, with the usual line", async () => {
    const lid = await typedIn("Lid");
    await solve(lid);
    later();
    await answer(lid);
    expect(await page(lid)).toMatchObject({ status: "open", solvedByYou: false });
    expect(await forStaff(lid)).toMatchObject({ status: "open", changes: [["Tom Baker", "solved", "open"]] });
  });

  it("says who solved it last", async () => {
    const lid = await typedIn("Lid");
    await solve(lid);
    later();
    await answer(lid);
    later();
    await change(lid, "status", "solved");
    expect(await page(lid)).toMatchObject({ status: "solved", solvedByYou: false });
    later();
    await answer(lid);
    later();
    await solve(lid);
    expect(await page(lid)).toMatchObject({ status: "solved", solvedByYou: true });
  });

  it("isn't said to be the doing of the customer that staff then move the request to", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid");
    await solve(lid);
    await changeCustomer(acme, priya, lid.id, { customerId: await idOf("sam@example.com") });
    expect(await page(lid, sam)).toMatchObject({ status: "solved", solvedByYou: false });
  });

  it("is real for a suspended customer, and holds nothing", async () => {
    const lid = await typedIn("Lid");
    await suspendCustomer(acme, priya, tom.customer.id);
    later();
    expect(await solve(lid)).toBe(true);
    expect(await page(lid)).toMatchObject({ status: "solved", solvedByYou: true });
    expect((await getTicket(acme, lid.id))!.status).toBe("solved");
    expect(await lines(lid)).toMatchObject([{ kind: "solved_by_customer" }]);
    expect(await acme.$count(heldMessage)).toBe(0);
  });

  it("emails nobody: not the customer, a CC or staff", async () => {
    await acme.update(user).set({ ticketEmails: true });
    const lid = await typedIn("Lid");
    await copyIn(lid, "sam@example.com");
    const before = [by.mails.length, await acme.$count(outgoingEmail)];
    await solve(lid);
    expect([by.mails.length, await acme.$count(outgoingEmail)]).toEqual(before);
  });
});

describe("Add someone", () => {
  const copySam = (on: Made, email = "sam@example.com", reader = tom) => copySomeoneIn(reader, { main, workspace: by.workspace }, String(on.number), email);
  /** Who staff see among the ticket's CCs, and the lines of its history after the one that made it. */
  const forStaffOn = async ({ id }: Made) => {
    const { ccs, thread } = (await getTicket(acme, id))!;
    return { ccs: ccs.map(({ name, email }) => name ?? email), lines: thread.filter((entry) => entry.kind !== "message" && entry.kind !== "created") };
  };

  it("copies in a known customer at once, whatever the capitals, with the line an email that copies them in writes", async () => {
    await typedIn("Hers", { email: "sam@example.com", name: "Sam Lee" });
    const lid = await typedIn("Lid");
    const at = later();
    expect(await copySam(lid, " Sam@Example.com ")).toEqual({ ok: true });
    expect((await page(lid)).copiedIn).toEqual(["sam@example.com"]);
    expect(await forStaffOn(lid)).toEqual({ ccs: ["Sam Lee"], lines: [{ kind: "copied_in", id: expect.any(String), customer: "Tom Baker", ccs: ["Sam Lee"], at }] });
  });

  it("makes a new address a customer with no name, after those who are copied in already", async () => {
    const lid = await typedIn("Lid");
    for (const email of ["zoe@example.com", "ana@example.com"]) expect(await copySam(lid, email)).toEqual({ ok: true });
    expect((await page(lid)).copiedIn).toEqual(["zoe@example.com", "ana@example.com"]);
    expect((await forStaffOn(lid)).ccs).toEqual(["zoe@example.com", "ana@example.com"]);
    expect((await acme.select().from(customer).where(eq(customer.email, "ana@example.com")))[0]).toMatchObject({ name: null });
  });

  it.each<[string, string, string, ((lid: Made) => Promise<unknown>)?]>([
    ["no address", " ", "Enter an email address"],
    ["one that isn't an address", "sam@", "Enter a valid email address"],
    ["their own", "TOM@example.com", "That's your own address"],
    ["one who is copied in already", "Sam@example.com", "sam@example.com is already copied in", (lid) => copySam(lid)],
    ["one who is copied in already and was suspended since", "sam@example.com", "sam@example.com is already copied in", async (lid) => {
      await copySam(lid);
      await suspendCustomer(acme, priya, await idOf("sam@example.com"));
    }],
    ["a staff member's", "Priya@example.com", "That address can't be copied in"],
    ["the business's built-in address", "acme@mail.chatnow.help", "That address can't be copied in"],
    ["one of its support addresses", "help@acme.example", "That address can't be copied in", () => acme.insert(supportAddress).values({ address: "help@acme.example" })],
    ["a suspended customer's", "ana@example.com", "That address can't be copied in", async () => {
      await typedIn("Hers", { email: "ana@example.com", name: "Ana Diaz" });
      await suspendCustomer(acme, priya, await idOf("ana@example.com"));
    }],
    ["the sample customer's", "sample.customer@example.com", "That address can't be copied in"],
    ["one that staff took off the request", "sam@example.com", "That address can't be copied in", async (lid) => {
      await copySam(lid);
      await removeCc(acme, priya, lid.id, await idOf("sam@example.com"));
    }],
  ])("refuses %s in its own words, and saves nothing", async (_, email, error, first) => {
    const lid = await typedIn("Lid");
    await first?.(lid);
    const everything = async () => [await getTicket(acme, lid.id), await page(lid), await acme.$count(customer)];
    const before = await everything();
    later();
    expect(await copySam(lid, email)).toEqual({ ok: false, error });
    expect(await everything()).toEqual(before);
  });

  it("stops at 10 people, also when two are added at once, and the eleventh becomes no customer", async () => {
    const lid = await typedIn("Lid");
    for (let n = 1; n <= 9; n++) await copySam(lid, `cc${n}@example.com`);
    const full = { ok: false, error: "A request can have at most 10 people copied in" };
    const together = await Promise.all([copySam(lid, "cc10@example.com"), copySam(lid, "cc11@example.com")]);
    expect(together).toContainEqual({ ok: true });
    expect(together).toContainEqual(full);
    expect((await page(lid)).copiedIn).toHaveLength(10);
    expect(await acme.$count(customer)).toBe(11);
    expect(await copySam(lid, "cc1@example.com")).toEqual({ ok: false, error: "cc1@example.com is already copied in" });
  });

  it("copies nobody in on the sample ticket, which staff moved to them", async () => {
    const { id } = (await makeSampleTicket(acme, { ownerId: "u-priya" }))!;
    await typedIn("Lid");
    await changeCustomer(acme, priya, id, { customerId: tom.customer.id });
    const { number } = (await getTicket(acme, id))!;
    expect(await copySam({ id, number })).toEqual({ ok: false, error: "That address can't be copied in" });
    expect((await page({ id, number })).copiedIn).toEqual([]);
  });

  it("leaves the status and the request's place in the list as they are, on a solved one too", async () => {
    const lid = await typedIn("Lid");
    await change(lid, "status", "solved");
    later();
    await typedIn("Cups");
    const before = await myRequests(tom);
    later();
    expect(await copySam(lid)).toEqual({ ok: true });
    expect(await myRequests(tom)).toEqual(before);
  });

  it("emails nobody then, and the agent's next reply goes to the customer with them copied", async () => {
    await acme.update(user).set({ ticketEmails: true });
    const lid = await typedIn("Lid");
    const before = [by.mails.length, await acme.$count(outgoingEmail)];
    await copySam(lid);
    expect([by.mails.length, await acme.$count(outgoingEmail)]).toEqual(before);

    const { email } = await reply(lid, "A new lid is on its way.");
    if (!email || email.refused) throw new Error("Refused before it was tried");
    await send(by, email);
    expect(by.mails.slice(before[0])).toMatchObject([{ to: "tom@example.com", cc: ["sam@example.com"] }]);
  });

  it("is real for a suspended customer, with its line, and holds and emails nothing", async () => {
    const lid = await typedIn("Lid");
    await suspendCustomer(acme, priya, tom.customer.id);
    const before = [by.mails.length, await acme.$count(outgoingEmail)];
    expect(await copySam(lid)).toEqual({ ok: true });
    expect(await forStaffOn(lid)).toMatchObject({ ccs: ["sam@example.com"], lines: [{ kind: "copied_in", customer: "Tom Baker", ccs: ["sam@example.com"] }] });
    expect([by.mails.length, await acme.$count(outgoingEmail), await acme.$count(heldMessage)]).toEqual([...before, 0]);
  });

  it("doesn't show the request to the person copied in", async () => {
    const sam = await signedInAs("Sam", "Lee");
    const lid = await typedIn("Lid");
    await copySam(lid);
    expect(await openRequest(sam, String(lid.number))).toBeNull();
    expect(await subjects(sam)).toEqual([]);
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
  expect(Object.keys(request).sort()).toEqual(["copiedIn", "messages", "number", "solvedByYou", "status", "subject"]);
  expect(request.messages.map(({ body }) => body)).toEqual(["About: Lid"]);
  expect(JSON.stringify([list, request])).not.toMatch(/secret|urgent|priority|u-priya|Shah/i);
});

describe("the wall", () => {
  /** Those that take no reference, as they are about no request there is. */
  const ABOUT_NONE = ["sendNewRequest", "sendUploadedRequest"] as const;
  /**
   * Every function of the portal, asked as Tom about the request with this reference: what it gives when the request is his, and the
   * one answer it gives when it isn't. A function that isn't here fails the first test below.
   */
  const portalFunctions: Record<Exclude<keyof typeof portal, (typeof ABOUT_NONE)[number]> | "myRequests, searching", { ask: (reference: string) => Promise<unknown>; his: unknown; refused: unknown }> = {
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
    copySomeoneIn: {
      ask: (reference) => copySomeoneIn(tom, { main, workspace: by.workspace }, reference, "sam@example.com"),
      his: { ok: true },
      refused: { ok: false, error: null },
    },
    markAsSolved: { ask: (reference) => markAsSolved(tom, reference), his: true, refused: false },
    replyToRequest: {
      ask: (reference) => replyToRequest(tom, noFiles, reference, "Any news?"),
      his: { ok: true, placed: expect.objectContaining({ joined: true }) },
      refused: { ok: false, error: null },
    },
    startRequestUpload: {
      ask: (reference) => startRequestUpload(tom, files, reference, { name: "lid.jpg", size: 10 }, 0),
      his: expect.objectContaining({ ok: true, uploadId: expect.any(String) }),
      refused: { ok: false, error: null },
    },
    checkRequestUpload: {
      ask: async (reference) => checkRequestUpload(tom, files, reference, await upload(files, "lid.jpg", CONTENT.jpg)),
      his: { ok: true, name: "lid.jpg", size: CONTENT.jpg.length },
      refused: { ok: false, error: null },
    },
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
    expect([...Object.keys(portalFunctions), ...ABOUT_NONE]).toEqual(expect.arrayContaining(Object.keys(portal)));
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

  it.each(cases)("lets no reply, Add someone or Mark as solved on %s change anything, from a suspended customer either", async (_, made) => {
    const reference = await made();
    const everything = () => Promise.all([acme.select().from(ticket).orderBy(ticket.number), acme.select().from(message), acme.select().from(ticketCc), acme.$count(customer), acme.$count(heldMessage)]);
    const copySam = () => copySomeoneIn(tom, { main, workspace: by.workspace }, reference, "sam@example.com");
    const before = await everything();
    await replyToRequest(tom, noFiles, reference, "Any news?");
    await markAsSolved(tom, reference);
    await copySam();
    await suspendCustomer(acme, priya, tom.customer.id);
    expect(await replyToRequest(tom, noFiles, reference, "Any news?")).toEqual({ ok: false, error: null });
    expect(await markAsSolved(tom, reference)).toBe(false);
    expect(await copySam()).toEqual({ ok: false, error: null });
    expect(await everything()).toEqual(before);
  });

  it.each(["", "0", "abc", "1.0", " 1", "01", "+1", "-1", "99999999999999999999", "1;2"])("takes %j for no request at all", async (reference) => {
    await typedIn("His");
    expect(await openRequest(tom, reference)).toBeNull();
  });

  it("stands between two businesses where one person is a customer", async () => {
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
