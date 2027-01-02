// /api/auth/* (#215): the logins of the workspace at the request's subdomain, and nothing on the root site. The handler is
// called directly, on a real Postgres (PGlite, in memory).
import { beforeEach, expect, it, vi } from "vitest";
import type { Mailer } from "@/lib/mailer";
import { signUpOwner } from "@/features/auth/sign-up";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, signIn as signInCustomer, signUp as signUpCustomer } from "@/features/customer-logins/customer-logins";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testBrowser } from "@/test/browser";
import { testSender } from "@/test/customer-emails";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { GET, POST } from "./route";

let request: Request;
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => request.headers, cookies: async () => ({ get: () => undefined, set: () => {} }) }));

const mailer: Mailer = { send: async () => ({ id: "sent" }) };
const email = "priya@example.com";
let acme: VerifiedOwner;

beforeEach(async () => {
  const dbs = await testDatabases();
  await dbs.asTheApps();
  acme = await verifiedOwner({ ...dbs, mailer }, { email, workspaceAddress: "acme", password: "acme-password-1" });
  await verifiedOwner({ ...dbs, mailer }, { email, workspaceAddress: "beta", password: "beta-password-1" });
  await signUpOwner(
    { ...dbs, chatNow: testChatNowMail(dbs.regionDbs).chatNow },
    { email: "tom@example.com", password: "toms-password-1", workspaceName: "New", workspaceAddress: "unfinished", timezone: "Europe/London", dataRegion: "eu" },
  );
});

async function call(host: string, path: string, { body, cookie = "" }: { body?: object; cookie?: string } = {}) {
  const origin = `http://${host}`;
  request = new Request(`${origin}/api/auth${path}`, {
    method: body ? "POST" : "GET",
    headers: { host, origin, cookie, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  return (body ? POST : GET)(request);
}
const signIn = (host: string, who: string, password: string) => call(host, "/sign-in/email", { body: { email: who, password } });

it("answers 404 on the root site, at an unfinished sign-up's subdomain and where there is no helpdesk", async () => {
  for (const host of ["localhost:3000", "unfinished.localhost:3000", "nobody.localhost:3000"]) {
    expect((await call(host, "/get-session")).status, host).toBe(404);
    expect((await signIn(host, "tom@example.com", "toms-password-1")).status, host).toBe(404);
  }
});

it("signs in only that workspace's staff, and a session of one is nobody at another", async () => {
  expect((await signIn("beta.localhost:3000", email, "acme-password-1")).status).toBe(401);
  const signedIn = await signIn("acme.localhost:3000", email, "acme-password-1");
  expect(signedIn.status).toBe(200);

  const cookie = signedIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  expect(await (await call("acme.localhost:3000", "/get-session", { cookie })).json()).toMatchObject({ user: { email } });
  expect(await (await call("beta.localhost:3000", "/get-session", { cookie })).json()).toBeNull();
});

// The customers' logins have no address of their own (#479, ADR 0015), and this one, the only one of Better Auth's, knows nothing of them.
it("does nothing for a customer: not with their password, nor with their session", async () => {
  const [auth, by] = [createCustomerAuth(acme.db, { nextjs: false }), testSender(acme.db)];
  const tom = { email: "tom@example.com", password: "toms-password-1" };
  const made = await signUpCustomer(
    { db: acme.db, leakedPasswords: fixedLeakedPasswords([]), botCheck: async () => "passed", ip: null },
    { firstName: "Tom", surname: "Baker", ...tom, botCheck: "ticked" },
  );
  if (!made.ok) throw new Error("Refused");
  await emailSignUpLink(by, made.signUpId);
  await openSignUpLink({ db: acme.db, auth }, { token: new URL(by.mails[0].text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")! });
  const browser = testBrowser();
  expect(await signInCustomer({ db: acme.db, auth: browser.at(auth) }, tom)).toEqual({ ok: true });

  const host = "acme.localhost:3000";
  expect((await signIn(host, tom.email, tom.password)).status).toBe(401);
  const cookie = browser.headers().get("cookie")!;
  expect(cookie).toContain("portal.session_token=");
  expect(await (await call(host, "/get-session", { cookie })).json()).toBeNull();
  // Nor with its value under the name of the staff cookie: each setup signs its own with its own secret.
  expect(await (await call(host, "/get-session", { cookie: cookie.replace("portal.", "better-auth.") })).json()).toBeNull();
});
