// Runs the real sign-up against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { unfinishedSignUp } from "@/db/schema";
import * as list from "@/db/workspace-list";
import type { WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner } from "@/test/workspaces";
import { pwnedPasswords } from "@/lib/leaked-passwords";
import { signUpOwner } from "./sign-up";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;
let chatNow: ChatNowMail;

beforeEach(async () => {
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  ({ main, regionDbs, workspaces } = await testDatabases());
  db = await regionDbs("eu");
  mailer = fileMailer(emailDir);
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});

const valid = { email: "Priya@Example.com", password: "correct-horse-1", workspaceName: "Acme Support", workspaceAddress: "acme", timezone: "Europe/Berlin", dataRegion: "eu" };

describe("signUpOwner", () => {
  it("makes the unfinished sign-up, and holds its subdomain under the same ID", async () => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, valid);
    expect(result).toMatchObject({ ok: true, email: "priya@example.com", workspaceSlug: "acme" });

    const [signUp] = await db.select().from(unfinishedSignUp);
    expect(signUp).toMatchObject({ email: "priya@example.com", workspaceName: "Acme Support", timezone: "Europe/Berlin", emailChanges: 0 });
    expect(await list.at(main, "acme")).toMatchObject({ held: { id: signUp.id } });
    expect(result).toMatchObject({ workspaceId: signUp.id });
  });

  it("keeps the password only as a hash", async () => {
    await signUpOwner({ regionDbs, main, chatNow }, valid);
    expect(JSON.stringify(await db.select().from(unfinishedSignUp))).not.toContain(valid.password);
  });

  // UTC and its other names are not a place, so they are never saved, whatever is sent.
  it.each(["Mars/Olympus_Mons", "+01:00", "UTC", "Etc/UTC", "utc", "GMT", "Etc/GMT+5", "Zulu", ""])("refuses %j as a timezone, and creates nothing", async (timezone) => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, timezone });
    expect(result).toEqual({ ok: false, fieldErrors: { timezone: "Choose a timezone from the list" } });
    expect(await list.isFree(main, "acme")).toBe(true);
  });

  it.each(["eu", "uk"])("saves the chosen data region %j on the workspace (#94)", async (dataRegion) => {
    await signUpOwner({ regionDbs, main, chatNow }, { ...valid, dataRegion });
    expect(await list.at(main, "acme")).toMatchObject({ held: { region: dataRegion } });
  });

  it.each(["us", "UK", "London", "eu ", ""])("refuses %j as a data region, and creates nothing (#94)", async (dataRegion) => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, dataRegion });
    expect(result).toEqual({ ok: false, fieldErrors: { dataRegion: "Choose a data region from the list" } });
    expect(await list.isFree(main, "acme")).toBe(true);
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
  });

  it("lets the new owner sign in with the same password once verified", async () => {
    const owner = await verifiedOwner({ regionDbs, main, workspaces, mailer }, valid);
    const signedIn = await owner.auth.api.signInEmail({ body: { email: "priya@example.com", password: valid.password } });
    expect(signedIn.user.email).toBe("priya@example.com");
  });

  it("refuses an address another workspace has, and makes no sign-up", async () => {
    await signUpOwner({ regionDbs, main, chatNow }, valid);
    const second = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, email: "tom@example.com" });
    expect(second).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
    expect(await db.select().from(unfinishedSignUp).where(eq(unfinishedSignUp.email, "tom@example.com"))).toHaveLength(0);
  });

  it("gives an address two people race for to exactly one of them", async () => {
    const results = await Promise.all([
      signUpOwner({ regionDbs, main, chatNow }, { ...valid, email: "tom@example.com" }),
      signUpOwner({ regionDbs, main, chatNow }, { ...valid, email: "ana@example.com" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } }]);
    const signUps = await db.select().from(unfinishedSignUp);
    expect(signUps).toHaveLength(1);
    expect(await list.at(main, "acme")).toMatchObject({ held: { id: signUps[0].id } });
  });

  it("refuses an address that breaks the rules", async () => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, workspaceAddress: "support" });
    expect(result).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is reserved" } });
  });

  it("refuses a 9-character password, and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, password: "nine-char" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: "Use at least 10 characters" } });
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
  });

  it("accepts a 10-character password", async () => {
    expect(await signUpOwner({ regionDbs, main, chatNow }, { ...valid, password: "ten-chars!" })).toMatchObject({ ok: true });
  });

  // "password1234" is on the fixed leaked list that stands in for Have I Been Pwned outside production.
  const LEAKED = "This password has appeared in a data breach. Choose a different password";

  it("refuses a leaked password, and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, password: "password1234" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
    expect(await db.select().from(unfinishedSignUp)).toHaveLength(0);
    expect(await list.isFree(main, "acme")).toBe(true);
  });

  it("refuses a leaked password the same way when the email already has a sign-up", async () => {
    await signUpOwner({ regionDbs, main, chatNow }, valid);
    const again = await signUpOwner({ regionDbs, main, chatNow }, { ...valid, workspaceAddress: "acme-two", password: "password1234" });
    expect(again).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
  });

  it("still signs up when the leaked-password service is down, with the length rule only", async () => {
    const down = (async () => new Response("down", { status: 503 })) as typeof fetch;
    expect(await signUpOwner({ regionDbs, main, chatNow, leakedPasswords: pwnedPasswords({ fetch: down }) }, { ...valid, password: "password1234" })).toMatchObject({ ok: true });
  });

  it("explains each bad field and creates nothing", async () => {
    const result = await signUpOwner({ regionDbs, main, chatNow }, { email: "not-an-email", password: "short", workspaceName: " ", workspaceAddress: "a", timezone: "", dataRegion: "" });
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

  it("accepts an email address copied with a space before or after it", async () => {
    expect(await signUpOwner({ regionDbs, main, chatNow }, { ...valid, email: " Priya@Example.com " })).toMatchObject({ ok: true, email: "priya@example.com" });
  });

  it("asks for a workspace name of at least 3 characters (#343)", async () => {
    const named = (workspaceName: string) => signUpOwner({ regionDbs, main, chatNow }, { ...valid, workspaceName });
    for (const tooShort of ["A", " Ab "]) {
      expect(await named(tooShort)).toEqual({ ok: false, fieldErrors: { workspaceName: "Use at least 3 characters" } });
    }
    expect(await named("Abc")).toMatchObject({ ok: true });
  });

  it("allows a password of 128 characters, and says so in plain words when it is longer", async () => {
    const withPassword = (password: string) => signUpOwner({ regionDbs, main, chatNow }, { ...valid, password });
    expect(await withPassword("a1".repeat(64) + "b")).toEqual({ ok: false, fieldErrors: { password: "Use 128 characters or fewer" } });
    expect(await withPassword("a1".repeat(64))).toMatchObject({ ok: true });
  });
});

