// Files on the web form (#199, WEB-01, TKT-04), from the form to the ticket, against real Postgres (PGlite, in memory) and a file
// store in a folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { heldFile, heldMessage, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { suspendCustomer } from "@/features/customers/customers";
import { deleteExpiredHeldMessages, deleteHeldMessage, liftSuspension, openHeldMessage, ticketFromHeldMessage } from "@/features/held-messages/held-messages";
import { sendTicketNews } from "@/features/staff-mail/staff-mail";
import { getTicket } from "@/features/tickets/tickets";
import type { Mail } from "@/lib/mailer";
import { bytes, CONTENT, post, realHeic, testFiles } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import type { BotCheckResult } from "./bot-check";
import { confirmRequest, sendRequest, sendUploadedRequest, type RequestDeps, type RequestErrors, type Submission } from "./requests";

const start = new Date("2026-12-28T09:00:00Z");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MB = 1024 * 1024;
const after = (ms: number) => new Date(start.getTime() + ms);

const files = testFiles("w-acme");
const priya = { staffId: "u-priya", role: "owner" };
let main: MainDb;
let regionDb: RegionDb;
let acme: WorkspaceDb;
let mails: Mail[];
let botCheck: BotCheckResult;
let checked: number;
let deps: RequestDeps;

beforeAll(async () => {
  regionDb = await createPgliteDb("memory://");
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-priya", name: "Priya Shah", email: "priya@example.com", ticketEmails: true }]);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  await files.store.remove(files.workspace.region, stored());
  mails = [];
  botCheck = "passed";
  checked = 0;
  deps = {
    regionDb,
    ip: null,
    botCheck: async () => {
      checked += 1;
      return botCheck;
    },
    db: acme,
    workspace: { name: "Acme", slug: "acme", region: files.workspace.region, senderName: null, poweredByOnEmails: true },
    files,
    mailer: {
      async send(mail) {
        mails.push(mail);
        return { id: `service-${mails.length}` };
      },
    },
    pause: async () => {},
  };
});

/** Every file in the store, by its key. */
function stored(): string[] {
  const root = path.join(files.store.folder, files.workspace.region);
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => (entry.isFile() ? [path.relative(root, path.join(entry.parentPath, entry.name))] : []));
}

const tom: Submission = { firstName: "Tom", surname: "Baker", email: "tom@example.com", subject: "Broken lid", message: "The lid is broken.", botCheck: "a-token", trap: "" };

type Picked = { name: string; content: Buffer };
const picked = (name: string, content: string | Buffer): Picked => ({ name, content: typeof content === "string" ? bytes(content) : content });
const lid = picked("lid.png", CONTENT.png);
const box = picked("box.jpg", CONTENT.jpg);
const asked = (chosen: Picked[]) => chosen.map(({ name, content }) => ({ name, size: content.length }));

/** The form's first send, whose bot check passes: where its files go, and the pass for the second. */
async function begin(chosen: Picked[], values: Partial<Submission> = {}, now = start) {
  const begun = await sendRequest(deps, { ...tom, ...values, files: asked(chosen) }, now);
  if (!("uploads" in begun)) throw new Error(`No uploads: ${JSON.stringify(begun)}`);
  return begun.uploads;
}

/** Both sends, with the uploads between them, as the browser does it. */
async function send(chosen: Picked[], values: Partial<Submission> = {}, now = start) {
  const { pass, targets } = await begin(chosen, values, now);
  for (const [i, target] of targets.entries()) expect((await post(files, target, chosen[i].content)).status).toBe(204);
  return sendUploadedRequest(deps, { ...tom, ...values, pass }, now);
}

const tokenOf = (mail: Mail) => mail.text.match(/token=(\S+)/)![1];
const held = () => acme.select().from(heldMessage);
const messageFiles = async () => {
  const [{ id }] = await acme.select().from(ticket);
  return (await getTicket(acme, id))!.thread.flatMap((entry) => (entry.kind === "message" ? [entry.files.map(({ name, picture }) => ({ name, picture }))] : []));
};
const refused = (...errors: string[]) => ({ ok: false, fieldErrors: { files: errors } satisfies RequestErrors });
const NOT_UPLOADED = "We couldn't upload your files. Try again.";

