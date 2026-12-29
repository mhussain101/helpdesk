// Web form requests (#144, WEB-01, baseline §1k) against real Postgres: PGlite in memory, with a mail service that
// records what it is given and can be told to be down.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { webFormSendByIp } from "@/db/schema";
import { customer, heldMessage, outgoingEmail, settings, ticket, ticketEvent } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addCustomer } from "@/features/customers/customers";
import { addMessage, changeCustomer, eraseDeletedTickets, deleteTicket, getTicket, sampleToReply } from "@/features/tickets/tickets";
import { emailsUsedToday, sendReceipt } from "@/features/customer-email/customer-email";
import type { Mail } from "@/lib/mailer";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import type { BotCheckResult } from "./bot-check";
import { asksForPhone, confirmRequest, saveRequestPhone, sendLateConfirmEmails, sendRequest, type RequestDeps, type Submission } from "./requests";

const start = new Date("2026-12-24T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const after = (ms: number) => new Date(start.getTime() + ms);

const files = testFiles("w-acme");

let regionDb: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
/** The emails the mail service took, and whether it is down. */
let mails: Mail[];
let down: boolean;
let deps: RequestDeps;
/** What the bot check says, and the tokens it was asked about. */
let botCheck: BotCheckResult;
let checked: string[];

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" },
  ]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
  await regionDb.delete(webFormSendByIp);
  mails = [];
  down = false;
  botCheck = "passed";
  checked = [];
  deps = {
    regionDb,
    ip: null,
    botCheck: async (token) => {
      checked.push(token);
      return botCheck;
    },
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

const tom: Submission = {
  firstName: "Tom",
  surname: "Baker",
  email: "tom@example.com",
  subject: "Where is my parcel",
  message: "It was due on Monday.",
  botCheck: "a-token",
  trap: "",
};

/** The token in an email's link. */
const tokenIn = (mail: Mail) => new URL(mail.text.match(/https?:\/\/\S+\/contact\/\S+/)![0]).searchParams.get("token")!;

/** Sends a request that must be accepted, and returns the token of its emailed link. */
async function send(values: Partial<Submission> = {}, now = start): Promise<string> {
  const result = await sendRequest(deps, { ...tom, ...values }, now);
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return tokenIn(mails.at(-1)!);
}

/** Opens the link, as its page does: a first opening's receipt is sent. */
async function open(token: string, now = after(MINUTE), db = acme) {
  const result = await confirmRequest(db, files, token, now);
  if (result.state === "sent" && result.receipt) await sendReceipt({ ...deps, db }, result.receipt);
  return result;
}

const tickets = () => acme.select().from(ticket);
const customers = () => acme.select().from(customer);

describe("the sender name and the \"Powered by ChatNow\" switch of Settings, Email (#153)", () => {
  const saved = { senderName: "Acme Customer Care", poweredByOnEmails: false };

  it("are the confirm email's and the receipt's", async () => {
    deps.workspace = { ...deps.workspace, ...saved };
    await open(await send());
    const [confirm, receipt] = mails;
    expect(confirm).toMatchObject({ from: "Acme Customer Care <acme@mail.chatnow.help>", subject: "Confirm your request to Acme Customer Care" });
    expect(confirm.text).toContain('You wrote to Acme Customer Care about "Where is my parcel".');
    expect(receipt).toMatchObject({ from: "Acme Customer Care <acme@mail.chatnow.help>", subject: "Where is my parcel [#1]" });
    expect(receipt.text).toMatch(/\n\nAcme Customer Care$/);
    for (const mail of [confirm, receipt]) expect(mail.text + mail.html).not.toContain("Powered by");
  });

  it("are a late confirm email's too, which the daily job sends", async () => {
    down = true;
    await sendRequest(deps, tom, start);
    down = false;
    await acme.update(settings).set(saved);
    try {
      expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, after(DAY))).toBe(1);
    } finally {
      await acme.update(settings).set({ senderName: null, poweredByOnEmails: true });
    }
    expect(mails[0].from).toBe("Acme Customer Care <acme@mail.chatnow.help>");
    expect(mails[0].text).not.toContain("Powered by");
  });
});

