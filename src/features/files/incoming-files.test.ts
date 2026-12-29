// Files on a customer's email (#198, TKT-04), from the raw email to the ticket, against real Postgres (PGlite, in memory) and a
// file store in a folder.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, heldFile, heldMessage, message, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { deleteExpiredHeldMessages, deleteHeldMessage, liftSuspension, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveEmail } from "@/features/receiving/receiving";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { getTicket } from "@/features/tickets/tickets";
import type { IncomingFile, Mail } from "@/lib/mailer";
import { readRawEmail } from "@/lib/raw-email";
import { bytes, CONTENT, testFiles } from "@/test/files";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { filesLine, leftOutLine } from "./file-rules";
import { fileLink, type FileDeps } from "./files";
import { sortIncoming } from "./incoming-files";

/** Asked only about a forwarding test (#203), of which there are none here. */
const regionDbs = memoryRegionDbs();

const files = testFiles("w-acme");
const priya = { staffId: "u-priya", role: "owner" };
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com", ticketEmails: true }]);
});
beforeEach(async () => {
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  await files.store.remove(files.workspace.region, stored());
});

/** Every file in the store, by its key. */
function stored(): string[] {
  const root = path.join(files.store.folder, files.workspace.region);
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => (entry.isFile() ? [path.relative(root, path.join(entry.parentPath, entry.name))] : []));
}

type Part = { name?: string; type: string; content: string | Buffer; headers?: string[] };
/** A raw email from Tom with these parts under its text, and in its formatted text those that are related to it. */
function rawEmail(attached: Part[], { related = [], headers = [] }: { related?: Part[]; headers?: string[] } = {}): Buffer {
  const part = ({ name, type, content, headers: more = [] }: Part) => {
    const body = type === "message/rfc822" ? String(content) : (typeof content === "string" ? bytes(content) : content).toString("base64").replace(/.{76}/g, "$&\r\n");
    const encoding = type === "message/rfc822" ? [] : ["Content-Transfer-Encoding: base64"];
    return [`Content-Type: ${type}${name ? `; name="${name}"` : ""}`, ...(name ? [`Content-Disposition: attachment; filename="${name}"`] : []), ...encoding, ...more, "", body].join("\r\n");
  };
  const multipart = (kind: string, boundary: string, parts: string[]) => `Content-Type: multipart/${kind}; boundary="${boundary}"\r\n\r\n${parts.map((one) => `--${boundary}\r\n${one}\r\n`).join("")}--${boundary}--`;
  const text = `Content-Type: text/html\r\n\r\n<p>The lid is broken.</p>${related.map((_, i) => `<img src="cid:p${i}">`).join("")}`;
  const body = multipart("related", "REL", [text, ...related.map((one, i) => part({ ...one, headers: [`Content-ID: <p${i}>`] }))]);
  return Buffer.from(
    ["From: Tom Baker <tom@example.com>", "Subject: Broken lid", "MIME-Version: 1.0", ...headers, multipart("mixed", "MIX", [body, ...attached.map(part)])].join("\r\n"),
  );
}

let sent = 0;
async function comesIn(raw: Buffer, { answers = [] as string[], verdict = null as "virus" | null, deps = files as FileDeps, now = new Date(), messageId = `<tom-${++sent}@example.com>` } = {}) {
  const { from, subject, text, html, files: attached } = await readRawEmail(raw);
  const email = { messageId, to: ["acme@mail.chatnow.help"], toList: [], ccList: [], from, subject, text, html, files: attached, answers, automatic: null, verdict };
  const [received] = await receiveEmail({ main, regionDbs, workspaces, store: deps.store }, email, now);
  return { ...received, messageId };
}

const picture = (kb: number) => Buffer.concat([bytes(CONTENT.png), Buffer.alloc(kb * 1024)]);
const jpeg: Part = { name: "lid.jpg", type: "image/jpeg", content: CONTENT.jpg };
const pdf: Part = { name: "invoice.pdf", type: "application/pdf", content: CONTENT.pdf };
const zip: Part = { name: "order.zip", type: "application/zip", content: CONTENT.zip };

/** The messages on ticket #number, as its thread shows them. */
async function messagesOn(number = 1) {
  const found = (await acme.select().from(ticket)).find((one) => one.number === number)!;
  const { thread } = (await getTicket(acme, found.id))!;
  return thread.flatMap((entry) => (entry.kind === "message" ? [{ files: entry.files.map(({ name }) => name), ids: entry.files.map(({ id }) => id), leftOut: entry.leftOut }] : []));
}

