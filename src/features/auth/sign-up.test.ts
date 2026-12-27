// Runs the real sign-up against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb, type RegionDb, type RegionDbs } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { account, session, unfinishedSignUp, user, verification } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer } from "@/db/workspaces";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { verifiedOwner } from "@/test/workspaces";
import { pwnedPasswords } from "@/lib/leaked-passwords";
import { memoryRegionDbs } from "@/test/region-dbs";
import { signUpOwner } from "./sign-up";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let emailDir: string;
let mailer: Mailer;

beforeEach(async () => {
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  regionDbs = memoryRegionDbs();
  db = await regionDbs("eu");
  main = await createPgliteMainDb("memory://");
  mailer = fileMailer(emailDir);
});

const valid = { email: "Priya@Example.com", password: "correct-horse-1", workspaceName: "Acme Support", workspaceAddress: "acme", timezone: "Europe/Berlin", dataRegion: "eu" };

describe("signUpOwner", () => {
  it("makes the unfinished sign-up, and holds its subdomain under the same ID", async () => {
    const result = await signUpOwner({ regionDbs, main, mailer }, valid);
    expect(result).toMatchObject({ ok: true, email: "priya@example.com", workspaceSlug: "acme" });

    const [signUp] = await db.select().from(unfinishedSignUp);
    expect(signUp).toMatchObject({ email: "priya@example.com", workspaceName: "Acme Support", timezone: "Europe/Berlin", emailChanges: 0 });
    expect(await main.select().from(workspaceList)).toMatchObject([{ id: signUp.id, slug: "acme" }]);
    expect(result).toMatchObject({ workspaceId: signUp.id });
  });

  it("keeps the password only as a hash", async () => {
    await signUpOwner({ regionDbs, main, mailer }, valid);
    expect(JSON.stringify(await db.select().from(unfinishedSignUp))).not.toContain(valid.password);
  });

  it("writes nothing to Better Auth's old tables in the region database (#216)", async () => {
    await signUpOwner({ regionDbs, main, mailer }, valid);
    for (const table of [user, account, session, verification]) expect(await db.$count(table)).toBe(0);
  });

  // UTC and its other names are not a place, so they are never saved, whatever is sent.
  it.each(["Mars/Olympus_Mons", "+01:00", "UTC", "Etc/UTC", "utc", "GMT", "Etc/GMT+5", "Zulu", ""])("refuses %j as a timezone, and creates nothing", async (timezone) => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { ...valid, timezone });
    expect(result).toEqual({ ok: false, fieldErrors: { timezone: "Choose a timezone from the list" } });
    expect(await main.select().from(workspaceList)).toHaveLength(0);
  });

  it.each(["eu", "uk"])("saves the chosen data region %j on the workspace (#94)", async (dataRegion) => {
    await signUpOwner({ regionDbs, main, mailer }, { ...valid, dataRegion });
    const [workspace] = await main.select({ dataRegion: workspaceList.dataRegion }).from(workspaceList).where(eq(workspaceList.slug, "acme"));
    expect(workspace).toEqual({ dataRegion });
  });

  it.each(["us", "UK", "London", "eu ", ""])("refuses %j as a data region, and creates nothing (#94)", async (dataRegion) => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { ...valid, dataRegion });
    expect(result).toEqual({ ok: false, fieldErrors: { dataRegion: "Choose a data region from the list" } });
    expect(await main.select().from(workspaceList)).toHaveLength(0);
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
  });

  it("lets the new owner sign in with the same password once verified", async () => {
    const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
    const owner = await verifiedOwner({ regionDbs, main, workspaces, mailer }, valid);
    const signedIn = await owner.auth.api.signInEmail({ body: { email: "priya@example.com", password: valid.password } });
    expect(signedIn.user.email).toBe("priya@example.com");
  });

  it("refuses an address another workspace has, and makes no sign-up", async () => {
    await signUpOwner({ regionDbs, main, mailer }, valid);
    const second = await signUpOwner({ regionDbs, main, mailer }, { ...valid, email: "tom@example.com" });
    expect(second).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
    expect(await db.select().from(unfinishedSignUp).where(eq(unfinishedSignUp.email, "tom@example.com"))).toHaveLength(0);
  });

  it("gives an address two people race for to exactly one of them", async () => {
    const results = await Promise.all([
      signUpOwner({ regionDbs, main, mailer }, { ...valid, email: "tom@example.com" }),
      signUpOwner({ regionDbs, main, mailer }, { ...valid, email: "ana@example.com" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } }]);
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(1);
    expect(await main.select().from(workspaceList)).toHaveLength(1);
  });

  it("refuses an address that breaks the rules", async () => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { ...valid, workspaceAddress: "support" });
    expect(result).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is reserved" } });
  });

  it("refuses a 9-character password, and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { ...valid, password: "nine-char" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: "Use at least 10 characters" } });
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
  });

  it("accepts a 10-character password", async () => {
    expect(await signUpOwner({ regionDbs, main, mailer }, { ...valid, password: "ten-chars!" })).toMatchObject({ ok: true });
  });

  // "password1234" is on the fixed leaked list that stands in for Have I Been Pwned outside production.
  const LEAKED = "This password has appeared in a data breach. Choose a different password";

  it("refuses a leaked password, and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { ...valid, password: "password1234" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
    expect(await main.select().from(workspaceList)).toHaveLength(0);
  });

  it("refuses a leaked password the same way when the email already has a sign-up", async () => {
    await signUpOwner({ regionDbs, main, mailer }, valid);
    const again = await signUpOwner({ regionDbs, main, mailer }, { ...valid, workspaceAddress: "acme-two", password: "password1234" });
    expect(again).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
  });

  it("still signs up when the leaked-password service is down, with the length rule only", async () => {
    const down = (async () => new Response("down", { status: 503 })) as typeof fetch;
    expect(await signUpOwner({ regionDbs, main, mailer, leakedPasswords: pwnedPasswords({ fetch: down }) }, { ...valid, password: "password1234" })).toMatchObject({ ok: true });
  });

  it("explains each bad field and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, mailer }, { email: "not-an-email", password: "short", workspaceName: " ", workspaceAddress: "a", timezone: "", dataRegion: "" });
    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address",
        password: "Use at least 10 characters",
        workspaceName: "Enter your workspace name",
        workspaceAddress: "Use at least 3 characters",
        timezone: "Choose a timezone from the list",
        dataRegion: "Choose a data region from the list",
      },
    });
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
  });
});

