// Files on a reply (#197, TKT-04, EML-03) against real Postgres, a file store in a folder and a mail service that records what it
// is given: attachments up to 20 MB together, links over that, and what a link does for whoever has it.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb } from "@/db/client";
import { outgoingEmail, settings, ticketFile } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { liftSuspension } from "@/features/held-messages/held-messages";
import { suspendCustomer } from "@/features/customers/customers";
import { addCc } from "@/features/tickets/ccs";
import { addMessage, createTicket, deleteTicket, getTicket, restoreTicket, workspaceStaff } from "@/features/tickets/tickets";
import { claimReplyAgain, sendReply, type MailDeps } from "@/features/customer-email/customer-email";
import { readLocalFile } from "@/lib/local-file-store";
import type { Mail } from "@/lib/mailer";
import { bytes, CONTENT, testFiles, upload, type TestFiles } from "@/test/files";
import { makeWorkspace } from "@/test/workspaces";
import { openSharedFile, sharedFilePath, type Chosen } from "./files";

const MB = 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const SENT = new Date("2026-12-26T09:14:00Z");
const workspace = { id: "w-acme", name: "Acme", slug: "acme", region: "eu", senderName: null, poweredByOnEmails: true };
const owner = { staffId: "u-aisha", role: "owner" };

let main: Awaited<ReturnType<typeof createPgliteMainDb>>;
let acme: WorkspaceDb;
let bolt: WorkspaceDb;
let files: TestFiles;
let sent: Mail[];
let down: boolean;
let deps: MailDeps;

beforeAll(async () => {
  main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [{ id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" }]);
  bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" });
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await acme.execute(sql`truncate ticket_file, ticket_cc, customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_file, held_message`);
  files = testFiles("w-acme", { region: "eu" });
  sent = [];
  down = false;
  deps = {
    db: acme,
    workspace,
    files,
    mailer: {
      async send(mail) {
        if (down) throw new Error("The mail service is down");
        sent.push(mail);
        return { id: `service-${sent.length}` };
      },
    },
    pause: async () => {},
  };
});

async function newTicket(): Promise<string> {
  const values = { email: "tom@example.com", name: "Tom Baker", subject: "Where is my lid", message: "It came broken.", priority: "normal", assignee: "" };
  const made = await createTicket(acme, { staffId: "u-aisha", staff: await workspaceStaff(acme) }, values);
  if (!made.ok) throw new Error("refused");
  return made.id;
}

/** A PDF of exactly this many bytes. */
const pdf = (name: string, size: number) => upload(files, name, Buffer.concat([bytes(CONTENT.pdf), Buffer.alloc(size - CONTENT.pdf.length)]));

async function reply(id: string, chosen: Chosen[]) {
  const result = await addMessage(acme, { staffId: "u-aisha" }, id, { kind: "reply", body: "Here it is.", status: "pending" }, { files: { ...files, chosen } });
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result.email ?? null;
}

const theReply = async (id: string) => (await getTicket(acme, id))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry] : []))[0];
const linksIn = (text: string) => text.match(/http\S+\/files\/shared\/\S+/g) ?? [];
const tokenOf = (link: string) => link.split("/").at(-1)!;
/** Opens a file link as a visitor who isn't signed in; null when it no longer works. */
const visit = async (token: string, now: Date) => {
  const link = await openSharedFile(acme, files, token, now);
  return link === null ? null : readLocalFile(files.store, new Request(new URL(link, "http://localhost")));
};

/** A reply with 25 MB of files, sent. */
async function sentAsLinks() {
  const id = await newTicket();
  const email = await reply(id, [await pdf("fitting & lid.pdf", 18 * MB), await pdf("invoice.pdf", 7 * MB)]);
  await sendReply(deps, email!, SENT);
  return { id, tokens: linksIn(sent[0].text).map(tokenOf) };
}

