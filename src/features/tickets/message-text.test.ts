// A message's text (#84, baseline §1d): plain text, with web addresses made into links and nothing else interpreted.
import { describe, expect, it } from "vitest";
import { messageParts } from "./message-text";

describe("a message's text", () => {
  it("is one plain part when it has no web address, markup included", () => {
    expect(messageParts("<script>alert(1)</script>\n**bold**")).toEqual([{ text: "<script>alert(1)</script>\n**bold**" }]);
  });

  it("makes http and https addresses into links", () => {
    expect(messageParts("See https://example.com/help?a=1#top or http://example.org now")).toEqual([
      { text: "See " },
      { text: "https://example.com/help?a=1#top", href: "https://example.com/help?a=1#top" },
      { text: " or " },
      { text: "http://example.org", href: "http://example.org" },
      { text: " now" },
    ]);
  });

  it("links an address starting www. to its https page", () => {
    expect(messageParts("www.example.com")).toEqual([{ text: "www.example.com", href: "https://www.example.com" }]);
  });

  it("leaves the full stop, comma or closing bracket after an address out of the link", () => {
    expect(messageParts("Go to https://example.com/a. Then (https://example.com/b), done")).toEqual([
      { text: "Go to " },
      { text: "https://example.com/a", href: "https://example.com/a" },
      { text: ". Then (" },
      { text: "https://example.com/b", href: "https://example.com/b" },
      { text: "), done" },
    ]);
  });

  it("keeps a bracket that belongs to the address", () => {
    expect(messageParts("https://en.wikipedia.org/wiki/Help_(disambiguation)")).toEqual([
      { text: "https://en.wikipedia.org/wiki/Help_(disambiguation)", href: "https://en.wikipedia.org/wiki/Help_(disambiguation)" },
    ]);
  });

  it("never links another kind of address", () => {
    expect(messageParts("javascript:alert(1) data:text/html,hi ftp://example.com")).toEqual([
      { text: "javascript:alert(1) data:text/html,hi ftp://example.com" },
    ]);
  });
});
