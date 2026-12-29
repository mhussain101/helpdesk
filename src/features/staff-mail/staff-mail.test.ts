// Emails to staff about tickets (#154, baseline §1k) against real Postgres: PGlite in memory, with a mail service that
// records what it is given and can be told to be down. Each email starts from what really causes it: a web form request,
// an email in, a ticket typed in, a held message let through, or a bounce.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { customer, heldMessage, outgoingEmail, ticket, user } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveBounce } from "@/features/receiving/bounces";
import { receiveEmail } from "@/features/receiving/receiving";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, changeTicket, createTicket, deleteTicket } from "@/features/tickets/tickets";
import { confirmRequest, sendRequest } from "@/features/web-form/requests";
import { emailsUsedToday, sendReply } from "@/features/workspace-mail/workspace-mail";
import type { IncomingEmail, Mail, Mailer } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { sendTicketNews, type TicketNews } from "./staff-mail";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

let regionDb: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
/** The emails the mail service took, and how many more tries it fails. */
let mails: Mail[];
let failures: number;
let tries: number;
const mailer: Mailer = {
  async send(mail) {
    tries += 1;
    if (failures > 0) {
      failures -= 1;
      throw new Error("The mail service is down");
    }
    mails.push(mail);
    return { id: `service-${++taken}` };
  },
};
let taken = 0;

const acmeWorkspace = { id: "w-acme", name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true };
const staff = [
  { id: "u-priya", name: "Priya Shah" },
  { id: "u-sam", name: "Sam Lee" },
  { id: "u-aisha", name: "Aisha Khan" },
];
const priya = { staffId: "u-priya", role: "owner", staff };
const everyone = ["aisha@example.com", "priya@example.com", "sam@example.com"];

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace(
    { main, workspaces },
    { id: "w-acme", name: "Acme", slug: "acme" },
    staff.map(({ id, name }) => ({ id, name, email: `${id.slice(2)}@example.com`, role: id === "u-priya" ? "owner" : "member" })),
  );
  // Another workspace's: never emailed about Acme's.
  await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com", ticketEmails: true }]);
});

beforeEach(async () => {
  vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
  vi.stubEnv("VERCEL_ENV", "production");
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  await main.update(workspaceList).set({ slug: "acme" }).where(eq(workspaceList.id, "w-acme"));
  mails = [];
  failures = 0;
  tries = 0;
  await switchOn("u-priya", "u-sam", "u-aisha");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Turns the switch on for these staff members of Acme, and off for the rest. */
async function switchOn(...ids: string[]) {
  for (const { id } of staff) await acme.update(user).set({ ticketEmails: ids.includes(id) }).where(eq(user.id, id));
}

/** Sends the news as the actions do, and returns the emails that staff were sent, by address. */
async function tell(news: TicketNews | null): Promise<Mail[]> {
  mails = [];
  if (news) await sendTicketNews({ main, regionDbs, db: acme, workspace: acmeWorkspace, mailer, pause: async () => {} }, news);
  return mails.sort((a, b) => a.to.localeCompare(b.to));
}
const to = (sent: Mail[]) => sent.map((mail) => mail.to);

let count = 0;
async function emailIn(values: Partial<IncomingEmail> = {}) {
  const [received] = await receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      messageId: `<tom-${++count}@example.com>`,
      to: ["acme@mail.chatnow.help"],
      from: { name: "Tom Baker", address: "tom@example.com" },
      subject: "Where is my parcel",
      text: "It was due on Monday.\n\nIs it lost?",
      html: "",
      answers: [],
      automatic: null, toList: [], ccList: [], files: [], verdict: null,
      ...values,
    },
  );
  return received;
}

const form = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Where is my parcel", message: "It was due on Monday.", botCheck: "a-token", trap: "" };
/** Holds a web form request, and returns its link's token. */
async function requestIn(): Promise<string> {
  await sendRequest({ regionDb, ip: null, botCheck: async () => "passed", db: acme, workspace: acmeWorkspace, mailer, pause: async () => {} }, form);
  return mails.at(-1)!.text.match(/token=(\S+)/)![1];
}

