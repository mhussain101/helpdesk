// Settings, Workspace (#140, baseline §1g, §1k) against real Postgres (PGlite, in memory): the accounts database and
// each workspace's own. No mocks.
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { settings } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { settingsOf } from "@/features/workspaces/workspaces";
import { makeWorkspace } from "@/test/workspaces";
import { saveWorkspaceSettings, workspaceSettings } from "./workspace-settings";

let accounts: Db;
let workspaces: WorkspaceDirectory;
let owner: Awaited<ReturnType<typeof as>>;

beforeEach(async () => {
  accounts = await createPgliteDb("memory://");
  workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer(), uk: memoryServer() } });
  await makeWorkspace({ accounts, workspaces }, { id: "w1", name: "Acme", slug: "acme", timezone: "Europe/London", dataRegion: "uk" });
  await makeWorkspace({ accounts, workspaces }, { id: "w2", name: "Bolt", slug: "bolt", timezone: "Europe/Paris", dataRegion: "eu" });
  owner = await as("owner");
  await owner.db.update(settings).set({ teamSize: "2-5" });
});

const as = async (role: string) => ({ staff: { role }, workspace: { id: "w1" }, db: await workspaces.open("w1") });

const row = async (id: string) => settingsOf(await workspaces.open(id));

describe("opening the Workspace page", () => {
  it("shows the owner their own workspace's name, subdomain, data region and timezone", async () => {
    expect(await workspaceSettings(accounts, owner)).toEqual({ name: "Acme", subdomain: "acme", dataRegion: "uk", timezone: "Europe/London" });
  });

  it("shows no timezone for a workspace from before sign-up asked for one", async () => {
    await owner.db.update(settings).set({ timezone: null });
    expect(await workspaceSettings(accounts, owner)).toMatchObject({ timezone: "" });
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s", async (role) => {
    expect(await workspaceSettings(accounts, await as(role))).toBeNull();
  });
});

/** The owner has pressed Proceed: the sender name may change with the workspace's. */
const renameSender = { renameSender: true };

describe("saving the Workspace page", () => {
  it("saves the trimmed name and the timezone, and nothing else", async () => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(owner, { workspaceName: "  Acme Help ", timezone: "America/New_York" }, renameSender)).toEqual({
      ok: true,
      saved: { workspaceName: "Acme Help", timezone: "America/New_York" },
    });
    expect(await row("w1")).toEqual({ ...before, name: "Acme Help", timezone: "America/New_York" });
  });

  it("never touches another workspace", async () => {
    const before = await row("w2");
    await saveWorkspaceSettings(owner, { workspaceName: "Acme Help", timezone: "Asia/Tokyo" }, renameSender);
    expect(await row("w2")).toEqual(before);
  });

  it("allows 2 to 60 characters in the name, after trimming", async () => {
    const save = (workspaceName: string) => saveWorkspaceSettings(owner, { workspaceName, timezone: "Europe/London" }, renameSender);
    expect(await save(" a ")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
    expect(await save("")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
    expect(await save("a".repeat(61))).toEqual({ ok: false, fieldErrors: { workspaceName: "Use 60 characters or fewer" } });
    expect((await row("w1")).name).toBe("Acme");
    expect(await save("ab")).toMatchObject({ ok: true });
    expect(await save("a".repeat(60))).toMatchObject({ ok: true });
  });

  it("refuses a timezone that isn't a place, together with any name error, and saves nothing", async () => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(owner, { workspaceName: "", timezone: "UTC" })).toEqual({
      ok: false,
      fieldErrors: { workspaceName: "Enter your workspace name", timezone: "Choose a timezone from the list" },
    });
    expect(await saveWorkspaceSettings(owner, { workspaceName: "New name", timezone: "" })).toEqual({
      ok: false,
      fieldErrors: { timezone: "Choose a timezone from the list" },
    });
    expect(await row("w1")).toEqual(before);
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s, and saves nothing", async (role) => {
    const before = await row("w1");
    expect(await saveWorkspaceSettings(await as(role), { workspaceName: "Mine now", timezone: "Asia/Tokyo" })).toBeNull();
    expect(await row("w1")).toEqual(before);
  });
});

describe("a new workspace name, when the sender name is made from it (#153)", () => {
  const rename = (workspaceName: string, options?: { renameSender: boolean }) =>
    saveWorkspaceSettings(owner, { workspaceName, timezone: "Asia/Tokyo" }, options);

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
    await owner.db.update(settings).set({ senderName: "Acme Customer Care" });
    expect(await rename("Bolt")).toMatchObject({ ok: true });
    expect(await row("w1")).toMatchObject({ name: "Bolt", senderName: "Acme Customer Care" });
  });

  it("shows a field's error before it asks", async () => {
    expect(await rename("x")).toEqual({ ok: false, fieldErrors: { workspaceName: "Enter your workspace name" } });
  });
});
