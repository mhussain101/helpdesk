// Daily cleanup (#47, D65, baseline §1b): unfinished sign-ups are deleted 7 days after their first submit, every
// expired session gets its idle sign-out row, and deleted tickets are erased after 30 days (#93). Real Postgres
// (PGlite, in memory), the file-capturing mailer and a fake clock, through the real sign-up, change-email, sign-in and
// ticket paths.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import {
  account,
  emailsSentToAddress,
  pendingVerification,
  user,
  verificationEmail,
  verifiedStaffEmail,
  workspaceList,
} from "@/db/schema";
import { customer, heldMessage, message, session, signInEvent, ticket, ticketEvent, user as staffLogin } from "@/db/workspace-schema";
import {
  createWorkspaceDirectory,
  databaseNameFor,
  memoryServer,
  type DatabaseServer,
  type WorkspaceDb,
  type WorkspaceDirectory,
} from "@/db/workspaces";
import { createTicket, deleteTicket, restoreTicket } from "@/features/tickets/tickets";
import { createSignUpAuth, type SignUpAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { makeWorkspace, verifiedOwner, type VerifiedOwner } from "@/test/workspaces";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { deleteUnfinishedSignUps, runDailyCleanup } from "./daily-cleanup";
import { closeEveryExpiredSession } from "./sign-in-audit";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";
import { pendingUser, verifyLink } from "./verification";

let db: Db;
let auth: SignUpAuth;
let eu: ReturnType<typeof memoryServer>;
let workspaces: WorkspaceDirectory;
let emailDir: string;
let mailer: Mailer;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createSignUpAuth(db, { mailer, nextjs: false });
  eu = memoryServer();
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu, uk: memoryServer() } });
});
afterEach(() => vi.useRealTimers());

const password = "correct-horse-1";
const deps = () => ({ auth, db, mailer });

