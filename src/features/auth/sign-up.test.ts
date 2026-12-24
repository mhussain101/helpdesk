// Runs the real sign-up against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { pwnedPasswords } from "@/lib/leaked-passwords";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let emailDir: string;
let mailer: Mailer;

beforeEach(async () => {
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  db = await createPgliteDb("memory://");
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
});

const valid = { email: "Priya@Example.com", password: "correct-horse-1", workspaceName: "Acme Support", workspaceAddress: "acme", timezone: "Europe/Berlin", dataRegion: "eu" };

describe("signUpOwner", () => {
  it("creates the owner, their workspace, and makes them its owner", async () => {
    const result = await signUpOwner({ auth, db, mailer }, valid);
    expect(result).toMatchObject({ ok: true, workspaceSlug: "acme" });

    const [owner] = await db.select().from(user).where(eq(user.email, "priya@example.com"));
    expect(owner).toBeDefined();
    const memberships = await db
      .select({ role: member.role, name: organization.name })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(eq(member.userId, owner.id));
    expect(memberships).toEqual([{ role: "owner", name: "Acme Support" }]);
  });

  it("saves the chosen timezone on the workspace", async () => {
    await signUpOwner({ auth, db, mailer }, { ...valid, timezone: "America/New_York" });
    const [workspace] = await db.select({ timezone: organization.timezone }).from(organization).where(eq(organization.slug, "acme"));
    expect(workspace).toEqual({ timezone: "America/New_York" });
  });

  it("leaves a workspace made without one, such as those from before #8, with no timezone rather than UTC", async () => {
    await db.insert(organization).values({ id: "older", name: "Older", slug: "older" });
    const [workspace] = await db.select({ timezone: organization.timezone }).from(organization);
    expect(workspace).toEqual({ timezone: null });
  });

  // UTC and its other names are not a place, so they are never saved, whatever is sent.
  it.each(["Mars/Olympus_Mons", "+01:00", "UTC", "Etc/UTC", "utc", "GMT", "Etc/GMT+5", "Zulu", ""])("refuses %j as a timezone, and creates nothing", async (timezone) => {
    const result = await signUpOwner({ auth, db, mailer }, { ...valid, timezone });
    expect(result).toEqual({ ok: false, fieldErrors: { timezone: "Choose a timezone from the list" } });
    expect(await db.select().from(organization)).toHaveLength(0);
  });

  it.each(["eu", "uk"])("saves the chosen data region %j on the workspace (#94)", async (dataRegion) => {
    await signUpOwner({ auth, db, mailer }, { ...valid, dataRegion });
    const [workspace] = await db.select({ dataRegion: organization.dataRegion }).from(organization).where(eq(organization.slug, "acme"));
    expect(workspace).toEqual({ dataRegion });
  });

  it.each(["us", "UK", "London", "eu ", ""])("refuses %j as a data region, and creates nothing (#94)", async (dataRegion) => {
    const result = await signUpOwner({ auth, db, mailer }, { ...valid, dataRegion });
    expect(result).toEqual({ ok: false, fieldErrors: { dataRegion: "Choose a data region from the list" } });
    expect(await db.select().from(organization)).toHaveLength(0);
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("has a workspace made before sign-up asked in EU (#94)", async () => {
    await db.insert(organization).values({ id: "older", name: "Older", slug: "older" });
    const [workspace] = await db.select({ dataRegion: organization.dataRegion }).from(organization);
    expect(workspace).toEqual({ dataRegion: "eu" });
  });

  it("lets the new owner sign in with the same password once verified", async () => {
    await signUpOwner({ auth, db, mailer }, valid);
    await db.update(user).set({ emailVerified: true });
    const signedIn = await auth.api.signInEmail({ body: { email: "priya@example.com", password: valid.password } });
    expect(signedIn.user.email).toBe("priya@example.com");
  });

  it("refuses an address another workspace has, and creates no account", async () => {
    await signUpOwner({ auth, db, mailer }, valid);
    const second = await signUpOwner({ auth, db, mailer }, { ...valid, email: "tom@example.com" });
    expect(second).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
    expect(await db.select().from(user).where(eq(user.email, "tom@example.com"))).toHaveLength(0);
  });

  it("gives an address two people race for to exactly one of them", async () => {
    const results = await Promise.all([
      signUpOwner({ auth, db, mailer }, { ...valid, email: "tom@example.com" }),
      signUpOwner({ auth, db, mailer }, { ...valid, email: "ana@example.com" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } }]);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(organization)).toHaveLength(1);
  });

  it("refuses an address that breaks the rules", async () => {
    const result = await signUpOwner({ auth, db, mailer }, { ...valid, workspaceAddress: "support" });
    expect(result).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is reserved" } });
  });

  it("refuses a 9-character password, and creates nothing", async () => {
    const result = await signUpOwner({ auth, db, mailer }, { ...valid, password: "nine-char" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: "Use at least 10 characters" } });
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("accepts a 10-character password", async () => {
    expect(await signUpOwner({ auth, db, mailer }, { ...valid, password: "ten-chars!" })).toMatchObject({ ok: true });
  });

  // "password1234" is on the fixed leaked list that stands in for Have I Been Pwned outside production.
  const LEAKED = "This password has appeared in a data breach. Choose a different password";

  it("refuses a leaked password, and creates nothing", async () => {
    const result = await signUpOwner({ auth, db, mailer }, { ...valid, password: "password1234" });
    expect(result).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
    expect(await db.select().from(user)).toHaveLength(0);
    expect(await db.select().from(organization)).toHaveLength(0);
  });

  it("refuses a leaked password the same way when the email already has an account, so the answer reveals nothing (#6)", async () => {
    await signUpOwner({ auth, db, mailer }, valid);
    const again = await signUpOwner({ auth, db, mailer }, { ...valid, workspaceAddress: "acme-two", password: "password1234" });
    expect(again).toEqual({ ok: false, fieldErrors: { password: LEAKED } });
  });

  it("still signs up when the leaked-password service is down, with the length rule only", async () => {
    const down = (async () => new Response("down", { status: 503 })) as typeof fetch;
    const authWhileDown = createAuth(db, { mailer, nextjs: false, leakedPasswords: pwnedPasswords({ fetch: down }) });
    expect(await signUpOwner({ auth: authWhileDown, db, mailer }, { ...valid, password: "password1234" })).toMatchObject({ ok: true });
  });

  it("explains each bad field and creates nothing", async () => {
    const result = await signUpOwner({ auth, db, mailer }, { email: "not-an-email", password: "short", workspaceName: " ", workspaceAddress: "a", timezone: "", dataRegion: "" });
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
    expect(await db.select().from(user)).toHaveLength(0);
  });
});
