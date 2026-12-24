import { describe, expect, it } from "vitest";
import { excerpt, foundLine } from "./search-text";

/** The excerpt as one string, with the words shown in semibold in [brackets]. */
const shown = (text: string, words: string[]) =>
  excerpt(text, words)
    .map((part) => (part.match ? `[${part.text}]` : part.text))
    .join("");

describe("the matching words shown under a ticket", () => {
  it("start just before the first match, since only a few words fit on the line", () => {
    expect(shown("I reset my password this morning and now I would like a refund for it please", ["refund"])).toBe("…would like a [refund] for it please");
    expect(shown("Refund me, please", ["refund"])).toBe("[Refund] me, please");
  });

  it("mark every word that starts with one searched for, as it was written", () => {
    expect(shown("Refunds: I want a REFUND, no prefund", ["ref", "want"])).toBe("[Refunds]: I [want] a [REFUND], no prefund");
  });

  it("are one line, cut off at a word when the message goes on", () => {
    expect(shown("Hello\n\n  there,\nrefund", ["refund"])).toBe("Hello there, [refund]");
    const long = shown(`refund ${"lorem ".repeat(500)}`, ["refund"]);
    expect(long).toMatch(/^\[refund\] lorem .*lorem…$/);
    expect(long.length).toBeLessThan(180);
  });
});

describe("what a screen reader hears", () => {
  it("is how many of each were found", () => {
    expect(foundLine(2, 1)).toBe("2 tickets and 1 customer found");
    expect(foundLine(1, 2)).toBe("1 ticket and 2 customers found");
    expect(foundLine(3, 0)).toBe("3 tickets found");
    expect(foundLine(0, 1)).toBe("1 customer found");
    expect(foundLine(0, 0)).toBe("No tickets or customers found");
  });
});
