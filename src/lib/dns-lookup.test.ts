// The public DNS (#205), with Node's resolver stood in for: which answers are a yes, a no, and no answer.
import { describe, expect, it } from "vitest";
import { createDnsLookup, dnsLookup } from "./dns-lookup";

const refusal = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));

/** answers: by name, what the DNS says; a string is an error's code. Any other name doesn't exist. */
function dns(answers: Record<string, string[] | string[][] | string>) {
  const answer = (name: string) => {
    const found = answers[name] ?? "ENOTFOUND";
    return typeof found === "string" ? refusal(found) : Promise.resolve(found);
  };
  return dnsLookup(() => ({ resolveCname: answer, resolveTxt: answer }) as never);
}

describe("a CNAME record", () => {
  it.each([
    ["there", ["one.dkim.example.com"], true],
    ["there in other capitals, with a last dot", ["ONE.dkim.example.com."], true],
    ["there with another value", ["other.example.com"], false],
    ["not there", "ENOTFOUND", false],
    ["another kind of record", "ENODATA", false],
    ["behind a DNS that fails", "ESERVFAIL", null],
    ["behind a DNS that doesn't answer", "ETIMEOUT", null],
  ])("%s", async (_, answer, found) => {
    expect(await dns({ "one._domainkey.acme.com": answer }).hasCname("one._domainkey.acme.com", "one.dkim.example.com")).toBe(found);
  });
});

describe("a DMARC record", () => {
  const DMARC = [["v=DMARC1; ", "p=none"]];

  it.each([
    ["the domain's own", { "_dmarc.help.acme.com": DMARC }, true],
    ["that of the domain it is under", { "_dmarc.acme.com": DMARC }, true],
    ["none", {}, false],
    ["another TXT record", { "_dmarc.help.acme.com": [["v=spf1 -all"]] }, false],
    ["no answer", { "_dmarc.help.acme.com": "ETIMEOUT" }, null],
    ["no answer for its own, and one above it", { "_dmarc.help.acme.com": "ETIMEOUT", "_dmarc.acme.com": DMARC }, true],
  ])("%s", async (_, answers, found) => {
    expect(await dns(answers as never).hasDmarc("help.acme.com")).toBe(found);
  });
});

it("off Vercel nobody looks, so nobody can say", async () => {
  expect(await createDnsLookup({}).hasCname("one.acme.com", "one.example.com")).toBeNull();
  expect(await createDnsLookup({}).hasDmarc("acme.com")).toBeNull();
});
