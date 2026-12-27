// Workspace databases through the real sign-up and verification (#75): PGlite in memory for the accounts
// database and for each workspace database, and the file-capturing mailer.
import { eq, isNotNull } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteMainDb, type MainDb, type RegionDb, type RegionDbs } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/main-schema";
import { unfinishedSignUp } from "@/db/schema";
import { user, workspaceIdentity } from "@/db/workspace-schema";
import { createWorkspaceDirectory, databaseNameFor, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { cleanUpRegions } from "@/features/auth/daily-cleanup";
import { signUpOwner } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { saveEmailSettings } from "@/features/settings/email-settings";
import { saveWorkspaceSettings } from "@/features/settings/workspace-settings";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { memoryRegionDbs } from "@/test/region-dbs";
import { findPublicWorkspace, findWorkspace, openStaffWorkspace, settingsOf } from "./workspaces";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let mailer: Mailer;
let emailDir: string;
let eu: ReturnType<typeof memoryServer>;
let uk: ReturnType<typeof memoryServer>;
let workspaces: WorkspaceDirectory;

const start = new Date("2026-12-22T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const password = "correct-horse-1";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  regionDbs = memoryRegionDbs();
  db = await regionDbs("eu");
  main = await createPgliteMainDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  eu = memoryServer();
  uk = memoryServer();
  workspaces = createWorkspaceDirectory({ main, servers: { eu, uk } });
});
afterEach(() => vi.useRealTimers());

async function signUp(email: string, workspaceAddress: string, dataRegion = "eu", { name = workspaceAddress, timezone = "Europe/London" } = {}) {
  const result = await signUpOwner(
    { regionDbs, main, mailer },
    { email, password, workspaceName: name, workspaceAddress, timezone, dataRegion },
  );
  if (!result.ok) throw new Error("sign-up failed");
  const mail = (await readCapturedEmails(emailDir)).filter((m) => m.to === email).at(-1)!;
  const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  return { ...result, token };
}

/** The staff member with this email, at this subdomain, as requireWorkspace() gives them. */
async function staffAt(subdomain: string, email: string) {
  const workspace = (await findWorkspace({ main, workspaces }, subdomain))!;
  const [found] = await workspace.db.select().from(user).where(eq(user.email, email));
  const { id, role, firstName, surname } = found;
  return openStaffWorkspace({ id, email, role, firstName, surname, workspace });
}

/** Every workspace that has a database. */
const mapRows = () =>
  main
    .select({ workspaceId: workspaceList.id, region: workspaceList.dataRegion, databaseName: workspaceList.databaseName })
    .from(workspaceList)
    .where(isNotNull(workspaceList.databaseName));

async function identityOf(staff: Awaited<ReturnType<typeof openStaffWorkspace>>) {
  const [row] = await staff.db.select().from(workspaceIdentity);
  return row.workspaceId;
}

describe("verifying the email", () => {
  it("makes exactly one workspace database, in EU, and verifying again changes nothing", async () => {
    const owner = await signUp("priya@example.com", "acme");
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token, cookie: owner.pendingCookie })).toMatchObject({
      status: "hand-over",
    });

    const rows = await mapRows();
    expect(rows).toMatchObject([{ workspaceId: owner.workspaceId, region: "eu" }]);
    expect(eu.databaseNames()).toEqual([rows[0].databaseName]);

    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token });
    await Promise.all([verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token }), verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token })]);
    expect(await mapRows()).toEqual(rows);
    expect(eu.created).toBe(1);
  });

  it("makes the database on the UK connection when UK was chosen, with nothing in EU, and opens it there (#94)", async () => {
    const owner = await signUp("priya@example.com", "acme", "uk");
    await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token: owner.token, cookie: owner.pendingCookie });

    const rows = await mapRows();
    expect(rows).toMatchObject([{ workspaceId: owner.workspaceId, region: "uk" }]);
    expect(uk.databaseNames()).toEqual([rows[0].databaseName]);
    expect(eu.databaseNames()).toEqual([]);
    expect(await identityOf(await staffAt("acme", "priya@example.com"))).toBe(owner.workspaceId);
  });
});

