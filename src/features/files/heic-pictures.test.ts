// HEIC pictures become JPEG (#200, TKT-04) from staff and on an email, with a real picture, against real Postgres (PGlite, in
// memory) and a file store in a folder. Those on the web form are in web-form/request-files.test.ts.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { heldMessage, ticket, ticketFile } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb, type WorkspaceDirectory } from "@/db/workspaces";
import { openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { receiveEmail } from "@/features/receiving/receiving";
import { addMessage, createTicket, getTicket, workspaceStaff } from "@/features/tickets/tickets";
import { sendReply, type MailDeps } from "@/features/customer-email/customer-email";
import type { Mail } from "@/lib/mailer";
import { bytes, CONTENT, realHeic, testFiles, upload } from "@/test/files";
import { memoryRegionDbs } from "@/test/region-dbs";
import { makeWorkspace } from "@/test/workspaces";
import { checkUpload, fileLink, type Chosen } from "./files";

const files = testFiles("w-acme", { region: "eu" });
const regionDbs = memoryRegionDbs();
const aisha = { staffId: "u-aisha", role: "owner" };
let main: MainDb;
let workspaces: WorkspaceDirectory;
let acme: WorkspaceDb;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" }]);
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  await files.store.remove(files.workspace.region, stored().map(({ key }) => key));
});

const isJpeg = (content: Buffer) => content.subarray(0, 3).equals(bytes("\xff\xd8\xff"));

/** Everything in the store: its key, and whether it is a JPEG. */
function stored(): { key: string; jpeg: boolean; size: number }[] {
  const root = path.join(files.store.folder, files.workspace.region);
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => {
    if (!entry.isFile()) return [];
    const content = readFileSync(path.join(entry.parentPath, entry.name));
    return [{ key: path.relative(root, path.join(entry.parentPath, entry.name)), jpeg: isJpeg(content), size: content.length }];
  });
}

const broken = bytes(CONTENT.heic);
const values = { email: "tom@example.com", name: "Tom Baker", subject: "Broken lid", message: "See the photo.", priority: "normal", assignee: "" };

async function newTicket(chosen: Chosen[] = []): Promise<string> {
  const made = await createTicket(acme, { ...aisha, staff: await workspaceStaff(acme) }, values, { ...files, chosen });
  if (!made.ok) throw new Error(`refused: ${JSON.stringify(made)}`);
  return made.id;
}
const filesOn = async (id: string) => (await getTicket(acme, id))!.thread.flatMap((entry) => (entry.kind === "message" ? entry.files : []));
const onlyTicket = async () => (await acme.select().from(ticket))[0].id;

/** The ticket has the picture as a JPEG with a thumbnail, and the store has that and nothing else. */
async function expectJpeg(id: string) {
  const [file] = stored();
  expect(stored()).toEqual([{ key: expect.stringMatching(`^files/w-acme/${id}/`), jpeg: true, size: expect.any(Number) }]);
  expect(await filesOn(id)).toEqual([{ id: expect.any(String), name: "photo.jpg", size: file.size, picture: true }]);
  expect(await acme.select().from(ticketFile)).toMatchObject([{ type: "image/jpeg" }]);
}
/** It has the file as it came. */
async function expectKept(id: string) {
  expect(await filesOn(id)).toEqual([{ id: expect.any(String), name: "photo.heic", size: broken.length, picture: false }]);
  expect(stored()).toMatchObject([{ jpeg: false, size: broken.length }]);
}

describe("a HEIC picture from staff", () => {
  it("is a JPEG as soon as it is uploaded, with its new name and size for the chip, and on the ticket", async () => {
    const chosen = await upload(files, "photo.heic", realHeic());
    const checked = await checkUpload(files, chosen);
    expect(stored()).toMatchObject([{ jpeg: true }]);
    expect(checked).toEqual({ ok: true, name: "photo.jpg", size: stored()[0].size });
    await expectJpeg(await newTicket([{ uploadId: chosen.uploadId, name: "photo.jpg" }]));
  });

  it("is one too when its message is saved without that check", async () => {
    await expectJpeg(await newTicket([await upload(files, "photo.heic", realHeic())]));
  });

  it("keeps the rest of its name", async () => {
    expect(await checkUpload(files, await upload(files, "My lid v1.2.HEIC", realHeic()))).toMatchObject({ name: "My lid v1.2.jpg" });
  });

  it("that is broken is kept as a file", async () => {
    const chosen = await upload(files, "photo.heic", broken);
    expect(await checkUpload(files, chosen)).toEqual({ ok: true, name: "photo.heic", size: broken.length });
    await expectKept(await newTicket([chosen]));
  });

  it("goes to the customer as a JPEG, attached to the reply's email", async () => {
    const id = await newTicket();
    const chosen = await upload(files, "photo.heic", realHeic());
    const result = await addMessage(acme, aisha, id, { kind: "reply", body: "Like this.", status: "pending" }, { files: { ...files, chosen: [chosen] } });
    if (!result.ok || !result.email) throw new Error("no email");
    const sent: Mail[] = [];
    const workspace = { id: "w-acme", name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true };
    const deps: MailDeps = { db: acme, workspace, files, pause: async () => {}, mailer: { send: async (mail) => ({ id: `service-${sent.push(mail)}` }) } };
    await sendReply(deps, result.email);
    const [attachment] = sent[0].attachments!;
    expect(attachment).toMatchObject({ name: "photo.jpg", type: "image/jpeg" });
    expect(isJpeg(Buffer.from(attachment.content))).toBe(true);
    // A link to it opens the JPEG as well.
    const [{ id: fileId }] = await filesOn(id);
    const link = new URL((await fileLink(acme, files, fileId))!, "http://localhost");
    expect(Object.fromEntries(link.searchParams)).toMatchObject({ type: "image/jpeg", disposition: expect.stringMatching(/^inline; filename="photo\.jpg"/) });
  });
});

describe("a HEIC picture on a customer's email", () => {
  const comesIn = (content: Buffer, verdict: "virus" | null = null) =>
    receiveEmail(
      { main, regionDbs, workspaces, store: files.store },
      {
        messageId: `<${Math.random()}@example.com>`, to: ["acme@mail.chatnow.help"], toList: [], ccList: [], from: { name: "Tom Baker", address: "tom@example.com" },
        subject: "Broken lid", text: "See the photo.", html: "", answers: [], automatic: null, verdict,
        files: [{ name: "photo.heic", type: "image/heic", content, inline: false }],
      },
    );

  it("is a JPEG on the ticket", async () => {
    await comesIn(realHeic());
    await expectJpeg(await onlyTicket());
  });

  it("is one while the email is held too, and on the ticket made from it", async () => {
    await comesIn(realHeic(), "virus");
    const [{ id }] = await acme.select().from(heldMessage);
    expect(await openHeldMessage(acme, aisha, id)).toMatchObject({ message: { files: [{ name: "photo.jpg", size: stored()[0].size }] } });
    expect(stored()).toMatchObject([{ jpeg: true }]);
    await ticketFromHeldMessage(acme, files, aisha, id);
    expect(await filesOn(await onlyTicket())).toMatchObject([{ name: "photo.jpg", picture: true }]);
  });

  it("that is broken is kept as a file, and the ticket is made", async () => {
    await comesIn(broken);
    await expectKept(await onlyTicket());
  });
});
