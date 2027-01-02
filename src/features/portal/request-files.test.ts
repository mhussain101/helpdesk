// Files that a signed-in customer attaches in the portal (#523, docs/requirements/later/portal.md "Files in the portal"): to a reply and to a new
// request, from the browser to the ticket, through the portal's interface. Real Postgres (PGlite, in memory) and a file store in a folder.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { customer, heldFile, heldMessage, message, ticket, ticketFile } from "@/db/workspace-schema";
import { suspendCustomer } from "@/features/customers/customers";
import type { Chosen } from "@/features/files/files";
import { storageUsed } from "@/features/files/storage-used";
import { heldList, liftSuspension, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { getTicket } from "@/features/tickets/open-ticket";
import type { BotCheckResult } from "@/features/web-form/bot-check";
import { acme, AISHA, cleanAcmeEachTest, main } from "@/test/acme";
import { bytes, CONTENT, post, realHeic, storedKeys, testFiles } from "@/test/files";
import { create } from "@/test/tickets";
import { checkRequestUpload, openRequest, replyToRequest, sendNewRequest, sendUploadedRequest, startRequestUpload, type NewRequestInput, type PortalCustomer } from "./requests";

const MINUTE = 60_000;
const MB = 1024 * 1024;
const GB = 1024 * MB;
const START = new Date("2027-01-04T09:00:00Z");
const after = (ms: number) => new Date(START.getTime() + ms);
const FULL = "Files can't be attached right now.";

const files = testFiles("w-acme");
const aisha = { staffId: "u-aisha", role: "owner" };
let tom: PortalCustomer;
let lid: { id: string; number: number };

cleanAcmeEachTest({ staff: [AISHA] });

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await files.store.remove(files.workspace.region, storedKeys(files));
  lid = await create(acme, { email: "tom@example.com", name: "Tom Baker", subject: "Cracked kettle lid" });
  tom = await customerCalled("tom@example.com");
});

async function customerCalled(email: string): Promise<PortalCustomer> {
  const [{ id }] = await acme.select({ id: customer.id }).from(customer).where(eq(customer.email, email));
  return { db: acme, customer: { id } };
}
const suspendTom = async () => expect(await suspendCustomer(acme, aisha, tom.customer.id)).toMatchObject({ ok: true });

type Picked = { name: string; content: Buffer };
const picked = (name: string, content: string | Buffer): Picked => ({ name, content: typeof content === "string" ? bytes(content) : content });
const photo = picked("lid-photo.jpg", CONTENT.jpg);
const invoice = picked("invoice.pdf", CONTENT.pdf);
const asked = (chosen: Picked[]) => chosen.map(({ name, content }) => ({ name, size: content.length }));
/** A ZIP that says it is a PDF: only its content tells. */
const untrue = picked("order.pdf", CONTENT.zip);

/** Files on another ticket that take this many bytes: only a row, as the recorded size is what counts. */
async function fill(size: number) {
  const other = await create(acme, { email: "ana@example.com", name: "Ana Diaz", subject: "Another" });
  const [{ id: messageId }] = await acme.select().from(message).where(eq(message.ticketId, other.id));
  await acme.insert(ticketFile).values({ id: randomUUID(), ticketId: other.id, messageId, name: "big.mov", type: "video/quicktime", size });
}

/** What staff have on a ticket from its customer: each message's text and its files. */
async function forStaff(id: string) {
  const { thread } = (await getTicket(acme, id))!;
  return thread.flatMap((entry) => (entry.kind === "message" && entry.type === "customer" ? [{ body: entry.body, files: entry.files.map(({ name, picture }) => ({ name, picture })) }] : []));
}
/** What the customer has on a request's page. */
const forTom = async (number: number) => (await openRequest(tom, String(number)))!.messages.map(({ body, files: on }) => ({ body, files: on.map(({ name, picture }) => ({ name, picture })) }));
const held = async () => (await heldList(acme, aisha, undefined, after(0)))!.rows;
const heldOne = async () => {
  const opened = await openHeldMessage(acme, aisha, (await held())[0].id, after(0));
  if (opened?.state !== "held") throw new Error("Not held");
  return opened.message;
};

