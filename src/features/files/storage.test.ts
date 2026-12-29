// The 1 GB of files a workspace can store (#201, TKT-04) against real Postgres (PGlite, in memory) and a file store in a folder.
// The big files are only rows, as it is their recorded sizes that count.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { heldMessage, message, ticket, ticketFile } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { deleteHeldMessage, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveEmail } from "@/features/receiving/receiving";
import { addMessage, createTicket, deleteTicket, eraseDeletedTickets, getTicket, workspaceStaff } from "@/features/tickets/tickets";
import { confirmRequest, sendRequest, sendUploadedRequest, type RequestDeps } from "@/features/web-form/requests";
import type { IncomingEmail, Mail } from "@/lib/mailer";
import { bytes, CONTENT, post, realHeic, testFiles, upload } from "@/test/files";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { leftOutLine, storageShown } from "./file-rules";
import type { Chosen } from "./files";
import { startStaffUpload, storageUsed } from "./storage";

const KB = 1024;
const MB = 1024 * KB;
const GB = 1024 * MB;
const DAY = 24 * 60 * 60 * 1000;
const FULL = "Your helpdesk's 1 GB of file storage is full, so files can't be attached.";

const files = testFiles("w-acme");
const boltFiles = testFiles("w-bolt", { store: files.store });
const priya = { staffId: "u-priya", role: "owner" };
const regionDbs = memoryRegionDbs();
let main: MainDb;
let regionDb: RegionDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  regionDb = await createPgliteDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  const owner = { id: "u-priya", name: "Priya Shah", email: "priya@example.com" };
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [owner]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [owner]);
});
beforeEach(async () => {
  for (const db of [acme, bolt]) {
    await db.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  }
});

async function makeTicket(db = acme): Promise<string> {
  const values = { email: "tom@example.com", name: "Tom Baker", subject: "Broken lid", message: "The lid is broken.", priority: "normal", assignee: "" } as const;
  const made = await createTicket(db, { ...priya, staff: await workspaceStaff(db) }, values);
  if (!made.ok) throw new Error(`refused: ${JSON.stringify(made)}`);
  return made.id;
}

/** A ticket whose files add up to this many bytes. */
async function fill(size: number, db = acme): Promise<string> {
  const ticketId = await makeTicket(db);
  const [{ id: messageId }] = (await db.select().from(message)).filter((one) => one.ticketId === ticketId);
  await db.insert(ticketFile).values({ id: randomUUID(), ticketId, messageId, name: "unboxing.mov", type: "video/quicktime", size });
  return ticketId;
}

const addNote = (id: string, chosen: Chosen[], db = acme, deps = files) => addMessage(db, priya, id, { kind: "note", body: "See the lid." }, { files: { ...deps, chosen } });

let sent = 0;
const email = (names: string[], values: Partial<IncomingEmail> = {}) =>
  receiveEmail({ main, regionDbs, workspaces, store: files.store }, {
    messageId: `<in-${++sent}@example.com>`, to: ["acme@mail.chatnow.help"], toList: [], ccList: [], from: { name: "Tom Baker", address: "tom@example.com" },
    subject: "Broken lid", text: "The lid is broken.", html: "", answers: [], automatic: null, verdict: null,
    files: names.map((name) => ({ name, type: "image/jpeg", content: bytes(CONTENT.jpg), inline: false })),
    ...values,
  });
const JPG = CONTENT.jpg.length;

/** The first message of ticket #number: its files' names, and its line about those left out. */
async function firstMessage(number: number) {
  const { id } = (await acme.select().from(ticket)).find((one) => one.number === number)!;
  const [first] = (await getTicket(acme, id))!.thread.flatMap((entry) => (entry.kind === "message" ? [entry] : []));
  return { body: first.body, files: first.files.map(({ name }) => name), leftOut: first.leftOut.length > 0 ? leftOutLine(first.leftOut) : null };
}

