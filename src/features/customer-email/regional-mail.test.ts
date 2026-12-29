// Email goes from the workspace's own data region (#188, baseline §1l, ADR-0008), against real Postgres: one UK and one EU
// workspace, a mail service that records what it is given, and MAIL_SERVICE as each environment sets it.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/main-schema";
import { outgoingEmail, user } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { receiveEmail } from "@/features/receiving/receiving";
import { sendSubdomainChanged } from "@/features/settings/change-subdomain";
import { emailSettings } from "@/features/settings/email-settings";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { addMessage, createTicket, getTicket } from "@/features/tickets/tickets";
import { confirmRequest, sendLateConfirmEmails, sendRequest } from "@/features/web-form/requests";
import { findPublicWorkspace, openStaffWorkspace, type PublicWorkspace } from "@/features/workspaces/workspaces";
import type { Mail, Mailer } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { claimReplyAgain, sendReceipt, sendReply } from "./customer-email";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

let main: MainDb;
let regionDb: RegionDb;
let workspaces: WorkspaceDirectory;
let mails: Mail[];
let tries: number;
let down: boolean;
const mailer: Mailer = {
  async send(mail) {
    tries += 1;
    if (down) throw new Error("Email address is not verified.");
    mails.push(mail);
    return { id: `service-${mails.length}` };
  },
};
const pause = async () => {};

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  regionDb = await createPgliteDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer(), uk: memoryServer() } });
  for (const [slug, name, dataRegion] of [["acme", "Acme", "uk"], ["bolt", "Bolt", "eu"]]) {
    const staff = { id: `u-${slug}`, name: "Priya Shah", firstName: "Priya", surname: "Shah", email: `priya@${slug}.example`, ticketEmails: true };
    await makeWorkspace({ main, workspaces }, { id: `w-${slug}`, name, slug, dataRegion }, [staff]);
  }
});

beforeEach(() => {
  vi.stubEnv("MAIL_SERVICE", "amazon");
  vi.spyOn(console, "error").mockImplementation(() => {});
  mails = [];
  tries = 0;
  down = false;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const slug of ["acme", "bolt"]) {
    const { db } = await open(slug);
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
});

const open = async (slug: string): Promise<PublicWorkspace> => (await findPublicWorkspace({ main, workspaces }, slug))!;

/** Priya's reply on a new ticket, handed to the mail service. */
async function reply(slug: string) {
  const { db, workspace } = await open(slug);
  const by = { staffId: `u-${slug}`, staff: [{ id: `u-${slug}`, name: "Priya Shah" }] };
  const made = await createTicket(db, by, { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "Hello", priority: "normal", assignee: "" });
  if (!made.ok) throw new Error("refused");
  const added = await addMessage(db, by, made.id, { kind: "reply", body: "It's on its way.", status: "pending" });
  if (!added.ok || !added.email) throw new Error("not emailed");
  await sendReply({ db, workspace, mailer, pause }, added.email);
  return { db, workspace, ticketId: made.id };
}

const incoming = { messageId: "<1@example.com>", from: { name: "Tom Baker", address: "tom@example.com" }, subject: "Hi", text: "Hello", html: "", answers: [], automatic: null, toList: [], ccList: [], files: [], verdict: null };

const form = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Where is my parcel", message: "Hello", botCheck: "a-token", trap: "" };
const request = async (slug: string) => {
  const { db, workspace } = await open(slug);
  await sendRequest({ regionDb, ip: null, botCheck: async () => "passed", db, workspace, mailer, pause }, form);
  return { db, workspace };
};

