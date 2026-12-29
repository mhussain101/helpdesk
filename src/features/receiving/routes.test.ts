// The two ways an email comes in (#148): the mail service's webhook, and the test page that stands in for it locally and
// on previews. Their handlers are called directly with a Request, on a real Postgres (PGlite, in memory).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb, type RegionDb, type RegionDbs } from "@/db/client";
import { emailCount, heldMessage, message, outgoingEmail, supportAddress, ticket, user } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addSupportAddress, sendForwardingTest, supportAddresses } from "@/features/settings/support-addresses";
import { memoryRegionDbs } from "@/test/region-dbs";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { sendReply } from "@/features/workspace-mail/workspace-mail";
import { createMailer } from "@/lib/mailer";
import { POST as webhook } from "@/app/api/email/webhook/route";
import { GET as testPage, POST as testSend } from "@/app/test-email/route";
import { makeWorkspace } from "@/test/workspaces";

vi.mock("server-only", () => ({}));
/** What was left for after the response: a request isn't really being answered here. */
const later: (() => unknown)[] = [];
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => void later.push(task),
  connection: async () => {},
}));

const app = globalThis as unknown as { helpdeskMainDb?: Promise<MainDb>; helpdeskRegionDbs?: Map<string, Promise<RegionDb>>; helpdeskWorkspaces?: Promise<WorkspaceDirectory> };
let acme: WorkspaceDb;
let regionDbs: RegionDbs;

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
/** The mail service: gives a received email's content, and takes the emails we send. */
let serviceIsDown: boolean;
/** The headers of the email it gives. */
let headers: Record<string, string>;
let taken: { to: string[]; subject: string }[];

beforeEach(async () => {
  later.length = 0;
  serviceIsDown = false;
  taken = [];
  headers = { from: "Tom Baker <tom@example.com>" };
  const main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  app.helpdeskMainDb = Promise.resolve(main);
  regionDbs = memoryRegionDbs();
  // Ready before the test, which may use neither, as they are closed after it.
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  app.helpdeskRegionDbs = new Map(["eu", "uk"].map((code) => [code, regionDbs(code)]));
  app.helpdeskWorkspaces = Promise.resolve(workspaces);
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
  vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("RESEND_API_KEY", "re_key");
  vi.stubEnv("EMAIL_FROM", "ChatNow <accounts@chatnow.help>");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (serviceIsDown) return new Response("down", { status: 503 });
    if (init.method === "POST") {
      taken.push(JSON.parse(init.body as string));
      return Response.json({ id: "sent-1" });
    }
    return Response.json({ from: "tom@example.com", subject: "Where is my parcel", text: "It was due on Monday.", headers, message_id: "<1@example.com>" });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete app.helpdeskMainDb;
  delete app.helpdeskRegionDbs;
  delete app.helpdeskWorkspaces;
});

const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };
/** Ticket #1, from Tom, with Priya's reply, which left it Pending. sent: the mail service took the reply, as "sent-1". */
async function repliedTicket({ sent = true } = {}): Promise<string> {
  const made = await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "" });
  const added = made.ok && (await addMessage(acme, priya, made.id, { kind: "reply", body: "It's on its way.", status: "pending" }));
  if (!made.ok || !added || !added.ok || !added.email) throw new Error("not emailed");
  if (sent) await sendReply({ db: acme, workspace: { name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true }, mailer: createMailer() }, added.email);
  return made.id;
}
/** What the ticket shows of that reply. undelivered: how many history lines say that it couldn't be delivered. */
async function replyOn(id: string) {
  const { status, thread } = (await getTicket(acme, id))!;
  const delivery = thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0];
  return { status, delivery, undelivered: thread.filter((entry) => entry.kind === "undelivered").length };
}

const tickets = () => acme.select({ number: ticket.number, subject: ticket.subject, source: ticket.source }).from(ticket).orderBy(ticket.number);

