// The Have I Been Pwned check, with only its one outside call (fetch) replaced.
import { describe, expect, it } from "vitest";
import { pwnedPasswords } from "./leaked-passwords";

// SHA-1 of "password1234", worked out with `shasum -a 1`.
const PREFIX = "E6B6A";
const SUFFIX = "FBD6D76BB5D2041542D7D2E3FAC5BB05593";

/** A stand-in for the range API that answers with these lines and remembers what it was asked. */
function rangeApi(lines: string[]) {
  const asked: { url: string; init?: RequestInit }[] = [];
  const fetch = (async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    return new Response(lines.join("\r\n"), { status: 200 });
  }) as typeof globalThis.fetch;
  return { fetch, asked };
}

describe("pwnedPasswords", () => {
  it("sends only the first 5 characters of the password's SHA-1, never the password or the full hash", async () => {
    const api = rangeApi([]);
    await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234");
    expect(api.asked).toHaveLength(1);
    expect(api.asked[0].url).toBe(`https://api.pwnedpasswords.com/range/${PREFIX}`);
    const sent = JSON.stringify(api.asked[0]);
    expect(sent).not.toContain("password1234");
    expect(sent.toUpperCase()).not.toContain(SUFFIX);
  });

  it("asks for padding, so the size of the answer gives nothing away", async () => {
    const api = rangeApi([]);
    await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234");
    expect(new Headers(api.asked[0].init?.headers).get("Add-Padding")).toBe("true");
  });

  it("finds a password whose hash is in the answer", async () => {
    const api = rangeApi(["0018A45C4D1DEF81644B54AB7F969B88D65:1", `${SUFFIX}:7421`]);
    expect(await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234")).toBe(true);
  });

  it("matches the suffix whatever its letter case", async () => {
    const api = rangeApi([`${SUFFIX.toLowerCase()}:3`]);
    expect(await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234")).toBe(true);
  });

  it("passes a password whose hash is not in the answer", async () => {
    const api = rangeApi(["0018A45C4D1DEF81644B54AB7F969B88D65:1"]);
    expect(await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234")).toBe(false);
  });

  it("ignores padding lines, which have a count of 0", async () => {
    const api = rangeApi([`${SUFFIX}:0`]);
    expect(await pwnedPasswords({ fetch: api.fetch }).isLeaked("password1234")).toBe(false);
  });

  it("passes the password when the service answers with an error", async () => {
    const fetch = (async () => new Response("down", { status: 503 })) as typeof globalThis.fetch;
    expect(await pwnedPasswords({ fetch }).isLeaked("password1234")).toBe(false);
  });

  it("passes the password when the service cannot be reached", async () => {
    const fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch;
    expect(await pwnedPasswords({ fetch }).isLeaked("password1234")).toBe(false);
  });

  it("gives up and passes the password when the service is too slow", async () => {
    const fetch = ((_url: string, init?: RequestInit) =>
      new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof globalThis.fetch;
    expect(await pwnedPasswords({ fetch, timeoutMs: 20 }).isLeaked("password1234")).toBe(false);
  });
});
