// "Change email address" on the holding page (#42, D79, D84): up to 3 changes per unfinished sign-up, a new link to
// the new address, earlier links dead, and the limit of 3 emails a day counted per address. Real Postgres (PGlite,
// in memory), the file-capturing mailer and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { unfinishedSignUp, verifiedStaffEmail } from "@/db/schema";
import { user as staffLogin } from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import type { WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { settingsOf } from "@/features/workspaces/workspaces";
import { createAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases, type MemoryServer } from "@/test/databases";
import { changeEmail, changeEmailOffer, resendFromHoldingPage } from "./change-email";
import { signUpOwner, type SignUpInput } from "./sign-up";
import { getResendStatus } from "./verification-email";
import { findSignUp, signUpOfBrowser } from "./unfinished-sign-ups";
import { verifyLink } from "./verification";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let uk: MemoryServer;
let workspaces: WorkspaceDirectory;
let mailer: Mailer;
let chatNow: ChatNowMail;
let emailDir: string;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  const dbs = await testDatabases({ regions: ["eu", "uk"] });
  ({ main, regionDbs, workspaces } = dbs);
  uk = dbs.servers.uk;
  db = await regionDbs("eu");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const typo = "priya@exmaple.com";
const fixed = "priya@example.com";
const password = "correct-horse-1";
const owner: SignUpInput = { email: typo, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/Berlin", dataRegion: "eu" };

async function signUp(input: SignUpInput = owner) {
  const result = await signUpOwner({ regionDbs, main, chatNow }, input);
  if (!result.ok) throw new Error("sign-up failed");
  // The owner's login gets the sign-up's ID.
  return { ...result, userId: result.workspaceId };
}
const deps = () => ({ db, region: "eu", chatNow });
const change = (userId: string, email: string) => changeEmail(deps(), userId, { email });
const resend = (userId: string) => resendFromHoldingPage(deps(), userId);
const emailsTo = async (to: string) => (await readCapturedEmails(emailDir)).filter((m) => m.to === to);
const tokenIn = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const latestTokenTo = async (to: string) => tokenIn((await emailsTo(to)).at(-1)!.text);
const emailOf = async (signUpId: string) => (await findSignUp(db, signUpId))?.email;

/** The workspace an email's verified login is in, read from its own database (#214, #215), with that login's id and role. */
async function workspaceOf(email: string) {
  const [{ id }] = await db.select({ id: verifiedStaffEmail.workspaceId }).from(verifiedStaffEmail).where(eq(verifiedStaffEmail.email, email));
  const { subdomain: slug } = (await list.workspace(main, id))!;
  const own = await workspaces.open(id);
  const [{ id: userId, role }] = await own.select().from(staffLogin).where(eq(staffLogin.email, email));
  const { name, timezone } = await settingsOf(own);
  const signIn = (as: string, pw: string) =>
    createAuth(own, { regionDb: db, main, workspaceId: id, region: "eu", chatNow, nextjs: false }).api.signInEmail({ body: { email: as, password: pw } });
  return { details: { userId, name, slug, timezone, role }, signIn };
}

describe("who is offered Change email address", () => {
  it("is the person who signed up, until they have used their 3 changes", async () => {
    const { userId } = await signUp();
    expect(changeEmailOffer(await findSignUp(db, userId))).toEqual({ state: "offered" });

    for (const [i, email] of ["a@example.com", "b@example.com", "c@example.com"].entries()) {
      at((i + 1) * MINUTE);
      expect(await change(userId, email)).toEqual({ ok: true, email });
    }
    expect(changeEmailOffer(await findSignUp(db, userId))).toEqual({ state: "used-up" });
  });

  it("is nobody else: a signed-out visitor, or a verified person", async () => {
    expect(changeEmailOffer(null)).toBeNull();

    const { userId, pendingCookie } = await signUp({ ...owner, email: fixed });
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: tokenIn((await emailsTo(fixed))[0].text), cookie: pendingCookie });
    expect(changeEmailOffer(await findSignUp(db, userId))).toBeNull();
    expect(await change(userId, "new@example.com")).toEqual({ ok: false, reason: "not-offered" });
  });
});