describe("a workspace's name and settings (#214)", () => {
  it("move into its own database when its email is verified, and leave nothing of them in the region database", async () => {
    const owner = await signUp("priya@example.com", "acme", "uk", { name: "Acme Ltd", timezone: "Europe/Berlin" });
    const ukDb = await regionDbs("uk");
    expect(await ukDb.select().from(unfinishedSignUp)).toMatchObject([{ workspaceName: "Acme Ltd", timezone: "Europe/Berlin" }]);

    await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token: owner.token });

    const staff = await staffAt("acme", "priya@example.com");
    expect(await settingsOf(staff.db)).toEqual({
      name: "Acme Ltd",
      timezone: "Europe/Berlin",
      teamSize: null,
      senderName: null,
      poweredByOnEmails: true,
    });
    expect(staff.workspace).toMatchObject({ name: "Acme Ltd", slug: "acme", timezone: "Europe/Berlin" });
    expect(await ukDb.$count(unfinishedSignUp)).toBe(0);
    expect(await main.select().from(workspaceList)).toEqual([{ id: owner.workspaceId, slug: "acme", dataRegion: "uk", databaseName: databaseNameFor(owner.workspaceId), createdAt: expect.any(Date) }]);
  });

  it("are each workspace's own: a change in one shows to its staff and customers, and never in the other", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: a.token });
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: b.token });
    const priya = await staffAt("acme", "priya@example.com");

    await saveWorkspaceSettings(priya, { workspaceName: "Acme Help", timezone: "Asia/Tokyo" }, { renameSender: true });
    await saveEmailSettings(priya, { senderName: "Acme Care", poweredByOnEmails: false });

    const changed = { name: "Acme Help", senderName: "Acme Care", poweredByOnEmails: false };
    expect((await staffAt("acme", "priya@example.com")).workspace).toMatchObject({ ...changed, timezone: "Asia/Tokyo" });
    expect((await findPublicWorkspace({ main, workspaces }, "acme"))!.workspace).toMatchObject(changed);
    const untouched = { name: "bolt", senderName: null, poweredByOnEmails: true };
    expect((await staffAt("bolt", "sam@example.com")).workspace).toMatchObject({ ...untouched, timezone: "Europe/London" });
    expect((await findPublicWorkspace({ main, workspaces }, "bolt"))!.workspace).toMatchObject(untouched);
  });
});

describe("an unfinished sign-up", () => {
  it("has no workspace database, and the daily cleanup still deletes it after 7 days", async () => {
    const pending = await signUp("priya@example.com", "acme");
    expect(await mapRows()).toEqual([]);
    expect(eu.databaseNames()).toEqual([]);

    vi.setSystemTime(new Date(start.getTime() + 7 * DAY + 1));
    expect(await cleanUpRegions(regionDbs, main)).toEqual({ deletedSignUps: 1, failedRegions: 0 });
    expect(await main.select().from(workspaceList).where(eq(workspaceList.id, pending.workspaceId))).toEqual([]);
    expect(eu.databaseNames()).toEqual([]);
  });
});

describe("workspace routing", () => {
  it("takes each signed-in person only to their own workspace's database", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: a.token });
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: b.token });

    const priya = await staffAt("acme", "priya@example.com");
    const sam = await staffAt("bolt", "sam@example.com");

    expect(priya).toMatchObject({ staff: { email: "priya@example.com", role: "owner" }, workspace: { id: a.workspaceId, slug: "acme" } });
    expect(await identityOf(priya)).toBe(a.workspaceId);
    expect(sam).toMatchObject({ staff: { email: "sam@example.com", role: "owner" }, workspace: { id: b.workspaceId, slug: "bolt" } });
    expect(await identityOf(sam)).toBe(b.workspaceId);
    expect(priya.db).not.toBe(sam.db);
  });
});

describe("the public way in, for a visitor with no staff session (#141)", () => {
  it("gives only the subdomain's own workspace: its name, and its database", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: a.token });
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: b.token });

    const acme = (await findPublicWorkspace({ main, workspaces }, "acme"))!;
    const bolt = (await findPublicWorkspace({ main, workspaces }, "bolt"))!;

    expect(acme.workspace).toEqual({ id: a.workspaceId, name: "acme", slug: "acme", senderName: null, poweredByOnEmails: true });
    expect(bolt.workspace).toEqual({ id: b.workspaceId, name: "bolt", slug: "bolt", senderName: null, poweredByOnEmails: true });
    const identity = async (found: typeof acme) => (await found.db.select().from(workspaceIdentity)).map((r) => r.workspaceId);
    expect(await identity(acme)).toEqual([a.workspaceId]);
    expect(await identity(bolt)).toEqual([b.workspaceId]);
  });

  it("finds nothing at an unknown or reserved subdomain", async () => {
    expect(await findPublicWorkspace({ main, workspaces }, "nobody")).toBeNull();
    expect(await findPublicWorkspace({ main, workspaces }, "admin")).toBeNull();
  });

  it("finds nothing at an unfinished sign-up's subdomain until its email is verified, and makes it no database", async () => {
    const owner = await signUp("priya@example.com", "acme");
    expect(await findPublicWorkspace({ main, workspaces }, "acme")).toBeNull();
    expect(eu.databaseNames()).toEqual([]);

    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token });
    expect(await findPublicWorkspace({ main, workspaces }, "acme")).toMatchObject({ workspace: { id: owner.workspaceId } });
  });

  it("finds the workspace at the subdomain it left, for 90 days, so a form opened before the change can still be sent (#152)", async () => {
    const owner = await signUp("priya@example.com", "acme");
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: owner.token });
    await main.update(workspaceList).set({ slug: "acme-help" }).where(eq(workspaceList.id, owner.workspaceId));
    await main.insert(subdomainChange).values({ workspaceId: owner.workspaceId, oldSubdomain: "acme", changedAt: start });

    for (const subdomain of ["acme", "acme-help"]) {
      expect(await findPublicWorkspace({ main, workspaces }, subdomain)).toMatchObject({ workspace: { id: owner.workspaceId, slug: "acme-help" } });
    }
    vi.setSystemTime(new Date(start.getTime() + 90 * DAY));
    expect(await findPublicWorkspace({ main, workspaces }, "acme")).toBeNull();
  });
});
