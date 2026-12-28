// smoke.mts, against a stand-in site.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROOT_PAGES, smoke, WORKSPACE_PAGES } from "./smoke.mts";

type Answer = { status?: number; body: string };
const page = (shows: string): Answer => ({ body: `<link href="/_next/static/a.css"/><script src="/_next/static/b.js"></script><h1>${shows}</h1>` });
let requests: string[] = [];

/** The site as it should be, apart from these answers, by "<site>/<path>": "root/sign-in", "acme/contact". */
function site(changes: Record<string, () => Answer> = {}) {
  requests = [];
  const answer = async (address: string, options: RequestInit) => {
    const { hostname, pathname } = new URL(address);
    const name = hostname === "acme.example.test" ? "acme" : "root";
    requests.push(`${options.method ?? "GET"} ${name}${pathname}`);
    const found = (name === "acme" ? WORKSPACE_PAGES : ROOT_PAGES).find(({ path }) => path === pathname);
    const usual: Answer =
      pathname === "/api/status" ? { body: JSON.stringify({ commit: "abc1234", failed: [] }) }
      : pathname.startsWith("/_next/static/") ? { body: "" }
      : found ? page(found.shows) : { status: 404, body: "" };
    const { status = 200, body } = changes[`${name}${pathname}`]?.() ?? usual;
    return new Response(body, { status });
  };
  return { url: "https://example.test", fetch: answer };
}
const quick = { waitSeconds: 0.2, retrySeconds: 0.02 };

describe("the production smoke test", () => {
  it("passes on a working site, and only reads", async () => {
    const { ok, report } = await smoke({ ...site(), commit: "abc1234", workspace: "acme", ...quick });
    expect(report).not.toContain("❌");
    expect(ok).toBe(true);
    expect(requests).toContain("GET acme/contact");
    expect(requests.filter((request) => !request.startsWith("GET "))).toEqual([]);
  });

  it("waits for the new version to go live", async () => {
    let asked = 0;
    const there = site({ "root/api/status": () => ({ body: JSON.stringify({ commit: ++asked < 3 ? "old0000" : "abc1234", failed: [] }) }) });
    expect((await smoke({ ...there, commit: "abc1234", waitSeconds: 5, retrySeconds: 0.02 })).ok).toBe(true);
  });

  it("fails when the new version never goes live", async () => {
    const { ok, report } = await smoke({ ...site(), commit: "def5678", ...quick });
    expect(ok).toBe(false);
    expect(report).toContain("Live now: abc1234");
  });

  it.each([
    ["a database doesn't answer", "root/api/status", { status: 503, body: '{"commit":null,"failed":["uk"]}' }, "no answer from uk"],
    ["a page answers with an error", "root/sign-in", { status: 500, body: "" }, "answered 500"],
    ["a page opens without its words", "acme/contact", page("Something went wrong"), "but without"],
    ["a page's files are missing", "root/_next/static/b.js", { status: 404, body: "" }, "b.js answered 404"],
  ])("fails when %s", async (_, where, answer, why) => {
    const { ok, report } = await smoke({ ...site({ [where]: () => answer }), workspace: "acme", ...quick });
    expect(ok).toBe(false);
    expect(report).toContain(why);
  });

  it("forgives one bad answer", async () => {
    let asked = 0;
    const there = site({ "root/sign-up": () => (++asked === 1 ? { status: 502, body: "" } : page("set up your helpdesk")) });
    expect((await smoke({ ...there, ...quick })).ok).toBe(true);
  });

  it("looks for words that are still on those pages", () => {
    for (const { shows, source } of [...ROOT_PAGES, ...WORKSPACE_PAGES]) expect(readFileSync(source, "utf8"), source).toContain(shows);
  });
});
