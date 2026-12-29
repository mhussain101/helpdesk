// Files on tickets (#195, TKT-04) against real Postgres, and a file store in a folder, as the app has locally. No mocks.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, message, ticket, ticketFile } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { addMessage, createTicket, deleteTicket, eraseDeletedTickets, getTicket, restoreTicket, staffNames, ticketFiles, workspaceStaff, type NewTicketInput, type StaffMember } from "@/features/tickets/tickets";
import { readLocalFile } from "@/lib/local-file-store";
import { bytes, CONTENT, post, testFiles, testFileStore, upload, zipOf, type TestFiles } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { fileSize } from "./file-rules";
import { checkUpload, fileLink, startUpload, type Chosen, type FileDeps } from "./files";

let main: MainDb;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let staff: StaffMember[];
let files: TestFiles;
const aisha = { staffId: "u-aisha" };
const MB = 1024 * 1024;

beforeEach(async () => {
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer(), uk: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
  staff = await workspaceStaff(acme);
  files = testFiles("w-acme");
});

const values: NewTicketInput = { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee: "" };

async function makeTicket(chosen: Chosen[] = []): Promise<string> {
  const made = await createTicket(acme, { ...aisha, staff }, values, { ...files, chosen });
  if (!made.ok) throw new Error(`refused: ${JSON.stringify(made)}`);
  return made.id;
}

const addNote = (id: string, chosen: Chosen[], body = "See the lid.") => addMessage(acme, aisha, id, { kind: "note", body }, { files: { ...files, chosen } });

const messagesOf = async (id: string) => (await getTicket(acme, id))!.thread.flatMap((entry) => (entry.kind === "message" ? [entry] : []));

/** Opens a link as the browser does. */
const open = (link: string, at = new Date()) => readLocalFile(files.store, new Request(new URL(link, "http://localhost")), at);

const recorded = async () => (await acme.select().from(ticketFile)).length;

describe("files on an internal note", () => {
  it("show on it by name and size, in the order chosen, and each opens", async () => {
    const id = await makeTicket();
    const photo = await upload(files, "lid-photo.jpg", CONTENT.jpg);
    const paper = await upload(files, "invoice.pdf", CONTENT.pdf);
    expect(await addNote(id, [photo, paper])).toEqual({ ok: true });

    const [first, note] = await messagesOf(id);
    expect(first.files).toEqual([]);
    expect(note.files).toEqual([
      { id: expect.any(String), name: "lid-photo.jpg", size: CONTENT.jpg.length, picture: true },
      { id: expect.any(String), name: "invoice.pdf", size: CONTENT.pdf.length, picture: false },
    ]);

    const picture = await open((await fileLink(acme, files, note.files[0].id))!);
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/jpeg");
    expect(picture.headers.get("content-disposition")).toMatch(/^inline/);
    expect(Buffer.from(await picture.arrayBuffer())).toEqual(bytes(CONTENT.jpg));
    const pdf = await open((await fileLink(acme, files, note.files[1].id))!);
    expect(pdf.headers.get("content-disposition")).toMatch(/^attachment; filename="invoice\.pdf"/);
  });
});

describe("files on a new ticket", () => {
  it("are on the customer's first message", async () => {
    const id = await makeTicket([await upload(files, "lid.png", CONTENT.png), await upload(files, "order.csv", CONTENT.csv)]);
    const [first] = await messagesOf(id);
    expect(first).toMatchObject({ type: "customer", files: [{ name: "lid.png", picture: true }, { name: "order.csv", picture: false }] });
  });

  it("wait while the form has an error, and are still there for the next try", async () => {
    const photo = await upload(files, "lid.png", CONTENT.png);
    const refused = await createTicket(acme, { ...aisha, staff }, { ...values, message: "" }, { ...files, chosen: [photo] });
    expect(refused).toEqual({ ok: false, fieldErrors: { message: "Enter the customer's message" } });
    expect((await messagesOf(await makeTicket([photo])))[0].files).toHaveLength(1);
  });
});