/** Ticket #1, typed in by Priya. */
async function typedIn(assignee = ""): Promise<string> {
  const made = await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee });
  if (!made.ok) throw new Error("refused");
  return made.id;
}
const assign = (id: string, staffId: string) => changeTicket(acme, priya, id, { field: "assignee", value: staffId });

/** Priya's reply on the ticket, emailed, which then bounces: the news of it. */
async function bouncedReply(id: string, status = "pending", deleted = false) {
  const added = await addMessage(acme, priya, id, { kind: "reply", body: "It's on its way.", status });
  if (!added.ok || !added.email) throw new Error("not emailed");
  await sendReply({ db: acme, workspace: acmeWorkspace, mailer }, added.email);
  if (deleted) await deleteTicket(acme, priya, id);
  const [email] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.id, added.email.id));
  const bounce = () => receiveBounce({ main, workspaces }, { serviceId: email.serviceId!, from: "acme@mail.chatnow.help", failed: [email.to] });
  return { news: (await bounce())!.news, again: bounce };
}

const LAST_LINE = "You can't answer by replying to this email. To stop these emails, open Your details.";

describe("a new ticket", () => {
  it("by email: tells staff who wrote, their whole message, and where the ticket is", async () => {
    const { news } = await emailIn();
    const sent = await tell(news);
    expect(to(sent)).toEqual(everyone);
    const [{ id }] = await acme.select().from(ticket);
    const link = `https://acme.chatnow.help/inbox/${id}`;
    expect(sent[0]).toMatchObject({
      subject: "New ticket #1: Where is my parcel",
      text: `Tom Baker (tom@example.com) wrote:\n\nIt was due on Monday.\n\nIs it lost?\n\n${link}\n\n${LAST_LINE}`,
    });
    expect(sent[0].html).toContain("Tom Baker (tom@example.com) wrote:");
    expect(sent[0].html).toContain("It was due on Monday.<br><br>Is it lost?");
    expect(sent[0].html).toMatch(new RegExp(`<a href="${link}"[^>]*>Open ticket</a>`));
    expect(sent[0].html).toContain("To stop these emails, open Your details.");
  });

  it("from the web form: tells staff once its sender confirms it, and not when the link is opened again", async () => {
    const token = await requestIn();
    const confirmed = await confirmRequest(acme, files, token);
    const sent = await tell(confirmed.state === "sent" ? confirmed.news : null);
    expect(to(sent)).toEqual(everyone);
    expect(sent[0]).toMatchObject({ subject: "New ticket #1: Where is my parcel", text: expect.stringContaining("It was due on Monday.") });
    expect(await confirmRequest(acme, files, token)).toEqual({ state: "already", number: 1 });
  });

  it("typed in: tells its assignee, or every other staff member, but never the one who typed it", async () => {
    const news = async (assignee: string) => tell({ kind: "new_ticket", ticketId: await typedIn(assignee), by: "u-priya" });
    expect(to(await news(""))).toEqual(["aisha@example.com", "sam@example.com"]);
    expect(to(await news("u-sam"))).toEqual(["sam@example.com"]);
    expect(await news("u-priya")).toEqual([]);
  });

  it("isn't told of twice when the same email is delivered twice", async () => {
    await emailIn({ messageId: "<once@example.com>" });
    expect(await emailIn({ messageId: "<once@example.com>" })).toMatchObject({ again: true, news: null });
  });
});

describe("a customer's reply", () => {
  it("tells staff who replied, on which ticket, and only the new message", async () => {
    await typedIn();
    const { news } = await emailIn({ subject: "Re: Where is my parcel [#1]", text: "It came, thanks." });
    const sent = await tell(news);
    expect(to(sent)).toEqual(everyone);
    expect(sent[0]).toMatchObject({
      subject: "Tom Baker replied on #1: Where is my parcel",
      text: expect.stringMatching(/^Tom Baker \(tom@example\.com\) wrote:\n\nIt came, thanks\.\n\nhttps:/),
    });
    expect(sent[0].text).not.toContain("It was due on Monday.");
  });

  it("tells only the assignee, and nobody when their switch is off", async () => {
    const id = await typedIn();
    await assign(id, "u-sam");
    const reply = async () => tell((await emailIn({ subject: "[#1]" })).news);
    expect(to(await reply())).toEqual(["sam@example.com"]);
    await switchOn("u-priya", "u-aisha");
    expect(await reply()).toEqual([]);
  });
});

