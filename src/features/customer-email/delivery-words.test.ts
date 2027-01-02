import { describe, expect, it } from "vitest";
import { deliveryDetails, deliveryLook, deliveryToasts, moreNewsToCome, notSentWords, tooFewLeft } from "./delivery-words";
import type { Delivery } from "./deliveries";

const TOM = "tom@example.com";
const SAM = "sam@example.com";
const ANA = "ana@example.com";
const about = (state: Delivery["state"], more: Partial<Delivery> = {}): Delivery => ({ state, attempt: 1, to: TOM, cc: [], left: null, dayLimit: null, delivered: [], failed: [], asLinks: false, withUploadLink: false, ...more });
const words = (delivery: Delivery | null) => deliveryDetails(delivery).map((line) => `${line.look}: ${line.words}`);

describe("a reply's mark and its details", () => {
  it.each([
    ["never emailed", null, "not_emailed", "Not emailed"],
    ["being sent", about("sending"), "sending", "Sending"],
    ["emailed", about("sent"), "emailed", "Emailed to tom@example.com"],
    ["delivered", about("sent", { delivered: [TOM] }), "delivered", "Delivered to tom@example.com"],
    ["bounced", about("bounced", { failed: [TOM] }), "failed", "Couldn't be delivered to tom@example.com"],
    // From before the addresses that failed were kept (#190).
    ["bounced, long ago", about("bounced"), "failed", "Couldn't be delivered to tom@example.com"],
    ["not sent", about("failed"), "failed", "Not sent"],
    ["over the limit", about("limit"), "failed", "Not sent: today's limit of 100 emails is used up"],
    ["over the limit, none left", about("limit", { cc: [SAM, ANA], left: 0 }), "failed", "Not sent: today's limit of 100 emails is used up"],
    ["needing more than are left", about("limit", { cc: [SAM, ANA], left: 2 }), "failed", "Not sent: it needs 3 emails and only 2 of today's 100 are left"],
    ["over the limit of its own address (#206)", about("limit", { left: 0, dayLimit: 1000 }), "failed", "Not sent: today's limit of 1,000 emails is used up"],
    ["needing more than are left of those", about("limit", { cc: [SAM, ANA], left: 2, dayLimit: 1000 }), "failed", "Not sent: it needs 3 emails and only 2 of today's 1,000 are left"],
    ["with one left", about("limit", { cc: [SAM], left: 1 }), "failed", "Not sent: it needs 2 emails and only 1 of today's 100 is left"],
    ["to a suspended customer", about("suspended"), "not_emailed", "Not emailed: the customer was suspended"],
  ] as const)("%s", (_, delivery, look, line) => {
    expect(deliveryLook(delivery)).toBe(look);
    expect(words(delivery)).toEqual([`${look}: ${line}`]);
  });

  it("names every address that failed, and what became of the customer's own", () => {
    const delivery = about("bounced", { delivered: [TOM], failed: ["sam@example.com"] });
    expect(deliveryLook(delivery)).toBe("failed");
    expect(words(delivery)).toEqual(["delivered: Delivered to tom@example.com", "failed: Couldn't be delivered to sam@example.com"]);
    expect(words({ ...delivery, delivered: [] })[0]).toBe("emailed: Emailed to tom@example.com");
  });

  it("has a line for each person it went to, and is green only once delivered to all of them", () => {
    const sent = about("sent", { cc: [SAM, ANA], delivered: [TOM, SAM] });
    expect(words(sent)).toEqual(["delivered: Delivered to tom@example.com", "delivered: Delivered to sam@example.com", "emailed: Emailed to ana@example.com"]);
    expect(deliveryLook(sent)).toBe("emailed");
    expect(deliveryLook({ ...sent, delivered: [ANA, SAM, TOM] })).toBe("delivered");
    const bounced = about("bounced", { cc: [SAM, ANA], delivered: [TOM], failed: ["Sam@example.com"] });
    expect(words(bounced)).toEqual(["delivered: Delivered to tom@example.com", "failed: Couldn't be delivered to sam@example.com", "emailed: Emailed to ana@example.com"]);
    expect(deliveryLook(bounced)).toBe("failed");
  });

  it("says so on every line that went when its files went as links (#197)", () => {
    const sent = about("bounced", { cc: [SAM, ANA], delivered: [SAM], failed: [ANA], asLinks: true });
    expect(words(sent)).toEqual([
      "emailed: Emailed to tom@example.com, with its files as links",
      "delivered: Delivered to sam@example.com, with its files as links",
      "failed: Couldn't be delivered to ana@example.com",
    ]);
    expect(words(about("failed", { asLinks: true }))).toEqual(["failed: Not sent"]);
  });

  it("says so after all else on every line that went when it carried an upload link (#505)", () => {
    expect(words(about("sent", { withUploadLink: true }))).toEqual(["emailed: Emailed to tom@example.com, with an upload link"]);
    expect(words(about("bounced", { cc: [SAM, ANA], delivered: [SAM], failed: [ANA], asLinks: true, withUploadLink: true }))).toEqual([
      "emailed: Emailed to tom@example.com, with its files as links, with an upload link",
      "delivered: Delivered to sam@example.com, with its files as links, with an upload link",
      "failed: Couldn't be delivered to ana@example.com",
    ]);
    expect(words(about("failed", { withUploadLink: true }))).toEqual(["failed: Not sent"]);
  });

  it("matches addresses whatever their capitals", () => {
    expect(deliveryLook(about("sent", { to: "Tom@Example.com", delivered: [TOM] }))).toBe("delivered");
  });
});