describe("a request with files", () => {
  it("has them on its ticket's first message once confirmed, in order, and staff are told of them", async () => {
    expect(await send([lid, box])).toEqual({ ok: true, email: "tom@example.com", delayed: false });
    expect(checked).toBe(1);
    expect(mails).toHaveLength(1);
    const [{ id }] = await held();
    expect(await openHeldMessage(acme, priya, id, start)).toMatchObject({ message: { byEmail: false, files: asked([lid, box]) } });
    // Out of the waiting place, into the held request's own folder.
    expect(stored().every((key) => key.startsWith(`files/w-acme/held/${id}/`))).toBe(true);
    expect(stored()).toHaveLength(2);

    const confirmed = await confirmRequest(acme, files, tokenOf(mails[0]), after(MINUTE));
    expect(confirmed).toMatchObject({ state: "sent", number: 1 });
    expect(await messageFiles()).toEqual([[{ name: "lid.png", picture: true }, { name: "box.jpg", picture: true }]]);
    await confirmRequest(acme, files, tokenOf(mails[0]), after(2 * MINUTE));
    expect(await messageFiles()).toHaveLength(1);

    if (confirmed.state !== "sent") throw new Error("not sent");
    await sendTicketNews({ main, regionDbs: async () => regionDb, db: acme, workspace: files.workspace, mailer: deps.mailer, pause: deps.pause }, confirmed.news);
    expect(mails.at(-1)!.text).toContain("2 files: lid.png (1 KB), box.jpg (1 KB). Open the ticket to see them.");
  });

  it("brings them along when the owner makes the ticket", async () => {
    await send([lid]);
    await ticketFromHeldMessage(acme, files, priya, (await held())[0].id, start);
    expect(await messageFiles()).toEqual([[{ name: "lid.png", picture: true }]]);
  });

  it("from a suspended customer is held with them, and looks the same", async () => {
    await send([lid]);
    await confirmRequest(acme, files, tokenOf(mails[0]), start);
    const [{ customerId }] = await acme.select().from(ticket);
    await suspendCustomer(acme, priya, customerId);
    expect(await send([box], {}, after(MINUTE))).toEqual({ ok: true, email: "tom@example.com", delayed: false });
    expect(await liftSuspension(acme, files, priya, customerId, after(MINUTE))).toMatchObject({ tickets: 1 });
    const second = (await acme.select().from(ticket)).find(({ number }) => number === 2)!;
    const [first] = (await getTicket(acme, second.id))!.thread;
    expect(first).toMatchObject({ files: [{ name: "box.jpg" }] });
  });

  it("deleted, or once its days are up, goes with them", async () => {
    await send([lid]);
    await deleteHeldMessage(acme, files, priya, (await held())[0].id, start);
    expect(stored()).toEqual([]);
    await send([lid, box]);
    expect(await deleteExpiredHeldMessages(acme, files, after(7 * DAY - 1))).toBe(0);
    expect(stored()).toHaveLength(2);
    expect(await deleteExpiredHeldMessages(acme, files, after(7 * DAY))).toBe(1);
    expect(stored()).toEqual([]);
    expect(await acme.select().from(heldFile)).toEqual([]);
  });

  it("whose files can't be had from the store as its link is opened makes no ticket, and does when it is opened again", async () => {
    await send([lid]);
    const failing = { ...files, store: { ...files.store, copy: async () => Promise.reject(new Error("The store is down")) } };
    await expect(confirmRequest(acme, failing, tokenOf(mails[0]), start)).rejects.toThrow("The store is down");
    expect(await acme.select().from(ticket)).toEqual([]);
    expect(await confirmRequest(acme, files, tokenOf(mails[0]), start)).toMatchObject({ state: "sent" });
  });
});

