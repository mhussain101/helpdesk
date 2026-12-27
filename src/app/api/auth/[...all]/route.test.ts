// /api/auth/* (#215): the logins of the workspace at the request's subdomain, and nothing on the root site. The handler is
// called directly, on a real Postgres (PGlite, in memory).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb, type RegionDb } from "@/db/client";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import type { Mailer } from "@/lib/mailer";
import { signUpOwner } from "@/features/auth/sign-up";
import { verifiedOwner } from "@/test/workspaces";
import { memoryRegionDbs } from "@/test/region-dbs";
import { GET, POST } from "./route";

let request: Request;
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => request.headers, cookies: async () => ({ get: () => undefined, set: () => {} }) }));

const app = globalThis as unknown as { helpdeskRegionDbs?: Map<string, Promise<RegionDb>>; helpdeskMainDb?: Promise<MainDb>; helpdeskWorkspaces?: Promise<WorkspaceDirectory> };
const mailer: Mailer = { send: async () => ({ id: "sent" }) };
const email = "priya@example.com";

beforeEach(async () => {
  const regionDbs = memoryRegionDbs();
  const main = await createPgliteMainDb("memory://");
  const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
  app.helpdeskRegionDbs = new Map([["eu", regionDbs("eu")]]);
  app.helpdeskMainDb = Promise.resolve(main);
  app.helpdeskWorkspaces = Promise.resolve(workspaces);
  await verifiedOwner({ regionDbs, main, workspaces, mailer }, { email, workspaceAddress: "acme", password: "acme-password-1" });
  await verifiedOwner({ regionDbs, main, workspaces, mailer }, { email, workspaceAddress: "beta", password: "beta-password-1" });
  await signUpOwner(
    { regionDbs, main, mailer },
    { email: "tom@example.com", password: "toms-password-1", workspaceName: "New", workspaceAddress: "unfinished", timezone: "Europe/London", dataRegion: "eu" },
  );
});
afterEach(() => {
  delete app.helpdeskRegionDbs;
  delete app.helpdeskMainDb;
  delete app.helpdeskWorkspaces;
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
