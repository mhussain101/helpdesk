// Files sent through an upload link (#506), from pressing "Send files" to the ticket, against real Postgres and a file store in a folder. When
// a link works: upload-links.test.ts.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { customer, message, ticket, ticketFile, uploadLink } from "@/db/workspace-schema";
import { rememberAddress, suspendCustomer } from "@/features/customers/customers";
import { CANT_BE_SENT, openPass, startUploads } from "@/features/files/public-uploads";
import { storageUsed } from "@/features/files/storage-used";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import type { TicketStatus } from "@/features/tickets/labels";
import { deleteTicket } from "@/features/tickets/deleted-tickets";
import { getTicket, ticketFiles } from "@/features/tickets/open-ticket";
import { acme, AISHA, bolt, cleanAcmeEachTest, main, regionDbs } from "@/test/acme";
import { testChatNowMail } from "@/test/chatnow-emails";
import { bytes, CONTENT, post, realHeic, storedKeys, testFiles } from "@/test/files";
import { create } from "@/test/tickets";
import { sendFiles, startSending } from "./send-files";
import { makeUploadLink, openUploadLink } from "./upload-links";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MB = 1024 * 1024;
const MADE = new Date("2026-12-31T09:14:00Z");
const after = (ms: number) => new Date(MADE.getTime() + ms);
const NOT_UPLOADED = "We couldn't upload your files. Try again.";
const refused = (...errors: string[]) => ({ state: "refused", errors });

const files = testFiles("w-acme");
const aisha = { staffId: "u-aisha", role: "owner" };
let ticketId: string;
let number: number;
let token: string;

cleanAcmeEachTest({ staff: [{ ...AISHA, ticketEmails: true }], bolt: {} });

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await files.store.remove(files.workspace.region, storedKeys(files));
  ({ id: ticketId, number } = await create(acme, { email: "tom@example.com", name: "Tom Baker", subject: "Cracked kettle lid" }));
  token = await link();
});

/** The token of a new link on Tom's ticket. */
async function link(now = MADE): Promise<string> {
  const [{ id: messageId }] = await acme.insert(message).values({ ticketId, kind: "reply", body: "Send us a video." }).returning({ id: message.id });
  const made = await makeUploadLink({ db: acme, workspace: { slug: "acme" } }, { ticketId, messageId }, now);
  return new URL(made.link).searchParams.get("token")!;
}

type Picked = { name: string; content: Buffer };
const picked = (name: string, content: string | Buffer): Picked => ({ name, content: typeof content === "string" ? bytes(content) : content });
const lid = picked("lid.png", CONTENT.png);
const video = picked("unboxing.mov", CONTENT.mov);
const asked = (chosen: Picked[]) => chosen.map(({ name, content }) => ({ name, size: content.length }));

/** "Send files" is pressed: where they go, and the pass for sending them. */
async function begin(chosen: Picked[], now = MADE) {
  const begun = await startSending(acme, files, token, asked(chosen), now);
  if (begun.state !== "uploads") throw new Error(`No uploads: ${JSON.stringify(begun)}`);
  return begun.uploads;
}

/** Presses it and uploads them, as the browser does. Gives the pass. */
async function uploaded(chosen: Picked[], now = MADE): Promise<string> {
  const { pass, targets } = await begin(chosen, now);
  for (const [i, target] of targets.entries()) expect((await post(files, target, chosen[i].content)).status).toBe(204);
  return pass;
}

const send = async (chosen: Picked[], now = MADE) => sendFiles(acme, files, token, await uploaded(chosen, now), now);

const open = async () => (await getTicket(acme, ticketId))!;
const fromTom = async () => (await open()).thread.flatMap((entry) => (entry.kind === "message" && entry.type === "customer" ? [entry] : [])).slice(1);
const history = async () => (await open()).thread.flatMap((entry) => (entry.kind === "message" ? [] : [entry.kind]));

/** Nothing reached the ticket or stayed in the store, and the link still works. */
async function expectNothingSent(now = MADE) {
  expect(await fromTom()).toEqual([]);
  expect(await history()).toEqual(["created"]);
  expect(await acme.select().from(ticketFile)).toEqual([]);
  expect(storedKeys(files)).toEqual([]);
  expect(await openUploadLink(acme, token, now)).not.toBeNull();
}

/** Files on another ticket that take this many bytes: only a row, as the recorded size is what counts. */
async function fill(size: number) {
  const other = await create(acme, { subject: "Another" });
  const [{ id: messageId }] = await acme.select().from(message).where(eq(message.ticketId, other.id));
  await acme.insert(ticketFile).values({ id: randomUUID(), ticketId: other.id, messageId, name: "big.mov", type: "video/quicktime", size });
}