/** This happens as the next file is copied from where it was uploaded to where it is kept. */
function whileKept(happens: () => Promise<unknown>) {
  const { copy } = files.store;
  vi.spyOn(files.store, "copy").mockImplementationOnce(async (...args) => {
    await happens();
    return copy(...args);
  });
}

const PHOTO = { name: "lid-photo.jpg", picture: true };
const INVOICE = { name: "invoice.pdf", picture: false };

describe("files on a reply", () => {
  /** Chosen with Attach files: uploaded and checked at once, as the browser does. */
  async function choose(one: Picked, before = 0): Promise<Chosen> {
    const started = await startRequestUpload(tom, files, String(lid.number), asked([one])[0], before);
    if (!started.ok) throw new Error(`Refused: ${started.error}`);
    expect((await post(files, started, one.content)).status).toBe(204);
    const checked = await checkRequestUpload(tom, files, String(lid.number), { uploadId: started.uploadId, name: one.name });
    if (!checked.ok) throw new Error(`Refused: ${checked.error}`);
    return { uploadId: started.uploadId, name: checked.name };
  }
  const send = (chosen: Chosen[], text = "Here it is.") => replyToRequest(tom, { ...files, chosen }, String(lid.number), text, after(0));
  const start = (name: string, size: number, before = 0) => startRequestUpload(tom, files, String(lid.number), { name, size }, before);

  it("are under it on the request's page and on the ticket, in order, in the ticket's own folder", async () => {
    expect(await send([await choose(photo), await choose(invoice)])).toMatchObject({ ok: true, placed: { ticketId: lid.id, joined: true } });
    const reply = { body: "Here it is.", files: [PHOTO, INVOICE] };
    expect((await forStaff(lid.id)).at(-1)).toEqual(reply);
    expect((await forTom(lid.number)).at(-1)).toEqual(reply);
    expect(storedKeys(files)).toHaveLength(2);
    expect(storedKeys(files).every((key) => key.startsWith(`files/w-acme/${lid.id}/`))).toBe(true);
    expect(await storageUsed(acme)).toBe(photo.content.length + invoice.content.length);
  });

  it("leave out one that was chosen and never sent, which doesn't count", async () => {
    await choose(invoice);
    expect(await send([await choose(photo)])).toMatchObject({ ok: true });
    expect((await forStaff(lid.id)).at(-1)?.files).toEqual([PHOTO]);
    expect(await storageUsed(acme)).toBe(photo.content.length);
  });

  it("from an iPhone (HEIC) are pictures for staff and the customer", async () => {
    const chosen = await choose(picked("IMG_1234.HEIC", realHeic()));
    expect(chosen.name).toBe("IMG_1234.jpg");
    await send([chosen]);
    const shown = [{ name: "IMG_1234.jpg", picture: true }];
    expect((await forStaff(lid.id)).at(-1)?.files).toEqual(shown);
    expect((await forTom(lid.number)).at(-1)?.files).toEqual(shown);
  });

  it("are refused one by one, each with its reason, before they are uploaded", async () => {
    expect(await start("unboxing.mov", 50 * MB)).toMatchObject({ ok: true });
    expect(await start("unboxing.mov", 50 * MB + 1)).toEqual({ ok: false, error: "unboxing.mov wasn't attached: it's over 50 MB." });
    expect(await start("order.zip", 10)).toEqual({ ok: false, error: "order.zip wasn't attached: that type of file isn't allowed." });
  });

  it("are refused when they aren't what their name says, or didn't arrive", async () => {
    await expect(choose(untrue)).rejects.toThrow("order.pdf wasn't attached: that type of file isn't allowed.");
    const lost = { uploadId: randomUUID(), name: "lid-photo.jpg" };
    expect(await checkRequestUpload(tom, files, String(lid.number), lost)).toEqual({ ok: false, error: "lid-photo.jpg couldn't be uploaded. Try again." });
  });

  it("may be 10; with an eleventh nothing is sent", async () => {
    const ten = await Promise.all(Array.from({ length: 10 }, () => choose(photo)));
    expect(await send([...ten, await choose(invoice)])).toEqual({ ok: false, fileErrors: [{ uploadId: null, error: "You can attach at most 10 files to one message." }] });
    expect(await forStaff(lid.id)).toHaveLength(1);
    expect(await send(ten)).toMatchObject({ ok: true });
  });

  it("keep their uploads when the reply is refused, for another try", async () => {
    const chosen = [await choose(photo)];
    expect(await send(chosen, " ")).toEqual({ ok: false, error: "Enter a reply" });
    const lost = { uploadId: randomUUID(), name: "box.jpg" };
    expect(await send([...chosen, lost])).toEqual({ ok: false, fileErrors: [{ uploadId: lost.uploadId, error: "box.jpg couldn't be uploaded. Try again." }] });
    expect(await forStaff(lid.id)).toHaveLength(1);
    expect(await send(chosen)).toMatchObject({ ok: true });
  });

  it("can't be attached with storage full, without saying why, and the reply goes without them", async () => {
    await fill(GB - 10);
    expect(await start("lid-photo.jpg", 10)).toMatchObject({ ok: true });
    expect(await start("lid-photo.jpg", 11)).toEqual({ ok: false, error: FULL });
    expect(await start("lid-photo.jpg", 5, 6)).toEqual({ ok: false, error: FULL });
    expect(await send([])).toMatchObject({ ok: true });
  });

  it("are checked against the storage again as the reply is sent", async () => {
    const chosen = [await choose(photo), await choose(invoice)];
    await fill(GB);
    // Each of them, so that they all come off and the next press sends the reply without them.
    expect(await send(chosen)).toEqual({ ok: false, fileErrors: chosen.map(({ uploadId }) => ({ uploadId, error: FULL })) });
    expect(await forStaff(lid.id)).toHaveLength(1);
  });

  it("of a suspended customer are held with it, and are on the ticket once it is let through", async () => {
    await suspendTom();
    expect(await send([await choose(photo), await choose(invoice)])).toEqual({ ok: true, placed: null });
    expect(await forStaff(lid.id)).toHaveLength(1);
    const { id, files: on } = await heldOne();
    expect(on.map(({ name }) => name)).toEqual(["lid-photo.jpg", "invoice.pdf"]);
    expect(storedKeys(files).every((key) => key.startsWith(`files/w-acme/held/${id}/`))).toBe(true);
    expect(await storageUsed(acme, after(0))).toBe(photo.content.length + invoice.content.length);
    expect(await ticketFromHeldMessage(acme, files, aisha, id, after(0))).toMatchObject({ ok: true, ticketId: lid.id });
    expect((await forStaff(lid.id)).at(-1)).toEqual({ body: "Here it is.", files: [PHOTO, INVOICE] });
    expect((await forTom(lid.number)).at(-1)?.files).toEqual([PHOTO, INVOICE]);
  });

  it("are held with it when the customer is suspended while they are being kept", async () => {
    const chosen = [await choose(photo)];
    whileKept(suspendTom);
    expect(await send(chosen)).toEqual({ ok: true, placed: null });
    expect(await forStaff(lid.id)).toHaveLength(1);
    const { id, files: on } = await heldOne();
    expect(on).toMatchObject([{ name: "lid-photo.jpg" }]);
    expect(storedKeys(files)).toEqual([expect.stringContaining(`files/w-acme/held/${id}/`)]);
  });
});