describe("files of up to 20 MB together", () => {
  it("are attached to the one email to the customer and the CCs, whose text says nothing of them", async () => {
    const id = await newTicket();
    expect(await addCc({ main, db: acme, workspace }, { staffId: "u-aisha" }, id, "sam@example.com")).toMatchObject({ ok: true });
    const email = await reply(id, [await pdf("invoice.pdf", 5 * MB), await upload(files, "lid.png", CONTENT.png)]);
    await sendReply(deps, email!, SENT);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "tom@example.com", cc: ["sam@example.com"], text: "Here it is.\n\nAisha\nAcme Support\n\nPowered by ChatNow: https://chatnow.help" });
    expect(sent[0].attachments!.map(({ name, type, content }) => [name, type, content.length])).toEqual([
      ["invoice.pdf", "application/pdf", 5 * MB],
      ["lid.png", "image/png", CONTENT.png.length],
    ]);
    expect(sent[0].attachments![1].content).toEqual(bytes(CONTENT.png));
    expect(sent[0].html).not.toContain("Files");
    expect(await theReply(id)).toMatchObject({ delivery: { state: "sent", asLinks: false }, files: [{ name: "invoice.pdf" }, { name: "lid.png" }] });
  });

  it("may be 20 MB exactly; one byte more and they go as links", async () => {
    for (const [size, asLinks] of [[20 * MB, false], [20 * MB + 1, true]] as const) {
      sent = [];
      const id = await newTicket();
      await sendReply(deps, (await reply(id, [await pdf("a.pdf", size)]))!, SENT);
      expect(sent[0].attachments?.length ?? 0).toBe(asLinks ? 0 : 1);
      expect(linksIn(sent[0].text)).toHaveLength(asLinks ? 1 : 0);
      expect((await theReply(id)).delivery).toMatchObject({ asLinks });
    }
  });

  it("a reply with none has no attachments", async () => {
    await sendReply(deps, (await reply(await newTicket(), []))!, SENT);
    expect(sent[0].attachments).toBeUndefined();
  });

  it("that the store doesn't give leave the reply not sent, rather than sent without them", async () => {
    const id = await newTicket();
    const email = await reply(id, [await pdf("invoice.pdf", MB)]);
    const [{ id: fileId }] = await acme.select().from(ticketFile);
    await files.store.remove("eu", [`files/w-acme/${id}/${fileId}`]);
    await sendReply(deps, email!, SENT);
    expect(sent).toEqual([]);
    expect((await theReply(id)).delivery).toMatchObject({ state: "failed" });
  });
});

