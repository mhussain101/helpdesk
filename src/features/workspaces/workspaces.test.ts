// Workspace databases through the real sign-up, verification and sign-in (#75): PGlite in memory for the accounts
// database and for each workspace database, and the file-capturing mailer.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { organization, subdomainChange, user, workspaceDatabase } from "@/db/schema";
import { workspaceIdentity } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type DatabaseServer, type WorkspaceDirectory } from "@/db/workspaces";
import { deleteUnfinishedSignUps } from "@/features/auth/daily-cleanup";
import { signUpOwner } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { saveEmailSettings } from "@/features/settings/email-settings";
import { saveWorkspaceSettings } from "@/features/settings/workspace-settings";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { findPublicWorkspace, openStaffWorkspace, settingsOf, userWorkspace } from "./workspaces";

let db: Db;
let auth: Auth;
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
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createAuth(db, { mailer, nextjs: false });
  eu = memoryServer();
  uk = memoryServer();
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu, uk } });
});
afterEach(() => vi.useRealTimers());

async function signUp(email: string, workspaceAddress: string, dataRegion = "eu", { name = workspaceAddress, timezone = "Europe/London" } = {}) {
  const result = await signUpOwner(
    { auth, db, mailer },
    { email, password, workspaceName: name, workspaceAddress, timezone, dataRegion },
  );
  if (!result.ok) throw new Error("sign-up failed");
  const mail = (await readCapturedEmails(emailDir)).filter((m) => m.to === email).at(-1)!;
  const token = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  const [membership] = await db.select({ id: organization.id }).from(organization).where(eq(organization.slug, workspaceAddress));
  return { ...result, token, workspaceId: membership.id };
}

/** The signed-in person a page would see: their session's user and workspace. */
async function signedIn(email: string) {
  const { headers } = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
  const token = headers.getSetCookie().find((c) => c.includes("session_token="))!;
  const session = (await auth.api.getSession({ headers: new Headers({ cookie: token.split(";")[0] }) }))!;
  return {
    id: session.user.id,
    email: session.user.email,
    firstName: null,
    surname: null,
    workspace: await userWorkspace(db, session.user.id),
  };
}

const mapRows = () => db.select().from(workspaceDatabase);

async function identityOf(staff: Awaited<ReturnType<typeof openStaffWorkspace>>) {
  const [row] = await staff.db.select().from(workspaceIdentity);
  return row.workspaceId;
}

describe("verifying the email", () => {
  it("makes exactly one workspace database, in EU, and verifying again changes nothing", async () => {
    const owner = await signUp("priya@example.com", "acme");
    expect(await verifyLink({ auth, db, workspaces }, { token: owner.token, secret: owner.pendingSecret })).toMatchObject({
      status: "hand-over",
    });

    const rows = await mapRows();
    expect(rows).toMatchObject([{ workspaceId: owner.workspaceId, region: "eu" }]);
    expect(eu.databaseNames()).toEqual([rows[0].databaseName]);

    await verifyLink({ auth, db, workspaces }, { token: owner.token });
    await Promise.all([verifyLink({ auth, db, workspaces }, { token: owner.token }), verifyLink({ auth, db, workspaces }, { token: owner.token })]);
    expect(await mapRows()).toEqual(rows);
    expect(eu.created).toBe(1);
  });

  it("makes the database on the UK connection when UK was chosen, with nothing in EU, and opens it there (#94)", async () => {
    const owner = await signUp("priya@example.com", "acme", "uk");
    await verifyLink({ auth, db, workspaces }, { token: owner.token, secret: owner.pendingSecret });

    const rows = await mapRows();
    expect(rows).toMatchObject([{ workspaceId: owner.workspaceId, region: "uk" }]);
    expect(uk.databaseNames()).toEqual([rows[0].databaseName]);
    expect(eu.databaseNames()).toEqual([]);
    expect(await identityOf(await openStaffWorkspace(workspaces, await signedIn("priya@example.com")))).toBe(owner.workspaceId);
  });

  it("still counts when the database can't be made, and the first use makes it", async () => {
    const owner = await signUp("priya@example.com", "acme");
    const down: DatabaseServer = { ...eu, createDatabase: () => Promise.reject(new Error("Neon is down")) };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await verifyLink(
      { auth, db, workspaces: createWorkspaceDirectory({ accounts: db, servers: { eu: down } }) },
      { token: owner.token, secret: owner.pendingSecret },
    );

    expect(result.status).toBe("hand-over");
    const [row] = await db.select().from(user).where(eq(user.id, owner.userId));
    expect(row.emailVerified).toBe(true);
    expect(await mapRows()).toEqual([]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("first use"), owner.workspaceId, expect.stringContaining("Neon is down"));

    const staff = await openStaffWorkspace(workspaces, await signedIn("priya@example.com"));
    expect(await identityOf(staff)).toBe(owner.workspaceId);
    expect(await mapRows()).toMatchObject([{ workspaceId: owner.workspaceId, region: "eu" }]);
  });
});