describe("files sent through an upload link", () => {
  it("are one message from the ticket's customer, in order, in the Files sheet and in the history", async () => {
    expect(await send([lid, video])).toMatchObject({ state: "sent", count: 2, placed: { ticketId, number, joined: true, receipt: null } });
    expect(await fromTom()).toMatchObject([{ body: "Sent 2 files", addedBy: null, byEmail: false, cc: null, files: [{ name: "lid.png", picture: true }, { name: "unboxing.mov", picture: false }] }]);
    expect(ticketFiles(await open(), () => "Aisha")).toMatchObject([{ name: "lid.png", from: "Tom Baker" }, { name: "unboxing.mov", from: "Tom Baker" }]);
    expect((await open()).thread.at(-1)).toMatchObject({ kind: "upload_link_used", customer: "Tom Baker", count: 2 });
  });

  it("read \"Sent 1 file\" when it is one", async () => {
    expect(await send([lid])).toMatchObject({ state: "sent", count: 1 });
    expect(await fromTom()).toMatchObject([{ body: "Sent 1 file" }]);
  });

  it("are in the ticket's own folder of the workspace's store, out of the waiting place, and count towards its 1 GB", async () => {
    await send([lid, video]);
    expect(storedKeys(files)).toHaveLength(2);
    expect(storedKeys(files).every((key) => key.startsWith(`files/w-acme/${ticketId}/`))).toBe(true);
    expect(await storageUsed(acme)).toBe(lid.content.length + video.content.length);
  });

  it.each<[TicketStatus, TicketStatus, string[]]>([
    ["pending", "open", ["upload_link_used", "changed"]],
    ["solved", "open", ["upload_link_used", "changed"]],
    ["new", "new", ["upload_link_used"]],
  ])("leave a %s ticket %s, as the customer's reply does", async (before, then, lines) => {
    await acme.update(ticket).set({ status: before }).where(eq(ticket.id, ticketId));
    await send([lid]);
    expect((await open()).status).toBe(then);
    expect((await history()).slice(1)).toEqual(lines);
  });

  it("are news for staff, in the email they get for a customer's reply", async () => {
    const sent = await send([lid, video]);
    if (sent.state !== "sent") throw new Error("not sent");
    const mail = testChatNowMail(regionDbs);
    await sendTicketNews({ main, db: acme, workspace: files.workspace, chatNow: mail.chatNow }, sent.placed.news);
    expect(mail.mails).toMatchObject([{ to: "aisha@example.com", subject: `Tom Baker replied on #${number}: Cracked kettle lid` }]);
    expect(mail.mails[0].text).toContain("Tom Baker (tom@example.com) wrote:\n\nSent 2 files\n\n2 files: lid.png (1 KB), unboxing.mov (1 KB). Open the ticket to see them.");
  });

  it("have a HEIC photo as a picture that every browser shows", async () => {
    await send([picked("photo.heic", realHeic())]);
    expect(await fromTom()).toMatchObject([{ files: [{ name: "photo.jpg", picture: true }] }]);
    expect(storedKeys(files)).toHaveLength(1);
  });

  it("never show that the address is the customer's, nor that it isn't", async () => {
    const known = async () => (await acme.select().from(customer).where(eq(customer.email, "tom@example.com")))[0].knownEmail;
    await send([lid]);
    expect(await known()).toBeNull();
    await rememberAddress(acme, "tom@example.com");
    token = await link();
    await send([lid]);
    expect(await known()).toBe("tom@example.com");
  });
});

