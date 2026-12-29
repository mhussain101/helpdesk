// The old subdomain takes everyone to the same page at the new one (#152, baseline §1g, §1k), against a real Postgres
// (PGlite, in memory).
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb } from "@/db/client";
import { hold, madeDatabase } from "@/db/workspace-list";
import { testDatabases } from "@/test/databases";
import { moveTo } from "@/test/workspaces";
import { oldSubdomainRedirect } from "./old-subdomain-redirect";

const DAY = 24 * 60 * 60 * 1000;
let main: MainDb;

beforeAll(async () => {
  ({ main } = await testDatabases());
  await hold(main, { id: "w-acme", subdomain: "acme-old", region: "eu" });
  await madeDatabase(main, "w-acme", "ws_acme");
  await moveTo(main, "w-acme", "acme", new Date(Date.now() - 90 * DAY));
  await moveTo(main, "w-acme", "acme-help", new Date(Date.now() - 89 * DAY));
});

const open = (url: string, { method = "GET", cookie = "" } = {}) => {
  const { host } = new URL(url);
  return oldSubdomainRedirect(async () => main, new NextRequest(url, { method, headers: { host, cookie } }));
};

describe("on the live site", () => {
  beforeEach(() => void vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help"));
  afterEach(() => vi.unstubAllEnvs());

  it.each(["/", "/contact/confirm?token=a%2Bb&x=1", "/inbox/7f0c"])("sends %s to the same page at the new subdomain, for now only", async (path) => {
    const response = await open(`https://acme.chatnow.help${path}`);
    expect(response?.headers.get("location")).toBe(`https://acme-help.chatnow.help${path}`);
    // Never a permanent one: the owner can switch back, and browsers remember those.
    expect(response?.status).toBe(307);
    expect(response?.headers.getSetCookie()).toEqual([]);
  });

  it("leaves every other address alone, one left 90 days ago too", async () => {
    for (const host of ["acme-help.chatnow.help", "acme-old.chatnow.help", "nobody.chatnow.help", "chatnow.help"]) {
      expect(await open(`https://${host}/contact`)).toBeNull();
    }
  });

  it("lets a form that was opened before the change be sent", async () => {
    expect(await open("https://acme.chatnow.help/contact", { method: "POST" })).toBeNull();
  });
});

describe("on a preview, where the workspace is remembered in a cookie", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "https://helpdesk-git-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("opens the same page again, with the new subdomain remembered", async () => {
    const response = await open("https://helpdesk-git-x.vercel.app/sign-in?email=a", { cookie: "helpdesk_preview_workspace=acme" });
    expect(response?.headers.get("location")).toBe("https://helpdesk-git-x.vercel.app/sign-in?email=a");
    expect(response?.headers.getSetCookie()).toEqual([expect.stringMatching(/^helpdesk_preview_workspace=acme-help;.*Secure; HttpOnly/i)]);
  });

  it("leaves a remembered subdomain that is still in use alone", async () => {
    expect(await open("https://helpdesk-git-x.vercel.app/", { cookie: "helpdesk_preview_workspace=acme-help" })).toBeNull();
  });
});