describe("a workspace's name and settings (#214)", () => {
  it("move into its own database when its email is verified, and leave the shared one", async () => {
    const owner = await signUp("priya@example.com", "acme", "uk", { name: "Acme Ltd", timezone: "Europe/Berlin" });
    const shared = async () => (await db.select().from(organization).where(eq(organization.id, owner.workspaceId)))[0];
    expect(await shared()).toMatchObject({ name: "Acme Ltd", timezone: "Europe/Berlin" });

    await verifyLink({ auth, db, workspaces }, { token: owner.token });

    const staff = await openStaffWorkspace(workspaces, await signedIn("priya@example.com"));
    expect(await settingsOf(staff.db)).toEqual({
      name: "Acme Ltd",
      timezone: "Europe/Berlin",
      teamSize: null,
      senderName: null,
      poweredByOnEmails: true,
    });
    expect(staff.workspace).toMatchObject({ name: "Acme Ltd", slug: "acme", timezone: "Europe/Berlin" });
    expect(await shared()).toMatchObject({ name: null, timezone: null, slug: "acme", dataRegion: "uk" });
  });

  it("are each workspace's own: a change in one shows to its staff and customers, and never in the other", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ auth, db, workspaces }, { token: a.token });
    await verifyLink({ auth, db, workspaces }, { token: b.token });
    const priya = await openStaffWorkspace(workspaces, await signedIn("priya@example.com"));

    await saveWorkspaceSettings(priya, { workspaceName: "Acme Help", timezone: "Asia/Tokyo" }, { renameSender: true });
    await saveEmailSettings(priya, { senderName: "Acme Care", poweredByOnEmails: false });

    const changed = { name: "Acme Help", senderName: "Acme Care", poweredByOnEmails: false };
    expect((await openStaffWorkspace(workspaces, await signedIn("priya@example.com"))).workspace).toMatchObject({ ...changed, timezone: "Asia/Tokyo" });
    expect((await findPublicWorkspace({ db, workspaces }, "acme"))!.workspace).toMatchObject(changed);
    const untouched = { name: "bolt", senderName: null, poweredByOnEmails: true };
    expect((await openStaffWorkspace(workspaces, await signedIn("sam@example.com"))).workspace).toMatchObject({ ...untouched, timezone: "Europe/London" });
    expect((await findPublicWorkspace({ db, workspaces }, "bolt"))!.workspace).toMatchObject(untouched);
  });
});

describe("an unfinished sign-up", () => {
  it("has no workspace database, and the daily cleanup still deletes it after 7 days", async () => {
    const pending = await signUp("priya@example.com", "acme");
    expect(await mapRows()).toEqual([]);
    expect(eu.databaseNames()).toEqual([]);

    vi.setSystemTime(new Date(start.getTime() + 7 * DAY + 1));
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect(await db.select().from(organization).where(eq(organization.id, pending.workspaceId))).toEqual([]);
    expect(eu.databaseNames()).toEqual([]);
  });
});