describe("the link", () => {
  it("is used up by one sending, until an agent sends a new one", async () => {
    await send([lid]);
    expect(await openUploadLink(acme, token, MADE)).toBeNull();
    expect(await startSending(acme, files, token, asked([lid]), MADE)).toEqual({ state: "gone" });
    token = await link(after(DAY));
    expect(await send([video], after(DAY))).toMatchObject({ state: "sent" });
    expect(await fromTom()).toHaveLength(2);
  });

  // That version replaces a ticket's link without clearing when the one before it was used.
  it("works once when the app's version before #506 made it, after a rollback, on a ticket whose last link was used", async () => {
    await send([lid]);
    token = await link(after(DAY));
    await acme.update(uploadLink).set({ usedAt: MADE });
    expect(await openUploadLink(acme, token, after(DAY))).not.toBeNull();
    expect(await send([video], after(DAY))).toMatchObject({ state: "sent" });
    expect(await openUploadLink(acme, token, after(DAY))).toBeNull();
  });

  it("gives one message when two send by it at once", async () => {
    const passes = [await uploaded([lid]), await uploaded([video])];
    const results = await Promise.all(passes.map((pass) => sendFiles(acme, files, token, pass, MADE)));
    expect(results.map(({ state }) => state).sort()).toEqual(["gone", "sent"]);
    expect(await fromTom()).toHaveLength(1);
    expect(storedKeys(files)).toHaveLength(1);
  });

  it("that is too old, made up or another workspace's gets no address to upload to", async () => {
    const target = vi.spyOn(files.store, "uploadTarget");
    expect(await startSending(acme, files, token, asked([lid]), after(4 * DAY))).toEqual({ state: "gone" });
    expect(await startSending(acme, files, "made-up", asked([lid]), MADE)).toEqual({ state: "gone" });
    expect(await startSending(bolt, testFiles("w-bolt"), token, asked([lid]), MADE)).toEqual({ state: "gone" });
    expect(target).not.toHaveBeenCalled();
  });

  it("that ended during the upload sends nothing", async () => {
    const pass = await uploaded([lid]);
    await link();
    expect(await sendFiles(acme, files, token, pass, MADE)).toEqual({ state: "gone" });
    expect(await fromTom()).toEqual([]);
    expect(await acme.select().from(ticketFile)).toEqual([]);
  });

  it("of a deleted ticket, or of a customer suspended since, is one that no longer works", async () => {
    const pass = await uploaded([lid]);
    const expectGone = async () => {
      expect(await openUploadLink(acme, token, MADE)).toBeNull();
      expect(await startSending(acme, files, token, asked([lid]), MADE)).toEqual({ state: "gone" });
      expect(await sendFiles(acme, files, token, pass, MADE)).toEqual({ state: "gone" });
      expect(await acme.select().from(ticketFile)).toEqual([]);
    };
    const [{ customerId }] = await acme.select().from(ticket);
    await suspendCustomer(acme, aisha, customerId);
    await expectGone();
    await acme.update(customer).set({ suspendedAt: null });
    await deleteTicket(acme, aisha, ticketId);
    await expectGone();
  });
});

describe("before anything is uploaded", () => {
  it.each([
    ["none", [], ["Choose at least one file"]],
    ["11", Array.from({ length: 11 }, (_, n) => ({ name: `lid-${n}.png`, size: 1 })), ["You can send at most 10 files"]],
    ["one over 50 MB", [{ name: "lid.png", size: 9 }, { name: "unboxing.mov", size: 50 * MB + 1 }], ["unboxing.mov can't be sent: it's over 50 MB"]],
    ["types that aren't allowed", [{ name: "order.zip", size: 9 }, { name: "old.doc", size: 9 }], ["order.zip can't be sent: that type of file isn't allowed", "old.doc can't be sent: that type of file isn't allowed"]],
    ["an empty one", [{ name: "empty.txt", size: 0 }], ["empty.txt can't be sent: that type of file isn't allowed"]],
  ])("%s: each refusal is named, with no address to upload to", async (_, chosen, errors) => {
    const target = vi.spyOn(files.store, "uploadTarget");
    expect(await startSending(acme, files, token, chosen, MADE)).toEqual(refused(...errors));
    expect(target).not.toHaveBeenCalled();
    await expectNothingSent();
  });

  it("takes exactly 10 files of 50 MB, each address for 2 hours and no more than the file was said to be", async () => {
    const chosen = Array.from({ length: 10 }, (_, n) => ({ name: `lid-${n}.mp4`, size: 50 * MB }));
    expect(await startSending(acme, files, token, chosen, MADE)).toMatchObject({ state: "uploads", uploads: { targets: { length: 10 } } });
    const began = Date.now();
    const [target] = (await begin([lid])).targets;
    expect(Number(target.fields.expires) - began).toBeGreaterThanOrEqual(120 * MINUTE);
    expect(Number(target.fields.expires) - began).toBeLessThan(121 * MINUTE);
    expect((await post(files, target, Buffer.concat([lid.content, bytes("more")]))).status).toBe(400);
  });

  it("the store being down is a failed upload", async () => {
    vi.spyOn(files.store, "uploadTarget").mockRejectedValue(new Error("The store is down"));
    expect(await startSending(acme, files, token, asked([lid]), MADE)).toEqual(refused(NOT_UPLOADED));
    await expectNothingSent();
  });
});