describe("the form's fields", () => {
  it("each say what is missing, and nothing is kept or sent", async () => {
    expect(await sendRequest(deps, { ...tom, firstName: " ", surname: "", email: "tom", subject: " ", message: "\n" }, start)).toEqual({
      ok: false,
      fieldErrors: {
        firstName: "Enter your first name",
        surname: "Enter your surname",
        email: "Enter a valid email address",
        subject: "Enter a subject",
        message: "Enter a message",
      },
    });
    expect(await acme.select().from(heldMessage)).toEqual([]);
    expect(mails).toEqual([]);
  });

  it("each say when they are too long, and take the longest that fits", async () => {
    const long = { firstName: "f".repeat(51), surname: "s".repeat(51), subject: "s".repeat(251), message: "m".repeat(20_001) };
    expect(await sendRequest(deps, { ...tom, ...long }, start)).toEqual({
      ok: false,
      fieldErrors: {
        firstName: "Use 50 characters or fewer",
        surname: "Use 50 characters or fewer",
        subject: "Use 250 characters or fewer",
        message: "Keep it under 20,000 characters",
      },
    });
    // A browser sends each line break as two characters; it counts as one, as the person sees it.
    const longest = { firstName: "f".repeat(50), surname: "s".repeat(50), subject: "s".repeat(250), message: "a\r\n".repeat(9_999) + "zz" };
    await open(await send(longest));
    const [made] = await customers();
    expect(made.name).toHaveLength(101);
    const thread = (await getTicket(acme, (await tickets())[0].id))!.thread;
    expect(thread[0]).toMatchObject({ kind: "message", body: "a\n".repeat(9_999) + "zz" });
  });
});

describe("sending a request", () => {
  it("holds it, emails one confirm link from the business, and makes no ticket or customer", async () => {
    expect(await sendRequest(deps, { ...tom, email: " Tom@Example.com ", subject: 'Where is "it" <b>' }, start)).toEqual({
      ok: true,
      email: "tom@example.com",
      delayed: false,
    });

    expect(mails).toHaveLength(1);
    const token = tokenIn(mails[0]);
    const link = `http://acme.localhost:3000/contact/confirm?token=${token}`;
    expect(mails[0]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Confirm your request to Acme Support",
      headers: { "Auto-Submitted": "auto-generated" },
      text:
        `You wrote to Acme Support about "Where is "it" <b>". Confirm your email address to send your request:\n\n${link}\n\n` +
        "The link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent.\n\nPowered by ChatNow: https://chatnow.help",
    });
    expect(mails[0].html).toContain("Where is &quot;it&quot; &lt;b&gt;");
    expect(mails[0].html).toContain(`<a href="${link}"`);
    expect(mails[0].html).toContain(">Send my request</a>");

    const [held] = await acme.select().from(heldMessage);
    expect(held).toMatchObject({ reason: "unconfirmed", senderName: "Tom Baker", senderEmail: "tom@example.com", ticketId: null, expiresAt: after(7 * DAY) });
    expect(JSON.stringify(held)).not.toContain(token);
    expect(await tickets()).toEqual([]);
    expect(await customers()).toEqual([]);
  });

  it("answers the same for a known customer as for a stranger", async () => {
    const stranger = await sendRequest(deps, tom, start);
    await addCustomer(acme, { email: tom.email, name: "Tom Baker", country: "GB", number: "" });
    expect(await sendRequest(deps, tom, start)).toEqual(stranger);
    expect(mails).toHaveLength(2);
  });
});

const held = () => acme.select().from(heldMessage);
const usualPage = { ok: true, email: "tom@example.com", delayed: false };

describe("the bot check", () => {
  it("not ticked says so with the other fields' errors, and nothing is kept, sent or asked of Cloudflare", async () => {
    const error = "Tick the box to show you're not a robot";
    expect(await sendRequest(deps, { ...tom, botCheck: "" }, start)).toEqual({ ok: false, fieldErrors: { botCheck: error } });
    expect(await sendRequest(deps, { ...tom, botCheck: "", subject: "" }, start)).toEqual({
      ok: false,
      fieldErrors: { subject: "Enter a subject", botCheck: error },
    });
    expect(checked).toEqual([]);
    expect(await held()).toEqual([]);
  });

  it("isn't spent on a request with a bad field", async () => {
    await sendRequest(deps, { ...tom, subject: "" }, start);
    expect(checked).toEqual([]);
  });

  it("turned down, or out of reach, refuses the request on the server", async () => {
    botCheck = "refused";
    expect(await sendRequest(deps, tom, start)).toEqual({ ok: false, fieldErrors: { botCheck: "Tick the box to show you're not a robot" } });
    botCheck = "unreachable";
    expect(await sendRequest(deps, tom, start)).toEqual({ ok: false, problem: "We couldn't check you're not a robot. Try again in a moment." });
    expect(checked).toEqual(["a-token", "a-token"]);
    expect(await held()).toEqual([]);
    expect(mails).toEqual([]);
  });
});