describe("a file that is refused", () => {
  it.each([
    ["order.zip", 10, "order.zip wasn't attached: that type of file isn't allowed."],
    ["page.html", 10, "page.html wasn't attached: that type of file isn't allowed."],
    ["lid.svg", 10, "lid.svg wasn't attached: that type of file isn't allowed."],
    ["photo", 10, "photo wasn't attached: that type of file isn't allowed."],
    ["empty.txt", 0, "empty.txt wasn't attached: that type of file isn't allowed."],
    ["unboxing.mov", 50 * MB + 1, "unboxing.mov wasn't attached: it's over 50 MB."],
  ])("%s of %i bytes, before it is uploaded", async (name, size, error) => {
    expect(await startUpload(files, { name, size })).toEqual({ ok: false, error });
  });

  it("may be 50 MB exactly", async () => {
    expect(await startUpload(files, { name: "unboxing.mov", size: 50 * MB })).toMatchObject({ ok: true });
  });

  it("isn't what its name says: it is removed from the store, and the note is added without it", async () => {
    const id = await makeTicket();
    const fake = await upload(files, "lid.png", CONTENT.zip);
    const error = "lid.png wasn't attached: that type of file isn't allowed.";
    expect(await checkUpload(files, fake)).toEqual({ ok: false, error });
    expect(await checkUpload(files, fake)).toEqual({ ok: false, error: "lid.png couldn't be uploaded. Try again." });

    // Even when the browser never asked for the check.
    const another = await upload(files, "lid.png", CONTENT.zip);
    expect(await addNote(id, [another])).toEqual({ ok: false, fileErrors: [{ uploadId: another.uploadId, error }] });
    expect(await messagesOf(id)).toHaveLength(1);
    expect(await recorded()).toBe(0);
    expect(await addNote(id, [])).toEqual({ ok: true });
  });

  it("is bigger in the store than allowed: the store itself doesn't take it", async () => {
    const started = await startUpload(files, { name: "unboxing.mov", size: 10 });
    if (!started.ok) throw new Error(started.error);
    expect((await post(files, started, Buffer.alloc(50 * MB + 1))).status).toBe(400);
    expect(await checkUpload(files, { uploadId: started.uploadId, name: "unboxing.mov" })).toEqual({ ok: false, error: "unboxing.mov couldn't be uploaded. Try again." });
  });

  it("is an eleventh: none is attached, and ten are", async () => {
    const id = await makeTicket();
    const eleven = await Promise.all(Array.from({ length: 11 }, (_, i) => upload(files, `${i}.txt`, CONTENT.txt)));
    expect(await addNote(id, eleven)).toEqual({ ok: false, fileErrors: [{ uploadId: null, error: "You can attach at most 10 files to one message." }] });
    expect(await addNote(id, eleven.slice(0, 10))).toEqual({ ok: true });
    expect((await messagesOf(id))[1].files.map(({ name }) => name)).toEqual(Array.from({ length: 10 }, (_, i) => `${i}.txt`));
  });

  it("never arrived in the store", async () => {
    const id = await makeTicket();
    const started = await startUpload(files, { name: "lid-photo.jpg", size: 10 });
    if (!started.ok) throw new Error(started.error);
    const lost = { uploadId: started.uploadId, name: "lid-photo.jpg" };
    expect(await addNote(id, [lost])).toEqual({ ok: false, fileErrors: [{ uploadId: lost.uploadId, error: "lid-photo.jpg couldn't be uploaded. Try again." }] });
  });
});

describe("a store that is down", () => {
  it("says which file wasn't uploaded, and saves nothing", async () => {
    const id = await makeTicket();
    const photo = await upload(files, "lid.png", CONTENT.png);
    const down = { ...files, store: { ...files.store, look: async () => Promise.reject(new Error("The store is down")) } };
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await addMessage(acme, aisha, id, { kind: "note", body: "See the lid." }, { files: { ...down, chosen: [photo] } });
    expect(result).toEqual({ ok: false, fileErrors: [{ uploadId: photo.uploadId, error: "lid.png couldn't be uploaded. Try again." }] });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    expect(await messagesOf(id)).toHaveLength(1);
    expect(await addNote(id, [photo])).toEqual({ ok: true });
  });
});

