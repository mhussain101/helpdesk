// What the mail service says is handled in one place, whoever says it (#313): the test page's notice of something and Amazon's
// come to the same. Against real Postgres (PGlite in memory); Amazon is stood in for (src/test/amazon.ts).
import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { unfinishedSignUp } from "@/db/schema";
import { outgoingEmail } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { signUpOwner } from "@/features/auth/sign-up";
import { send } from "@/features/customer-email/customer-email";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { readWebhook, type WebhookCall } from "@/lib/mail-service";
import { REGIONS } from "@/lib/regions";
import { amazonCall, amazonNetwork, bounced, bounceTopicIn, delivered } from "@/test/amazon";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testSender } from "@/test/customer-emails";
import { testDatabases } from "@/test/databases";
import { testFileStore } from "@/test/files";
import { makeWorkspace, moveTo } from "@/test/workspaces";
import { handleCall } from "./handle-call";
import { bouncedReply, bouncedSignUps, deliveredReply } from "./test-notices";

const ID = "0107018dc83ba7e0-7b3149d7-3616-49c2-92b6-00e7d574f567-000000";
const ACME = "acme@uk.mail.chatnow.help";
const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };
let regionDbs: RegionDbs;

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
const deps = () => ({ main, workspaces, regionDbs, store: testFileStore() });

beforeEach(() => void vi.stubEnv("MAIL_SERVICE", "amazon"));
afterEach(() => vi.unstubAllEnvs());
beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["uk"] }));
  await Promise.all(REGIONS.map(({ code }) => regionDbs(code)));
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com" }]);
});

