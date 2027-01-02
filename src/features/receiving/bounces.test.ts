// What an email that couldn't be delivered does (#151), whoever it was to, against real Postgres: PGlite in memory. What it does to
// a customer's email and its ticket is in ../customer-email/bounces.test.ts, a sign-up's in ../auth/bounced-email.test.ts.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { sentStaffEmail, unfinishedSignUp } from "@/db/schema";
import { emailCount } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { signUpOwner } from "@/features/auth/sign-up";
import { send } from "@/features/customer-email/customer-email";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { REGIONS } from "@/lib/regions";
import { testSender, type TestSender } from "@/test/customer-emails";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { makeWorkspace } from "@/test/workspaces";
import { handleCall } from "./handle-call";

let regionDbs: RegionDbs;
const from = "acme@mail.chatnow.help";
const priya = { staffId: "u-priya", staff: [{ id: "u-priya", name: "Priya Shah" }] };

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let by: TestSender;

beforeAll(async () => {
  ({ main, regionDbs, workspaces } = await testDatabases());
  await Promise.all(REGIONS.map(({ code }) => regionDbs(code)));
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com", ticketEmails: true }]);
});
beforeEach(async () => {
  by = testSender(acme);
  await acme.execute(sql`truncate email_count, ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message cascade`);
});

/** Ticket #1, with Sam copied in, left Pending by Priya's reply to both, which the mail service took as "service-1". */
async function replied(): Promise<string> {
  const made = await createTicket(acme, priya, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "u-priya" });
  if (!made.ok) throw new Error("refused");
  await addCc({ main, db: acme, workspace: by.workspace }, priya, made.id, "sam@example.com");
  const added = await addMessage(acme, priya, made.id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not emailed");
  await send(by, added.email);
  return made.id;
}
const statusOf = async (id: string) => (await getTicket(acme, id))!.status;

describe("an email of ours that couldn't be delivered", () => {
  const undelivered = async (serviceId: string, sender: string, failed: string[]) => (await handleCall({ main, workspaces, regionDbs, store: by.store }, { state: "undelivered", email: { serviceId, from: sender, failed } })).bounced;
  /** Someone's sign-up, whose verification email the mail service took as "service-1". */
  async function signingUp() {
    const values = { email: "olu@olus.example", password: "correct-horse-1", workspaceName: "Olu's", workspaceAddress: "olus", timezone: "Europe/London", dataRegion: "eu" };
    expect(await signUpOwner({ regionDbs, main, chatNow: testChatNowMail(regionDbs, { through: by.mailer }).chatNow }, values)).toMatchObject({ ok: true });
    return async () => (await (await regionDbs("eu")).select({ at: unfinishedSignUp.emailBouncedAt }).from(unfinishedSignUp))[0].at;
  }

  it("to a customer reopens the ticket and is news for staff, and a sign-up's email with the same ID is left alone", async () => {
    const id = await replied();
    by = testSender(acme);
    const bouncedAt = await signingUp();
    expect(await undelivered("service-1", from, ["tom@example.com"])).toMatchObject({ workspace: { name: "Acme" }, failed: ["tom@example.com"], again: false, news: { kind: "undelivered", ticketId: id, reopened: true } });
    expect(await statusOf(id)).toBe("open");
    expect(await bouncedAt()).toBeNull();

    // The same news again tells nobody again.
    expect(await undelivered("service-1", from, ["tom@example.com"])).toMatchObject({ again: true, news: null });
    expect(await bouncedAt()).toBeNull();

    // From an address that is no workspace's, it is the sign-up's.
    expect(await undelivered("service-1", "accounts@chatnow.help", ["olu@olus.example"])).toBeNull();
    expect(await bouncedAt()).toEqual(expect.any(Date));
    expect(await statusOf(id)).toBe("open");
  });

  it("to staff is counted, and nothing else changes (#287)", async () => {
    const id = await replied();
    await sendTicketNews({ ...by, main, chatNow: testChatNowMail(regionDbs, { through: by.mailer }).chatNow }, { kind: "new_ticket", ticketId: id, by: null });
    expect(by.mails.at(-1)!.to).toBe("priya@example.com");
    const remembered = async () => (await regionDbs("eu")).$count(sentStaffEmail);
    expect(await remembered()).toBe(1);
    expect(await undelivered("service-2", "accounts@chatnow.help", ["priya@example.com"])).toBeNull();
    expect(await remembered()).toBe(0);
    expect(await acme.select({ emails: emailCount.emails }).from(emailCount).where(eq(emailCount.kind, "bounced"))).toEqual([{ emails: 1 }]);
    expect(await statusOf(id)).toBe("pending");
  });
});