describe("files on a new request", () => {
  const TYPED: NewRequestInput = { cc: "", subject: "Two cups missing", message: "The box had four." };
  const deps = (box: BotCheckResult = "passed") => ({ main, workspace: { slug: "acme", region: files.workspace.region }, files, ip: null, botCheck: async () => box });
  /** "Send request" is pressed. */
  const press = (chosen: Picked[], { box = "passed", now = START, ...typed }: Partial<NewRequestInput> & { box?: BotCheckResult; now?: Date } = {}) =>
    sendNewRequest(tom, deps(box), { ...TYPED, ...typed, botCheck: "a-token", files: asked(chosen) }, now);
  /** Pressed with these, which are then uploaded, as the browser does. Gives the pass. */
  async function uploaded(chosen: Picked[], now = START): Promise<string> {
    const result = await press(chosen, { now });
    if (result.ok || !("uploads" in result)) throw new Error(`No uploads: ${JSON.stringify(result)}`);
    for (const [i, target] of result.uploads.targets.entries()) expect((await post(files, target, chosen[i].content)).status).toBe(204);
    return result.uploads.pass;
  }
  const finish = (chosen: Picked[], pass: string, now = START, by = tom) => sendUploadedRequest(by, deps(), { ...TYPED, files: asked(chosen), pass }, now);
  const send = async (chosen: Picked[], now = START) => finish(chosen, await uploaded(chosen, now), now);
  const requests = () => Promise.all([acme.$count(ticket), acme.$count(heldMessage)]);

  it("are on the new ticket's first message, in its own folder", async () => {
    const result = await send([photo, invoice]);
    if (!result.ok || !result.placed) throw new Error(`Not placed: ${JSON.stringify(result)}`);
    const { ticketId, number } = result.placed;
    const first = [{ body: "The box had four.", files: [PHOTO, INVOICE] }];
    expect(await forStaff(ticketId)).toEqual(first);
    expect(await forTom(number)).toEqual(first);
    expect(storedKeys(files)).toHaveLength(2);
    expect(storedKeys(files).every((key) => key.startsWith(`files/w-acme/${ticketId}/`))).toBe(true);
    expect(await storageUsed(acme)).toBe(photo.content.length + invoice.content.length);
  });

  it("from an iPhone (HEIC) are pictures", async () => {
    const result = await send([picked("lid.heic", realHeic())]);
    if (!result.ok || !result.placed) throw new Error("Not placed");
    expect(await forStaff(result.placed.ticketId)).toMatchObject([{ files: [{ name: "lid.jpg", picture: true }] }]);
  });

  it.each<BotCheckResult>(["refused", "unreachable"])("are asked for only once the bot check has passed, not when it is %s", async (box) => {
    const result = await press([photo], { box });
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("uploads");
    expect(await requests()).toEqual([1, 0]);
  });

  it("are refused together with the fields, each with its reason", async () => {
    const big = { name: "unboxing.mov", content: { length: 50 * MB + 1 } as Buffer };
    expect(await press([photo, big, picked("order.zip", CONTENT.zip)], { subject: "" })).toEqual({
      ok: false,
      fieldErrors: { subject: "Enter a subject", files: ["unboxing.mov wasn't attached: it's over 50 MB.", "order.zip wasn't attached: that type of file isn't allowed."] },
    });
    expect(await press(Array.from({ length: 11 }, () => photo))).toEqual({ ok: false, fieldErrors: { files: ["You can attach at most 10 files to one message."] } });
  });

  it("are refused when one isn't what its name says: nothing is sent or kept, and which to take off is said", async () => {
    expect(await send([photo, untrue])).toEqual({ ok: false, fieldErrors: { files: ["order.pdf wasn't attached: that type of file isn't allowed."] }, takeOff: [1], checked: true });
    expect(await requests()).toEqual([1, 0]);
    expect(storedKeys(files)).toEqual([]);
  });

  it("are named when they didn't arrive, and when the 30 minutes are over", async () => {
    const result = await press([photo, invoice]);
    if (result.ok || !("uploads" in result)) throw new Error("No uploads");
    await post(files, result.uploads.targets[0], photo.content);
    expect(await finish([photo, invoice], result.uploads.pass)).toEqual({ ok: false, fieldErrors: { files: ["invoice.pdf couldn't be uploaded. Try again."] }, checked: true });

    const late = { ok: false, fieldErrors: { files: ["lid-photo.jpg couldn't be uploaded. Try again."] }, checked: true };
    expect(await finish([photo], await uploaded([photo]), after(30 * MINUTE))).toEqual(late);
    expect(await finish([photo], "made.up")).toEqual(late);
    expect(await requests()).toEqual([1, 0]);
    expect(await finish([photo], await uploaded([photo]), after(30 * MINUTE - 1))).toMatchObject({ ok: true });
  });

  it("go by a pass that is good for one request, and for the customer who passed the bot check", async () => {
    await create(acme, { email: "ana@example.com", name: "Ana Diaz", subject: "Hers" });
    const pass = await uploaded([photo]);
    expect(await finish([photo], pass, START, await customerCalled("ana@example.com"))).toMatchObject({ ok: false });
    expect(await finish([photo], pass)).toMatchObject({ ok: true, placed: { joined: false } });
    const [before, kept] = [await requests(), storedKeys(files)];
    expect(await finish([photo], pass)).toEqual({ ok: true, placed: null });
    expect([await requests(), storedKeys(files)]).toEqual([before, kept]);
  });

  it("are sent once when the same press arrives twice at once, and neither is told that they failed", async () => {
    const pass = await uploaded([photo]);
    whileKept(async () => expect(await finish([photo], pass)).toMatchObject({ ok: true, placed: { joined: false } }));
    expect(await finish([photo], pass)).toEqual({ ok: true, placed: null });
    expect(await requests()).toEqual([2, 0]);
    expect(storedKeys(files)).toHaveLength(1);
  });

  it("can't be attached with storage full, without saying why or using up the bot check, and the request goes without them", async () => {
    await fill(GB - 10);
    const before = await requests();
    expect(await press([photo, invoice])).toEqual({ ok: false, fieldErrors: { files: [FULL] }, takeOff: [0, 1] });
    expect(await requests()).toEqual(before);
    expect(await press([])).toMatchObject({ ok: true });
  });

  it("are checked against the storage again once they are uploaded", async () => {
    const pass = await uploaded([photo]);
    await fill(GB);
    expect(await finish([photo], pass)).toEqual({ ok: false, fieldErrors: { files: [FULL] }, takeOff: [0], checked: true });
    expect(storedKeys(files)).toEqual([]);
  });

  it("of a suspended customer are held with it, and are on its ticket when the suspension is lifted", async () => {
    await suspendTom();
    const pass = await uploaded([photo, invoice]);
    expect(await finish([photo, invoice], pass)).toEqual({ ok: true, placed: null });
    expect(await finish([photo, invoice], pass)).toEqual({ ok: true, placed: null });
    expect(await held()).toHaveLength(1);
    const { id } = await heldOne();
    expect(storedKeys(files)).toHaveLength(2);
    expect(storedKeys(files).every((key) => key.startsWith(`files/w-acme/held/${id}/`))).toBe(true);
    expect(await acme.$count(heldFile)).toBe(2);
    const lifted = await liftSuspension(acme, files, aisha, tom.customer.id, after(MINUTE));
    if (!lifted.ok) throw new Error("Not lifted");
    expect(await forStaff(lifted.placed[0].ticketId)).toEqual([{ body: "The box had four.", files: [PHOTO, INVOICE] }]);
  });

  it("are to be sent again when the customer is suspended while they are being kept", async () => {
    const pass = await uploaded([photo]);
    whileKept(suspendTom);
    expect(await finish([photo], pass)).toEqual({ ok: false, fieldErrors: { files: ["lid-photo.jpg couldn't be uploaded. Try again."] }, checked: true });
    expect([await requests(), storedKeys(files)]).toEqual([[1, 0], []]);
    expect(await send([photo])).toEqual({ ok: true, placed: null });
  });
});