describe("an email that already has a sign-up or a workspace (#216)", () => {
  const emails = async () => (await readCapturedEmails(emailDir)).map((m) => [m.to, m.subject]);
  const again = { ...valid, workspaceAddress: "acme-two", password: "battery-staple-2" };
  const link = ["priya@example.com", "Confirm your email address"];

  it("makes another sign-up, with the usual email, even within a minute of the first", async () => {
    const first = await signUpOwner({ regionDbs, main, chatNow }, valid);
    const second = await signUpOwner({ regionDbs, main, chatNow }, again);
    expect(second).toMatchObject({ ok: true, email: "priya@example.com", workspaceSlug: "acme-two" });
    expect(second).not.toMatchObject({ workspaceId: first.ok && first.workspaceId });
    expect(await db.$count(unfinishedSignUp)).toBe(2);
    expect(await emails()).toEqual([link, link]);
  });

  it("does the same when the first is verified", async () => {
    await verifiedOwner({ regionDbs, main, workspaces, mailer }, valid);
    expect(await signUpOwner({ regionDbs, main, chatNow }, again)).toMatchObject({ ok: true, workspaceSlug: "acme-two" });
    expect(await emails()).toEqual([link, link]);
  });

  it("shares the address's 3 emails a day: a 4th sign-up is made, and its email waits", async () => {
    for (const workspaceAddress of ["one", "two", "three", "four"]) {
      expect(await signUpOwner({ regionDbs, main, chatNow }, { ...valid, workspaceAddress })).toMatchObject({ ok: true });
    }
    expect(await db.$count(unfinishedSignUp)).toBe(4);
    expect(await emails()).toHaveLength(3);
  });
});

it("stands when its email can't be sent, so the holding page can send it again", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const down = testChatNowMail(regionDbs);
  down.failNext(Infinity);
  expect(await signUpOwner({ regionDbs, main, chatNow: down.chatNow }, valid)).toMatchObject({ ok: true });
  expect(await db.$count(unfinishedSignUp)).toBe(1);
  // The log names the sign-up, never the address.
  expect(error).toHaveBeenCalledOnce();
  expect(JSON.stringify(error.mock.calls)).not.toContain("priya");
  error.mockRestore();
});