async function signUp(email: string, workspaceAddress: string) {
  const result = await signUpOwner(deps(), { email, password, workspaceName: "Acme", workspaceAddress, timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error(`sign-up failed: ${JSON.stringify(result.fieldErrors)}`);
  return result;
}

const newOwner = (email: string, workspaceAddress: string) =>
  verifiedOwner({ accounts: db, workspaces, mailer }, { email, password, workspaceAddress });

/** The link in the newest "Confirm your email address" to this address. */
async function newestLink(to: string) {
  const mail = (await readCapturedEmails(emailDir)).filter((m) => m.to === to && m.subject === "Confirm your email address").at(-1)!;
  return { token: new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")! };
}

/** Whether a new sign-up can take this workspace address. */
async function addressIsFree(workspaceAddress: string): Promise<boolean> {
  const result = await signUpOwner(deps(), {
    email: `new-${workspaceAddress}@example.com`,
    password,
    workspaceName: "New",
    workspaceAddress,
    timezone: "Europe/London",
    dataRegion: "eu",
  });
  return result.ok;
}

/** Every row the cleanup should leave behind for this person and workspace address: none, once deleted. */
async function rowsOf(userId: string, email: string, workspaceAddress: string) {
  const [people, accounts, pending, links, sent, held] = await Promise.all([
    db.select().from(user).where(eq(user.id, userId)),
    db.select().from(account).where(eq(account.userId, userId)),
    db.select().from(pendingVerification).where(eq(pendingVerification.userId, userId)),
    db.select().from(verificationEmail).where(eq(verificationEmail.userId, userId)),
    db.select().from(emailsSentToAddress).where(eq(emailsSentToAddress.email, email)),
    db.select().from(workspaceList).where(eq(workspaceList.slug, workspaceAddress)),
  ]);
  return {
    people: people.length,
    accounts: accounts.length,
    pending: pending.length,
    links: links.length,
    sent: sent.length,
    workspaces: held.length,
  };
}

const none = { people: 0, accounts: 0, pending: 0, links: 0, sent: 0, workspaces: 0 };

describe("an unfinished sign-up", () => {
  it("is deleted 7 days after it was first submitted, with everything it left, and its address is freed", async () => {
    const email = "priya@example.com";
    const { userId } = await signUp(email, "acme");
    at(2 * MINUTE);
    await resendFromHoldingPage(deps(), { userId, existingAccount: false });
    expect(await rowsOf(userId, email, "acme")).toMatchObject({ people: 1, workspaces: 1, sent: 1, pending: 1 });

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);

    expect(await rowsOf(userId, email, "acme")).toEqual(none);
    expect(await addressIsFree("acme")).toBe(true);
  });

  it("survives until 7 days have passed, even if its address was changed and the email resent since", async () => {
    const { userId } = await signUp("priya@exmaple.com", "acme");
    at(6 * DAY);
    await changeEmail(deps(), { userId, existingAccount: false }, { email: "priya@example.com" });
    at(6 * DAY + 2 * MINUTE);
    await resendFromHoldingPage(deps(), { userId, existingAccount: false });

    at(7 * DAY - MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(0);
    expect(await rowsOf(userId, "priya@example.com", "acme")).toMatchObject({ people: 1, workspaces: 1 });

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect(await rowsOf(userId, "priya@example.com", "acme")).toEqual(none);
    // The address it changed away from has no record of its emails left either.
    expect(await db.select().from(emailsSentToAddress)).toEqual([]);
  });

  it("is never deleted once verified, nor is its workspace", async () => {
    const { db: own } = await newOwner("priya@example.com", "acme");
    at(30 * DAY);
    expect(await deleteUnfinishedSignUps(db)).toBe(0);
    expect(await db.$count(workspaceList, eq(workspaceList.slug, "acme"))).toBe(1);
    expect(await db.select({ email: verifiedStaffEmail.email }).from(verifiedStaffEmail)).toEqual([{ email: "priya@example.com" }]);
    expect(await own.select({ email: staffLogin.email }).from(staffLogin)).toEqual([{ email: "priya@example.com" }]);
  });

  it("leaves other people's sign-ups alone", async () => {
    const { userId: early } = await signUp("early@example.com", "early");
    at(3 * DAY);
    const { userId: late } = await signUp("late@example.com", "late");

    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect((await rowsOf(early, "early@example.com", "early")).people).toBe(0);
    expect(await rowsOf(late, "late@example.com", "late")).toMatchObject({ people: 1, workspaces: 1 });
  });
});

describe("a sign-up with an email that already had an unfinished one (#44)", () => {
  const known = "priya@example.com";

  async function keptForm() {
    const { userId: firstId } = await signUp(known, "priya-co");
    at(HOUR);
    const { pendingSecret } = await signUp(known, "acme");
    const person = await pendingUser(db, pendingSecret);
    if (!person?.keptFormId) throw new Error("no kept form");
    return { firstId, pendingSecret, person: { userId: person.id, existingAccount: true, keptFormId: person.keptFormId } };
  }

  it("frees its held address 7 days after it was submitted, when the first one was verified meanwhile (#215)", async () => {
    await keptForm();
    const { token } = await newestLink(known);
    expect(await verifyLink({ db, workspaces }, { token })).toMatchObject({ status: "verified", subdomain: "priya-co" });
    // Its form is the email's unfinished sign-up now, still counted from its own first submit.
    const [next] = await db.select().from(user);
    expect(next).toMatchObject({ email: known, createdAt: new Date(start.getTime() + HOUR) });

    at(HOUR + 7 * DAY - MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(0);
    at(HOUR + 7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect(await rowsOf(next.id, known, "acme")).toEqual(none);
    expect(await addressIsFree("acme")).toBe(true);
    expect(await db.$count(workspaceList, eq(workspaceList.slug, "priya-co"))).toBe(1);
  });

  it("changed to a new address, still counts its 7 days from the first submit", async () => {
    const { person } = await keptForm();
    at(5 * DAY);
    expect(await changeEmail(deps(), person, { email: "priya@newco.example" })).toEqual({ ok: true, email: "priya@newco.example" });
    const [made] = await db.select().from(user).where(eq(user.email, "priya@newco.example"));

    // The first sign-up is an hour older.
    at(7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect(await rowsOf(made.id, "priya@newco.example", "acme")).toMatchObject({ people: 1, workspaces: 1 });

    at(HOUR + 7 * DAY + MINUTE);
    expect(await deleteUnfinishedSignUps(db)).toBe(1);
    expect(await rowsOf(made.id, "priya@newco.example", "acme")).toEqual(none);
  });
});

describe("expired sessions", () => {
  const email = "priya@example.com";
  const CHROME_MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const browser = new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": CHROME_MAC });

  const signInAt = (owner: VerifiedOwner) =>
    signIn({ accounts: db, signUpAuth: auth, staffAuth: owner.auth, subdomain: owner.subdomain, headers: browser }, { email, password });
  const idleRows = ({ db: own, userId }: VerifiedOwner) =>
    own.select().from(signInEvent).where(eq(signInEvent.userId, userId)).then((rows) => rows.filter((r) => r.event === "idle"));

  it("each get one idle sign-out row, timed when they expired, and are closed", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    const [opened] = await owner.db.select().from(session).where(eq(session.userId, owner.userId));

    at(13 * HOUR);
    expect(await closeEveryExpiredSession(owner.db)).toBe(1);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);

    expect(await owner.db.select().from(session)).toEqual([]);
    const rows = await idleRows(owner);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ at: opened.expiresAt, sessionId: opened.id, ipAddress: "203.0.113.7", userAgent: CHROME_MAC });
  });

  it("leave sessions that haven't expired alone", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(11 * HOUR);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);
    expect(await owner.db.select().from(session).where(eq(session.userId, owner.userId))).toHaveLength(1);
    expect(await idleRows(owner)).toEqual([]);
  });

  it("get only one row when the next sign-in reaches them first", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(13 * HOUR);
    await signInAt(owner);
    expect(await closeEveryExpiredSession(owner.db)).toBe(0);
    expect(await idleRows(owner)).toHaveLength(1);
  });

  it("get only one row when the job reaches them before the next sign-in", async () => {
    const owner = await newOwner(email, "acme");
    await signInAt(owner);
    at(13 * HOUR);
    await closeEveryExpiredSession(owner.db);
    await signInAt(owner);
    expect(await idleRows(owner)).toHaveLength(1);
  });
});