describe("before anything is uploaded", () => {
  const many = Array.from({ length: 6 }, (_, n) => ({ name: `lid-${n}.png`, size: 1 }));

  it.each([
    ["6 files", many, ["You can attach at most 5 files"]],
    ["over 20 MB together", [{ name: "a.mp4", size: 12 * MB }, { name: "b.mp4", size: 8 * MB + 1 }], ["Your files are over 20 MB in total. Remove one or more."]],
    ["types that aren't allowed", [{ name: "order.zip", size: 9 }, { name: "a.png", size: 9 }, { name: "old.doc", size: 9 }], ["order.zip can't be sent: that type of file isn't allowed", "old.doc can't be sent: that type of file isn't allowed"]],
    ["an empty file", [{ name: "empty.txt", size: 0 }], ["empty.txt can't be sent: that type of file isn't allowed"]],
  ])("%s: says so, with no address to upload to and the bot check not spent", async (_, chosen, errors) => {
    expect(await sendRequest(deps, { ...tom, files: chosen }, start)).toEqual(refused(...errors));
    expect(await sendRequest(deps, { ...tom, subject: "", files: chosen }, start)).toEqual({ ok: false, fieldErrors: { subject: "Enter a subject", files: errors } });
    expect(checked).toBe(0);
  });

  it("takes exactly 5 files and 20 MB", async () => {
    const chosen = Array.from({ length: 5 }, (_, n) => ({ name: `lid-${n}.png`, size: 4 * MB }));
    expect(await sendRequest(deps, { ...tom, files: chosen }, start)).toMatchObject({ uploads: { targets: { length: 5 } } });
  });

  it("a bot check that doesn't pass, or a bot in the trap, gets no address to upload to", async () => {
    const target = vi.spyOn(files.store, "uploadTarget");
    for (const [result, answer] of [["refused", { fieldErrors: { botCheck: expect.any(String) } }], ["unreachable", { problem: expect.any(String) }]] as const) {
      botCheck = result;
      expect(await sendRequest(deps, { ...tom, files: asked([lid]) }, start)).toEqual({ ok: false, ...answer });
    }
    expect(await sendRequest(deps, { ...tom, trap: "Cheap pills", files: asked([lid]) }, start)).toEqual({ ok: true, email: "tom@example.com", delayed: false });
    expect(target).not.toHaveBeenCalled();
    expect(await held()).toEqual([]);
  });

  it("nothing is held yet, and an upload can't be bigger than the file was said to be", async () => {
    const { targets } = await begin([lid]);
    expect(await held()).toEqual([]);
    expect((await post(files, targets[0], Buffer.concat([lid.content, bytes("more")]))).status).toBe(400);
    expect(stored()).toEqual([]);
  });

  it("the store being down says that the files couldn't be uploaded", async () => {
    vi.spyOn(files.store, "uploadTarget").mockRejectedValue(new Error("The store is down"));
    expect(await sendRequest(deps, { ...tom, files: asked([lid]) }, start)).toEqual(refused(NOT_UPLOADED));
  });
});

describe("a HEIC picture (#200)", () => {
  const photo = picked("photo.heic", realHeic());
  const kept = () => acme.select().from(heldFile);

  it("is a JPEG with a thumbnail, in the held request and on its ticket, and the HEIC is gone", async () => {
    expect(await send([photo])).toMatchObject({ ok: true });
    expect(await kept()).toMatchObject([{ name: "photo.jpg", type: "image/jpeg" }]);
    expect(stored()).toHaveLength(1);
    const content = readFileSync(path.join(files.store.folder, files.workspace.region, stored()[0]));
    expect(content.subarray(0, 3)).toEqual(bytes("\xff\xd8\xff"));
    expect((await kept())[0].size).toBe(content.length);
    await confirmRequest(acme, files, tokenOf(mails[0]), start);
    expect(await messageFiles()).toEqual([[{ name: "photo.jpg", picture: true }]]);
  });

  it("that is broken is kept as a file, and the request is held", async () => {
    expect(await send([picked("photo.heic", CONTENT.heic)])).toMatchObject({ ok: true });
    expect(await kept()).toMatchObject([{ name: "photo.heic", type: "image/heic", size: CONTENT.heic.length }]);
  });

  it("counts towards the 20 MB as it was sent, not as the bigger JPEG", async () => {
    const video = Buffer.concat([bytes(CONTENT.mp4), Buffer.alloc(20 * MB - photo.content.length - CONTENT.mp4.length)]);
    expect(await send([photo, picked("lid.mp4", video)])).toMatchObject({ ok: true });
    expect((await kept()).reduce((total, { size }) => total + size, 0)).toBeGreaterThan(20 * MB);
  });
});