describe("changing the address", () => {
  it("refuses an invalid address with the sign-up message, and changes nothing", async () => {
    const { userId } = await signUp();
    expect(await change(userId, "not-an-email")).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
    expect(await emailOf(userId)).toBe(typo);
    expect(changeEmailOffer(await findSignUp(db, userId))).toEqual({ state: "offered" });
  });

  it("refuses the address it already has, without using a change", async () => {
    const { userId } = await signUp();
    at(MINUTE);
    expect(await change(userId, "Priya@Exmaple.com")).toEqual({
      ok: false,
      fieldErrors: { email: "This is the address we already have. Change it, or go back and send the email again." },
    });
    expect(await emailsTo(typo)).toHaveLength(1);
    for (const email of ["a@example.com", "b@example.com", "c@example.com"]) {
      at(Date.now() - start.getTime() + MINUTE);
      expect((await change(userId, email)).ok).toBe(true);
    }
  });

  it("shows the new address, emails it a link, and stops every earlier link working", async () => {
    const { userId, pendingCookie } = await signUp();
    const firstLink = await latestTokenTo(typo);

    at(10 * SECOND);
    expect(await change(userId, "Priya@Example.com")).toEqual({ ok: true, email: fixed });

    expect(await emailOf(userId)).toBe(fixed);
    expect(await signUpOfBrowser(regionDbs, pendingCookie)).toMatchObject({ id: userId, email: fixed });
    const mails = await emailsTo(fixed);
    expect(mails.map((m) => m.subject)).toEqual(["Confirm your email address"]);
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: firstLink, cookie: pendingCookie })).toEqual({ status: "invalid" });
  });

  it("signs the same browser in with the new link, keeping the workspace name, address and timezone", async () => {
    const { userId, pendingCookie } = await signUp();
    at(MINUTE);
    await change(userId, fixed);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestTokenTo(fixed), cookie: pendingCookie })).toMatchObject({
      status: "hand-over",
      email: fixed,
    });
    const { details, signIn } = await workspaceOf(fixed);
    expect(details).toEqual({ userId, name: "Acme", slug: "acme", timezone: "Europe/Berlin", role: "owner" });
    // The new address and the original password sign in; the mistyped one no longer does.
    expect((await signIn(fixed, password)).user.id).toBe(userId);
    await expect(signIn(typo, password)).rejects.toThrow();
  });

  it("keeps the data region: verifying the new address makes the database there (#94)", async () => {
    const { userId, pendingCookie } = await signUp({ ...owner, dataRegion: "uk" });
    at(MINUTE);
    await changeEmail({ db: await regionDbs("uk"), region: "uk", chatNow }, userId, { email: fixed });
    await verifyLink({ regionDbs, main, workspaces }, { region: "uk", token: await latestTokenTo(fixed), cookie: pendingCookie });
    expect(await workspaces.all()).toMatchObject([{ region: "uk" }]);
    expect(uk.created).toBe(1);
  });

  it("allows 3 changes for the whole sign-up, and refuses a 4th", async () => {
    const { userId } = await signUp();
    for (const [i, email] of ["a@example.com", "b@example.com", "c@example.com"].entries()) {
      at((i + 1) * MINUTE);
      expect((await change(userId, email)).ok).toBe(true);
    }
    // Not even a day later.
    at(2 * 24 * HOUR);
    expect(await change(userId, fixed)).toEqual({ ok: false, reason: "used-up" });
    expect(await emailOf(userId)).toBe("c@example.com");
    expect(await emailsTo(fixed)).toHaveLength(0);
  });

  it("ends the old address's link even when its email is still on its way (#216)", async () => {
    let arrive = () => {};
    let late = "";
    const slow: Mailer = { send: (mail) => ((late = mail.text), new Promise((resolve) => (arrive = () => resolve({ id: "late" })))) };
    const { userId } = await signUp();
    at(MINUTE);
    const resending = resendFromHoldingPage({ db, region: "eu", chatNow: testChatNowMail(regionDbs, { through: slow }).chatNow }, userId);
    await vi.waitFor(() => expect(late).not.toBe(""));
    await change(userId, fixed);
    arrive();
    await resending;
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: tokenIn(late) })).toEqual({ status: "invalid" });
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestTokenTo(fixed) })).toMatchObject({ status: "verified", email: fixed });
  });
});

it("tries the email to the new address three times, and the change stands when it can't be sent (#464)", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const by = testChatNowMail(regionDbs);
  const changeTo = (signUpId: string, email: string) => changeEmail({ db, region: "eu", chatNow: by.chatNow }, signUpId, { email });
  const { userId } = await signUp();
  at(MINUTE);
  by.failNext(3);
  expect(await changeTo(userId, "a@example.com")).toEqual({ ok: true, email: "a@example.com" });
  expect(by.tries).toHaveLength(3);
  expect(by.mails).toEqual([]);
  at(2 * MINUTE);
  by.failNext(2);
  expect(await changeTo(userId, fixed)).toEqual({ ok: true, email: fixed });
  expect(by.mails.map((mail) => mail.to)).toEqual([fixed]);
  expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: tokenIn(by.mails[0].text) })).toMatchObject({ status: "verified", email: fixed });
});

