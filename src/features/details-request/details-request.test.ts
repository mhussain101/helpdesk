// "Ask for details" (#202, baseline §1k, §1l) against real Postgres: PGlite in memory, with a mail service that records
// what it is given and can be told to be down.
import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { addCustomer, customerForm, getCustomer, saveCustomer, suspendCustomer } from "@/features/customers/customers";
import { heldList, liftSuspension, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveBounce } from "@/features/receiving/bounces";
import { receiveEmail } from "@/features/receiving/receiving";
import { addCc } from "@/features/tickets/ccs";
import { changeCustomer, makeSampleTicket } from "@/features/tickets/tickets";
import { confirmRequest, sendRequest } from "@/features/web-form/requests";
import { emailsUsedToday, type MailDeps } from "@/features/workspace-mail/workspace-mail";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { testFiles } from "@/test/files";
import { askForDetails, detailsAsk, openDetailsLink, saveDetails } from "./details-request";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");

const start = new Date("2026-12-28T09:00:00Z");
const DAY = 24 * 60 * 60_000;
const after = (ms: number) => new Date(start.getTime() + ms);
const owner = { staffId: "u-aisha", role: "owner" };

let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let mails: Mail[];
let down: boolean;
let deps: MailDeps;

beforeAll(async () => {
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
  mails = [];
  down = false;
  deps = {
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

let emails = 0;
/** An email comes in to Acme, as from Tom Baker unless it says otherwise. */
const receive = (values: Partial<IncomingEmail> = {}, now = start) =>
  receiveEmail(
    { main, regionDbs, workspaces, store: files.store },
    {
      to: ["acme@mail.chatnow.help"],
      toList: [],
      ccList: [],
      from: { name: "Tom Baker", address: "tom@example.com" },
      subject: "Where is my parcel",
      text: "It was due on Monday.",
      files: [],
      html: "",
      messageId: `<${++emails}@example.com>`,
      answers: [],
      automatic: null,
      ...values,
    } as IncomingEmail,
    now,
  );

const withEmail = async (email: string) => (await acme.select().from(customer).where(eq(customer.email, email)))[0];
/** A customer who has written by email: Tom Baker, or another name, or none given (null). */
async function writer(name: string | null = "Tom Baker", address = "tom@example.com") {
  await receive({ from: { name: name ?? undefined, address } as IncomingEmail["from"] });
  return (await withEmail(address)).id;
}
const shown = (id: string, now = start) => detailsAsk(acme, id, "Europe/London", now);
const BUTTON = { help: "Emails Tom a link to add their phone number." };
const tokenIn = (mail: Mail) => new URL(mail.text.match(/https?:\/\/\S+\/details\?\S+/)![0]).searchParams.get("token")!;
/** Asks a customer, which must send one email, and returns its link's token. */
async function ask(id: string, now = start): Promise<string> {
  const before = mails.length;
  expect(await askForDetails(deps, id, now)).toEqual({});
  expect(mails).toHaveLength(before + 1);
  return tokenIn(mails.at(-1)!);
}
const good = { name: "", country: "GB", number: "020 7946 0000" };

describe("who can be asked", () => {
  it("a customer who has written by email and has no number, with help that says who it emails", async () => {
    expect(await shown(await writer())).toEqual(BUTTON);
  });

  it("names the address, and the name too, when the name is missing or just the start of the address", async () => {
    const help = { help: "Emails sam.lee@example.com a link to add their name and phone number." };
    const id = await writer(null, "sam.lee@example.com");
    expect((await getCustomer(acme, id))!.name).toBe("sam.lee");
    expect(await shown(id)).toEqual(help);
    await acme.update(customer).set({ name: null });
    expect(await shown(id)).toEqual(help);
    // A name someone gave, though it is the same word.
    await acme.update(customer).set({ name: "Sam.Lee" });
    expect(await shown(id)).toEqual({ help: "Emails Sam.Lee a link to add their phone number." });
  });

  it("not one a staff member typed in, or who was only copied in, until an email comes from them", async () => {
    const typed = await addCustomer(acme, { email: "tom@example.com", name: "Tom Baker", country: "GB", number: "" });
    if (!typed.ok) throw new Error("refused");
    expect(await shown(typed.id)).toBeNull();
    expect(await askForDetails(deps, typed.id, start)).toEqual({});
    expect(mails).toEqual([]);
    await receive({ from: { name: "Ana Diaz", address: "ana@example.com" }, ccList: [{ name: "Tom Baker", address: "tom@example.com" }] });
    expect(await shown(typed.id)).toBeNull();
    await receive();
    expect(await shown(typed.id)).toEqual(BUTTON);
  });

  it("one who opened a web form link, but not one whose request the owner let through", async () => {
    const send = async () => {
      const form = { ...deps, regionDb: await createPgliteDb("memory://"), ip: null, botCheck: async () => "passed" as const };
      await sendRequest(form, { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Parcel", message: "Where?", botCheck: "t", trap: "" }, start);
      return new URL(mails.at(-1)!.text.match(/https?:\/\/\S+\/contact\/\S+/)![0]).searchParams.get("token")!;
    };
    const token = await send();
    const [held] = (await heldList(acme, owner, undefined, start))!.rows;
    await ticketFromHeldMessage(acme, files, owner, held.id, start);
    const { id } = await withEmail("tom@example.com");
    expect(await shown(id)).toBeNull();
    // Opening the link after that counts all the same.
    await confirmRequest(acme, files, token, start);
    expect(await shown(id)).toEqual(BUTTON);

    await acme.update(customer).set({ knownEmail: null });
    await confirmRequest(acme, files, await send(), start);
    expect(await shown(id)).toEqual(BUTTON);

    // Suspended before they opened it: known once that is lifted.
    await acme.update(customer).set({ knownEmail: null });
    const last = await send();
    await suspendCustomer(acme, owner, id);
    await confirmRequest(acme, files, last, start);
    expect(await shown(id)).toBeNull();
    await liftSuspension(acme, files, owner, id, start);
    expect(await shown(id)).toEqual(BUTTON);
  });

  it("a CC once they reply", async () => {
    await writer();
    const [{ id: ticketId }] = await acme.select().from(ticket);
    expect(await addCc({ main, db: acme, workspace: deps.workspace }, { staffId: "u-aisha" }, ticketId, "ana@example.com")).toMatchObject({ ok: true });
    const { id: ana } = await withEmail("ana@example.com");
    expect(await shown(ana)).toBeNull();
    const [reply] = await receive({ from: { name: "Ana Diaz", address: "ana@example.com" }, subject: "Re: Where is my parcel [#1]" });
    expect(reply).toMatchObject({ joined: true, number: 1 });
    expect(await shown(ana)).toEqual({ help: "Emails Ana a link to add their phone number." });
  });

  it("never one with a number, a suspended one, the sample customer, or one with another address now", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const id = await writer();
    await acme.update(customer).set({ phone: "+442079460000" });
    expect(await shown(id)).toBeNull();
    expect(await askForDetails(deps, id, start)).toEqual({});
    await acme.update(customer).set({ phone: null });
    await suspendCustomer(acme, owner, id);
    expect(await shown(id)).toBeNull();
    expect(await askForDetails(deps, id, start)).toEqual({});
    await liftSuspension(acme, files, owner, id, start);
    const saved = (await getCustomer(acme, id))!;
    await saveCustomer(acme, id, { ...customerForm(saved, "GB"), email: "tom@work.example.com" });
    expect(await shown(id)).toBeNull();

    const sample = await withEmail("sample.customer@example.com");
    await acme.update(customer).set({ knownEmail: sample.email }).where(eq(customer.id, sample.id));
    expect(await shown(sample.id)).toBeNull();
    expect(await askForDetails(deps, sample.id, start)).toEqual({});
    expect(mails).toEqual([]);
  });

  it("isn't passed on with a ticket's messages when it moves to another customer", async () => {
    await writer();
    const other = await addCustomer(acme, { email: "ana@example.com", name: "Ana Diaz", country: "GB", number: "" });
    if (!other.ok) throw new Error("refused");
    const [{ id: ticketId }] = await acme.select().from(ticket);
    await changeCustomer(acme, { staffId: "u-aisha" }, ticketId, { customerId: other.id });
    expect(await shown(other.id)).toBeNull();
  });

  it("nobody by an ID that isn't one, or another workspace's", async () => {
    const id = await writer();
    expect(await askForDetails(deps, "nonsense", start)).toEqual({});
    expect(await askForDetails({ ...deps, db: bolt }, id, start)).toEqual({});
    expect(mails).toEqual([]);
  });
});

describe("the email", () => {
  it("asks for the phone number, from the business, and counts towards the day's emails", async () => {
    const token = await ask(await writer());
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Acme Support would like your phone number",
      headers: { "Auto-Submitted": "auto-generated" },
    });
    const [sentence, link, last, ...rest] = mails[0].text.split("\n\n");
    expect(sentence).toBe("So that Acme Support can reach you if an email doesn't, please add your phone number:");
    expect(link).toMatch(new RegExp(`/details\\?token=${token}$`));
    expect(last).toBe("The link works for 7 days. If you'd rather not, ignore this email.");
    expect(rest).toEqual(["Powered by ChatNow: https://chatnow.help"]);
    expect(mails[0].html).toContain(">Add my details</a>");
    expect(await emailsUsedToday(acme, start)).toBe(1);
    // Only the token's hash is kept.
    expect(JSON.stringify(await acme.select().from(outgoingEmail))).not.toContain(token);
  });

  it("asks for the name too when it is missing", async () => {
    await ask(await writer(null));
    expect(mails[0].subject).toBe("Acme Support would like your details");
    expect(mails[0].text).toContain("So that Acme Support knows who you are and can reach you if an email doesn't, please add your name and phone number:");
  });

  it("goes once in 7 days, also for two presses at once, and says when", async () => {
    const id = await writer();
    await Promise.all([askForDetails(deps, id, start), askForDetails(deps, id, start)]);
    expect(mails).toHaveLength(1);
    expect(await shown(id)).toEqual({ asked: "Asked for details on 28 Dec 2026" });
    expect(await askForDetails(deps, id, after(7 * DAY - 1))).toEqual({});
    expect(mails).toHaveLength(1);
    expect(await shown(id, after(7 * DAY))).toEqual(BUTTON);
    await ask(id, after(7 * DAY));
  });

  it("gives the date in the workspace's time zone", async () => {
    const id = await writer();
    await ask(id, new Date("2026-12-31T23:30:00Z"));
    expect(await detailsAsk(acme, id, "Europe/Berlin", new Date("2026-12-31T23:31:00Z"))).toEqual({ asked: "Asked for details on 1 Jan 2027" });
  });

  it("isn't sent past the day's 100, and can be the next day", async () => {
    const id = await writer();
    const [{ id: ticketId }] = await acme.select().from(ticket);
    const reply = sql`insert into message (ticket_id, kind, added_by, body) select ${ticketId}, 'reply', 'u-aisha', 'Hi' from generate_series(1, 100) returning id`;
    await acme.execute(sql`with added as (${reply}) insert into outgoing_email (ticket_id, message_id, "to", mail_message_id, state, attempted_at)
      select ${ticketId}, id, 'tom@example.com', id::text, 'sent', ${start.toISOString()}::timestamptz from added`);
    expect(await askForDetails(deps, id, start)).toEqual({ error: "Today's limit of 100 emails is used up. Try again tomorrow." });
    expect(mails).toEqual([]);
    expect(await shown(id)).toEqual(BUTTON);
    await ask(id, after(DAY));
  });

  it("says so when it couldn't be sent, and leaves the button and the day's count as they were", async () => {
    const id = await writer();
    down = true;
    expect(await askForDetails(deps, id, start)).toEqual({ error: "The email couldn't be sent. Try again." });
    expect(await shown(id)).toEqual(BUTTON);
    expect(await emailsUsedToday(acme, start)).toBe(0);
    down = false;
    await ask(id);
  });

  it("answered by email makes an ordinary new ticket", async () => {
    await ask(await writer());
    const [{ mailMessageId }] = await acme.select().from(outgoingEmail).where(eq(outgoingEmail.kind, "details"));
    const [answer] = await receive({ subject: `Re: ${mails[0].subject}`, text: "It's 020 7946 0000", answers: [mailMessageId, "<service-1@eu-central-1.amazonses.com>"] });
    expect(answer).toMatchObject({ held: null, joined: false, number: 2 });
  });

  it("that bounces changes no ticket, and still counts as the ask", async () => {
    const id = await writer();
    await ask(id);
    const bounced = await receiveBounce({ main, workspaces }, { serviceId: "service-1", from: "acme@mail.chatnow.help", failed: ["tom@example.com"] } as Parameters<typeof receiveBounce>[1]);
    expect(bounced).toMatchObject({ to: "tom@example.com", news: null });
    expect(await shown(id)).toEqual({ asked: "Asked for details on 28 Dec 2026" });
  });
});

describe("the form", () => {
  it("asks only for the number, saves it, and then the link no longer works", async () => {
    const id = await writer();
    const token = await ask(id);
    for (let opening = 0; opening < 2; opening++) expect(await openDetailsLink(acme, token, start)).toEqual({ asksName: false });
    // A name sent all the same doesn't replace the saved one.
    expect(await saveDetails(acme, token, { ...good, name: "Someone Else" }, start)).toEqual({ state: "saved" });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "Tom Baker", phone: "+442079460000", updatedAt: start });
    expect(await openDetailsLink(acme, token, start)).toBeNull();
    expect(await saveDetails(acme, token, good, start)).toEqual({ state: "gone" });
    // Not even once staff take the number off again.
    await acme.update(customer).set({ phone: null });
    expect(await openDetailsLink(acme, token, start)).toBeNull();
    expect(await shown(id)).toEqual({ asked: "Asked for details on 28 Dec 2026" });
  });

  it("asks for the name too when it is missing, and saves both or neither", async () => {
    const id = await writer(null);
    const token = await ask(id);
    expect(await openDetailsLink(acme, token, start)).toEqual({ asksName: true });
    const refused = async (values: Partial<typeof good>) => {
      const result = await saveDetails(acme, token, { ...good, ...values }, start);
      return result.state === "invalid" ? result.fieldErrors : result.state;
    };
    expect(await refused({ name: "  ", number: " " })).toEqual({ name: "Enter your name", number: "Enter a phone number" });
    expect(await refused({ name: "x".repeat(102), number: "123" })).toEqual({ name: "Use 100 characters or fewer", number: "Enter a valid phone number" });
    expect(await refused({ name: "Tom Baker", number: "" })).toEqual({ number: "Enter a phone number" });
    expect(await refused({})).toEqual({ name: "Enter your name" });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "tom", phone: null });
    expect(await saveDetails(acme, token, { ...good, name: " Tom Baker " }, start)).toEqual({ state: "saved" });
    expect(await getCustomer(acme, id)).toMatchObject({ name: "Tom Baker", phone: "+442079460000" });
  });

  it("works for 7 days, at its own workspace only", async () => {
    const token = await ask(await writer());
    expect(await openDetailsLink(acme, token, after(7 * DAY - 1))).toEqual({ asksName: false });
    expect(await openDetailsLink(acme, token, after(7 * DAY))).toBeNull();
    expect(await saveDetails(acme, token, good, after(7 * DAY))).toEqual({ state: "gone" });
    for (const [db, other] of [[bolt, token], [acme, ""], [acme, "made-up"]] as const) expect(await openDetailsLink(db, other, start)).toBeNull();
  });

  it("never replaces a number that a staff member saved meanwhile", async () => {
    const id = await writer();
    const token = await ask(id);
    await saveCustomer(acme, id, { ...customerForm((await getCustomer(acme, id))!, "GB"), number: "020 7946 0999" });
    expect(await openDetailsLink(acme, token, start)).toBeNull();
    expect(await saveDetails(acme, token, good, start)).toEqual({ state: "gone" });
    expect((await getCustomer(acme, id))!.phone).toBe("+442079460999");
  });

  it("still works for a customer suspended since, but not once their address has changed (owner, 28 Dec)", async () => {
    const id = await writer();
    const token = await ask(id);
    await suspendCustomer(acme, owner, id);
    expect(await openDetailsLink(acme, token, start)).toEqual({ asksName: false });
    await saveCustomer(acme, id, { ...customerForm((await getCustomer(acme, id))!, "GB"), email: "tom@work.example.com" });
    expect(await openDetailsLink(acme, token, start)).toBeNull();
    expect(await saveDetails(acme, token, good, start)).toEqual({ state: "gone" });
  });
});

describe("customers from before #202", () => {
  /** The migration's own statement, run again on what is here now. */
  const migrate = async () => {
    await acme.update(customer).set({ knownEmail: null });
    const file = readFileSync("drizzle-workspace/0025_details_requests.sql", "utf8");
    await acme.execute(sql.raw(file.slice(file.indexOf('UPDATE "customer"'))));
    return (await acme.select().from(customer)).filter((c) => c.knownEmail).map((c) => c.knownEmail).sort();
  };

  it("are known by the emails they sent, but not by a ticket that was moved", async () => {
    await writer();
    await writer("Ana Diaz", "ana@example.com");
    await addCustomer(acme, { email: "typed@example.com", name: "Typed In", country: "GB", number: "" });
    expect(await migrate()).toEqual(["ana@example.com", "tom@example.com"]);
    const [first] = await acme.select().from(ticket).where(eq(ticket.number, 1));
    await changeCustomer(acme, { staffId: "u-aisha" }, first.id, { customerId: (await withEmail("typed@example.com")).id });
    expect(await migrate()).toEqual(["ana@example.com"]);
  });
});