describe("the trap field", () => {
  it("filled in, looks sent, but nothing is kept or sent", async () => {
    expect(await sendRequest(deps, { ...tom, trap: "Cheap pills" }, start)).toEqual(usualPage);
    expect(await sendRequest(deps, { ...tom, trap: "Cheap pills", botCheck: "" }, start)).toEqual(usualPage);
    expect(await held()).toEqual([]);
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
    expect(mails).toEqual([]);
  });
});

describe("the limit of 10 sends a minute from one internet address", () => {
  const tooMany = {
    ok: false,
    problem: "There are too many people trying to send us a message from your location. Try again in a minute.",
  };
  const from = (ip: string | null, ms: number, n = 0) => sendRequest({ ...deps, ip }, { ...tom, email: `tom-${n}@example.com` }, after(ms));

  it("refuses the 11th, keeping nothing, until a minute after the first; other addresses are unaffected", async () => {
    for (let n = 0; n < 10; n++) expect(await from("203.0.113.7", n * 1000, n)).toMatchObject({ ok: true });
    expect(await from("203.0.113.7", 10_000)).toEqual(tooMany);
    expect(await from("203.0.113.7", MINUTE - 1)).toEqual(tooMany);
    expect(await held()).toHaveLength(10);
    expect(checked).toHaveLength(10);
    expect(await from("198.51.100.20", 11_000)).toMatchObject({ ok: true });
    for (let n = 0; n < 10; n++) expect(await from("203.0.113.7", MINUTE, 20 + n)).toMatchObject({ ok: true });
    expect(await from("203.0.113.7", MINUTE)).toEqual(tooMany);
  });

  it("counts sends the bot check refuses, but not ones with a bad field, and doesn't apply to an unknown address", async () => {
    const ip = "203.0.113.7";
    for (let n = 0; n < 12; n++) await sendRequest({ ...deps, ip }, { ...tom, subject: "" }, start);
    botCheck = "refused";
    for (let n = 0; n < 10; n++) expect(await from(ip, 0)).toMatchObject({ fieldErrors: {} });
    expect(await from(ip, 0)).toEqual(tooMany);
    botCheck = "passed";
    for (let n = 0; n < 12; n++) expect(await from(null, 0, n)).toMatchObject({ ok: true });
  });

  it("holds for sends at the same moment, and keeps no internet address past its minute", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, (_, n) => from("203.0.113.7", 0, n)));
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    await from("198.51.100.20", MINUTE);
    expect((await regionDb.select().from(webFormSendByIp)).map((row) => row.ip)).toEqual(["198.51.100.20"]);
  });
});

describe("the limit of 3 confirm emails to one address in 24 hours", () => {
  it("holds the 4th with no email, looking the same to its sender; other addresses are unaffected", async () => {
    for (let n = 0; n < 3; n++) expect(await sendRequest(deps, tom, after(n * MINUTE))).toEqual(usualPage);
    expect(await sendRequest(deps, { ...tom, email: "TOM@example.com" }, after(DAY - 1))).toEqual(usualPage);
    expect(mails).toHaveLength(3);
    expect(await held()).toHaveLength(4);
    await send({ email: "sam@example.com" }, after(DAY - 1));
    expect(mails).toHaveLength(4);
    // The first is 24 hours old: there is room for one.
    await sendRequest(deps, tom, after(DAY));
    await sendRequest(deps, tom, after(DAY));
    expect(mails).toHaveLength(5);
  });

  it("holds while email is down too: at most 3 wait for the daily job, which never sends the rest", async () => {
    down = true;
    for (let n = 0; n < 5; n++) await sendRequest(deps, tom, start);
    down = false;
    for (let day = 1; day < 7; day++) await sendLateConfirmEmails({ ...deps, main, workspaces }, after(day * DAY));
    expect(mails).toHaveLength(3);
    expect(await held()).toHaveLength(5);
  });

  it("holds for the daily job: a late email waits a day when 3 have gone since", async () => {
    down = true;
    await sendRequest(deps, tom, start);
    down = false;
    for (let n = 0; n < 3; n++) await sendRequest(deps, tom, after(DAY));
    expect(mails).toHaveLength(3);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, after(DAY + 60 * MINUTE))).toBe(0);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, after(2 * DAY + 60 * MINUTE))).toBe(1);
  });
});