/** Ticket #1 alone in Acme, with Sam copied in, left Pending by a reply to both that Amazon took, sent from this subdomain. */
async function replied(slug = "acme"): Promise<string> {
  await acme.execute(sql`truncate email_count, ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
  const made = await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  const workspace = { id: "w-acme", slug, region: "uk" };
  await addCc({ main, db: acme, workspace }, priya, made.id, "sam@example.com");
  const added = await addMessage(acme, priya, made.id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not emailed");
  await send(testSender(acme, { workspace, serviceId: () => ID }), added.email);
  return made.id;
}
/** What the ticket shows, without its IDs and times, which differ each time it is made, and so may the order of what was saved in one millisecond. */
async function shown(id: string) {
  const { status, thread } = (await getTicket(acme, id))!;
  return { status, kinds: thread.map((entry) => entry.kind).sort(), delivery: thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0] };
}

/** What the webhook reads of this news from Amazon. */
const amazonSays = (news: unknown) => readWebhook(amazonCall(news, { values: { TopicArn: bounceTopicIn("uk") } }), amazonNetwork("").options);

it("a reply that bounced: the same notice, and the same comes of it", async () => {
  const outcomes = [];
  for (const says of [() => bouncedReply(deps(), ACME, 1, "sam@example.com"), () => amazonSays(bounced({ failed: ["sam@example.com"] }))]) {
    const id = await replied();
    const call = (await says())!;
    expect(call).toEqual({ state: "undelivered", email: { serviceId: ID, from: ACME, failed: ["sam@example.com"] } });
    const { bounced: became, ...rest } = await handleCall(deps(), call);
    expect(became!.news!.ticketId).toBe(id);
    outcomes.push({ kind: became!.news!.kind, name: became!.workspace.name, failed: became!.failed, again: became!.again, rest, shown: await shown(id) });
  }
  expect(outcomes[0]).toEqual(outcomes[1]);
  expect(outcomes[0]).toMatchObject({ kind: "undelivered", name: "Acme", failed: ["sam@example.com"], again: false, shown: { status: "open", delivery: { state: "bounced", failed: ["sam@example.com"] } } });
  expect(outcomes[0].shown.kinds).toContain("undelivered");
});

it("a reply that was delivered", async () => {
  const outcomes = [];
  for (const says of [() => deliveredReply(deps(), ACME, 1), () => amazonSays(delivered({ to: ["tom@example.com", "sam@example.com"] }))]) {
    const id = await replied();
    const call = (await says())!;
    expect(call).toEqual({ state: "delivered", email: { serviceId: ID, from: ACME, delivered: ["tom@example.com", "sam@example.com"] } });
    const { delivered: outcome, ...rest } = await handleCall(deps(), call);
    outcomes.push({ name: outcome!.workspace.name, to: outcome!.to, rest, shown: await shown(id) });
  }
  expect(outcomes[0]).toEqual(outcomes[1]);
  expect(outcomes[0]).toMatchObject({ name: "Acme", to: "tom@example.com", rest: { received: [], bounced: null, signUpBounced: false, domain: null }, shown: { status: "pending", delivery: { state: "sent", delivered: ["tom@example.com", "sam@example.com"] } } });
});

it("a sign-up email that bounced", async () => {
  const uk = await regionDbs("uk");
  const values = { email: "olu@olus.example", password: "correct-horse-1", workspaceName: "Olu's", workspaceAddress: "olus", timezone: "Europe/London", dataRegion: "uk" };
  expect(await signUpOwner({ regionDbs, main, chatNow: testChatNowMail(regionDbs, { through: { send: async () => ({ id: ID }) } }).chatNow }, values)).toMatchObject({ ok: true });
  const outcomes = [];
  for (const says of [async () => (await bouncedSignUps(regionDbs, " Olu@Olus.example "))[0], () => amazonSays(bounced({ from: "ChatNow <accounts@chatnow.help>", failed: ["olu@olus.example"] }))]) {
    await uk.update(unfinishedSignUp).set({ emailBouncedAt: null });
    const call: WebhookCall = await says();
    expect(call).toEqual({ state: "undelivered", email: { serviceId: ID, from: "accounts@chatnow.help", failed: ["olu@olus.example"] } });
    const handled = await handleCall(deps(), call);
    const [{ at }] = await uk.select({ at: unfinishedSignUp.emailBouncedAt }).from(unfinishedSignUp);
    outcomes.push({ handled, recorded: at !== null });
  }
  expect(outcomes[0]).toEqual(outcomes[1]);
  expect(outcomes[0]).toEqual({ handled: { received: [], bounced: null, delivered: null, signUpBounced: true, domain: null }, recorded: true });
});

it("a call to ignore, or one that the service didn't sign, comes to nothing", async () => {
  for (const state of ["ignored", "refused"] as const) expect(await handleCall(deps(), { state })).toEqual({ received: [], bounced: null, delivered: null, signUpBounced: false, domain: null });
});

it("the test page names the From address the reply was sent from, whatever address is typed to find the workspace", async () => {
  await replied();
  // Acme has moved since: the owner types its new address.
  await moveTo(main, "w-acme", "acme-help", new Date());
  try {
    const typed = "acme-help@uk.mail.chatnow.help";
    expect(await deliveredReply(deps(), typed, 1)).toMatchObject({ email: { from: ACME } });
    const call = (await bouncedReply(deps(), typed, 1))!;
    expect(call).toMatchObject({ email: { from: ACME, failed: ["tom@example.com"] } });
    expect((await handleCall(deps(), call)).bounced).toMatchObject({ workspace: { name: "Acme" }, again: false });
    // It can bounce for someone else too (#192).
    expect((await handleCall(deps(), (await bouncedReply(deps(), typed, 1, "sam@example.com"))!)).bounced).toMatchObject({ again: true, failed: ["sam@example.com"] });
    // One sent before that was recorded came from the built-in address.
    await acme.update(outgoingEmail).set({ sentFrom: null });
    expect(await deliveredReply(deps(), typed, 1)).toMatchObject({ email: { from: typed } });
  } finally {
    await moveTo(main, "w-acme", "acme", new Date());
  }
});

it("the test page has no notice for a reply that wasn't emailed, or not to that address", async () => {
  await replied();
  expect(await bouncedReply(deps(), ACME, 1, "nobody@example.com")).toBeNull();
  for (const [address, number] of [[ACME, 2], ["nobody@uk.mail.chatnow.help", 1]] as const) {
    expect([await bouncedReply(deps(), address, number), await deliveredReply(deps(), address, number)]).toEqual([null, null]);
  }
});