describe("an email that already has a sign-up or a workspace (#216)", () => {
  const emails = async () => (await readCapturedEmails(emailDir)).map((m) => [m.to, m.subject]);
  const again = { ...valid, workspaceAddress: "acme-two", password: "battery-staple-2" };
  const link = ["priya@example.com", "Confirm your email address"];

  it("makes another sign-up, with the usual email, even within a minute of the first", async () => {
    const first = await signUpOwner({ regionDbs, main, mailer }, valid);
    const second = await signUpOwner({ regionDbs, main, mailer }, again);
    expect(second).toMatchObject({ ok: true, email: "priya@example.com", workspaceSlug: "acme-two" });
    expect(second).not.toMatchObject({ workspaceId: first.ok && first.workspaceId });
    expect(await db.$count(unfinishedSignUp)).toBe(2);
    expect(await emails()).toEqual([link, link]);
  });

  it("does the same when the first is verified", async () => {
    const workspaces = createWorkspaceDirectory({ main, servers: { eu: memoryServer() } });
    await verifiedOwner({ regionDbs, main, workspaces, mailer }, valid);
    expect(await signUpOwner({ regionDbs, main, mailer }, again)).toMatchObject({ ok: true, workspaceSlug: "acme-two" });
    expect(await emails()).toEqual([link, link]);
  });

  it("shares the address's 3 emails a day: a 4th sign-up is made, and its email waits", async () => {
    for (const workspaceAddress of ["one", "two", "three", "four"]) {
      expect(await signUpOwner({ regionDbs, main, mailer }, { ...valid, workspaceAddress })).toMatchObject({ ok: true });
    }
    expect(await db.$count(unfinishedSignUp)).toBe(4);
    expect(await emails()).toHaveLength(3);
  });
});

it("stands when its email can't be sent, so the holding page can send it again", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const down: Mailer = { send: () => Promise.reject(new Error("Mail service down")) };
  expect(await signUpOwner({ regionDbs, main, mailer: down }, valid)).toMatchObject({ ok: true });
  expect(await db.$count(unfinishedSignUp)).toBe(1);
  // The log names the sign-up, never the address.
  expect(error).toHaveBeenCalledOnce();
  expect(JSON.stringify(error.mock.calls)).not.toContain("priya");
  error.mockRestore();
});
