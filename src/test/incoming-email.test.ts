// An email arriving, as tests have it (#473): the plain email becomes Tom Baker's ticket in Acme, and a test says only what is different.
import { beforeEach, describe, expect, it } from "vitest";
import { heldMessage, ticket } from "@/db/workspace-schema";
import { getTicket } from "@/features/tickets/open-ticket";
import { acme, bolt, cleanAcmeEachTest } from "./acme";
import { testSender, type TestSender } from "./customer-emails";
import { testFileStore } from "./files";
import { emailArrives, emailFromTom } from "./incoming-email";

const store = testFileStore();
const at = new Date("2027-01-02T09:00:00Z");
let by: TestSender;

cleanAcmeEachTest({ bolt: {} });
beforeEach(() => {
  by = testSender(acme);
});

describe("the plain email", () => {
  it("becomes Tom Baker's ticket in Acme", async () => {
    expect(await emailArrives({}, { store, receiptBy: null })).toMatchObject([{ workspace: { id: "w-acme" }, held: null, number: 1, joined: false, again: false }]);
    const [{ id }] = await acme.select().from(ticket);
    expect(await getTicket(acme, id)).toMatchObject({
      subject: "Where is my parcel",
      source: "email",
      customer: { name: "Tom Baker", email: "tom@example.com" },
      thread: [{ kind: "message", body: "It was due on Monday.", files: [] }, { kind: "created" }],
    });
  });

  it("has its own Message-ID each time, so that two are two tickets", async () => {
    expect(emailFromTom().messageId).not.toBe(emailFromTom().messageId);
    await emailArrives({}, { store, receiptBy: null });
    await emailArrives({}, { store, receiptBy: null });
    expect(await acme.$count(ticket)).toBe(2);
  });
});

it("arrives at the time a test gives", async () => {
  await emailArrives({ verdict: "spam" }, { store, receiptBy: null, now: at });
  expect(await acme.select().from(heldMessage)).toMatchObject([{ reason: "spam", receivedAt: at }]);
});

it("is different only in what a test gives", () => {
  const { messageId, ...plain } = emailFromTom();
  expect(emailFromTom({ messageId, subject: "Refund", verdict: "spam" })).toEqual({ ...plain, messageId, subject: "Refund", verdict: "spam" });
});

describe("its receipt", () => {
  it("isn't sent when the test says so, and is handed back", async () => {
    expect(await emailArrives({}, { store, receiptBy: null })).toMatchObject([{ receipt: { attempt: 1 } }]);
    expect(by.tries).toEqual([]);
  });

  it("is sent from each workspace the email reached, as the webhook does", async () => {
    await emailArrives({ to: ["acme@mail.chatnow.help", "bolt@mail.chatnow.help"] }, { store, receiptBy: by });
    expect(by.mails).toMatchObject([
      { to: "tom@example.com", from: "Acme Support <acme@mail.chatnow.help>" },
      { to: "tom@example.com", from: "Bolt Support <bolt@mail.chatnow.help>" },
    ]);
    expect(await bolt.$count(ticket)).toBe(1);
  });
});