describe("what was stored is checked again", () => {
  /** Begins with these files, then stores others in their place, as only someone who goes round the store's own limit could. */
  async function sendOthers(said: Picked[], really: (Buffer | null)[]) {
    const { pass, targets } = await begin(said);
    for (const [i, content] of really.entries()) if (content) await files.store.put(files.workspace.region, targets[i].fields.key, { type: "", content });
    return sendUploadedRequest(deps, { ...tom, pass }, start);
  }
  const nothingLeft = async () => {
    expect(await held()).toEqual([]);
    expect(stored()).toEqual([]);
    expect(mails).toEqual([]);
  };

  it("over 20 MB together is refused, and its files removed", async () => {
    const big = Buffer.concat([lid.content, Buffer.alloc(11 * MB)]);
    expect(await sendOthers([lid, lid], [big, big])).toEqual(refused("Your files are over 20 MB in total. Remove one or more."));
    await nothingLeft();
  });

  it("a file that isn't what its name says is refused, and all the files removed", async () => {
    expect(await sendOthers([lid, picked("order.png", CONTENT.zip)], [lid.content, bytes(CONTENT.zip)])).toEqual(refused("order.png can't be sent: that type of file isn't allowed"));
    await nothingLeft();
  });

  it("one that never arrived, or the store failing, is a failed upload, and the others are removed", async () => {
    expect(await sendOthers([lid, box], [lid.content, null])).toEqual(refused(NOT_UPLOADED));
    await nothingLeft();
    vi.spyOn(files.store, "look").mockRejectedValue(new Error("The store is down"));
    expect(await sendOthers([lid], [lid.content])).toEqual(refused(NOT_UPLOADED));
    await nothingLeft();
  });

  it("a bad field is refused as ever", async () => {
    const { pass } = await begin([lid]);
    expect(await sendUploadedRequest(deps, { ...tom, subject: " ", pass }, start)).toEqual({ ok: false, fieldErrors: { subject: "Enter a subject" } });
    expect(await held()).toEqual([]);
  });
});

describe("the pass from the first send", () => {
  it("holds one request, however often it is used, even at the same moment", async () => {
    const { pass, targets } = await begin([lid]);
    const again = async () => {
      await post(files, targets[0], lid.content);
      return sendUploadedRequest(deps, { ...tom, pass }, start);
    };
    await post(files, targets[0], lid.content);
    const both = await Promise.all([1, 2].map(() => sendUploadedRequest(deps, { ...tom, pass }, start)));
    expect(both.some(({ ok }) => ok)).toBe(true);
    expect(await again()).toEqual({ ok: true, email: "tom@example.com", delayed: false });
    expect(await held()).toHaveLength(1);
    expect(mails).toHaveLength(1);
    await confirmRequest(acme, files, tokenOf(mails[0]), start);
    expect(await messageFiles()).toEqual([[{ name: "lid.png", picture: true }]]);
  });

  it("made up, changed, too old or another workspace's holds nothing", async () => {
    const { pass, targets } = await begin([lid]);
    await post(files, targets[0], lid.content);
    const [payload, signature] = pass.split(".");
    const changed = Buffer.from(Buffer.from(payload, "base64url").toString().replace("lid.png", "lid.gif")).toString("base64url");
    for (const bad of ["", "made-up", "a.b", `${payload}.`, `${changed}.${signature}`]) {
      expect(await sendUploadedRequest(deps, { ...tom, pass: bad }, start)).toEqual(refused(NOT_UPLOADED));
    }
    const bolt = { ...deps, files: { ...files, workspace: { ...files.workspace, id: "w-bolt" } } };
    expect(await sendUploadedRequest(bolt, { ...tom, pass }, start)).toEqual(refused(NOT_UPLOADED));
    expect(await sendUploadedRequest(deps, { ...tom, pass }, after(30 * MINUTE))).toEqual(refused(NOT_UPLOADED));
    expect(await held()).toEqual([]);
    expect(await sendUploadedRequest(deps, { ...tom, pass }, after(29 * MINUTE))).toMatchObject({ ok: true });
  });
});