describe("all or nothing", () => {
  it("one whose contents don't match its name refuses them all, and the link still works", async () => {
    expect(await send([lid, picked("order.png", CONTENT.zip)])).toEqual(refused("order.png can't be sent: that type of file isn't allowed"));
    await expectNothingSent();
    expect(await send([lid])).toMatchObject({ state: "sent" });
  });

  it("so does one over 50 MB, put there past the store's own limit", async () => {
    const { pass, targets } = await begin([lid, video]);
    await files.store.put(files.workspace.region, targets[0].fields.key, { type: "", content: lid.content });
    await files.store.put(files.workspace.region, targets[1].fields.key, { type: "", content: Buffer.concat([video.content, Buffer.alloc(50 * MB)]) });
    expect(await sendFiles(acme, files, token, pass, MADE)).toEqual(refused("unboxing.mov can't be sent: it's over 50 MB"));
    await expectNothingSent();
  });

  it("so does one that never arrived, or the store failing", async () => {
    const { pass, targets } = await begin([lid, video]);
    await post(files, targets[0], lid.content);
    expect(await sendFiles(acme, files, token, pass, MADE)).toEqual(refused(NOT_UPLOADED));
    await expectNothingSent();
    const second = await uploaded([lid]);
    vi.spyOn(files.store, "look").mockRejectedValue(new Error("The store is down"));
    expect(await sendFiles(acme, files, token, second, MADE)).toEqual(refused(NOT_UPLOADED));
    await expectNothingSent();
  });

  it("an upload has 2 hours from the press, and not a moment more", async () => {
    const pass = await uploaded([lid]);
    expect(await sendFiles(acme, files, token, pass, after(120 * MINUTE))).toEqual(refused(NOT_UPLOADED));
    expect(await fromTom()).toEqual([]);
    expect(await openUploadLink(acme, token, after(120 * MINUTE))).not.toBeNull();
    expect(await sendFiles(acme, files, token, pass, after(120 * MINUTE - 1))).toMatchObject({ state: "sent" });
  });

  it("a pass that is made up, changed or for something else sends nothing", async () => {
    const pass = await uploaded([lid]);
    const [payload, signature] = pass.split(".");
    const changed = Buffer.from(Buffer.from(payload, "base64url").toString().replace("lid.png", "lid.gif")).toString("base64url");
    // One the web form would take.
    const form = { signedAs: "web form uploads", minutes: 30, errorsOf: () => [], ...CANT_BE_SENT };
    const another = (await startUploads(files, form, randomUUID(), asked([lid]), MADE)).pass;
    expect(openPass(files, form, another, MADE)).not.toBeNull();
    for (const bad of ["", "made-up", `${payload}.`, `${changed}.${signature}`, another]) expect(await sendFiles(acme, files, token, bad, MADE)).toEqual(refused(NOT_UPLOADED));
    // One of the ticket's earlier link.
    token = await link();
    expect(await sendFiles(acme, files, token, pass, MADE)).toEqual(refused(NOT_UPLOADED));
    expect(await fromTom()).toEqual([]);
  });
});

describe("with the workspace's 1 GB full", () => {
  it("the page says so as it is opened with no room left, and the link works again once there is", async () => {
    await fill(1024 * MB);
    expect(await openUploadLink(acme, token, MADE)).toMatchObject({ full: true });
    await acme.delete(ticketFile);
    await fill(1024 * MB - 1);
    expect(await openUploadLink(acme, token, MADE)).toMatchObject({ full: false });
  });

  it("files that don't fit get no address to upload to, and smaller ones do", async () => {
    await fill(1000 * MB);
    const chosen = [{ name: "one.mp4", size: 20 * MB }, { name: "two.mp4", size: 5 * MB }];
    expect(await openUploadLink(acme, token, MADE)).toMatchObject({ full: false });
    expect(await startSending(acme, files, token, chosen, MADE)).toEqual({ state: "full" });
    expect(await startSending(acme, files, token, chosen.slice(0, 1), MADE)).toMatchObject({ state: "uploads" });
  });

  it("files that no longer fit once they are uploaded aren't kept, none of them, and the link still works", async () => {
    const pass = await uploaded([lid, video]);
    await fill(1024 * MB - lid.content.length);
    expect(await sendFiles(acme, files, token, pass, MADE)).toEqual({ state: "full" });
    expect(await fromTom()).toEqual([]);
    expect(storedKeys(files)).toEqual([]);
    expect(await openUploadLink(acme, token, MADE)).not.toBeNull();
  });
});
