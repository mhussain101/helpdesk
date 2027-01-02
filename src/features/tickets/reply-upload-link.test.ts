// A public reply with "Include an upload link" ticked (#505), against real Postgres, with a mail service that records what it is given: the
// reply's line, its history line, the email, and who can't be sent one. When a link works: src/features/upload-links.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { message, settings, uploadLink } from "@/db/workspace-schema";
import { recordAgain, send } from "@/features/customer-email/customer-email";
import { deliveryDetails } from "@/features/customer-email/delivery-words";
import { suspendCustomer } from "@/features/customers/customers";
import { SAMPLE_CUSTOMER_EMAIL } from "@/features/customers/sample-customer";
import { openUploadLink } from "@/features/upload-links/upload-links";
import { acme, AISHA, cleanAcmeEachTest, main } from "@/test/acme";
import { testSender, type TestSender } from "@/test/customer-emails";
import { create, rows } from "@/test/tickets";
import { addCc } from "./ccs";
import { getTicket } from "./open-ticket";
import { addMessage, type NewMessage } from "./staff-changes";

const DAY = 24 * 60 * 60 * 1000;
const SENT = new Date("2026-12-31T09:14:00Z");
const aisha = { staffId: "u-aisha" };
const LINK = /http:\/\/acme\.localhost:3000\/send-files\?token=[\w-]+/g;
const LIMITS = "Up to 10 files, 50 MB each. The link works for 4 days, until 4 Jan 2027, or until you've sent your files.";

let by: TestSender;
let id: string;

cleanAcmeEachTest({ staff: [AISHA] });

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  by = testSender(acme);
  ({ id } = await create(acme, { email: "tom@example.com", name: "Tom Baker", subject: "Cracked kettle lid" }));
});

const input = (withUploadLink?: boolean): NewMessage => ({ kind: "reply", body: "Send us a video.", status: "pending", withUploadLink });

/** A reply that must be accepted, and its email sent. */
async function reply(withUploadLink: boolean, now = SENT) {
  const result = await addMessage(acme, aisha, id, input(withUploadLink), { now });
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  await send(by, result.email!, { now });
}
const thread = async () => (await getTicket(acme, id))!.thread;
const replies = async () => (await thread()).flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry] : []));
const sentLines = async () => (await thread()).filter((entry) => entry.kind === "upload_link_sent");
const tokenIn = (text: string) => new URL(text.match(LINK)![0]).searchParams.get("token")!;

describe("a reply with an upload link", () => {
  it("carries it in the one email to the customer and the CCs, under the sign-off, in both versions", async () => {
    expect(await addCc({ main, db: acme, workspace: by.workspace }, aisha, id, "sam@example.com")).toMatchObject({ ok: true });
    await reply(true);

    expect(by.mails).toHaveLength(1);
    const [{ to, cc, text, html }] = by.mails;
    expect([to, cc]).toEqual(["tom@example.com", ["sam@example.com"]]);
    const link = text.match(LINK)![0];
    expect(text).toBe(`Send us a video.\n\nAisha\nAcme Support\n\n${link}\n\n${LIMITS}\n\nPowered by ChatNow: https://chatnow.help`);
    expect(html).toMatch(new RegExp(`<a href="${link.replace(/[?.]/g, "\\$&")}" style="[^"]+">Send files</a>`));
    const places = ["Acme Support", ">Send files<", "Up to 10 files", "Powered by"].map((words) => html!.indexOf(words));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(await openUploadLink(acme, tokenIn(text), SENT)).toMatchObject({ subject: "Cracked kettle lid" });
  });

  it("gives the last day in the workspace's time zone", async () => {
    await acme.update(settings).set({ timezone: "Pacific/Auckland" });
    await reply(true, new Date("2026-12-31T18:00:00Z"));
    expect(by.mails[0].text).toContain("until 5 Jan 2027, or");
  });

  it("says so on its line and in the history", async () => {
    await reply(true);
    const [sent] = await replies();
    expect(deliveryDetails(sent.delivery).map(({ words }) => words)).toEqual(["Emailed to tom@example.com, with an upload link"]);
    expect(await sentLines()).toEqual([expect.objectContaining({ actorId: "u-aisha", at: sent.at })]);
    // The reply's line stays once the link's row is gone.
    await acme.delete(uploadLink);
    expect((await replies())[0].delivery).toMatchObject({ withUploadLink: true });
  });

  it("without the tick is as it was: no link in the email, on its line or in the history", async () => {
    await reply(false);
    expect(by.mails[0].text).toBe("Send us a video.\n\nAisha\nAcme Support\n\nPowered by ChatNow: https://chatnow.help");
    expect((await replies())[0].delivery).toMatchObject({ withUploadLink: false });
    expect(await sentLines()).toEqual([]);
    expect(await acme.select().from(uploadLink)).toEqual([]);
  });

  it("a second one sends a new link, which ends the first", async () => {
    await reply(true);
    await reply(true, new Date(SENT.getTime() + DAY));
    const [first, second] = by.mails.map(({ text }) => tokenIn(text));
    const later = new Date(SENT.getTime() + DAY);
    expect(await openUploadLink(acme, first, later)).toBeNull();
    expect(await openUploadLink(acme, second, later)).not.toBeNull();
  });

  it("has no link until it is emailed; Send again then gives one with 4 days from then", async () => {
    const result = await addMessage(acme, aisha, id, input(true), { now: SENT });
    expect(await acme.select().from(uploadLink)).toEqual([]);
    by.failNext(Infinity);
    await send(by, result.ok ? result.email! : expect.fail(), { now: SENT });
    by.failNext(0);

    const later = new Date(SENT.getTime() + 10 * DAY);
    await send(by, await recordAgain(acme, { reply: (await replies())[0].id }), { now: later });
    expect(by.mails).toHaveLength(1);
    expect(by.mails[0].text).toContain("until 14 Jan 2027, or");
    expect(await openUploadLink(acme, tokenIn(by.mails[0].text), new Date(later.getTime() + 4 * DAY - 1))).not.toBeNull();
    expect(await sentLines()).toHaveLength(1);
  });
});

describe("an upload link is refused, and nothing saved,", () => {
  it("on an internal note", async () => {
    const before = await rows(acme);
    expect(await addMessage(acme, aisha, id, { kind: "note", body: "Hi", withUploadLink: true })).toEqual({ ok: false, status: 400 });
    expect(await rows(acme)).toEqual(before);
  });

  it.each(["a suspended customer", "the sample customer"])("to %s", async (who) => {
    if (who === "the sample customer") ({ id } = await create(acme, { email: SAMPLE_CUSTOMER_EMAIL, name: "Sample customer" }));
    else await suspendCustomer(acme, { role: "owner" }, (await getTicket(acme, id))!.customer.id);
    const before = await rows(acme);
    const unchanged = (await getTicket(acme, id))!;
    expect(await addMessage(acme, aisha, id, input(true))).toEqual({ ok: false, uploadLinkError: "This customer can't be sent an upload link now. Send your reply again without it." });
    expect(await rows(acme)).toEqual(before);
    expect(await getTicket(acme, id)).toEqual(unchanged);
    // The same reply without it is saved.
    expect(await addMessage(acme, aisha, id, input(false))).toMatchObject({ ok: true });
    expect((await acme.select().from(message)).filter(({ withUploadLink }) => withUploadLink)).toEqual([]);
  });
});