describe("the limit of 200 automatic emails a day", () => {
  const noon = new Date("2026-12-24T12:00:00Z");
  const midnight = new Date("2026-12-25T00:00:00Z");
  /** Confirm emails already sent today, to as many addresses. */
  async function used(count: number, at = noon, state: "sent" | "failed" = "sent") {
    const rows = await acme
      .insert(heldMessage)
      .values(
        Array.from({ length: count }, (_, n) => ({
          reason: "unconfirmed" as const,
          senderName: "A B",
          senderEmail: `a-${n}@example.com`,
          subject: "s",
          body: "b",
          tokenHash: `${state}-${at.getTime()}-${n}`,
          receivedAt: at,
          expiresAt: new Date(at.getTime() + 7 * DAY),
        })),
      )
      .returning({ id: heldMessage.id, to: heldMessage.senderEmail });
    await acme.insert(outgoingEmail).values(
      rows.map(({ id, to }) => ({ kind: "confirm" as const, heldMessageId: id, to, mailMessageId: `<${id}@x>`, state, attemptedAt: at, updatedAt: at })),
    );
  }

  it("holds a request past it with no email, ever, looking the same to its sender, until midnight UTC", async () => {
    await used(199);
    expect(await sendRequest(deps, tom, noon)).toEqual(usualPage);
    expect(mails).toHaveLength(1);
    expect(await sendRequest(deps, { ...tom, subject: "One too many" }, noon)).toEqual(usualPage);
    expect(await sendRequest(deps, tom, new Date(midnight.getTime() - 1))).toEqual(usualPage);
    expect(mails).toHaveLength(1);
    expect(await held()).toHaveLength(202);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, new Date(midnight.getTime() + 3 * 60 * MINUTE))).toBe(0);
    expect(mails).toHaveLength(1);
    await send({ email: "sam@example.com" }, midnight);
    expect(mails).toHaveLength(2);
  });

  it("counts receipts too: past it a ticket is still made, with no receipt, and replies still go", async () => {
    const [first, second] = [await send({}, noon), await send({ email: "sam@example.com" }, noon)];
    await used(197);
    expect(await open(first, noon)).toMatchObject({ state: "sent", number: 1 });
    expect(mails).toHaveLength(3);
    expect(await open(second, noon)).toMatchObject({ state: "sent", number: 2, receipt: null });
    expect(mails).toHaveLength(3);
    const [{ id }] = await tickets();
    expect(await addMessage(acme, { staffId: "u-aisha" }, id, { kind: "reply", body: "Hi", status: "open" }, { now: noon })).toMatchObject({ ok: true, email: { attempt: 1 } });
    expect(await emailsUsedToday(acme, noon)).toBe(1);
  });

  it("holds while email is down too, so no more than a day's 200 wait for the daily job", async () => {
    await used(199, noon, "failed");
    down = true;
    expect(await sendRequest(deps, tom, noon)).toMatchObject({ delayed: true });
    down = false;
    expect(await sendRequest(deps, { ...tom, email: "sam@example.com" }, noon)).toEqual({ ...usualPage, email: "sam@example.com" });
    expect(mails).toEqual([]);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, new Date(midnight.getTime() + 3 * 60 * MINUTE))).toBe(200);
    expect(mails.map((mail) => mail.to)).not.toContain("sam@example.com");
  });

  it("isn't used up by another workspace", async () => {
    await used(200);
    await sendRequest(deps, tom, noon);
    expect(mails).toHaveLength(0);
    await sendRequest({ ...deps, db: bolt, workspace: { name: "Bolt", slug: "bolt", region: "eu", senderName: null, poweredByOnEmails: true } }, tom, noon);
    expect(mails).toHaveLength(1);
  });

  it("holds for the daily job, whose emails count towards the day they go; the rest go the next day", async () => {
    await used(3, noon, "failed");
    const job = new Date(midnight.getTime() + 3 * 60 * MINUTE);
    await used(198, midnight);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, job)).toBe(2);
    expect(await sendLateConfirmEmails({ ...deps, main, workspaces }, new Date(job.getTime() + DAY))).toBe(1);
  });
});