describe("the webhook", () => {
  function call(event: unknown, secret = SECRET) {
    const body = JSON.stringify(event);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`msg_1.${timestamp}.${body}`).digest("base64");
    return webhook(
      new Request("http://localhost/api/email/webhook", {
        method: "POST",
        body,
        headers: { "svix-id": "msg_1", "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` },
      }),
    );
  }
  const received = (to = "acme@mail.chatnow.help") => ({ type: "email.received", data: { email_id: "e-1", to: [to] } });

  it("makes a ticket of a received email, and sends its receipt after answering", async () => {
    expect((await call(received())).status).toBe(200);
    expect(await tickets()).toEqual([{ number: 1, subject: "Where is my parcel", source: "email" }]);
    expect(taken).toEqual([]);
    for (const task of later) await task();
    expect(taken).toMatchObject([{ to: ["tom@example.com"], subject: "Re: Where is my parcel [#1]" }]);
    // Delivered again: taken, and nothing more comes of it.
    later.length = 0;
    expect((await call(received())).status).toBe(200);
    expect([(await tickets()).length, later.length]).toEqual([1, 0]);
  });

  it("holds an automatic reply, by its headers, and sends nothing", async () => {
    headers = { from: "Tom Baker <tom@example.com>", "auto-submitted": "auto-replied" };
    expect((await call(received())).status).toBe(200);
    expect(await acme.select({ reason: heldMessage.reason }).from(heldMessage)).toEqual([{ reason: "automatic_reply" }]);
    expect([await tickets(), later]).toEqual([[], []]);
  });

  it.each(["email.bounced", "email.suppressed"])("says on a reply that it couldn't be delivered (%s), and tells staff once", async (type) => {
    await acme.update(user).set({ ticketEmails: true });
    const id = await repliedTicket();
    taken = [];
    const event = { type, data: { email_id: "sent-1", from: "Acme Support <acme@mail.chatnow.help>", to: ["tom@example.com"] } };
    expect((await call(event)).status).toBe(200);
    expect((await call(event)).status).toBe(200);
    expect(await replyOn(id)).toEqual({ status: "open", delivery: { state: "bounced", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: [], failed: ["tom@example.com"], asLinks: false }, undelivered: 1 });
    for (const task of later) await task();
    expect(taken).toMatchObject([{ to: ["priya@example.com"], subject: "Your reply on #1 couldn't be delivered" }]);
  });

  it("says on a reply that it was delivered, however often it is told, and emails nobody", async () => {
    await acme.update(user).set({ ticketEmails: true });
    const id = await repliedTicket();
    taken = [];
    const event = { type: "email.delivered", data: { email_id: "sent-1", from: "Acme Support <acme@mail.chatnow.help>", to: ["tom@example.com"] } };
    expect((await call(event)).status).toBe(200);
    expect((await call(event)).status).toBe(200);
    expect(await replyOn(id)).toEqual({ status: "pending", delivery: { state: "sent", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: ["tom@example.com"], failed: [], asLinks: false }, undelivered: 0 });
    for (const task of later) await task();
    expect(taken).toEqual([]);
  });

  it("counts an email to staff that couldn't be delivered, once (#287)", async () => {
    await acme.update(user).set({ ticketEmails: true });
    const id = await repliedTicket({ sent: false });
    await sendTicketNews({ main: await app.helpdeskMainDb!, regionDbs, db: acme, workspace: { id: "w-acme", region: "eu" }, mailer: createMailer() }, { kind: "new_ticket", ticketId: id, by: null });
    const event = { type: "email.bounced", data: { email_id: "sent-1", from: "ChatNow <accounts@chatnow.help>", to: ["priya@example.com"] } };
    expect((await call(event)).status).toBe(200);
    expect((await call(event)).status).toBe(200);
    expect(await acme.select({ kind: emailCount.kind, emails: emailCount.emails }).from(emailCount).orderBy(emailCount.kind)).toEqual([{ kind: "bounced", emails: 1 }, { kind: "staff", emails: 1 }]);
  });

  it("answers with an error to a bounce that comes before its email's ID is saved, so that it is sent again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await repliedTicket({ sent: false });
    expect((await call({ type: "email.bounced", data: { email_id: "sent-1", from: "acme@mail.chatnow.help" } })).status).toBe(500);
  });

  it("refuses a call that the mail service didn't sign", async () => {
    expect((await call(received(), "whsec_plJ3nmyCDGBKInavdOK15jsl")).status).toBe(401);
    expect(await tickets()).toEqual([]);
  });

  it("answers that it took an email it drops, or another kind of event, so that it isn't sent again", async () => {
    expect((await call(received("nobody@mail.chatnow.help"))).status).toBe(200);
    expect((await call({ type: "email.bounced", data: {} })).status).toBe(200);
    expect([(await tickets()).length, later.length]).toEqual([0, 0]);
  });

  it("answers with an error when the email can't be fetched, so that it is sent again", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    serviceIsDown = true;
    expect((await call(received())).status).toBe(500);
    expect(log).toHaveBeenCalled();
    serviceIsDown = false;
    expect((await call(received())).status).toBe(200);
    expect(await tickets()).toHaveLength(1);
  });
});