describe("an email's files", () => {
  it("are all kept on its message, in order, however many, and open from the ticket", async () => {
    const names = Array.from({ length: 15 }, (_, i) => `lid-${i + 1}.jpg`);
    await comesIn(rawEmail(names.map((name) => ({ ...jpeg, name }))));
    const [first] = await messagesOn();
    expect(first).toMatchObject({ files: names, leftOut: [] });
    expect(stored()).toHaveLength(15);
    expect(await fileLink(acme, files, first.ids[0])).toContain("/api/file-store?");
  });

  it("are left out when their type isn't allowed, they are empty or aren't what their name says, and the rest is kept", async () => {
    await comesIn(rawEmail([zip, jpeg, { ...pdf, name: "empty.pdf", content: "" }, { ...pdf, name: "fake.pdf", content: CONTENT.zip }]));
    const [first] = await messagesOn();
    expect(first.files).toEqual(["lid.jpg"]);
    expect(leftOutLine(first.leftOut)).toBe("Left out: order.zip (that type of file isn't allowed), empty.pdf (that type of file isn't allowed), fake.pdf (that type of file isn't allowed)");
    expect(stored()).toHaveLength(1);
  });

  it("include a pasted picture, but not a signature's logo, which no line tells of", async () => {
    await comesIn(rawEmail([], { related: [{ type: "image/png", content: picture(40) }, { type: "image/png", content: picture(3) }] }));
    expect(await messagesOn()).toMatchObject([{ files: ["image.png"], leftOut: [] }]);
  });

  it("include a small picture that was attached, not shown in the text", async () => {
    await comesIn(rawEmail([jpeg]));
    expect(await messagesOn()).toMatchObject([{ files: ["lid.jpg"] }]);
  });

  it("on a reply land on that reply's message", async () => {
    const { messageId } = await comesIn(rawEmail([jpeg]));
    expect(await comesIn(rawEmail([pdf, zip]), { answers: [messageId] })).toMatchObject({ number: 1, joined: true });
    expect(await messagesOn()).toMatchObject([{ files: ["lid.jpg"], leftOut: [] }, { files: ["invoice.pdf"], leftOut: [{ name: "order.zip", reason: "type" }] }]);
  });

  it("are kept once when the email is delivered twice", async () => {
    const { messageId } = await comesIn(rawEmail([jpeg]));
    expect(await comesIn(rawEmail([jpeg]), { messageId })).toMatchObject({ again: true });
    expect(stored()).toHaveLength(1);
  });

  it("that can't all be stored leave nothing behind, and the email comes again", async () => {
    let calls = 0;
    const store = { ...files.store, put: async (...args: Parameters<typeof files.store.put>) => (++calls === 2 ? Promise.reject(new Error("down")) : files.store.put(...args)) };
    const messageId = "<again@example.com>";
    await expect(comesIn(rawEmail([jpeg, pdf, jpeg]), { deps: { ...files, store }, messageId })).rejects.toThrow("down");
    expect([stored(), await acme.select().from(ticket), await acme.select().from(message)]).toEqual([[], [], []]);
    expect(await comesIn(rawEmail([jpeg, pdf, jpeg]), { messageId })).toMatchObject({ number: 1, again: false });
    expect(stored()).toHaveLength(3);
  });
});

describe("the names of files with none, and digital signatures", () => {
  const file = (values: Partial<IncomingFile>): IncomingFile => ({ name: null, type: "", content: bytes(CONTENT.jpg), inline: false, ...values });
  const names = (values: Partial<IncomingFile>) => {
    const { kept, leftOut } = sortIncoming([file(values)]);
    return { kept: kept.map(({ name }) => name), leftOut: leftOut.map(({ name }) => name) };
  };

  it.each([
    ["a picture", { type: "image/jpeg" }, { kept: ["image.jpg"], leftOut: [] }],
    ["a PDF", { type: "application/pdf", content: bytes(CONTENT.pdf) }, { kept: ["file.pdf"], leftOut: [] }],
    ["a type we can't name", { type: "application/x-thing" }, { kept: [], leftOut: ["file"] }],
    ["a name with no ending", { name: "My lid", type: "image/jpeg" }, { kept: ["My lid.jpg"], leftOut: [] }],
    ["an S/MIME signature", { name: "smime.p7s", type: "application/pkcs7-signature" }, { kept: [], leftOut: [] }],
    ["a PGP signature", { type: "application/pgp-signature" }, { kept: [], leftOut: [] }],
    ["a calendar invite", { name: "invite.ics", type: "text/calendar" }, { kept: [], leftOut: ["invite.ics"] }],
  ])("%s", (_, values, expected) => expect(names(values)).toEqual(expected));

  it("an attached email is called by its subject", async () => {
    const attached = (content: string): Part => ({ type: "message/rfc822", content });
    const { files: read } = await readRawEmail(rawEmail([attached("Subject: =?UTF-8?Q?Where_is_Zo=C3=AB's?=\r\n parcel\r\n\r\nHello"), attached("From: a@example.com\r\n\r\nHello")]));
    expect(read.map(({ name }) => name)).toEqual(["Where is Zoë's parcel.eml", "email.eml"]);
  });
});

