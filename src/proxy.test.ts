// The browser's session cookie rolls with activity (#13): every request that carries it gets it back with a fresh
// 12-hour lifetime, so the cookie never runs out before the server-side session does.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

// Better Auth signs the token and URL-encodes the signature.
const signed = "nSgN97QgX4UtpxWPBizwlgvsiBLFVncZ.abc%2Bdef%2Fghi%3D";

function request(cookie?: string, url = "http://localhost:3000/inbox") {
  return new NextRequest(url, { headers: cookie ? { cookie } : {} });
}

describe("a request with the session cookie", () => {
  it("gets it back unchanged, for 12 hours from now, HttpOnly and SameSite=Lax", async () => {
    const response = await proxy(request(`theme=dark; better-auth.session_token=${signed}`));
    const header = response.headers.getSetCookie().find((c) => c.startsWith("better-auth.session_token="));
    expect(header).toBeDefined();
    expect(header).toContain(`better-auth.session_token=${signed};`);
    expect(header).toContain("Max-Age=43200");
    expect(header).toContain("Path=/");
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).not.toMatch(/Secure/i);
  });

  it("keeps the Secure cookie Secure on https", async () => {
    const response = await proxy(request(`__Secure-better-auth.session_token=${signed}`, "https://chatnow.help/inbox"));
    const header = response.headers.getSetCookie().find((c) => c.startsWith("__Secure-better-auth.session_token="));
    expect(header).toContain("Max-Age=43200");
    expect(header).toMatch(/; Secure/i);
  });
});

describe("a request with a customer's session cookie", () => {
  it("gets it back unchanged, for 30 days from now, and the staff cookie still for 12 hours", async () => {
    const response = await proxy(request(`portal.session_token=${signed}; better-auth.session_token=${signed}`, "http://acme.localhost:3000/"));
    const cookies = response.headers.getSetCookie();
    const header = cookies.find((c) => c.startsWith("portal.session_token="));
    expect(header).toContain(`portal.session_token=${signed};`);
    expect(header).toContain("Max-Age=2592000");
    expect(header).toContain("Path=/");
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).not.toMatch(/Secure/i);
    expect(cookies.find((c) => c.startsWith("better-auth.session_token="))).toContain("Max-Age=43200");
  });

  it("keeps the Secure cookie Secure on https", async () => {
    const response = await proxy(request(`__Secure-portal.session_token=${signed}`, "https://acme.chatnow.help/contact"));
    const header = response.headers.getSetCookie().find((c) => c.startsWith("__Secure-portal.session_token="));
    expect(header).toContain("Max-Age=2592000");
    expect(header).toMatch(/; Secure/i);
  });

  it("sets none on a POST, nor on the sign-up link, which sets a new one itself", async () => {
    const cookie = `portal.session_token=${signed}`;
    const post = new NextRequest("http://acme.localhost:3000/", { method: "POST", headers: { cookie } });
    expect((await proxy(post)).headers.getSetCookie()).toEqual([]);
    expect((await proxy(request(cookie, "http://acme.localhost:3000/portal/confirm?token=x"))).headers.getSetCookie()).toEqual([]);
  });
});

describe("a server action (a POST) with the session cookie", () => {
  it("sets no cookie, so signing out or in again isn't undone by the old one", async () => {
    const post = new NextRequest("http://localhost:3000/inbox", {
      method: "POST",
      headers: { cookie: `better-auth.session_token=${signed}` },
    });
    expect((await proxy(post)).headers.getSetCookie()).toEqual([]);
  });
});

describe("a request without it", () => {
  it("sets no cookie", async () => {
    expect((await proxy(request("theme=dark"))).headers.getSetCookie()).toEqual([]);
    expect((await proxy(request())).headers.getSetCookie()).toEqual([]);
  });
});