describe("what counts", () => {
  it("is every file on a ticket, a deleted one's too until it can no longer be restored", async () => {
    expect(await storageUsed(acme)).toBe(0);
    const id = await fill(300 * MB);
    await fill(10 * MB);
    expect(await storageUsed(acme)).toBe(310 * MB);
    await deleteTicket(acme, priya, id);
    const [{ deletedAt }] = (await acme.select().from(ticket)).filter((one) => one.id === id);
    const over = new Date(deletedAt!.getTime() + 30 * DAY);
    expect(await storageUsed(acme, new Date(over.getTime() - 1))).toBe(310 * MB);
    // From that moment, whether or not the daily job has erased it yet.
    expect(await storageUsed(acme, over)).toBe(10 * MB);
    await eraseDeletedTickets(acme, files, over);
    expect(await storageUsed(acme)).toBe(10 * MB);
  });

  it("is a held message's files, until it is deleted or expires, and once when it becomes a ticket", async () => {
    await email(["lid.jpg"], { verdict: "spam" });
    await email(["box.jpg"], { verdict: "spam" });
    expect(await storageUsed(acme)).toBe(2 * JPG);
    const [first, second] = await acme.select().from(heldMessage).orderBy(heldMessage.receivedAt);
    await ticketFromHeldMessage(acme, files, priya, first.id);
    expect(await storageUsed(acme)).toBe(2 * JPG);
    expect(await storageUsed(acme, second.expiresAt)).toBe(JPG);
    await deleteHeldMessage(acme, files, priya, second.id);
    expect(await storageUsed(acme)).toBe(JPG);
  });

  it("is a HEIC picture's JPEG, which is bigger: there must be room for that (#200)", async () => {
    const heic = realHeic();
    const photo = { files: [{ name: "photo.heic", type: "image/heic", content: heic, inline: false }] };
    await email([], photo);
    const jpeg = await storageUsed(acme);
    expect(jpeg).toBeGreaterThan(heic.length);
    await fill(GB - jpeg - heic.length);
    await email([], photo);
    expect(await firstMessage(3)).toMatchObject({ files: [], leftOut: "Left out: photo.jpg (your file storage is full)" });
    expect(await storageUsed(acme)).toBe(GB - heic.length);
  });

  it("isn't an upload that never joined a message", async () => {
    await upload(files, "lid.jpg", CONTENT.jpg);
    expect(await storageUsed(acme)).toBe(0);
  });
});

describe("a staff member's files", () => {
  const start = (size: number, before = 0, name = "lid.jpg") => startStaffUpload(acme, files, { name, size }, before);

  it("may fill the 1 GB exactly; one that would pass it is refused before it is uploaded, counting those chosen before it", async () => {
    await fill(GB - 10 * MB);
    expect(await start(10 * MB)).toMatchObject({ ok: true });
    expect(await start(10 * MB + 1)).toEqual({ ok: false, error: FULL });
    expect(await start(4 * MB, 6 * MB)).toMatchObject({ ok: true });
    expect(await start(4 * MB, 6 * MB + 1)).toEqual({ ok: false, error: FULL });
    // A file that could never be attached says that instead.
    expect(await start(20 * MB, 0, "order.zip")).toEqual({ ok: false, error: "order.zip wasn't attached: that type of file isn't allowed." });
  });

  it("are checked again as the message is saved: nothing is, and the uploads are there for another try", async () => {
    const id = await fill(GB - JPG);
    const [lid, box] = [await upload(files, "lid.jpg", CONTENT.jpg), await upload(files, "box.jpg", CONTENT.jpg)];
    expect(await addNote(id, [lid, box])).toEqual({ ok: false, fileErrors: [{ uploadId: null, error: FULL }] });
    expect(await storageUsed(acme)).toBe(GB - JPG);
    expect(await addNote(id, [lid])).toEqual({ ok: true });
    expect(await storageUsed(acme)).toBe(GB);
    // A note without files still goes.
    expect(await addNote(id, [])).toEqual({ ok: true });
    const values = { email: "sam@example.com", name: "Sam Lee", subject: "Box", message: "Broken too.", priority: "normal", assignee: "" } as const;
    expect(await createTicket(acme, { ...priya, staff: await workspaceStaff(acme) }, values, { ...files, chosen: [box] })).toEqual({ ok: false, fileErrors: [{ uploadId: null, error: FULL }] });
  });

  it("never pass the limit together when two messages are saved at once", async () => {
    const id = await fill(GB - JPG);
    const uploads = [await upload(files, "lid.jpg", CONTENT.jpg), await upload(files, "box.jpg", CONTENT.jpg)];
    const both = await Promise.all(uploads.map((one) => addNote(id, [one])));
    expect(both.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await storageUsed(acme)).toBe(GB);
  });

  it("aren't refused at another workspace", async () => {
    await fill(GB);
    const id = await makeTicket(bolt);
    expect(await startStaffUpload(bolt, boltFiles, { name: "lid.jpg", size: MB }, 0)).toMatchObject({ ok: true });
    expect(await addNote(id, [await upload(boltFiles, "lid.jpg", CONTENT.jpg)], bolt, boltFiles)).toEqual({ ok: true });
  });
});