describe("3 emails a day, counted per address", () => {
  it("gives a new address its own 3, and continues an earlier address's count when changing back", async () => {
    const { userId } = await signUp(); // typo: 1
    at(MINUTE);
    expect((await resend(userId)).status).toBe("sent"); // typo: 2

    at(2 * MINUTE);
    await change(userId, fixed); // fixed: 1
    at(3 * MINUTE);
    expect((await resend(userId)).status).toBe("sent"); // fixed: 2
    at(4 * MINUTE);
    expect((await resend(userId)).status).toBe("sent"); // fixed: 3
    at(5 * MINUTE);
    expect(await resend(userId)).toEqual({ status: "limit" });

    at(6 * MINUTE);
    expect(await change(userId, typo)).toEqual({ ok: true, email: typo }); // typo: 3
    expect(await emailsTo(typo)).toHaveLength(3);
    at(7 * MINUTE);
    expect(await resend(userId)).toEqual({ status: "limit" });
    expect(await getResendStatus(db, typo)).toEqual({ state: "limit" });
    // The newest link, sent on changing back, is the one that works.
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestTokenTo(typo) })).toMatchObject({ status: "verified", email: typo });
  });

  it("applies the one-minute wait to an address emailed less than a minute ago: the change goes, the email waits", async () => {
    const { userId, pendingCookie } = await signUp();
    const firstLink = await latestTokenTo(typo);
    at(10 * SECOND);
    await change(userId, fixed);
    at(20 * SECOND);
    expect(await change(userId, typo)).toEqual({ ok: true, email: typo });

    expect(await emailOf(userId)).toBe(typo);
    expect(await emailsTo(typo)).toHaveLength(1);
    expect(await getResendStatus(db, typo)).toEqual({ state: "wait", until: new Date(start.getTime() + MINUTE) });
    // The link sent before the changes stays dead, even though the address is the same again.
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: firstLink, cookie: pendingCookie })).toEqual({ status: "invalid" });

    at(MINUTE);
    expect((await resend(userId)).status).toBe("sent");
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestTokenTo(typo), cookie: pendingCookie })).toMatchObject({
      status: "hand-over",
      email: typo,
    });
  });
});

describe("changing to an address that is already known (#216)", () => {
  const theirs = "tom@example.com";
  const tom: SignUpInput = { email: theirs, password: "toms-password-1", workspaceName: "Tom Co", workspaceAddress: "tom-co", timezone: "Europe/London", dataRegion: "eu" };

  it.each(["an unfinished sign-up", "a workspace"])("by %s is an ordinary change: a link to it, and its own workspace", async (known) => {
    const toms = await signUp(tom);
    const tomsLink = await latestTokenTo(theirs);
    if (known === "a workspace") await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: tomsLink });
    const { userId, pendingCookie } = await signUp();
    at(MINUTE);
    expect(await change(userId, theirs)).toEqual({ ok: true, email: theirs });
    expect(await emailOf(userId)).toBe(theirs);
    expect((await emailsTo(theirs)).map((m) => m.subject)).toEqual(["Confirm your email address", "Confirm your email address"]);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestTokenTo(theirs), cookie: pendingCookie })).toMatchObject({
      status: "hand-over",
      email: theirs,
      subdomain: "acme",
    });
    // Tom's own is untouched, and his link still leads to his workspace.
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: tomsLink })).toEqual({ status: "verified", email: theirs, subdomain: "tom-co" });
    expect((await db.select({ id: verifiedStaffEmail.workspaceId }).from(verifiedStaffEmail)).map((w) => w.id).sort()).toEqual([toms.userId, userId].sort());
    expect(await db.$count(unfinishedSignUp)).toBe(0);
  });

  it("counts against that address's 3 emails a day", async () => {
    await signUp(tom); // tom: 1
    const { userId } = await signUp();
    at(MINUTE);
    await change(userId, theirs); // tom: 2
    at(2 * MINUTE);
    expect((await resend(userId)).status).toBe("sent"); // tom: 3
    at(3 * MINUTE);
    expect(await resend(userId)).toEqual({ status: "limit" });
  });
});