it("only a reply that wasn't sent has a line of its own", () => {
  expect(notSentWords(about("failed"))).toBe("Not sent");
  expect(notSentWords(about("suspended"))).toBe("Not emailed: the customer was suspended");
  for (const delivery of [null, about("sending"), about("sent"), about("bounced")]) expect(notSentWords(delivery)).toBeNull();
});

describe("toasts", () => {
  const toasts = (before: Record<string, Delivery | null>, after: Record<string, Delivery | null>) => deliveryToasts(before, after).map((toast) => toast.words);

  it("say what became of a reply once it is known", () => {
    expect(toasts({}, { a: about("sending") })).toEqual([]);
    expect(toasts({ a: about("sending") }, { a: about("sent") })).toEqual(["Emailed to tom@example.com"]);
    expect(toasts({ a: about("sending") }, { a: about("failed") })).toEqual(["Not sent"]);
    expect(toasts({}, { a: about("limit") })).toEqual(["Not sent: today's limit of 100 emails is used up"]);
  });

  it("count the CCs", () => {
    expect(toasts({}, { a: about("sent", { cc: [SAM] }) })).toEqual(["Emailed to tom@example.com and 1 CC"]);
    expect(toasts({}, { a: about("sent", { cc: [SAM, ANA] }) })).toEqual(["Emailed to tom@example.com and 2 CCs"]);
    expect(toasts({}, { a: about("limit", { cc: [SAM, ANA], left: 2 }) })).toEqual(["Not sent: it needs 3 emails and only 2 of today's 100 are left"]);
    expect(toasts({ a: about("sent", { cc: [SAM] }) }, { a: about("bounced", { cc: [SAM], failed: [SAM] }) })).toEqual(["Couldn't be delivered to sam@example.com"]);
  });

  it("say when the files went as links (#197)", () => {
    expect(toasts({}, { a: about("sent", { asLinks: true }) })).toEqual(["Emailed to tom@example.com, with its files as links"]);
    expect(toasts({}, { a: about("sent", { cc: [SAM, ANA], asLinks: true }) })).toEqual(["Emailed to tom@example.com and 2 CCs, with its files as links"]);
  });

  it("say when it carried an upload link (#505)", () => {
    expect(toasts({}, { a: about("sent", { cc: [SAM, ANA], withUploadLink: true }) })).toEqual(["Emailed to tom@example.com and 2 CCs, with an upload link"]);
  });

  it("say it again when Send again came to the same", () => {
    for (const state of ["limit", "failed"] as const) {
      const again = deliveryToasts({ a: about(state) }, { a: about(state, { attempt: 2 }) });
      expect(again).toHaveLength(1);
      // Its own toast, not the first one's, whose five seconds may be nearly over.
      expect(again[0].key).not.toBe(deliveryToasts({}, { a: about(state) })[0].key);
    }
  });

  it("say nothing when nothing changed, when it is delivered, or for the sample customer", () => {
    expect(toasts({ a: about("sent") }, { a: about("sent") })).toEqual([]);
    expect(toasts({ a: about("sent") }, { a: about("sent", { delivered: [TOM] }) })).toEqual([]);
    expect(toasts({}, { a: null })).toEqual([]);
  });

  it("name each address that couldn't be delivered to once, several in one toast", () => {
    const one = about("bounced", { failed: [TOM] });
    expect(toasts({ a: about("sent") }, { a: one })).toEqual(["Couldn't be delivered to tom@example.com"]);
    expect(toasts({ a: one }, { a: about("bounced", { failed: [TOM, "sam@example.com", "ana@example.com"] }) })).toEqual(["Couldn't be delivered to sam@example.com and ana@example.com"]);
  });
});

describe("more news of a reply can come", () => {
  it.each([
    ["once it went", about("sent")],
    ["once it was delivered, as it can still come back", about("sent", { delivered: [TOM] })],
    ["while only some of its addresses failed (#418)", about("bounced", { cc: [SAM, ANA], failed: [SAM] })],
    ["when the others have it already, as theirs can still come back", about("bounced", { cc: [SAM], delivered: [TOM], failed: [SAM] })],
  ])("%s", (_, delivery) => expect(moreNewsToCome(delivery)).toBe(true));

  it.each([
    ["never emailed", null],
    ["being sent, which is looked for by itself", about("sending")],
    ["not sent", about("failed")],
    ["over the limit", about("limit")],
    ["to a suspended customer", about("suspended")],
    ["failed for everyone, whatever the capitals", about("bounced", { cc: [SAM], failed: [SAM, "Tom@Example.com"] })],
    ["bounced, long ago", about("bounced")],
  ])("but not of one %s", (_, delivery) => expect(moreNewsToCome(delivery)).toBe(false));
});

it("under the reply box, warns only when fewer emails are left than the reply needs", () => {
  const saved = "Your reply is saved, and you can send it again tomorrow.";
  expect(tooFewLeft(1, 1, 100)).toBeNull();
  expect(tooFewLeft(3, 3, 100)).toBeNull();
  expect(tooFewLeft(3, 2, 100)).toBe(`This reply needs 3 emails and only 2 of today's 100 are left. ${saved}`);
  expect(tooFewLeft(3, 1, 100)).toBe(`This reply needs 3 emails and only 1 of today's 100 is left. ${saved}`);
  expect(tooFewLeft(3, 0, 100)).toBe(`Today's limit of 100 emails is used up. ${saved}`);
  expect(tooFewLeft(3, 2, 1000)).toBe(`This reply needs 3 emails and only 2 of today's 1,000 are left. ${saved}`);
  expect(tooFewLeft(1, 0, 1000)).toBe(`Today's limit of 1,000 emails is used up. ${saved}`);
  expect(tooFewLeft(1, 0, 100)).toBe(`Today's limit of 100 emails is used up. ${saved}`);
});