describe("a customer's files when storage is full", () => {
  it("are left out of an email's ticket with the reason; those that still fit are kept", async () => {
    await fill(GB - JPG);
    expect(await email(["lid.jpg", "box.jpg", "order.zip"])).toMatchObject([{ held: null, number: 2 }]);
    expect(await firstMessage(2)).toEqual({
      body: "The lid is broken.",
      files: ["lid.jpg"],
      leftOut: "Left out: order.zip (that type of file isn't allowed), box.jpg (your file storage is full)",
    });
  });

  it("are left out of a held email, which still says so once it is a ticket", async () => {
    await fill(GB);
    await email(["lid.jpg"], { verdict: "spam" });
    const [{ id }] = await acme.select().from(heldMessage);
    expect(await openHeldMessage(acme, priya, id)).toMatchObject({ message: { files: [], leftOut: [{ name: "lid.jpg", reason: "storage" }] } });
    await ticketFromHeldMessage(acme, files, priya, id);
    expect(await firstMessage(2)).toMatchObject({ files: [], leftOut: "Left out: lid.jpg (your file storage is full)" });
  });

  it("are left out of a web form request, which its sender still confirms, and go from the store", async () => {
    await fill(GB - JPG);
    const mails: Mail[] = [];
    const deps: RequestDeps = {
      regionDb, ip: null, botCheck: async () => "passed", db: acme, files, pause: async () => {},
      workspace: { name: "Acme", slug: "acme", region: files.workspace.region, senderName: null, poweredByOnEmails: true },
      mailer: { send: async (mail) => (mails.push(mail), { id: "service-1" }) },
    };
    const request = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Broken lid", message: "The lid is broken." };
    const begun = await sendRequest(deps, { ...request, botCheck: "a-token", trap: "", files: ["lid.jpg", "box.jpg"].map((name) => ({ name, size: JPG })) });
    if (!("uploads" in begun)) throw new Error("No uploads");
    for (const target of begun.uploads.targets) await post(files, target, bytes(CONTENT.jpg));
    const removed: string[] = [];
    const store = { ...files.store, remove: async (region: string, keys: string[]) => (removed.push(...keys), files.store.remove(region, keys)) };
    expect(await sendUploadedRequest({ ...deps, files: { ...files, store } }, { ...request, pass: begun.uploads.pass })).toMatchObject({ ok: true });

    const [{ id }] = await acme.select().from(heldMessage);
    expect(await openHeldMessage(acme, priya, id)).toMatchObject({ message: { files: [{ name: "lid.jpg" }], leftOut: [{ name: "box.jpg", reason: "storage" }] } });
    expect(removed.filter((key) => key.includes(`/held/${id}/`))).toHaveLength(1);
    await confirmRequest(acme, files, mails[0].text.match(/token=(\S+)/)![1]);
    expect(await firstMessage(2)).toEqual({ body: "The lid is broken.", files: ["lid.jpg"], leftOut: "Left out: box.jpg (your file storage is full)" });
  });
});

describe("how Settings shows it", () => {
  it.each([
    [0, "0 MB", false],
    [1, "0.1 MB", false],
    [300 * KB, "0.3 MB", false],
    [2 * MB, "2 MB", false],
    [310.9 * MB, "310 MB", false],
    [GB - MB, "1023 MB", false],
    [GB - MB + 1, "1 GB", true],
    [GB, "1 GB", true],
    [GB + MB, "1 GB", true],
  ])("%d bytes as %s", (used, shown, full) => {
    expect(storageShown(used)).toEqual({ used: shown, full });
  });
});