describe("what a file really is", () => {
  const allowed = Object.entries(CONTENT).filter(([extension]) => extension !== "zip");
  it.each(allowed)("a .%s is taken when its content is one", async (extension, content) => {
    expect(await checkUpload(files, await upload(files, `file.${extension.toUpperCase()}`, content))).toEqual({ ok: true, name: `file.${extension.toUpperCase()}`, size: content.length });
  });

  it.each(allowed.map(([extension]) => extension))("a .%s that is really something else isn't", async (extension) => {
    const others = Object.entries(CONTENT).filter(([other]) => other !== extension && !(["txt", "csv"].includes(other) && ["txt", "csv"].includes(extension)));
    for (const [other, content] of others) {
      expect(await checkUpload(files, await upload(files, `file.${extension}`, content)), other).toMatchObject({ ok: false });
    }
  });

  it.each(["The free trial ends on Monday.", "What does %PDF-1.7 mean?"])("a text file that says %j is still text", async (text) => {
    expect(await checkUpload(files, await upload(files, "notes.txt", text))).toMatchObject({ ok: true });
  });

  it("a Word document is told by the list of its parts, which is at its end", async () => {
    const long = `PK\x03\x04${"x".repeat(MB)}${zipOf("[Content_Types].xml", "word/document.xml")}`;
    expect(await checkUpload(files, await upload(files, "terms.docx", long))).toMatchObject({ ok: true });
  });
});

describe("a file's size", () => {
  it.each([
    [1, "1 KB"],
    [300 * 1024, "300 KB"],
    [1024 * 1024 - 1, "1 MB"],
    [2 * MB, "2 MB"],
    [2.4 * MB, "2.4 MB"],
    [9.97 * MB, "10 MB"],
    [18.3 * MB, "18 MB"],
    [50 * MB, "50 MB"],
  ])("of %i bytes is %s", (size, words) => expect(fileSize(size)).toBe(words));

  it("is recorded as the store has it, whatever the browser said", async () => {
    const id = await makeTicket();
    const started = await startUpload(files, { name: "notes.txt", size: 5 });
    if (!started.ok) throw new Error(started.error);
    expect((await post(files, started, bytes(CONTENT.txt))).ok).toBe(true);
    await addNote(id, [{ uploadId: started.uploadId, name: "notes.txt" }]);
    expect((await messagesOf(id))[1].files[0].size).toBe(CONTENT.txt.length);
  });
});

describe("a file's link", () => {
  async function noteWithFile() {
    const id = await makeTicket();
    await addNote(id, [await upload(files, "Überweisung \"1\".pdf", CONTENT.pdf)]);
    return { id, file: (await messagesOf(id))[1].files[0] };
  }

  it("works for 5 minutes, and a new one works then", async () => {
    const { file } = await noteWithFile();
    const link = (await fileLink(acme, files, file.id))!;
    const after = (seconds: number) => new Date(Date.now() + seconds * 1000);
    expect((await open(link, after(295))).status).toBe(200);
    expect((await open(link, after(305))).status).toBe(403);
    expect((await open((await fileLink(acme, files, file.id))!)).status).toBe(200);
  });

  it("can't be changed to open another file, or for longer", async () => {
    const { file } = await noteWithFile();
    const link = (await fileLink(acme, files, file.id))!;
    for (const [field, value] of [["key", "files/w-bolt/x/y"], ["expires", String(Date.now() + 1e9)], ["disposition", "inline"]]) {
      const changed = new URL(link, "http://localhost");
      changed.searchParams.set(field, value);
      expect((await open(changed.href)).status, field).toBe(403);
    }
  });

  it("downloads it under its own name", async () => {
    const { file } = await noteWithFile();
    const { headers } = await open((await fileLink(acme, files, file.id))!);
    expect(headers.get("content-disposition")).toBe(`attachment; filename="_berweisung _1_.pdf"; filename*=UTF-8''%C3%9Cberweisung%20%221%22.pdf`);
  });

  it("isn't given in another workspace, for a file that isn't there, or on a deleted ticket until it is restored", async () => {
    const { id, file } = await noteWithFile();
    expect(await fileLink(bolt, testFiles("w-bolt", { store: files.store }), file.id)).toBeNull();
    expect(await fileLink(acme, files, "nothing")).toBeNull();
    expect(await fileLink(acme, files, id)).toBeNull();
    const owner = { staffId: "u-aisha", role: "owner" };
    await deleteTicket(acme, owner, id);
    expect(await fileLink(acme, files, file.id)).toBeNull();
    await restoreTicket(acme, owner, id);
    expect(await fileLink(acme, files, file.id)).not.toBeNull();
  });
});

