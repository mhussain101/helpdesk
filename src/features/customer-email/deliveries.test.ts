// An email that was delivered (#250, EML-03) against real Postgres: PGlite in memory, with a mail service that takes every
// email and gives each its own ID.
import { beforeEach, describe, expect, it } from "vitest";
import { getTicket } from "@/features/tickets/open-ticket";
import { acme, bolt, cleanAcmeEachTest, main, regionDbs, workspaces } from "@/test/acme";
import { testSender, type TestSender } from "@/test/customer-emails";
import { repliedTicket } from "@/test/replied-ticket";
import { reopenItsTicket } from "@/features/receiving/bounces";
import { recordOutcome, recordReceipt, send, type Delivery } from "./customer-email";

let by: TestSender;

cleanAcmeEachTest({ bolt: { staff: [{ id: "u-priya", name: "Bo Lt", email: "bo@example.com" }] } });

beforeEach(async () => {
  by = testSender(acme);
});

const deliver = (serviceId: string, delivered = ["tom@example.com"], from = "acme@mail.chatnow.help") => recordOutcome({ main, regionDbs, workspaces }, { serviceId, from, delivered });
const bounce = (serviceId: string, failed = ["tom@example.com"]) => recordOutcome({ main, regionDbs, workspaces }, { serviceId, from: "acme@mail.chatnow.help", failed }, reopenItsTicket);
const deliveryOn = async (id: string, db = acme): Promise<Delivery | null> =>
  (await getTicket(db, id))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []))[0];

describe("a reply that was delivered", () => {
  it("says to whom, and changes nothing else on the ticket", async () => {
    const { id, serviceId } = await repliedTicket(by);
    const before = (await getTicket(acme, id))!;
    expect(await deliveryOn(id)).toEqual({ state: "sent", attempt: 1, to: "tom@example.com", cc: [], left: null, dayLimit: null, delivered: [], failed: [], asLinks: false, withUploadLink: false });
    expect(await deliver(serviceId)).toMatchObject({ workspace: { name: "Acme" }, to: "tom@example.com", bounced: null, step: null });
    expect(await deliveryOn(id)).toEqual({ state: "sent", attempt: 1, to: "tom@example.com", cc: [], left: null, dayLimit: null, delivered: ["tom@example.com"], failed: [], asLinks: false, withUploadLink: false });
    const after = (await getTicket(acme, id))!;
    expect(after).toMatchObject({ status: "pending", updatedAt: before.updatedAt });
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("is recorded for each address once, told in one notice or in several, at once or again", async () => {
    const { id, serviceId } = await repliedTicket(by);
    await Promise.all([deliver(serviceId, ["tom@example.com"]), deliver(serviceId, ["ana@example.com"]), deliver(serviceId, ["tom@example.com"])]);
    await deliver(serviceId, ["ana@example.com"]);
    expect([...(await deliveryOn(id))!.delivered].sort()).toEqual(["ana@example.com", "tom@example.com"]);
  });

  it("is for the address it was sent to when the mail service names none", async () => {
    const { id, serviceId } = await repliedTicket(by);
    await deliver(serviceId, []);
    expect((await deliveryOn(id))!.delivered).toEqual(["tom@example.com"]);
  });

  it("stays undelivered when a bounce came first, and becomes so when one comes later", async () => {
    const first = await repliedTicket(by);
    await bounce(first.serviceId);
    await deliver(first.serviceId);
    expect(await deliveryOn(first.id)).toMatchObject({ state: "bounced", failed: ["tom@example.com"], delivered: [] });
    const second = await repliedTicket(by);
    await deliver(second.serviceId);
    await bounce(second.serviceId);
    expect(await deliveryOn(second.id)).toMatchObject({ state: "bounced", failed: ["tom@example.com"], delivered: [] });
    expect((await getTicket(acme, second.id))!.status).toBe("open");
  });
});

describe("news of a delivery that isn't this workspace's to know", () => {
  it.each([
    ["an email we never sent", "acme@mail.chatnow.help"],
    ["ChatNow's own emails", "accounts@chatnow.help"],
    ["an address no workspace has", "nobody@mail.chatnow.help"],
  ])("of %s changes nothing", async (_, from) => {
    const { id } = await repliedTicket(by);
    expect(await deliver("service-unknown", ["tom@example.com"], from)).toBeNull();
    expect((await deliveryOn(id))!.delivered).toEqual([]);
  });

  it("of another workspace's email changes nothing", async () => {
    const { id, serviceId } = await repliedTicket({ ...by, db: bolt });
    expect(await deliver(serviceId)).toBeNull();
    expect((await deliveryOn(id, bolt))!.delivered).toEqual([]);
  });

  it("is refused while an email's ID isn't saved yet, so that the mail service tells us again", async () => {
    const { id, email } = await repliedTicket(by, { unsent: true });
    await expect(deliver("service-1")).rejects.toThrow("being sent");
    await send(by, email);
    await deliver("service-1");
    expect((await deliveryOn(id))!.delivered).toEqual(["tom@example.com"]);
  });
});

it("an email that went by itself is recorded as delivered, and shows nowhere", async () => {
  const { id } = await repliedTicket(by);
  await send(by, await recordReceipt(acme, id, "tom@example.com", new Date()));
  expect(await deliver("service-2")).toMatchObject({ to: "tom@example.com" });
  expect((await deliveryOn(id))!.delivered).toEqual([]);
});
