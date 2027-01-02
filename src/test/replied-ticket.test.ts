// A ticket with a reply sent, as tests have it (#474): Tom Baker's ticket in Acme, left Pending by a public reply that the mail service took.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message, outgoingEmail } from "@/db/workspace-schema";
import { send } from "@/features/customer-email/customer-email";
import { suspendCustomer } from "@/features/customers/customers";
import { getTicket } from "@/features/tickets/open-ticket";
import { acme, AISHA, bolt, cleanAcmeEachTest, PRIYA } from "./acme";
import { testSender, type TestSender } from "./customer-emails";
import { repliedTicket, saveReply, sendReply, tomsTicket } from "./replied-ticket";

let by: TestSender;

cleanAcmeEachTest({ staff: [PRIYA, AISHA], bolt: { staff: [{ id: "u-bo", name: "Bo Lt", email: "bo@example.com" }] } });
beforeEach(() => {
  by = testSender(acme);
});
afterEach(() => void vi.restoreAllMocks());

const publicReplies = async (id: string, db = acme) =>
  (await getTicket(db, id))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry] : []));

describe("the plain replied ticket", () => {
  it("is Tom Baker's, Pending with one public reply, whose email the mail service took once", async () => {
    const { id, email, serviceId } = await repliedTicket(by);
    expect(await getTicket(acme, id)).toMatchObject({ number: 1, subject: "Where is my parcel", status: "pending", assigneeId: "u-priya", customer: { name: "Tom Baker", email: "tom@example.com" } });
    expect(await publicReplies(id)).toMatchObject([{ body: "It's on its way.", delivery: { state: "sent", to: "tom@example.com", cc: [] } }]);
    expect(by.tries).toHaveLength(1);
    expect(by.mails).toMatchObject([{ to: "tom@example.com", subject: "Re: Where is my parcel [#1]" }]);
    expect(serviceId).toBe("service-1");
    expect(await acme.select().from(outgoingEmail)).toEqual([email]);
  });

  it("names each ticket's own email when there are two", async () => {
    const [first, second] = [await repliedTicket(by), await repliedTicket(by)];
    expect([first.serviceId, second.serviceId]).toEqual(["service-1", "service-2"]);
    expect([first.email.ticketId, second.email.ticketId]).toEqual([first.id, second.id]);
  });
});

describe("what a test may say", () => {
  it("unsent: the reply is saved and nothing has gone, until the test sends it", async () => {
    const { id, email } = await repliedTicket(by, { unsent: true });
    expect(by.tries).toEqual([]);
    expect(await publicReplies(id)).toMatchObject([{ delivery: { state: "sending" } }]);
    expect(await send(by, email)).toBe(true);
    expect(by.mails).toHaveLength(1);
  });

  it("someone copied in first: the reply goes to both", async () => {
    await repliedTicket(by, { copiedIn: ["sam@example.com"] });
    expect(by.mails).toMatchObject([{ to: "tom@example.com", cc: ["sam@example.com"] }]);
  });

  it("the status it leaves, who wrote it, what it says and who has the ticket", async () => {
    const { id } = await repliedTicket(by, { status: "solved", staffId: "u-aisha", body: "It has arrived.", assignee: "" });
    expect(await getTicket(acme, id)).toMatchObject({ status: "solved", assigneeId: null });
    expect(await publicReplies(id)).toMatchObject([{ body: "It has arrived." }]);
    expect(await acme.select({ by: message.addedBy }).from(message).where(eq(message.kind, "reply"))).toEqual([{ by: "u-aisha" }]);
  });

  it("another workspace, by what sends its emails", async () => {
    const { id } = await repliedTicket(by.sender({ db: bolt, workspace: { slug: "bolt", region: "eu" } }), { staffId: "u-bo" });
    expect(await publicReplies(id, bolt)).toHaveLength(1);
    expect(by.mails).toMatchObject([{ from: "Bolt Support <bolt@mail.chatnow.help>" }]);
    expect(await acme.$count(outgoingEmail)).toBe(0);
  });
});

describe("its steps, for a test that does something in between", () => {
  it("are the ticket alone, and a reply on it, sent", async () => {
    const id = await tomsTicket(acme, { email: "ana@example.com" });
    expect(await getTicket(acme, id)).toMatchObject({ status: "new", customer: { email: "ana@example.com" } });
    expect(await sendReply(by, id)).toMatchObject({ serviceId: "service-1", email: { ticketId: id, to: "ana@example.com" } });
  });

  it("and a reply that is only saved, which says so when the customer may not be emailed", async () => {
    const id = await tomsTicket(acme);
    await suspendCustomer(acme, { role: "owner" }, (await getTicket(acme, id))!.customer.id);
    expect(await saveReply(acme, id)).toEqual({ kind: "reply", refused: "suspended" });
  });
});

describe("its guards", () => {
  it("refuse a ticket, a CC and a reply that the app refuses", async () => {
    await expect(tomsTicket(acme, { email: "not an address" })).rejects.toThrow("The ticket was refused");
    await expect(repliedTicket(by, { copiedIn: ["not an address"] })).rejects.toThrow("The CC was refused");
    await expect(repliedTicket(by, { body: " " })).rejects.toThrow("The reply was refused");
  });

  it("refuse a reply that isn't emailed", async () => {
    const id = await tomsTicket(acme);
    await suspendCustomer(acme, { role: "owner" }, (await getTicket(acme, id))!.customer.id);
    await expect(sendReply(by, id)).rejects.toThrow("The reply isn't emailed");
    await expect(repliedTicket(by, { unsent: true })).rejects.toThrow("The reply isn't emailed");
  });

  it("refuse one that the mail service doesn't take", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(Infinity);
    await expect(repliedTicket(by)).rejects.toThrow("The mail service didn't take the reply");
  });
});