describe("a file's link from the Files sheet (#196)", () => {
  const disposition = async (id: string, as?: "shown" | "download") => (await open((await fileLink(acme, files, id, as))!)).headers.get("content-disposition")!.split(";")[0];

  it("shows a picture, a PDF and a video in the browser, and downloads any of them with Download", async () => {
    const id = await makeTicket();
    const names = ["lid.png", "invoice.pdf", "fitting.mp4", "fitting.mov", "fitting.webm"] as const;
    await addNote(id, await Promise.all(names.map((name) => upload(files, name, CONTENT[name.split(".")[1] as keyof typeof CONTENT]))));
    for (const file of (await messagesOf(id))[1].files) {
      expect(await disposition(file.id, "shown"), file.name).toBe("inline");
      expect(await disposition(file.id, "download"), file.name).toBe("attachment");
    }
  });

  it("never shows any other type, whatever is asked", async () => {
    const id = await makeTicket();
    const names = ["orders.xlsx", "order.csv", "notes.txt", "lid.heic"] as const;
    await addNote(id, await Promise.all(names.map((name) => upload(files, name, CONTENT[name.split(".")[1] as keyof typeof CONTENT]))));
    for (const file of (await messagesOf(id))[1].files) expect(await disposition(file.id, "shown"), file.name).toBe("attachment");
  });

  it("works for 5 minutes too", async () => {
    const id = await makeTicket([await upload(files, "invoice.pdf", CONTENT.pdf)]);
    const link = (await fileLink(acme, files, (await messagesOf(id))[0].files[0].id, "shown"))!;
    expect((await open(link, new Date(Date.now() + 295_000))).status).toBe(200);
    expect((await open(link, new Date(Date.now() + 305_000))).status).toBe(403);
  });
});

describe("a ticket's files in one place (#196)", () => {
  const listed = async (id: string) => ticketFiles((await getTicket(acme, id))!, staffNames(staff));

  it("are every message's and note's, newest first, each with its sender and time", async () => {
    const id = await makeTicket([await upload(files, "lid.png", CONTENT.png), await upload(files, "invoice.pdf", CONTENT.pdf)]);
    await addMessage(acme, aisha, id, { kind: "note", body: "No files here." });
    await addNote(id, [await upload(files, "orders.xlsx", CONTENT.xlsx)]);
    const [first, , note] = await messagesOf(id);

    expect(await listed(id)).toEqual([
      { ...note.files[0], name: "orders.xlsx", from: "Aisha Khan", at: note.at },
      { ...first.files[0], name: "lid.png", from: "Tom Baker", at: first.at },
      { ...first.files[1], name: "invoice.pdf", from: "Tom Baker", at: first.at },
    ]);
  });

  it("from a CC have the CC's name, and on a reply its writer's", async () => {
    const id = await makeTicket();
    const [sam] = await acme.insert(customer).values({ email: "sam@example.com", name: "Sam Lee" }).returning();
    const at = new Date(Date.now() + 60_000);
    const [fromCc] = await acme.insert(message).values({ ticketId: id, kind: "customer", body: "Here it is.", customerId: sam.id, createdAt: at }).returning();
    const [reply] = await acme.insert(message).values({ ticketId: id, kind: "reply", body: "Thanks.", addedBy: "u-aisha", createdAt: new Date(at.getTime() + 60_000) }).returning();
    // Neither can have files until #197 and #198.
    const file = { ticketId: id, type: "application/pdf", size: 10 };
    await acme.insert(ticketFile).values([
      { ...file, id: randomUUID(), messageId: reply.id, name: "terms.pdf" },
      { ...file, id: randomUUID(), messageId: fromCc.id, name: "receipt.pdf" },
    ]);
    expect((await listed(id)).map(({ name, from }) => [name, from])).toEqual([
      ["terms.pdf", "Aisha Khan"],
      ["receipt.pdf", "Sam Lee"],
    ]);
  });

  it("are none on a ticket with no files", async () => {
    expect(await listed(await makeTicket())).toEqual([]);
  });
});