describe("files over 20 MB together", () => {
  it("are listed as links under the sign-off, with the last day in the workspace's time zone", async () => {
    const { id, tokens } = await sentAsLinks();
    const [{ text, html, attachments }] = sent;
    expect(attachments).toBeUndefined();
    const at = (token: string) => `http://acme.localhost:3000/files/shared/${token}`;
    expect(tokens).toHaveLength(2);
    expect(text).toBe(
      `Here it is.\n\nAisha\nAcme Support\n\nFiles\n\nfitting & lid.pdf (18 MB)\n${at(tokens[0])}\n\ninvoice.pdf (7 MB)\n${at(tokens[1])}\n\n` +
        "The links work for 30 days, until 25 Jan 2027.\n\nPowered by ChatNow: https://chatnow.help",
    );
    expect(html).toContain(`<a href="${at(tokens[0])}">fitting &amp; lid.pdf</a> (18 MB)`);
    expect(html.indexOf("Acme Support")).toBeLessThan(html.indexOf("Files"));
    expect((await theReply(id)).delivery).toMatchObject({ state: "sent", asLinks: true });

    await acme.update(settings).set({ timezone: "Pacific/Auckland" });
    await sendReply(deps, (await reply(await newTicket(), [await pdf("a.pdf", 21 * MB)]))!, new Date("2026-12-26T18:00:00Z"));
    await acme.update(settings).set({ timezone: "Europe/Berlin" });
    expect(sent[1].text).toContain("until 26 Jan 2027.");
  });

  it("open for anyone who has the link, for 30 days", async () => {
    const { tokens } = await sentAsLinks();
    const opened = await visit(tokens[1], new Date(SENT.getTime() + 30 * DAY - 1000));
    expect(opened!.status).toBe(200);
    expect(opened!.headers.get("content-disposition")).toContain("invoice.pdf");
    expect((await opened!.arrayBuffer()).byteLength).toBe(7 * MB);
    expect(await visit(tokens[1], new Date(SENT.getTime() + 30 * DAY + 1000))).toBeNull();
  });

  it("stop while the ticket is deleted, and work again once it is restored", async () => {
    const { id, tokens } = await sentAsLinks();
    await deleteTicket(acme, owner, id);
    expect(await visit(tokens[0], SENT)).toBeNull();
    await restoreTicket(acme, owner, id);
    expect((await visit(tokens[0], SENT))!.status).toBe(200);
  });

  it("can't be made up, made to last longer, turned to another file or used at another workspace", async () => {
    const { tokens } = await sentAsLinks();
    const [one, other] = tokens.map((token) => token.split("."));
    const later = (parseInt(one[1], 36) + 9999).toString(36);
    for (const token of ["", "x", one[0], `${one[0]}.${one[1]}`, `${one[0]}.${later}.${one[2]}`, `${other[0]}.${one[1]}.${one[2]}`, `${tokens[0]}.x`, `not-an-id.${one[1]}.${one[2]}`]) {
      expect(await visit(token, SENT)).toBeNull();
    }
    expect(await openSharedFile(bolt, { ...files, workspace: { id: "w-bolt", region: "eu" } }, tokens[0], SENT)).toBeNull();
    // Nor does another workspace's link open a file here.
    const theirs = sharedFilePath({ id: "w-bolt" }, one[0], new Date(SENT.getTime() + DAY));
    expect(await visit(tokenOf(theirs), SENT)).toBeNull();
  });
});

describe("Send again", () => {
  it.each([
    ["the files", MB, 1, 0],
    ["the links, for another 30 days", 21 * MB, 0, 1],
  ])("on a reply that wasn't sent sends %s", async (_, size, attached, linked) => {
    const id = await newTicket();
    down = true;
    await sendReply(deps, (await reply(id, [await pdf("a.pdf", size)]))!, SENT);
    expect((await theReply(id)).delivery).toMatchObject({ state: "failed" });

    down = false;
    const again = await claimReplyAgain(acme, (await theReply(id)).id);
    const later = new Date(SENT.getTime() + 10 * DAY);
    await sendReply(deps, again!, later);
    expect(sent).toHaveLength(1);
    expect(sent[0].attachments?.length ?? 0).toBe(attached);
    const links = linksIn(sent[0].text);
    expect(links).toHaveLength(linked);
    for (const link of links) expect((await visit(tokenOf(link), new Date(later.getTime() + 29 * DAY)))!.status).toBe(200);
  });
});

it("a reply to a suspended customer is saved with its files, and they are sent once that is lifted", async () => {
  const id = await newTicket();
  const { customer } = (await getTicket(acme, id))!;
  await suspendCustomer(acme, owner, customer.id);
  expect(await reply(id, [await pdf("invoice.pdf", MB)])).toBeNull();
  expect(await theReply(id)).toMatchObject({ delivery: { state: "suspended" }, files: [{ name: "invoice.pdf" }] });
  expect((await acme.select().from(outgoingEmail)).map(({ state }) => state)).toEqual(["suspended"]);
  expect(sent).toEqual([]);

  await liftSuspension(acme, files, owner, customer.id);
  await sendReply(deps, (await claimReplyAgain(acme, (await theReply(id)).id))!, SENT);
  expect(sent[0].attachments).toHaveLength(1);
});
