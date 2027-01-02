// ChatNow email (#460, spec #457) against real Postgres: PGlite in memory, with a mail service that is a list and can be told
// to refuse.
import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegionDbs } from "@/db/client";
import { sentStaffEmail } from "@/db/schema";
import { emailCount } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { countStaffBounce } from "@/features/email-counts/staff-emails";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import type { ChatNowEmail, ChatNowEmailKind } from "./chatnow-email";

let regionDbs: RegionDbs;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let by: TestChatNowMail;

beforeAll(async () => {
  const dbs = await testDatabases({ regions: ["eu", "uk"] });
  ({ regionDbs, workspaces } = dbs);
  await Promise.all([regionDbs("eu"), regionDbs("uk")]);
  acme = await makeWorkspace({ main: dbs.main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme", dataRegion: "uk" }, [
    { id: "u-priya", name: "Priya Shah", email: "priya@example.com" },
  ]);
});

beforeEach(async () => {
  await acme.delete(emailCount);
  for (const region of ["eu", "uk"]) await (await regionDbs(region)).delete(sentStaffEmail);
  by = testChatNowMail(regionDbs);
});
afterEach(() => vi.restoreAllMocks());

const ofAcme = () => ({ db: acme, workspace: { id: "w-acme", region: "uk" } });
const email = (values: Partial<ChatNowEmail> = {}): ChatNowEmail => ({
  to: "priya@example.com",
  subject: "A subject",
  text: "Words",
  html: "<p>Words</p>",
  kind: "staff",
  key: "one",
  whose: ofAcme(),
  ...values,
});
const send = async (values: Partial<ChatNowEmail> = {}) => (await by.chatNow.send([email(values)]))[0];

const counts = async () => (await acme.select().from(emailCount).orderBy(emailCount.kind)).map(({ kind, emails }) => [kind, emails]);
const remembered = async (region: string) => (await regionDbs(region)).select().from(sentStaffEmail);
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

it("hands the mail service the email as given, from ChatNow's own address, in the workspace's region", async () => {
  expect(await send()).toEqual({ taken: true, serviceId: "service-1" });
  expect(by.mails).toEqual([
    { to: "priya@example.com", subject: "A subject", text: "Words", html: "<p>Words</p>", region: "uk", idempotencyKey: "one", headers: { "Auto-Submitted": "auto-generated" } },
  ]);
});

it("tries three times: refused twice it goes, refused three times it doesn't", async () => {
  quiet();
  by.failNext(2);
  expect(await send()).toMatchObject({ taken: true });
  expect(by.tries).toHaveLength(3);
  by.tries.length = 0;
  by.failNext(3);
  expect(await send({ key: "two" })).toEqual({ taken: false });
  expect(by.tries).toHaveLength(3);
  expect(by.mails).toHaveLength(1);
});

it("gives every try at one email the same key, and another email another", async () => {
  by.failNext(2);
  await send({ key: "one" });
  await send({ key: "two" });
  expect(by.tries.map((mail) => mail.idempotencyKey)).toEqual(["one", "one", "one", "two"]);
});

it.each<[ChatNowEmailKind, Record<string, string> | undefined]>([
  ["staff", { "Auto-Submitted": "auto-generated" }],
  ["account", { "Auto-Submitted": "auto-generated" }],
  ["forwarding_test", undefined],
])("marks an email of the kind %s as automatic, unless it is the forwarding test", async (kind, headers) => {
  await send({ kind });
  expect(by.mails[0].headers).toEqual(headers);
});

it.each<ChatNowEmailKind>(["staff", "account", "forwarding_test"])("counts a workspace's email of the kind %s that was taken, and no other", async (kind) => {
  quiet();
  by.failNext(3);
  await send({ kind });
  expect(await counts()).toEqual([]);
  await send({ kind });
  expect(await counts()).toEqual([[kind, 1]]);
});

it("remembers a workspace's email in its region by the service's ID and the workspace alone, so that its bounce counts once", async () => {
  await send();
  expect(await remembered("uk")).toEqual([{ serviceId: "service-1", workspaceId: "w-acme", sentAt: expect.any(Date) }]);
  expect(await remembered("eu")).toEqual([]);
  const bounce = () => countStaffBounce({ regionDbs, workspaces }, { serviceId: "service-1" });
  expect([await bounce(), await bounce()]).toEqual([true, false]);
  expect(await counts()).toEqual([["bounced", 1], ["staff", 1]]);
});

