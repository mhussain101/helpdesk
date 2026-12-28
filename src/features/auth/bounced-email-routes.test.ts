// How a bounced sign-up email reaches us (#274): the mail service's webhook, and the test page that stands in for it.
// Their handlers are called directly with a Request, on a real Postgres (PGlite, in memory).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as webhook } from "@/app/api/email/webhook/route";
import { POST as testSend } from "@/app/test-email/route";
import { createPgliteMainDb, type MainDb, type RegionDbs } from "@/db/client";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { amazonCall, amazonEnv, amazonNetwork, bounced, bounceTopicIn } from "@/test/amazon";
import { memoryRegionDbs } from "@/test/region-dbs";
import { signUpOwner } from "./sign-up";
import { findSignUp } from "./unfinished-sign-ups";

const regions = vi.hoisted(() => ({ dbs: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {}, connection: async () => {} }));
vi.mock("@/db/client", async (original) => ({
  ...(await original<typeof import("@/db/client")>()),
  getRegionDb: (region: string) => (regions.dbs as RegionDbs)(region),
}));

const app = globalThis as unknown as { helpdeskMainDb?: Promise<MainDb>; helpdeskWorkspaces?: Promise<WorkspaceDirectory> };
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const email = "priya@example.com";
let isBounced: () => Promise<boolean>;

beforeEach(async () => {
  const main = await createPgliteMainDb("memory://");
  app.helpdeskMainDb = Promise.resolve(main);
  app.helpdeskWorkspaces = Promise.resolve(createWorkspaceDirectory({ main, servers: { eu: memoryServer(), uk: memoryServer() } }));
  const regionDbs = memoryRegionDbs();
  regions.dbs = regionDbs;
  vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
  const result = await signUpOwner(
    { regionDbs, main, mailer: { send: async () => ({ id: "sent-1" }) } },
    { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "uk" },
  );
  if (!result.ok) throw new Error("sign-up failed");
  isBounced = async () => (await findSignUp(await regionDbs("uk"), result.workspaceId))!.emailBouncedAt !== null;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const FROM = "ChatNow <accounts@chatnow.help>";

describe("the webhook", () => {
  const resend = (id: string) => {
    const body = JSON.stringify({ type: "email.bounced", data: { email_id: id, from: FROM, to: [email] } });
    const time = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", Buffer.from(SECRET.slice(6), "base64")).update(`m1.${time}.${body}`).digest("base64");
    return webhook(new Request("http://localhost/api/email/webhook", { method: "POST", body, headers: { "svix-id": "m1", "svix-timestamp": time, "svix-signature": `v1,${signature}` } }));
  };

  it("records a bounce that Resend tells of", async () => {
    expect((await resend("sent-1")).status).toBe(200);
    expect(await isBounced()).toBe(true);
  });

  it("answers with an error to one that may be of an email being sent, so that it is sent again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await resend("sent-2")).status).toBe(500);
    expect(await isBounced()).toBe(false);
  });

  it.each([
    ["Permanent", "General"],
    ["Transient", "ContentRejected"],
  ])("records one that Amazon tells of, for good or not (%s)", async (type, subType) => {
    for (const [name, value] of Object.entries(amazonEnv)) vi.stubEnv(name, value);
    vi.stubGlobal("fetch", amazonNetwork("").options.fetch);
    const call = amazonCall(bounced({ id: "sent-1", from: FROM, failed: [email], type, subType }), { values: { TopicArn: bounceTopicIn("uk") } });
    expect((await webhook(call)).status).toBe(200);
    expect(await isBounced()).toBe(true);
  });
});

describe("the test page", () => {
  const bounce = async (address: string) => {
    const body = new FormData();
    body.set("signUpEmail", address);
    return testSend(new Request("http://localhost/test-email", { method: "POST", body }));
  };

  it("bounces the email of a sign-up that waits on it, on a preview", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await (await bounce("tom@example.com")).text()).toContain("Nothing bounced: no sign-up waits on an email to that address.");
    expect(await isBounced()).toBe(false);
    expect(await (await bounce(email)).text()).toContain("The sign-up email to priya@example.com couldn&#39;t be delivered.");
    expect(await isBounced()).toBe(true);
  });

  it("isn't there on the live site", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await bounce(email)).status).toBe(404);
    expect(await isBounced()).toBe(false);
  });
});