describe("a held email's files", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = new Date();
  const heldId = async () => (await acme.select({ id: heldMessage.id }).from(heldMessage))[0].id;

  it("are named on the held message, and go on the ticket it becomes, also when it may contain a virus", async () => {
    expect(await comesIn(rawEmail([jpeg, zip, pdf]), { verdict: "virus", now })).toMatchObject({ held: "virus" });
    const id = await heldId();
    const opened = await openHeldMessage(acme, priya, id, now);
    if (opened?.state !== "held") throw new Error("not held");
    expect(opened.message).toMatchObject({ files: [{ name: "lid.jpg" }, { name: "invoice.pdf" }], leftOut: [{ name: "order.zip", reason: "type" }] });

    await ticketFromHeldMessage(acme, files, priya, id, now);
    const [first] = await messagesOn();
    expect(first).toMatchObject({ files: ["lid.jpg", "invoice.pdf"], leftOut: [{ name: "order.zip", reason: "type" }] });

    // The held copies go when its days are up; the ticket's stay.
    expect(await deleteExpiredHeldMessages(acme, files, new Date(now.getTime() + 14 * DAY))).toBe(1);
    expect(stored().map((key) => path.basename(key)).sort()).toEqual([...first.ids].sort());
    expect(stored().some((key) => key.includes("/held/"))).toBe(false);
  });

  it("are gone from the store once it is deleted", async () => {
    await comesIn(rawEmail([jpeg, pdf]), { verdict: "virus", now });
    expect(stored()).toHaveLength(2);
    await deleteHeldMessage(acme, files, priya, await heldId(), now);
    expect([stored(), await acme.select().from(heldFile)]).toEqual([[], []]);
  });

  it("are gone from the store once its 14 days are over; while the store is down they stay, and other messages still go", async () => {
    await comesIn(rawEmail([jpeg]), { verdict: "virus", now });
    await comesIn(rawEmail([]), { verdict: "virus", now });
    const over = new Date(now.getTime() + 14 * DAY);
    const down = { ...files, store: { ...files.store, remove: async () => Promise.reject(new Error("down")) } };
    await expect(deleteExpiredHeldMessages(acme, down, over)).rejects.toThrow("down");
    expect([stored().length, (await acme.select().from(heldMessage)).length]).toEqual([1, 1]);
    expect(await deleteExpiredHeldMessages(acme, files, over)).toBe(1);
    expect([stored(), await acme.select().from(heldMessage)]).toEqual([[], []]);
  });

  it("that can't be copied leave it held, with nothing half done", async () => {
    await comesIn(rawEmail([jpeg]), { verdict: "virus", now });
    const down = { ...files, store: { ...files.store, copy: async () => Promise.reject(new Error("down")) } };
    await expect(ticketFromHeldMessage(acme, down, priya, await heldId(), now)).rejects.toThrow("down");
    expect([await acme.select().from(ticket), stored().length]).toEqual([[], 1]);
  });

  it("come along when lifting the suspension lets it through", async () => {
    const [{ id }] = await acme.insert(customer).values({ email: "tom@example.com", name: "Tom Baker", suspendedAt: now }).returning({ id: customer.id });
    expect(await comesIn(rawEmail([jpeg]), { now })).toMatchObject({ held: "suspended_customer" });
    await liftSuspension(acme, files, priya, id, now);
    expect(await messagesOn()).toMatchObject([{ files: ["lid.jpg"] }]);
  });
});

it("the email to staff lists the files by name and size, and carries none", async () => {
  const mails: Mail[] = [];
  const mailer = { send: async (mail: Mail) => ({ id: String(mails.push(mail)) }) };
  const { news } = await comesIn(rawEmail([{ ...jpeg, content: Buffer.concat([bytes(CONTENT.jpg), Buffer.alloc(2 * 1024 * 1024)]) }, pdf, zip]));
  await sendTicketNews({ main, regionDbs, db: acme, workspace: files.workspace, mailer }, news!);
  expect(mails).toHaveLength(1);
  expect(mails[0].text).toContain("The lid is broken.\n\n2 files: lid.jpg (2 MB), invoice.pdf (1 KB). Open the ticket to see them.\n\n");
  expect(Object.keys(mails[0])).not.toContain("attachments");
  expect(filesLine([{ name: "lid.jpg", size: 2 * 1024 * 1024 }], "Open the ticket to see")).toBe("1 file: lid.jpg (2 MB). Open the ticket to see it.");
});