describe("deleted tickets (#93)", () => {
  const owner = { staffId: "u-aisha", role: "owner" };

  /** A new workspace's own database. Each is made a second after the last, so the job visits them in this order. */
  async function workspace(id: string, dataRegion: "eu" | "uk" = "eu"): Promise<WorkspaceDb> {
    const opened = await makeWorkspace({ accounts: db, workspaces }, { id, name: id, slug: id, dataRegion });
    vi.setSystemTime(Date.now() + 1000);
    return opened;
  }

  async function newTicket(own: WorkspaceDb, subject: string) {
    const made = await createTicket(
      own,
      { staffId: "u-aisha", staff: [{ id: "u-aisha", name: "Aisha Khan" }] },
      { email: "sam@example.com", name: "Sam Lee", subject, message: "Hello", priority: "normal", assignee: "" },
    );
    if (!made.ok) throw new Error("ticket refused");
    return made;
  }

  const left = async (own: WorkspaceDb) => ({
    tickets: (await own.select().from(ticket)).map((t) => t.subject),
    messages: (await own.select().from(message)).length,
    events: (await own.select().from(ticketEvent)).length,
    customers: (await own.select().from(customer)).length,
  });

  it("are erased in every workspace, in either data region, 30 days after they were deleted; one deleted 29 days ago can still be restored", async () => {
    const own = [await workspace("w-acme"), await workspace("w-bolt", "uk")];
    const recent: string[] = [];
    at(0);
    for (const its of own) await deleteTicket(its, owner, (await newTicket(its, "Old")).id);
    at(DAY + MINUTE);
    for (const its of own) {
      const { id } = await newTicket(its, "Recent");
      await deleteTicket(its, owner, id);
      recent.push(id);
    }

    at(30 * DAY + MINUTE);
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ erasedTickets: 2, failedWorkspaces: 0 });
    for (const [i, its] of own.entries()) {
      // Recent's message, and its "created" and "deleted" lines.
      expect(await left(its)).toEqual({ tickets: ["Recent"], messages: 1, events: 2, customers: 1 });
      expect(await restoreTicket(its, owner, recent[i])).toEqual({ ok: true });
    }
  });

  it("so are held messages, in every workspace, once their days are up (#147)", async () => {
    const own = [await workspace("w-acme"), await workspace("w-bolt", "uk")];
    const held = (subject: string, expiresAt: Date) => ({
      reason: "unconfirmed" as const,
      senderName: "Tom Baker",
      senderEmail: "tom@example.com",
      subject,
      body: "Hello",
      tokenHash: subject,
      expiresAt,
    });
    at(7 * DAY);
    const now = Date.now();
    for (const its of own) await its.insert(heldMessage).values([held("Old", new Date(now)), held("Recent", new Date(now + DAY))]);
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ deletedHeldMessages: 2, failedWorkspaces: 0 });
    for (const its of own) expect((await its.select().from(heldMessage)).map((row) => row.subject)).toEqual(["Recent"]);
  });

  it("are still erased in the others when one workspace's database fails, and the failure is counted and logged", async () => {
    const own = [];
    for (const id of ["w-acme", "w-bolt", "w-cafe"]) own.push(await workspace(id));
    for (const its of own) await deleteTicket(its, owner, (await newTicket(its, "Old")).id);
    await signUp("unfinished@example.com", "unfinished");

    at(31 * DAY);
    const down = databaseNameFor("w-bolt");
    const server: DatabaseServer = { ...eu, open: (name) => (name === down ? Promise.reject(new Error("Neon is down")) : eu.open(name)) };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runDailyCleanup({ db, workspaces: createWorkspaceDirectory({ accounts: db, servers: { eu: server } }) });

    expect(result).toEqual({ deletedSignUps: 1, releasedSubdomains: 0, idleSignOuts: 0, erasedTickets: 2, deletedHeldMessages: 0, failedWorkspaces: 1 });
    expect((await Promise.all(own.map(left))).map((l) => l.tickets)).toEqual([[], ["Old"], []]);
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(String), "w-bolt", expect.stringContaining("Neon is down"));
    error.mockRestore();
    // The next day's job gets the one that was missed.
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ erasedTickets: 1, failedWorkspaces: 0 });
  });
});

describe("the daily cleanup", () => {
  it("deletes sign-ups and closes sessions, and says how many of each", async () => {
    await signUp("unfinished@example.com", "unfinished");
    // The same email's session at each of two workspaces, in two data regions (#215).
    for (const [workspaceAddress, dataRegion] of [["acme", "eu"], ["bolt", "uk"]]) {
      const owner = await verifiedOwner({ accounts: db, workspaces, mailer }, { email: "priya@example.com", password, workspaceAddress, dataRegion });
      await owner.auth.api.signInEmail({ body: { email: "priya@example.com", password } });
    }

    at(7 * DAY + MINUTE);
    expect(await runDailyCleanup({ db, workspaces })).toEqual({ deletedSignUps: 1, releasedSubdomains: 0, idleSignOuts: 2, erasedTickets: 0, deletedHeldMessages: 0, failedWorkspaces: 0 });
  });
});
