// The bot check's adapter (#145): which box the form shows, and what Cloudflare's answers mean. Cloudflare is never called.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOX_UNREACHABLE, botCheckBox, createBotCheck, STAND_IN_PASS } from "./bot-check";

const keys = { TURNSTILE_SITE_KEY: "site-key", TURNSTILE_SECRET_KEY: "secret-key" };
const live = { VERCEL_ENV: "production" };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("without Cloudflare's keys", () => {
  it.each([{}, { VERCEL_ENV: "preview" }])("%o shows the stand-in, which passes only when ticked", async (env) => {
    expect(botCheckBox(env)).toEqual({ kind: "stand-in" });
    const check = createBotCheck(env);
    expect(await check(STAND_IN_PASS, null)).toBe("passed");
    expect(await check("made-up", null)).toBe("refused");
    expect(await check(BOX_UNREACHABLE, null)).toBe("unreachable");
  });

  it.each([live, { ...live, TURNSTILE_SITE_KEY: "site-key" }, { ...live, TURNSTILE_SECRET_KEY: "secret-key" }])(
    "the live site lets nothing through: %o",
    async (env) => {
      expect(botCheckBox(env)).toEqual({ kind: "none" });
      expect(await createBotCheck(env)(STAND_IN_PASS, null)).toBe("unreachable");
    },
  );
});

describe("with Cloudflare's keys", () => {
  const answering = (answer: () => Response | Promise<Response>) => {
    const fetched = vi.fn<typeof fetch>(async () => answer());
    return { fetched, check: createBotCheck({ ...live, ...keys }, fetched) };
  };

  it("shows Cloudflare's box, and asks Cloudflare about its token with the secret and the sender's address", async () => {
    expect(botCheckBox({ ...live, ...keys })).toEqual({ kind: "turnstile", siteKey: "site-key" });
    const { fetched, check } = answering(() => Response.json({ success: true, "error-codes": [] }));
    expect(await check("a-token", "203.0.113.7")).toBe("passed");
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(JSON.parse(init!.body as string)).toEqual({ secret: "secret-key", response: "a-token", remoteip: "203.0.113.7" });
  });

  it.each(["invalid-input-response", "timeout-or-duplicate", "missing-input-response"])("a token Cloudflare turns down (%s) is refused", async (code) => {
    const { check } = answering(() => Response.json({ success: false, "error-codes": [code] }));
    expect(await check("a-token", null)).toBe("refused");
  });

  it.each([
    ["no connection", () => Promise.reject(new TypeError("fetch failed"))],
    ["an error page", () => new Response("<html>", { status: 502 })],
    ["its own failure", () => Response.json({ success: false, "error-codes": ["internal-error"] })],
    ["a wrong secret", () => Response.json({ success: false, "error-codes": ["invalid-input-secret"] })],
  ])("%s means it couldn't be checked, never that it passed", async (_name, answer) => {
    expect(await answering(answer).check("a-token", null)).toBe("unreachable");
  });

  it("the stand-in's token isn't special, and a box that never loaded or a token too long to be real isn't asked about", async () => {
    const { fetched, check } = answering(() => Response.json({ success: false, "error-codes": ["invalid-input-response"] }));
    expect(await check(BOX_UNREACHABLE, null)).toBe("unreachable");
    expect(await check("x".repeat(2049), null)).toBe("refused");
    expect(fetched).not.toHaveBeenCalled();
    expect(await check(STAND_IN_PASS, null)).toBe("refused");
  });
});