describe("opening the link", () => {
  it("makes one New, Normal, Unassigned ticket and one receipt, however often it is opened", async () => {
    const token = await send();
    expect(await open(token)).toMatchObject({ state: "sent", number: 1, email: "tom@example.com" });
    expect(await open(token)).toEqual({ state: "already", number: 1 });
    expect(await open(token, after(6 * DAY))).toEqual({ state: "already", number: 1 });

    expect(await tickets()).toMatchObject([
      { number: 1, subject: "Where is my parcel", status: "new", priority: "normal", assigneeId: null, createdBy: null, source: "web_form" },
    ]);
    expect(await customers()).toMatchObject([{ email: "tom@example.com", name: "Tom Baker", phone: null }]);
    expect(mails).toHaveLength(2);
    expect(mails[1]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Where is my parcel [#1]",
      text:
        "We've got your request and we'll reply by email.\n\nYour reference is #1. To add anything, reply to this email.\n\n" +
        "Acme Support\n\nPowered by ChatNow: https://chatnow.help",
    });
    const [receipt] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.kind, "receipt"));
    expect(receipt).toMatchObject({ state: "sent", mailMessageId: mails[1].headers!["Message-ID"] });
  });

  it("twice at the same moment makes one ticket", async () => {
    const token = await send();
    const states = (await Promise.all([open(token), open(token)])).map((r) => r.state);
    expect(states.sort()).toEqual(["already", "sent"]);
    expect(await tickets()).toHaveLength(1);
    expect(mails).toHaveLength(2);
  });

  it("no longer works 7 days after sending, for a made-up link, or at another workspace", async () => {
    const token = await send();
    expect(await open(token, after(MINUTE), bolt)).toEqual({ state: "gone" });
    expect(await open("made-up")).toEqual({ state: "gone" });
    expect(await open("")).toEqual({ state: "gone" });
    expect(await open(token, after(7 * DAY))).toEqual({ state: "gone" });
    expect(await tickets()).toEqual([]);
    expect(await open(token, after(7 * DAY - 1))).toMatchObject({ state: "sent" });
    // Sent, it says so only until the 7 days are up.
    expect(await open(token, after(7 * DAY))).toEqual({ state: "gone" });
  });

  it("keeps a known customer's saved name, and fills an empty one", async () => {
    await addCustomer(acme, { email: "tom@example.com", name: "Thomas B.", country: "GB", number: "" });
    await acme.insert(customer).values({ email: "sam@example.com" });
    await open(await send());
    await open(await send({ firstName: "Sam", surname: "Lee", email: "SAM@example.com" }));
    expect((await customers()).map((c) => [c.email, c.name]).sort()).toEqual([
      ["sam@example.com", "Sam Lee"],
      ["tom@example.com", "Thomas B."],
    ]);
  });

  it("still opens once its ticket is deleted, and goes with the ticket when that is erased", async () => {
    const token = await send();
    await open(token);
    await deleteTicket(acme, { staffId: "u-aisha", role: "owner" }, (await tickets())[0].id);
    expect(await open(token)).toEqual({ state: "already", number: 1 });
    expect(await eraseDeletedTickets(acme, files, new Date(Date.now() + 31 * DAY))).toBe(1);
    expect(await acme.select().from(heldMessage)).toEqual([]);
  });
});

