// Settings, Workspace (#140, baseline §1g, §1k) against a real Postgres (PGlite, in memory). No mocks.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { organization } from "@/db/schema";
import { saveWorkspaceSettings, workspaceSettings } from "./workspace-settings";

let db: Db;

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  await db.insert(organization).values([
    { id: "w1", name: "Acme", slug: "acme", timezone: "Europe/London", dataRegion: "uk", teamSize: "2-5" },
    { id: "w2", name: "Bolt", slug: "bolt", timezone: "Europe/Paris", dataRegion: "eu" },
  ]);
});

const as = (role: string, id = "w1") => ({ staff: { role }, workspace: { id } });
const owner = as("owner");

const row = async (id: string) => (await db.select().from(organization).where(eq(organization.id, id)))[0];

describe("opening the Workspace page", () => {
  it("shows the owner their own workspace's name, subdomain, data region and timezone", async () => {
    expect(await workspaceSettings(db, owner)).toEqual({ name: "Acme", subdomain: "acme", dataRegion: "uk", timezone: "Europe/London" });
  });

  it("shows no timezone for a workspace from before sign-up asked for one", async () => {
    await db.update(organization).set({ timezone: null }).where(eq(organization.id, "w1"));
    expect(await workspaceSettings(db, owner)).toMatchObject({ timezone: "" });
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s", async (role) => {
    expect(await workspaceSettings(db, as(role))).toBeNull();
  });
});

/** The owner has pressed Proceed: the sender name may change with the workspace's. */
const renameSender = { renameSender: true };

describe("saving the Workspace page", () => {
  it("saves the trimmed name and the timezone, and nothing else", async () => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(db, owner, { workspaceName: "  Acme Help ", timezone: "America/New_York" }, renameSender)).toEqual({
      ok: true,
      saved: { workspaceName: "Acme Help", timezone: "America/New_York" },
    });
    expect(await row("w1")).toEqual({ ...before, name: "Acme Help", timezone: "America/New_York" });
  });

  it("never touches another workspace", async () => {
    const before = await row("w2");
    await saveWorkspaceSettings(db, owner, { workspaceName: "Acme Help", timezone: "Asia/Tokyo" }, renameSender);
    expect(await row("w2")).toEqual(before);
  });

  it("allows 2 to 60 characters in the name, after trimming", async () => {
    const save = (workspaceName: string) => saveWorkspaceSettings(db, owner, { workspaceName, timezone: "Europe/London" }, renameSender);
    expect(await save(" a ")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
    expect(await save("")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
    expect(await save("a".repeat(61))).toEqual({ ok: false, fieldErrors: { workspaceName: "Use 60 characters or fewer" } });
    expect((await row("w1")).name).toBe("Acme");
    expect(await save("ab")).toMatchObject({ ok: true });
    expect(await save("a".repeat(60))).toMatchObject({ ok: true });
  });

  it("refuses a timezone that isn't a place, together with any name error, and saves nothing", async () => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(db, owner, { workspaceName: "", timezone: "UTC" })).toEqual({
      ok: false,
      fieldErrors: { workspaceName: "Enter your workspace name", timezone: "Choose a timezone from the list" },
    });
    expect(await saveWorkspaceSettings(db, owner, { workspaceName: "New name", timezone: "" })).toEqual({
      ok: false,
      fieldErrors: { timezone: "Choose a timezone from the list" },
    });
    expect(await row("w1")).toEqual(before);
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s, and saves nothing", async (role) => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(db, as(role), { workspaceName: "Mine now", timezone: "Asia/Tokyo" })).toBeNull();
    expect(await row("w1")).toEqual(before);
  });
});

describe("a new workspace name, when the sender name is made from it (#153)", () => {
  const rename = (workspaceName: string, options?: { renameSender: boolean }) =>
    saveWorkspaceSettings(db, owner, { workspaceName, timezone: "Asia/Tokyo" }, options);

  it("asks first, with both sender names, and saves nothing", async () => {
    const before = await row("w1");
    expect(await rename("  Bolt ")).toEqual({ ok: false, fieldErrors: {}, senderNameChange: { from: "Acme Support", to: "Bolt Support" } });
    expect(await row("w1")).toEqual(before);
  });

  it("saves once the owner proceeds, and the sender name follows", async () => {
    expect(await rename("Bolt", renameSender)).toEqual({ ok: true, saved: { workspaceName: "Bolt", timezone: "Asia/Tokyo" } });
    expect(await row("w1")).toMatchObject({ name: "Bolt", timezone: "Asia/Tokyo", senderName: null });
  });

  it("doesn't ask when only the timezone changes", async () => {
    expect(await rename(" Acme ")).toEqual({ ok: true, saved: { workspaceName: "Acme", timezone: "Asia/Tokyo" } });
  });

  it("doesn't ask when the owner typed their own sender name, which stays", async () => {
    await db.update(organization).set({ senderName: "Acme Customer Care" }).where(eq(organization.id, "w1"));
    expect(await rename("Bolt")).toMatchObject({ ok: true });
    expect(await row("w1")).toMatchObject({ name: "Bolt", senderName: "Acme Customer Care" });
  });

  it("shows a field's error before it asks", async () => {
    expect(await rename("x")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
  });
});