it("neither counts nor remembers an email with no workspace, and sends it from its region", async () => {
  expect(await send({ kind: "account", whose: { noWorkspaceIn: "uk" } })).toMatchObject({ taken: true });
  expect(by.mails[0].region).toBe("uk");
  expect(await counts()).toEqual([]);
  expect([...(await remembered("uk")), ...(await remembered("eu"))]).toEqual([]);
});

it("logs an email that couldn't go with its kind and its workspace or region, and no address", async () => {
  const logged = quiet();
  by.failNext(Infinity);
  expect(await send({ kind: "account" })).toEqual({ taken: false });
  expect(await send({ kind: "account", whose: { noWorkspaceIn: "eu" } })).toEqual({ taken: false });
  const lines = logged.mock.calls.map((call) => call.join(" "));
  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain("ChatNow email not sent (account). Workspace: w-acme");
  expect(lines[1]).toContain("ChatNow email not sent (account). Region: eu");
  // The test's mail service names the address in its error.
  expect(lines.join(" ")).not.toContain("@");
});

it("sends each of a list on its own: one that can't go doesn't stop the rest, and each is counted", async () => {
  quiet();
  by.failNext(3);
  const answers = await by.chatNow.send(["a", "b", "c"].map((key) => email({ key, to: `${key}@example.com` })));
  expect(answers.map((answer) => answer.taken)).toEqual([false, true, true]);
  expect(await counts()).toEqual([["staff", 2]]);
});

it("still sends, remembers and answers when counting fails, and logs that with no address", async () => {
  const logged = quiet();
  await acme.execute(sql`alter table email_count rename to email_count_gone`);
  try {
    expect(await send()).toEqual({ taken: true, serviceId: "service-1" });
  } finally {
    await acme.execute(sql`alter table email_count_gone rename to email_count`);
  }
  expect(await remembered("uk")).toHaveLength(1);
  expect(logged).toHaveBeenCalledOnce();
  expect(logged.mock.calls.flat().join(" ")).not.toContain("@");
});

it("still sends, counts and answers when the region database is down, and logs that with no address", async () => {
  const logged = quiet();
  by = testChatNowMail(async () => Promise.reject(new Error("down")));
  expect(await send()).toEqual({ taken: true, serviceId: "service-1" });
  expect(await counts()).toEqual([["staff", 1]]);
  expect(logged).toHaveBeenCalledOnce();
  expect(logged.mock.calls.flat().join(" ")).not.toContain("@");
});

it("never holds the next email up for a count", async () => {
  let countNow = () => {};
  const held = new Promise<void>((resolve) => (countNow = resolve));
  const slowDbs: RegionDbs = async (region) => (await held, regionDbs(region));
  by = testChatNowMail(slowDbs);
  const sending = by.chatNow.send([email({ key: "a" }), email({ key: "b" })]);
  await vi.waitFor(() => expect(by.mails).toHaveLength(2));
  countNow();
  await sending;
  expect(await remembered("uk")).toHaveLength(2);
});

describe("the types", () => {
  it("refuse a workspace's email that isn't counted, and a sender address, reply address or header of the sender's own", () => {
    const { whose, ...rest } = email();
    const workspace = { id: "w-acme", region: "uk" };
    // Never run: `npm run typecheck` is what checks these.
    const refused: (() => ChatNowEmail)[] = [
      // @ts-expect-error a workspace without its database
      () => ({ ...rest, whose: { workspace } }),
      // @ts-expect-error a workspace passed as no workspace
      () => ({ ...rest, whose: workspace }),
      // @ts-expect-error both
      () => ({ ...rest, whose: { db: acme, workspace, noWorkspaceIn: "uk" } }),
      // @ts-expect-error a sender address
      () => ({ ...rest, whose, from: "a@example.com" }),
      // @ts-expect-error a reply address
      () => ({ ...rest, whose, replyTo: "a@example.com" }),
      // @ts-expect-error a header
      () => ({ ...rest, whose, headers: {} }),
    ];
    expect(refused).toHaveLength(6);
  });
});