describe.each([
  ["acme", "Acme", "uk"],
  ["bolt", "Bolt", "eu"],
])("with Amazon chosen, %s's email", (slug, name, region) => {
  const address = `${slug}@${region}.mail.chatnow.help`;
  const fromHere = { region, from: `${name} Support <${address}>`, replyTo: address };

  it("a reply goes from its region, from its regional address", async () => {
    await reply(slug);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ ...fromHere, to: "tom@example.com", subject: "Re: Where is my parcel [#1]" });
    expect(mails[0].text).toContain(`It's on its way.\n\nPriya\n${name} Support`);
  });

  it("the confirm email, the receipt and the email to staff go the same way", async () => {
    const { db, workspace } = await request(slug);
    const confirmed = await confirmRequest(db, files, mails[0].text.match(/token=(\S+)/)![1]);
    if (confirmed.state !== "sent") throw new Error("not sent");
    await sendReceipt({ db, workspace, mailer, pause }, confirmed.receipt!);
    await sendTicketNews({ main, regionDbs, db, workspace, mailer, pause }, confirmed.news);
    expect(mails).toMatchObject([
      { ...fromHere, subject: `Confirm your request to ${name} Support` },
      { ...fromHere, subject: "Where is my parcel [#1]" },
      { region, to: `priya@${slug}.example`, subject: "New ticket #1: Where is my parcel" },
    ]);
    expect(mails[2].from).toBeUndefined();
  });

  it("a confirm email that the daily job sends goes the same way", async () => {
    down = true;
    await request(slug);
    down = false;
    expect(await sendLateConfirmEmails({ main, workspaces, mailer, pause })).toBe(1);
    expect(mails).toMatchObject([fromHere]);
  });

  it("Settings, Email shows the regional address, and so does the email about a changed subdomain", async () => {
    const { db } = await open(slug);
    const [person] = await db.select().from(user);
    const found = { id: `w-${slug}`, slug, region, db };
    const inWorkspace = await openStaffWorkspace({ ...person, workspace: found });
    expect(await emailSettings(inWorkspace)).toMatchObject({ address });

    await sendSubdomainChanged({ db, regionDbs, mailer }, { workspaceId: `w-${slug}`, workspaceName: name, region, from: "old", to: slug, by: "Priya Shah" });
    expect(mails).toMatchObject([{ region, text: expect.stringContaining(`Your helpdesk's email address is now ${address}.`) }]);
  });

  it("an email to the regional address reaches it, and one to the old address reaches nobody", async () => {
    expect(await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, to: [address] })).toMatchObject([{ workspace: { slug }, number: 1 }]);
    expect(await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, messageId: "<2@example.com>", to: [`${slug}@mail.chatnow.help`] })).toEqual([]);
  });

  it("after a change of subdomain the old regional address still receives for 90 days, answered from the new one (#191)", async () => {
    const DAY = 24 * 60 * 60_000;
    const changedAt = new Date();
    const moved = `${slug}-help`;
    await main.update(workspaceList).set({ slug: moved }).where(eq(workspaceList.id, `w-${slug}`));
    await main.insert(subdomainChange).values({ workspaceId: `w-${slug}`, oldSubdomain: slug, changedAt });
    try {
      const [received] = await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, to: [address] }, new Date(changedAt.getTime() + 90 * DAY - 1));
      expect(received).toMatchObject({ workspace: { slug: moved }, number: 1 });
      await sendReceipt({ db: received.db, workspace: received.workspace, mailer, pause }, received.receipt!);
      const now = `${moved}@${region}.mail.chatnow.help`;
      expect(mails).toMatchObject([{ region, from: `${name} Support <${now}>`, replyTo: now, subject: "Re: Hi [#1]" }]);

      const dropped = async (to: string, days: number, messageId: string) =>
        expect(await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, messageId, to: [to] }, new Date(changedAt.getTime() + days * DAY))).toEqual([]);
      await dropped(address, 90, "<2@example.com>");
      await dropped(`${slug}@mail.chatnow.help`, 1, "<3@example.com>");
      await dropped(`${slug}@${region === "uk" ? "eu" : "uk"}.mail.chatnow.help`, 1, "<4@example.com>");
    } finally {
      await main.delete(subdomainChange);
      await main.update(workspaceList).set({ slug }).where(eq(workspaceList.id, `w-${slug}`));
    }
  });

  it("under Resend everything keeps the one address, and the regional ones reach nobody", async () => {
    vi.stubEnv("MAIL_SERVICE", "");
    await reply(slug);
    expect(mails).toMatchObject([{ from: `${name} Support <${slug}@mail.chatnow.help>`, replyTo: `${slug}@mail.chatnow.help` }]);
    expect(await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, to: [address] })).toEqual([]);
    expect(await receiveEmail({ main, regionDbs, workspaces, store: files.store }, { ...incoming, to: [`${slug}@mail.chatnow.help`] })).toMatchObject([{ workspace: { slug } }]);
  });
});

it("a reply that Amazon refuses three times is kept, says Not sent, and goes with Send again, its ID kept for bounces", async () => {
  down = true;
  const { db, workspace, ticketId } = await reply("acme");
  expect(tries).toBe(3);
  const line = async () => (await getTicket(db, ticketId))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry] : []))[0];
  expect(await line()).toMatchObject({ body: "It's on its way.", delivery: { state: "failed" } });

  down = false;
  const again = await claimReplyAgain(db, (await line()).id);
  await sendReply({ db, workspace, mailer, pause }, again!);
  expect(await line()).toMatchObject({ delivery: { state: "sent" } });
  expect(await db.select({ serviceId: outgoingEmail.serviceId }).from(outgoingEmail)).toEqual([{ serviceId: "service-1" }]);
});