describe("the ticket", () => {
  it("says the customer sent it from the web form, even once it is moved to someone else", async () => {
    await open(await send());
    const [{ id }] = await tickets();
    expect(await getTicket(acme, id)).toMatchObject({
      source: "web_form",
      thread: [
        { kind: "message", type: "customer", body: "It was due on Monday.", addedBy: null },
        { kind: "created", actorId: null, customer: "Tom Baker" },
      ],
    });
    await changeCustomer(acme, { staffId: "u-aisha" }, id, { email: "sam@example.com", name: "Sam Lee" });
    expect((await getTicket(acme, id))!.thread.find((entry) => entry.kind === "created")).toMatchObject({ customer: "Tom Baker" });
    expect(await acme.select().from(ticketEvent)).toHaveLength(2);
  });

  it("isn't taken for the sample ticket, though no staff member made it", async () => {
    await open(await send());
    expect(await sampleToReply(acme, (await tickets())[0].id)).toBeNull();
  });

  it("can be replied to, and neither the confirm email nor the receipt counts towards the 100 replies", async () => {
    await open(await send());
    const now = new Date();
    expect(await emailsUsedToday(acme, now)).toBe(0);
    expect(await emailsUsedToday(acme, after(MINUTE))).toBe(0);
    const [{ id }] = await tickets();
    const added = await addMessage(acme, { staffId: "u-aisha" }, id, { kind: "reply", body: "On its way", status: "open" }, { now });
    expect(added).toMatchObject({ ok: true, email: { attempt: 1 } });
    expect(await emailsUsedToday(acme, now)).toBe(1);
  });
});

describe("one more thing: the phone number", () => {
  const number = { country: "GB", number: "020 7946 0000" };
  const saved = "+442079460000";
  const phones = async () => (await customers()).map(({ email, phone }) => ({ email, phone }));

  it("is asked for once the request is confirmed, on every opening, until one is saved", async () => {
    const token = await send();
    expect(await asksForPhone(acme, token, start)).toBe(false);
    expect(await saveRequestPhone(acme, token, number, start)).toEqual({ state: "gone" });
    await open(token);
    expect(await asksForPhone(acme, token, after(MINUTE))).toBe(true);
    expect(await asksForPhone(acme, token, after(6 * DAY))).toBe(true);
    expect(await saveRequestPhone(acme, token, number, after(6 * DAY))).toEqual({ state: "saved" });
    expect(await phones()).toEqual([{ email: "tom@example.com", phone: saved }]);
    expect(await asksForPhone(acme, token, after(6 * DAY))).toBe(false);
  });

  it("is asked of a known customer without one, whatever the case of their address, and never of one who has it", async () => {
    await addCustomer(acme, { email: "tom@example.com", name: "Thomas B.", country: "GB", number: "" });
    await addCustomer(acme, { email: "sam@example.com", name: "Sam Lee", country: "GB", number: "020 7946 0958" });
    await acme.update(customer).set({ email: "Tom@Example.com" }).where(eq(customer.email, "tom@example.com"));
    const toms = await send();
    const sams = await send({ email: "sam@example.com" });
    await open(toms);
    await open(sams);
    expect(await asksForPhone(acme, toms, after(MINUTE))).toBe(true);
    expect(await asksForPhone(acme, sams, after(MINUTE))).toBe(false);
    const [before] = await acme.select().from(customer).where(eq(customer.name, "Thomas B."));
    const later = after(400 * DAY);
    await acme.update(heldMessage).set({ expiresAt: after(500 * DAY) });
    expect(await saveRequestPhone(acme, toms, number, later)).toEqual({ state: "saved" });
    const [tomNow] = await acme.select().from(customer).where(eq(customer.id, before.id));
    expect(tomNow).toEqual({ ...before, phone: saved, updatedAt: later });
  });

  it("refuses an invalid number or none, and saves nothing", async () => {
    const token = await send();
    await open(token);
    const refused = { state: "invalid", error: "Enter a valid phone number" };
    for (const bad of ["123", "not a number", "", "  "]) {
      expect(await saveRequestPhone(acme, token, { country: "GB", number: bad }, after(MINUTE))).toEqual(refused);
    }
    expect(await saveRequestPhone(acme, token, { country: "XX", number: "020 7946 0000" }, after(MINUTE))).toEqual(refused);
    expect(await phones()).toEqual([{ email: "tom@example.com", phone: null }]);
  });

  it("never replaces a number saved meanwhile, even at the same moment", async () => {
    const token = await send();
    await open(token);
    const other = { country: "GB", number: "020 7946 0958" };
    const results = await Promise.all([saveRequestPhone(acme, token, number, after(MINUTE)), saveRequestPhone(acme, token, other, after(MINUTE))]);
    expect(results.map(({ state }) => state).sort()).toEqual(["kept", "saved"]);
    const before = await phones();
    expect(await saveRequestPhone(acme, token, other, after(MINUTE))).toEqual({ state: "kept" });
    expect(await phones()).toEqual(before);
  });

  it("can't be saved with an old or made-up link, or at another workspace", async () => {
    const token = await send();
    await open(token);
    for (const [db, link, at] of [
      [acme, token, after(7 * DAY)],
      [acme, "made-up", after(MINUTE)],
      [acme, "", after(MINUTE)],
      [bolt, token, after(MINUTE)],
    ] as const) {
      expect(await asksForPhone(db, link, at)).toBe(false);
      expect(await saveRequestPhone(db, link, number, at)).toEqual({ state: "gone" });
    }
    expect(await phones()).toEqual([{ email: "tom@example.com", phone: null }]);
  });

  it("goes to the person who sent the request, though staff moved the ticket to another customer", async () => {
    const token = await send();
    await open(token);
    await addCustomer(acme, { email: "sam@example.com", name: "Sam Lee", country: "GB", number: "" });
    const [sam] = await acme.select().from(customer).where(eq(customer.email, "sam@example.com"));
    await acme.update(ticket).set({ customerId: sam.id });
    expect(await saveRequestPhone(acme, token, number, after(MINUTE))).toEqual({ state: "saved" });
    expect((await phones()).sort((a, b) => a.email.localeCompare(b.email))).toEqual([
      { email: "sam@example.com", phone: null },
      { email: "tom@example.com", phone: saved },
    ]);
  });
});