describe("another workspace's upload", () => {
  it("can't be attached here", async () => {
    const id = await makeTicket();
    const theirs = await upload(testFiles("w-bolt", { store: files.store }), "secret.pdf", CONTENT.pdf);
    expect(await addNote(id, [theirs])).toMatchObject({ ok: false, fileErrors: [{ error: "secret.pdf couldn't be uploaded. Try again." }] });
  });
});

describe("a file attached in one data region", () => {
  it("isn't in the other's store", async () => {
    const store = testFileStore();
    const inUk = testFiles("w-acme", { store, region: "uk" });
    const chosen = await upload(inUk, "lid.png", CONTENT.png);
    expect(await checkUpload(testFiles("w-acme", { store, region: "eu" }), chosen)).toMatchObject({ ok: false });
    expect(await checkUpload(inUk, chosen)).toMatchObject({ ok: true });
  });
});

describe("a note that isn't added", () => {
  it("leaves nothing in the ticket's folder, and keeps the uploads for another try", async () => {
    const id = await makeTicket();
    const photo = await upload(files, "lid.png", CONTENT.png);
    await deleteTicket(acme, { staffId: "u-aisha", role: "owner" }, id);
    expect(await addNote(id, [photo])).toEqual({ ok: false, error: "This ticket was deleted. Restore it to add this." });
    expect(await recorded()).toBe(0);
    await restoreTicket(acme, { staffId: "u-aisha", role: "owner" }, id);
    expect(await addNote(id, [photo])).toEqual({ ok: true });
  });

  it("needs its text, files or not", async () => {
    const id = await makeTicket();
    expect(await addNote(id, [await upload(files, "lid.png", CONTENT.png)], " ")).toEqual({ ok: false, error: "Enter a note" });
  });
});

describe("erasing a deleted ticket for good", () => {
  const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
  const owner = { staffId: "u-aisha", role: "owner" };

  it("deletes its files from the store, and no other ticket's", async () => {
    const gone = await makeTicket([await upload(files, "gone.png", CONTENT.png)]);
    const kept = await makeTicket([await upload(files, "kept.png", CONTENT.png)]);
    const link = async (id: string) => (await fileLink(acme, files, (await messagesOf(id))[0].files[0].id))!;
    const [goneLink, keptLink] = [await link(gone), await link(kept)];
    await deleteTicket(acme, owner, gone);
    expect(await eraseDeletedTickets(acme, files)).toBe(0);
    expect((await open(goneLink)).status).toBe(200);
    expect(await eraseDeletedTickets(acme, files, later)).toBe(1);
    expect((await open(goneLink)).status).toBe(404);
    expect((await open(keptLink)).status).toBe(200);
    expect(await recorded()).toBe(1);
  });

  it("keeps the ticket for the next day when the store fails, and still erases the others", async () => {
    const stuck = await makeTicket([await upload(files, "stuck.png", CONTENT.png)]);
    const plain = await makeTicket();
    for (const id of [stuck, plain]) await deleteTicket(acme, owner, id);
    const broken: FileDeps = { ...files, store: { ...files.store, remove: async () => Promise.reject(new Error("The store is down")) } };
    await expect(eraseDeletedTickets(acme, broken, later)).rejects.toThrow("The store is down");
    expect((await acme.select({ id: ticket.id }).from(ticket)).map(({ id }) => id)).toEqual([stuck]);
    expect(await eraseDeletedTickets(acme, files, later)).toBe(1);
    expect(await acme.select({ n: sql`1` }).from(message)).toEqual([]);
    expect(await acme.select().from(customer)).toHaveLength(1);
  });
});