describe("the test page", () => {
  const filled = { from: "Tom Baker <tom@example.com>", to: "acme@mail.chatnow.help", subject: "Where is my parcel", message: "It was due\r\non Monday.", messageId: "<test-1@example.com>", inReplyTo: "", kind: "" };
  function send(values: Partial<typeof filled> = {}) {
    const body = new FormData();
    for (const [name, value] of Object.entries({ ...filled, ...values })) body.set(name, value);
    return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
  }

  it.each([
    ["production", { VERCEL: "1", VERCEL_ENV: "production" }],
    ["a deployment that doesn't say what it is", { VERCEL: "1", VERCEL_ENV: "" }],
  ])("isn't found on %s, and takes nothing there", async (_, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    expect((await testPage()).status).toBe(404);
    expect((await send()).status).toBe(404);
    expect(await tickets()).toEqual([]);
  });

  it.each([
    ["a preview", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["a computer", { VERCEL: "", VERCEL_ENV: "" }],
  ])("sends an email in on %s, as the webhook would", async (_, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const page = await testPage();
    expect([page.status, page.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"]);
    expect(await page.text()).toContain("<form");

    const answer = await send();
    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain("Ticket #1 made in Acme");
    expect(await tickets()).toEqual([{ number: 1, subject: "Where is my parcel", source: "email" }]);
    expect(await acme.select({ body: message.body }).from(message)).toEqual([{ body: "It was due\non Monday." }]);
    expect(await acme.select({ to: outgoingEmail.to, kind: outgoingEmail.kind }).from(outgoingEmail)).toEqual([{ to: "tom@example.com", kind: "receipt" }]);
    // Its receipt, and the emails to staff (#154).
    expect(later).toHaveLength(2);

    expect(await (await send()).text()).toContain("Ticket #1 in Acme was already made from this email");
    expect(await (await send({ to: "nobody@mail.chatnow.help" })).text()).toContain("Dropped");
    expect(await tickets()).toHaveLength(1);
  });

  it("sends a reply to a ticket's last email in, whatever its subject", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    await send();
    const reply = { inReplyTo: "1", subject: "Hello", message: "Any news?", messageId: "<test-2@example.com>" };
    expect(await (await send(reply)).text()).toContain("Reply added to ticket #1 in Acme. A reply gets no receipt.");
    expect(await tickets()).toHaveLength(1);
    expect(await acme.select({ body: message.body }).from(message).orderBy(message.createdAt)).toEqual([{ body: "It was due\non Monday." }, { body: "Any news?" }]);
    // The first one's receipt and emails to staff, and the reply's emails to staff (#154).
    expect(later).toHaveLength(3);
  });

  it.each([
    ["virus", "May contain a virus"],
    ["spam", "Looks like spam"],
    ["automatic_reply", "Automatic reply"],
    ["delivery_failure", "Delivery failure notice"],
  ])("sends an %s in, which is held with its reason", async (kind, reason) => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await (await testPage()).text()).toContain(`<option value="${kind}">${reason}</option>`);
    const first = await (await send({ kind })).text();
    expect(first).toContain(`Held in Acme: ${reason}. Nothing was sent.`);
    expect(first).toContain(`<option value="${kind}" selected>`);
    expect(await (await send({ kind })).text()).toContain(`Already held in Acme from this email: ${reason}. Nothing new was held or sent.`);
    expect([await tickets(), later]).toEqual([[], []]);
  });

  it("sends the chosen files in with the email (#198)", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    // One that is refused: a kept one would go in the project's own folder.
    const body = new FormData();
    for (const [name, value] of Object.entries({ from: "tom@example.com", to: "acme@mail.chatnow.help", subject: "Broken lid", message: "See the photo.", messageId: "<files@example.com>" })) body.set(name, value);
    body.append("files", new File(["order"], "order.zip"));
    // What a browser sends when none is chosen.
    body.append("files", new File([], ""));
    expect(await (await testSend(new Request("http://localhost/test-email", { method: "POST", body }))).text()).toContain("Ticket #1 made in Acme.");
    expect(await acme.select({ leftOut: message.leftOut }).from(message)).toEqual([{ leftOut: [{ name: "order.zip", reason: "type" }] }]);
  });

  it.each(["7", "x", "99999999999"])("sends nothing in reply to a ticket #%s that isn't there", async (inReplyTo) => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await (await send({ inReplyTo })).text()).toContain("Not sent: that workspace has no such ticket, or it has no email to reply to.");
    expect(await tickets()).toEqual([]);
  });

  describe("Deliver a reply", () => {
    const deliver = (ticket: string, address = "acme@mail.chatnow.help") => {
      const body = new FormData();
      body.set("deliverAddress", address);
      body.set("deliverTicket", ticket);
      return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
    };

    it("does what the mail service does when the ticket's last reply is delivered", async () => {
      const id = await repliedTicket();
      vi.stubEnv("VERCEL_ENV", "preview");
      expect(await (await deliver(" 1 ")).text()).toContain("The last reply on ticket #1 in Acme was delivered to tom@example.com.");
      expect(await replyOn(id)).toMatchObject({ status: "pending", delivery: { state: "sent", delivered: ["tom@example.com"] } });
    });

    it("delivers nothing without an emailed reply, a ticket or a workspace, or on the live site", async () => {
      const id = await repliedTicket();
      expect((await deliver("1")).status).toBe(404);
      expect((await replyOn(id)).delivery).toMatchObject({ delivered: [] });
      vi.stubEnv("VERCEL_ENV", "preview");
      for (const asked of [await deliver("7"), await deliver("x"), await deliver("1", "nobody@mail.chatnow.help")]) {
        expect(await asked.text()).toContain("Nothing delivered: that workspace has no such ticket, or no reply on it was emailed.");
      }
    });
  });

  describe("Bounce a reply", () => {
    const NOTHING = "Nothing bounced: that workspace has no such ticket, or no reply on it was emailed.";
    async function bounce(ticket: string, address = "acme@mail.chatnow.help", failed = "") {
      const body = new FormData();
      body.set("bounceAddress", address);
      body.set("bounceFor", failed);
      body.set("bounceTicket", ticket);
      return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
    }

    it("does what the mail service does when the ticket's last reply can't be delivered", async () => {
      const id = await repliedTicket();
      vi.stubEnv("VERCEL_ENV", "preview");
      expect(await (await bounce("1")).text()).toContain("The last reply on ticket #1 in Acme couldn&#39;t be delivered to tom@example.com.");
      expect(await replyOn(id)).toEqual({ status: "open", delivery: { state: "bounced", attempt: 1, to: "tom@example.com", cc: [], left: null, delivered: [], failed: ["tom@example.com"], asLinks: false }, undelivered: 1 });
      expect(await (await bounce(" 1 ")).text()).toContain("The last reply on ticket #1 in Acme had already bounced. Nothing changed.");
      expect((await replyOn(id)).undelivered).toBe(1);
    });

    it("bounces it for the address given, one that it was sent to (#192)", async () => {
      const id = await repliedTicket();
      vi.stubEnv("VERCEL_ENV", "preview");
      expect(await (await bounce("1", undefined, "sam@example.com")).text()).toContain("no reply on it was emailed to that address.");
      expect(await (await bounce("1", undefined, "Tom@example.com")).text()).toContain("couldn&#39;t be delivered to tom@example.com.");
      expect((await replyOn(id)).delivery).toMatchObject({ failed: ["tom@example.com"] });
    });

    it("bounces nothing without an emailed reply, a ticket or a workspace", async () => {
      vi.stubEnv("VERCEL_ENV", "preview");
      await send();
      for (const asked of [await bounce("1"), await bounce("7"), await bounce("x"), await bounce("99999999999"), await bounce("1", "nobody@mail.chatnow.help")]) {
        expect(await asked.text()).toContain(NOTHING);
      }
    });

    it("isn't there on the live site", async () => {
      const id = await repliedTicket();
      expect((await bounce("1")).status).toBe(404);
      expect((await replyOn(id)).status).toBe("pending");
    });
  });

  describe("Forward a test email (#203)", () => {
    const forward = (forwardFrom: string, forwardAddress = "acme@mail.chatnow.help") => {
      const body = new FormData();
      for (const [name, value] of Object.entries({ forwardAddress, forwardFrom })) body.set(name, value);
      return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
    };
    const priyas = () => ({ staff: { role: "owner" }, workspace: { id: "w-acme", slug: "acme", region: "eu" }, db: acme });
    beforeEach(async () => {
      vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-for-this-test");
      const main = await (globalThis as unknown as { helpdeskMainDb: Promise<MainDb> }).helpdeskMainDb;
      await addSupportAddress({ main, regionDbs }, priyas(), "support@acme.com");
      const [{ id }] = (await supportAddresses(priyas()))!;
      await sendForwardingTest({ regionDbs, mailer: { send: async () => ({ id: null }) } }, priyas(), id);
    });

    it("does what the business's email provider does: the test passes, and is no ticket", async () => {
      vi.stubEnv("VERCEL_ENV", "preview");
      expect(await (await forward(" Support@acme.com ")).text()).toContain("The test email to Support@acme.com was forwarded to Acme.");
      expect(await supportAddresses(priyas())).toMatchObject([{ status: "works" }]);
      expect([await acme.$count(ticket), await acme.$count(heldMessage)]).toEqual([0, 0]);
    });

    it("forwards nothing for an address that was sent none, or at no workspace; and isn't there on the live site", async () => {
      expect((await forward("support@acme.com")).status).toBe(404);
      vi.stubEnv("VERCEL_ENV", "preview");
      for (const asked of [await forward("billing@acme.com"), await forward("support@acme.com", "nobody@mail.chatnow.help")]) {
        expect(await asked.text()).toContain("Nothing forwarded");
      }
      expect(await supportAddresses(priyas())).toMatchObject([{ status: "waiting" }]);
    });
  });

  it("sends Google's code to a workspace (#204), but not on the live site", async () => {
    const google = (googleAddress: string) => {
      const body = new FormData();
      for (const [name, value] of Object.entries({ googleAddress, googleFrom: "support@acme.com" })) body.set(name, value);
      return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
    };
    expect((await google("acme@mail.chatnow.help")).status).toBe(404);
    vi.stubEnv("VERCEL_ENV", "preview");
    await acme.insert(supportAddress).values({ address: "support@acme.com" });
    const [, code] = (await (await google("acme@mail.chatnow.help")).text()).match(/code (\d{9}) for support@acme\.com was sent to Acme\./)!;
    expect(await acme.select({ code: supportAddress.googleCode }).from(supportAddress)).toEqual([{ code }]);
    expect(await acme.$count(ticket)).toBe(0);
    expect(await (await google("nobody@mail.chatnow.help")).text()).toContain("Nothing sent");
  });

  it("shows what was typed as text, never as part of the page", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const answer = await (await send({ subject: '"><script>alert(1)</script>', message: "</textarea><b>hi</b>", to: "<i>x</i>" })).text();
    expect(answer).not.toMatch(/<script|<b>|<i>/);
    expect(answer).toContain("&lt;script&gt;");
  });
});