describe("a held message", () => {
  it("tells nobody while it is held", async () => {
    expect(await emailIn({ automatic: "automatic_reply" })).toMatchObject({ held: "automatic_reply", news: null });
  });

  it("let through as a new ticket: tells everyone but whoever let it through, once", async () => {
    await emailIn({ automatic: "automatic_reply" });
    await requestIn();
    for (const { id } of await acme.select({ id: heldMessage.id }).from(heldMessage)) {
      const made = await ticketFromHeldMessage(acme, files, priya, id);
      const sent = await tell(made.ok ? made.news : null);
      expect(to(sent)).toEqual(["aisha@example.com", "sam@example.com"]);
      expect(sent[0].subject).toMatch(/^New ticket #\d: Where is my parcel$/);
      expect(await ticketFromHeldMessage(acme, files, priya, id)).toMatchObject({ ok: true, news: null });
    }
  });

  it("let through as a reply on its ticket: likewise, as a reply", async () => {
    await typedIn();
    await emailIn({ automatic: "automatic_reply", subject: "Re: Where is my parcel [#1]", text: "I'm away." });
    const [{ id }] = await acme.select({ id: heldMessage.id }).from(heldMessage);
    const made = await ticketFromHeldMessage(acme, files, priya, id);
    const sent = await tell(made.ok ? made.news : null);
    expect(to(sent)).toEqual(["aisha@example.com", "sam@example.com"]);
    expect(sent[0]).toMatchObject({ subject: "Tom Baker replied on #1: Where is my parcel", text: expect.stringContaining("I'm away.") });
  });
});

describe("a reply that couldn't be delivered", () => {
  it("tells the assignee, also when the reply was their own, and that the ticket is Open again", async () => {
    const { news, again } = await bouncedReply(await typedIn("u-priya"));
    const sent = await tell(news);
    expect(to(sent)).toEqual(["priya@example.com"]);
    const [{ id }] = await acme.select().from(ticket);
    expect(sent[0]).toMatchObject({
      subject: "Your reply on #1 couldn't be delivered",
      text:
        `Your reply on #1, "Where is my parcel", couldn't be delivered to tom@example.com. Check the address is right. The ticket is Open again.` +
        `\n\nhttps://acme.chatnow.help/inbox/${id}\n\n${LAST_LINE}`,
    });
    expect(await again()).toMatchObject({ again: true, news: null });
  });

  it("names the CCs' addresses that failed, not the customer's (#192)", async () => {
    const id = await typedIn("u-priya");
    for (const email of ["lee@example.com", "ana@example.com"]) await addCc({ main, db: acme, workspace: acmeWorkspace }, priya, id, email);
    const added = await addMessage(acme, priya, id, { kind: "reply", body: "It's on its way.", status: "pending" });
    if (!added.ok || !added.email) throw new Error("not emailed");
    await sendReply({ db: acme, workspace: acmeWorkspace, mailer }, added.email);
    const bounced = await receiveBounce({ main, workspaces }, { serviceId: `service-${taken}`, from: "acme@mail.chatnow.help", failed: ["lee@example.com", "ana@example.com"] });
    const [mail] = await tell(bounced!.news);
    expect(mail.text).toContain("couldn't be delivered to lee@example.com and ana@example.com. Check the address is right. The ticket is Open again.");
  });

  it.each(["new", "open"])("doesn't say the ticket is Open again when it was %s (owner, 26 Dec 2026)", async (status) => {
    const [mail] = await tell((await bouncedReply(await typedIn(), status)).news);
    expect(mail.text).toContain("Check the address is right.\n\n");
    expect(mail.text).not.toContain("Open again");
  });

  it("tells everyone when the ticket is unassigned, and nobody when it is deleted", async () => {
    expect(to(await tell((await bouncedReply(await typedIn())).news))).toEqual(everyone);
    expect((await bouncedReply(await typedIn(), "pending", true)).news).toBeNull();
  });

  it("tells nobody about a receipt's bounce", async () => {
    await emailIn();
    await acme.update(outgoingEmail).set({ state: "sent", serviceId: "receipt-1" });
    expect(await receiveBounce({ main, workspaces }, { serviceId: "receipt-1", from: "acme@mail.chatnow.help", failed: [] })).toMatchObject({ again: false, news: null });
  });
});

describe("every email to staff", () => {
  it("goes to nobody whose switch is off, as it is until they turn it on", async () => {
    await switchOn("u-sam");
    expect(to(await tell((await emailIn()).news))).toEqual(["sam@example.com"]);
    await acme.insert(user).values({ id: "u-later", name: "Later", email: "later@example.com", emailVerified: true, role: "member" });
    expect((await acme.select().from(user).where(eq(user.id, "u-later")))[0].ticketEmails).toBe(false);
    await acme.delete(user).where(eq(user.id, "u-later"));
  });

  it("comes from ChatNow itself, is marked as automatic, and uses up none of the workspace's emails", async () => {
    const { news } = await emailIn();
    const before = await acme.$count(outgoingEmail);
    const [mail] = await tell(news);
    expect(mail.from).toBeUndefined();
    expect(mail.replyTo).toBeUndefined();
    expect(mail.headers).toEqual({ "Auto-Submitted": "auto-generated" });
    expect(mail.text).not.toContain("Powered by");
    expect(await acme.$count(outgoingEmail)).toBe(before);
    expect(await emailsUsedToday(acme)).toBe(0);
  });

  it("opens the ticket at the subdomain the workspace has by then", async () => {
    const { news } = await emailIn();
    await main.update(workspaceList).set({ slug: "acme-help" }).where(eq(workspaceList.id, "w-acme"));
    expect((await tell(news))[0].text).toContain("https://acme-help.chatnow.help/inbox/");
  });

  it("names a customer who has no name by their address alone (owner, 26 Dec 2026)", async () => {
    await acme.insert(customer).values({ email: "tom@example.com" });
    const from = { name: null, address: "tom@example.com" };
    const [first] = await tell((await emailIn({ from })).news);
    expect(first.text).toMatch(/^tom@example\.com wrote:\n/);
    const [reply] = await tell((await emailIn({ from, subject: "Re: [#1]" })).news);
    expect(reply.subject).toBe("tom@example.com replied on #1: Where is my parcel");
  });

  it("keeps a subject on one line, and shows what a customer typed as text, never as HTML", async () => {
    await acme.insert(customer).values({ email: "tom@example.com", name: "Tom\r\nBaker <b>" });
    const [mail] = await tell((await emailIn({ text: "<script>alert(1)</script>" })).news);
    expect(mail.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(mail.html).not.toContain("<script>");
    const [reply] = await tell((await emailIn({ subject: "Re: [#1]" })).news);
    expect(reply.subject).toBe("Tom Baker <b> replied on #1: Where is my parcel");
  });

  it("isn't sent about a ticket that was deleted before it went", async () => {
    const { news } = await emailIn();
    const [{ id }] = await acme.select().from(ticket);
    await deleteTicket(acme, priya, id);
    expect(await tell(news)).toEqual([]);
  });

  it("is tried three times, with one key per person, and one that can't go doesn't stop the rest", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { news } = await emailIn();
    failures = 2;
    const all = await tell(news);
    expect(to(all)).toEqual(everyone);
    expect(new Set(all.map((mail) => mail.idempotencyKey)).size).toBe(3);
    failures = 3;
    tries = 0;
    expect(await tell(news)).toHaveLength(2);
    expect(tries).toBe(5);
  });
});