describe("when the mail service can't be reached", () => {
  const late = (now: Date, forMs?: number) => sendLateConfirmEmails({ ...deps, main, workspaces }, now, forMs);

  it("the request is kept and said to be delayed, and the daily job sends its link, which then works for 7 days", async () => {
    down = true;
    expect(await sendRequest(deps, tom, start)).toEqual({ ok: true, email: "tom@example.com", delayed: true });
    expect(await late(after(5 * MINUTE))).toBe(0);
    down = false;
    expect(await late(after(DAY))).toBe(1);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "tom@example.com", subject: "Confirm your request to Acme Support" });
    // Once sent, never again.
    expect(await late(after(2 * DAY))).toBe(0);

    expect(await open(tokenIn(mails[0]), after(8 * DAY - 1))).toMatchObject({ state: "sent", number: 1 });
  });

  it("a first link that arrived after all keeps working beside the late one", async () => {
    const first = await send();
    await acme.update(outgoingEmail).set({ state: "failed" });
    expect(await late(after(DAY))).toBe(1);
    const second = tokenIn(mails.at(-1)!);
    expect(second).not.toBe(first);
    expect(await open(first, after(2 * DAY))).toMatchObject({ state: "sent", number: 1 });
    expect(await open(second, after(2 * DAY))).toEqual({ state: "already", number: 1 });
  });

  it("the daily job gives up 7 days after sending, and leaves requests whose link has gone alone", async () => {
    await send();
    down = true;
    await sendRequest(deps, { ...tom, email: "sam@example.com" }, start);
    expect(await late(after(6 * DAY))).toBe(0);
    down = false;
    mails = [];
    expect(await late(after(7 * DAY))).toBe(0);
    expect(mails).toEqual([]);
  });

  it("the daily job sends for every workspace, from its own address, and stops when its time is up", async () => {
    down = true;
    await sendRequest(deps, tom, start);
    await sendRequest({ ...deps, db: bolt, workspace: { name: "Bolt", slug: "bolt", region: "eu", senderName: null, poweredByOnEmails: true } }, tom, start);
    down = false;
    expect(await late(after(DAY), 0)).toBe(0);
    expect(await late(after(DAY))).toBe(2);
    expect(mails.map((mail) => mail.from).sort()).toEqual(["Acme Support <acme@mail.chatnow.help>", "Bolt Support <bolt@mail.chatnow.help>"]);
    expect(mails.find((mail) => mail.from!.startsWith("Bolt"))!.text).toContain("http://bolt.localhost:3000/contact/confirm?token=");
  });

  it("one that was cut off while sending is sent by the daily job too", async () => {
    await send();
    await acme.update(outgoingEmail).set({ state: "sending", updatedAt: start });
    expect(await late(after(30_000))).toBe(0);
    expect(await late(after(DAY))).toBe(1);
  });
});
