// Upload links (#505) at the area's own interface, against real Postgres: when a link works, and what its page shows. The reply that
// carries one, and its email, are in reply-upload-link.test.ts.
import { beforeEach, describe, expect, it } from "vitest";
import { message, uploadLink } from "@/db/workspace-schema";
import { addMessage } from "@/features/tickets/staff-changes";
import { acme, AISHA, bolt, cleanAcmeEachTest } from "@/test/acme";
import { create } from "@/test/tickets";
import { makeUploadLink, openUploadLink } from "./upload-links";

const DAY = 24 * 60 * 60 * 1000;
const MADE = new Date("2026-12-31T09:14:00Z");
const after = (ms: number) => new Date(MADE.getTime() + ms);

let ticketId: string;
let number: number;

cleanAcmeEachTest({ staff: [AISHA], bolt: {} });

beforeEach(async () => {
  ({ id: ticketId, number } = await create(acme, { email: "tom@example.com", name: "Tom Baker", subject: "Cracked kettle lid" }));
});

/** A link for a new reply on the ticket: its token. */
async function link(on = ticketId, now = MADE): Promise<string> {
  const [{ id: messageId }] = await acme.insert(message).values({ ticketId: on, kind: "reply", body: "Send us a video." }).returning({ id: message.id });
  const made = await makeUploadLink({ db: acme, workspace: { slug: "acme" } }, { ticketId: on, messageId }, now);
  return tokenOf(made.link);
}
const tokenOf = (address: string) => new URL(address).searchParams.get("token")!;

describe("an upload link", () => {
  it("is at the workspace's own subdomain, outside the portal, and lasts 4 days", async () => {
    const [{ id: messageId }] = await acme.insert(message).values({ ticketId, kind: "reply", body: "Hi" }).returning({ id: message.id });
    const made = await makeUploadLink({ db: acme, workspace: { slug: "acme" } }, { ticketId, messageId }, MADE);
    expect(made.link).toMatch(/^http:\/\/acme\.localhost:3000\/send-files\?token=[\w-]{43}$/);
    expect(made.until).toEqual(after(4 * DAY));
  });

  it("shows the request's subject and reference, and nothing else of it, however often it is opened", async () => {
    const token = await link();
    for (let opened = 0; opened < 3; opened += 1) expect(await openUploadLink(acme, token, MADE)).toEqual({ subject: "Cracked kettle lid", number, full: false });
  });

  it("works until it is 4 days old", async () => {
    const token = await link();
    expect(await openUploadLink(acme, token, after(4 * DAY - 1))).not.toBeNull();
    expect(await openUploadLink(acme, token, after(4 * DAY))).toBeNull();
  });

  it("ends when a newer one is made for its ticket, and not for another ticket", async () => {
    const first = await link();
    const other = await create(acme, { subject: "Another" });
    const elsewhere = await link(other.id);
    expect(await openUploadLink(acme, first, MADE)).not.toBeNull();
    const second = await link(ticketId, after(DAY));
    expect(await openUploadLink(acme, first, after(DAY))).toBeNull();
    // The newer one has 4 days of its own.
    expect(await openUploadLink(acme, second, after(5 * DAY - 1))).toMatchObject({ number });
    expect(await openUploadLink(acme, elsewhere, after(DAY))).toMatchObject({ number: other.number });
  });

  it("leaves one that works when two are made at once", async () => {
    const tokens = await Promise.all([link(), link()]);
    const opened = await Promise.all(tokens.map((token) => openUploadLink(acme, token, MADE)));
    expect(opened.filter((shown) => shown !== null)).toHaveLength(1);
  });

  it("is still working after an internal note", async () => {
    const token = await link();
    expect(await addMessage(acme, { staffId: "u-aisha" }, ticketId, { kind: "note", body: "Waiting for Tom." })).toMatchObject({ ok: true });
    expect(await openUploadLink(acme, token, MADE)).not.toBeNull();
  });

  it("can't be made up, nor opened at another workspace", async () => {
    const token = await link();
    for (const wrong of ["", "x", `${token}x`, token.toUpperCase(), "a".repeat(10_000)]) expect(await openUploadLink(acme, wrong, MADE)).toBeNull();
    expect(await openUploadLink(bolt, token, MADE)).toBeNull();
  });

  it("isn't in the database, which doesn't open one either", async () => {
    const token = await link();
    const rows = await acme.select().from(uploadLink);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(await openUploadLink(acme, rows[0].tokenHash, MADE)).toBeNull();
  });
});
