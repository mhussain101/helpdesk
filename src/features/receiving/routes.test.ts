// The two ways an email comes in (#148): the mail service's webhook, and the test page that stands in for it locally and
// on previews. Their handlers are called directly with a Request, on a real Postgres (PGlite, in memory).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { heldMessage, message, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { POST as webhook } from "@/app/api/email/webhook/route";
import { GET as testPage, POST as testSend } from "@/app/test-email/route";

vi.mock("server-only", () => ({}));
/** What was left for after the response: a request isn't really being answered here. */
const later: (() => unknown)[] = [];
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => void later.push(task),
  connection: async () => {},
}));

const app = globalThis as unknown as { helpdeskDb?: Promise<Db>; helpdeskWorkspaces?: Promise<WorkspaceDirectory> };
let acme: WorkspaceDb;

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
  const accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values({ id: "w-acme", name: "Acme", slug: "acme" });
  await accounts.insert(user).values({ id: "u-priya", name: "Priya Shah", email: "priya@example.com", emailVerified: true });
  await accounts.insert(member).values({ id: "m-1", organizationId: "w-acme", userId: "u-priya", role: "owner" });
  const workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  app.helpdeskDb = Promise.resolve(accounts);
  app.helpdeskWorkspaces = Promise.resolve(workspaces);
  acme = await workspaces.open("w-acme");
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
  delete app.helpdeskDb;
  delete app.helpdeskWorkspaces;
});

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
    expect(later).toHaveLength(1);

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
    expect(later).toHaveLength(1);
  });

  it.each([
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

  it.each(["7", "x", "99999999999"])("sends nothing in reply to a ticket #%s that isn't there", async (inReplyTo) => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await (await send({ inReplyTo })).text()).toContain("Not sent: that workspace has no such ticket, or it has no email to reply to.");
    expect(await tickets()).toEqual([]);
  });

  it("shows what was typed as text, never as part of the page", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const answer = await (await send({ subject: '"><script>alert(1)</script>', message: "</textarea><b>hi</b>", to: "<i>x</i>" })).text();
    expect(answer).not.toMatch(/<script|<b>|<i>/);
    expect(answer).toContain("&lt;script&gt;");
  });
});