describe("workspace routing", () => {
  it("takes each signed-in person only to their own workspace's database", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ auth, db, workspaces }, { token: a.token });
    await verifyLink({ auth, db, workspaces }, { token: b.token });

    const priya = await openStaffWorkspace(workspaces, await signedIn("priya@example.com"));
    const sam = await openStaffWorkspace(workspaces, await signedIn("sam@example.com"));

    expect(priya).toMatchObject({ staff: { email: "priya@example.com", role: "owner" }, workspace: { id: a.workspaceId, slug: "acme" } });
    expect(await identityOf(priya)).toBe(a.workspaceId);
    expect(sam).toMatchObject({ staff: { email: "sam@example.com", role: "owner" }, workspace: { id: b.workspaceId, slug: "bolt" } });
    expect(await identityOf(sam)).toBe(b.workspaceId);
    expect(priya.db).not.toBe(sam.db);
  });

  it("refuses a signed-in person with no workspace", async () => {
    await expect(openStaffWorkspace(workspaces, { id: "x", email: "x@example.com", firstName: null, surname: null, workspace: null }),
    ).rejects.toThrow(/no workspace/);
  });
});

describe("the public way in, for a visitor with no staff session (#141)", () => {
  it("gives only the subdomain's own workspace: its name, and its database", async () => {
    const a = await signUp("priya@example.com", "acme");
    const b = await signUp("sam@example.com", "bolt");
    await verifyLink({ auth, db, workspaces }, { token: a.token });
    await verifyLink({ auth, db, workspaces }, { token: b.token });

    const acme = (await findPublicWorkspace({ db, workspaces }, "acme"))!;
    const bolt = (await findPublicWorkspace({ db, workspaces }, "bolt"))!;

    expect(acme.workspace).toEqual({ id: a.workspaceId, name: "acme", slug: "acme", senderName: null, poweredByOnEmails: true });
    expect(bolt.workspace).toEqual({ id: b.workspaceId, name: "bolt", slug: "bolt", senderName: null, poweredByOnEmails: true });
    const identity = async (found: typeof acme) => (await found.db.select().from(workspaceIdentity)).map((r) => r.workspaceId);
    expect(await identity(acme)).toEqual([a.workspaceId]);
    expect(await identity(bolt)).toEqual([b.workspaceId]);
  });

  it("finds nothing at an unknown or reserved subdomain", async () => {
    expect(await findPublicWorkspace({ db, workspaces }, "nobody")).toBeNull();
    expect(await findPublicWorkspace({ db, workspaces }, "admin")).toBeNull();
  });

  it("finds nothing at an unfinished sign-up's subdomain until its email is verified, and makes it no database", async () => {
    const owner = await signUp("priya@example.com", "acme");
    expect(await findPublicWorkspace({ db, workspaces }, "acme")).toBeNull();
    expect(eu.databaseNames()).toEqual([]);

    await verifyLink({ auth, db, workspaces }, { token: owner.token });
    expect(await findPublicWorkspace({ db, workspaces }, "acme")).toMatchObject({ workspace: { id: owner.workspaceId } });
  });

  it("finds nothing at a subdomain held by a sign-up whose email already has an account (#44)", async () => {
    const owner = await signUp("priya@example.com", "acme");
    await verifyLink({ auth, db, workspaces }, { token: owner.token });
    await signUp("priya@example.com", "bolt");
    expect(await findPublicWorkspace({ db, workspaces }, "bolt")).toBeNull();
  });

  it("finds the workspace at the subdomain it left, for 90 days, so a form opened before the change can still be sent (#152)", async () => {
    const owner = await signUp("priya@example.com", "acme");
    await verifyLink({ auth, db, workspaces }, { token: owner.token });
    await db.update(organization).set({ slug: "acme-help" }).where(eq(organization.id, owner.workspaceId));
    await db.insert(subdomainChange).values({ workspaceId: owner.workspaceId, oldSubdomain: "acme", changedAt: start });

    for (const subdomain of ["acme", "acme-help"]) {
      expect(await findPublicWorkspace({ db, workspaces }, subdomain)).toMatchObject({ workspace: { id: owner.workspaceId, slug: "acme-help" } });
    }
    vi.setSystemTime(new Date(start.getTime() + 90 * DAY));
    expect(await findPublicWorkspace({ db, workspaces }, "acme")).toBeNull();
  });
});
