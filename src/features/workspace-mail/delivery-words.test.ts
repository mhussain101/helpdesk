import { describe, expect, it } from "vitest";
import { deliveryDetails, deliveryLook, deliveryToasts, notSentWords } from "./delivery-words";
import type { Delivery } from "./workspace-mail";

const TOM = "tom@example.com";
const about = (state: Delivery["state"], more: Partial<Delivery> = {}): Delivery => ({ state, attempt: 1, to: TOM, delivered: [], failed: [], ...more });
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
