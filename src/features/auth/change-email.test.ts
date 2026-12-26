// "Change email address" on the holding page (#42, D79, D84): up to 3 changes per unfinished sign-up, a new link to
// the new address, earlier links dead, and the limit of 3 emails a day counted per address. Real Postgres (PGlite,
// in memory), the file-capturing mailer, a real auth instance and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { keptSignUpForm, session, user, verifiedStaffEmail, workspaceList } from "@/db/schema";
import { user as staffLogin } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { settingsOf } from "@/features/workspaces/workspaces";
import { createAuth, createSignUpAuth, type SignUpAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { SAME_ADDRESS, changeEmail, changeEmailOffer, holdingPageEmail, resendFromHoldingPage } from "./change-email";
import { signUpOwner, type SignUpInput } from "./sign-up";
import { getResendStatus } from "./verification-email";
import { pendingUser, verifyLink } from "./verification";

let db: Db;
let auth: SignUpAuth;
let uk: ReturnType<typeof memoryServer>;
let workspaces: WorkspaceDirectory;
let mailer: Mailer;
let emailDir: string;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  db = await createPgliteDb("memory://");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  auth = createSignUpAuth(db, { mailer, nextjs: false });
  uk = memoryServer();
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer(), uk } });
});
afterEach(() => vi.useRealTimers());

const typo = "priya@exmaple.com";
const fixed = "priya@example.com";
const password = "correct-horse-1";
const owner: SignUpInput = { email: typo, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/Berlin", dataRegion: "eu" };

async function signUp(input: SignUpInput = owner) {
  const result = await signUpOwner({ auth, db, mailer }, input);
  if (!result.ok) throw new Error("sign-up failed");
  return result;
}
const deps = () => ({ auth, db, mailer });
const change = (userId: string, email: string) => changeEmail(deps(), { userId, existingAccount: false }, { email });
const resend = (userId: string) => resendFromHoldingPage(deps(), { userId, existingAccount: false });
const emailsTo = async (to: string) => (await readCapturedEmails(emailDir)).filter((m) => m.to === to);
const tokenIn = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const latestTokenTo = async (to: string) => tokenIn((await emailsTo(to)).at(-1)!.text);
const person = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];

/** The workspace an email's verified login is in, read from its own database (#214, #215), with that login's id and role. */
async function workspaceOf(email: string) {
  const [{ id, slug }] = await db
    .select({ id: workspaceList.id, slug: workspaceList.slug })
    .from(verifiedStaffEmail)
    .innerJoin(workspaceList, eq(workspaceList.id, verifiedStaffEmail.workspaceId))
    .where(eq(verifiedStaffEmail.email, email));
  const own = await workspaces.open(id);
  const [{ id: userId, role }] = await own.select().from(staffLogin).where(eq(staffLogin.email, email));
  const { name, timezone } = await settingsOf(own);
  const signIn = (as: string, pw: string) =>
    createAuth(own, { accounts: db, workspaceId: id, mailer, nextjs: false }).api.signInEmail({ body: { email: as, password: pw } });
  return { details: { userId, name, slug, timezone, role }, signIn };
}

describe("who is offered Change email address", () => {
  it("is the person who signed up, until they have used their 3 changes", async () => {
    const { userId } = await signUp();
    expect(await changeEmailOffer(db, { userId, existingAccount: false })).toEqual({ state: "offered" });

    for (const [i, email] of ["a@example.com", "b@example.com", "c@example.com"].entries()) {
      at((i + 1) * MINUTE);
      expect(await change(userId, email)).toEqual({ ok: true, email });
    }
    expect(await changeEmailOffer(db, { userId, existingAccount: false })).toEqual({ state: "used-up" });
  });

  it("is nobody else: a signed-out visitor, or a verified person", async () => {
    expect(await changeEmailOffer(db, null)).toBeNull();

    const { userId, pendingSecret } = await signUp({ ...owner, email: fixed });
    await verifyLink({ db, workspaces }, { token: tokenIn((await emailsTo(fixed))[0].text), secret: pendingSecret });
    expect(await changeEmailOffer(db, { userId, existingAccount: false })).toBeNull();
    expect(await change(userId, "new@example.com")).toEqual({ ok: false, reason: "not-offered" });
  });
});

describe("changing the address", () => {
  it("refuses an invalid address with the sign-up message, and changes nothing", async () => {
    const { userId } = await signUp();
    expect(await change(userId, "not-an-email")).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
    expect((await person(userId)).email).toBe(typo);
    expect(await changeEmailOffer(db, { userId, existingAccount: false })).toEqual({ state: "offered" });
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
    const { userId, pendingSecret } = await signUp();
    const firstLink = await latestTokenTo(typo);

    at(10 * SECOND);
    expect(await change(userId, "Priya@Example.com")).toEqual({ ok: true, email: fixed });

    expect(await holdingPageEmail(db, userId)).toBe(fixed);
    expect(await pendingUser(db, pendingSecret)).toEqual({ id: userId, email: fixed, existingAccount: false });
    const mails = await emailsTo(fixed);
    expect(mails.map((m) => m.subject)).toEqual(["Confirm your email address"]);
    expect(await verifyLink({ db, workspaces }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });
    expect((await person(userId)).emailVerified).toBe(false);
  });

  it("signs the same browser in with the new link, keeping the workspace name, address and timezone", async () => {
    const { userId, pendingSecret } = await signUp();
    at(MINUTE);
    await change(userId, fixed);

    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret })).toMatchObject({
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
    const { userId, pendingSecret } = await signUp({ ...owner, dataRegion: "uk" });
    at(MINUTE);
    await change(userId, fixed);
    await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret });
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
    expect((await person(userId)).email).toBe("c@example.com");
    expect(await emailsTo(fixed)).toHaveLength(0);
  });

  it("frees the old address for anyone else to sign up with", async () => {
    const { userId } = await signUp();
    at(MINUTE);
    await change(userId, fixed);
    const other = await signUp({ ...owner, workspaceAddress: "someone-else" });
    expect(other.userId).not.toBe(userId);
    expect((await emailsTo(typo)).at(-1)!.subject).toBe("Confirm your email address");
  });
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
    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo(typo) })).toMatchObject({ status: "verified", email: typo });
  });

  it("applies the one-minute wait to an address emailed less than a minute ago: the change goes, the email waits", async () => {
    const { userId, pendingSecret } = await signUp();
    const firstLink = await latestTokenTo(typo);
    at(10 * SECOND);
    await change(userId, fixed);
    at(20 * SECOND);
    expect(await change(userId, typo)).toEqual({ ok: true, email: typo });

    expect(await holdingPageEmail(db, userId)).toBe(typo);
    expect(await emailsTo(typo)).toHaveLength(1);
    expect(await getResendStatus(db, typo)).toEqual({ state: "wait", until: new Date(start.getTime() + MINUTE) });
    // The link sent before the changes stays dead, even though the address is the same again.
    expect(await verifyLink({ db, workspaces }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });

    at(MINUTE);
    expect((await resend(userId)).status).toBe("sent");
    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo(typo), secret: pendingSecret })).toMatchObject({
      status: "hand-over",
      email: typo,
    });
  });
});

describe("changing to an address that already has an unfinished sign-up", () => {
  const theirs = "tom@example.com";

  async function existingAccount() {
    const tom = await signUp({ email: theirs, password: "toms-password-1", workspaceName: "Tom Co", workspaceAddress: "tom-co", timezone: "Europe/London", dataRegion: "eu" });
    return tom.userId;
  }

  it("shows that address, emails it 'You already have an account', and changes no one", async () => {
    const tomId = await existingAccount();
    const { userId, pendingSecret } = await signUp();
    const firstLink = await latestTokenTo(typo);

    at(MINUTE);
    expect(await change(userId, theirs)).toEqual({ ok: true, email: theirs });

    expect(await holdingPageEmail(db, userId)).toBe(theirs);
    expect(await pendingUser(db, pendingSecret)).toEqual({ id: userId, email: theirs, existingAccount: false });
    expect((await emailsTo(theirs)).map((m) => m.subject)).toEqual(["Confirm your email address", "You already have an account"]);

    // The unfinished sign-up keeps its email; the existing account is untouched.
    expect((await person(userId)).email).toBe(typo);
    expect(await person(tomId)).toMatchObject({ email: theirs });
    expect((await auth.api.signInEmail({ body: { email: theirs, password: "toms-password-1" } })).user.id).toBe(tomId);
    // Earlier links stop working, as after any change.
    expect(await verifyLink({ db, workspaces }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });
  });

  it("sends that address 'You already have an account' again, counted against that address", async () => {
    await existingAccount(); // tom: 1
    const { userId } = await signUp();
    at(MINUTE);
    await change(userId, theirs); // tom: 2
    at(2 * MINUTE);
    expect((await resend(userId)).status).toBe("sent"); // tom: 3
    at(3 * MINUTE);
    expect(await resend(userId)).toEqual({ status: "limit" });
    expect((await emailsTo(theirs)).map((m) => m.subject)).toEqual([
      "Confirm your email address",
      "You already have an account",
      "You already have an account",
    ]);
    expect(await emailsTo(typo)).toHaveLength(1);
  });

  it("counts as a change, and a later change to a new address works as usual", async () => {
    await existingAccount();
    const { userId, pendingSecret } = await signUp();
    at(MINUTE);
    await change(userId, theirs);
    at(2 * MINUTE);
    expect(await change(userId, fixed)).toEqual({ ok: true, email: fixed });
    expect(await holdingPageEmail(db, userId)).toBe(fixed);
    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret })).toMatchObject({
      status: "hand-over",
      email: fixed,
    });
  });

  it("treats an address whose only login is a verified one as new (#215)", async () => {
    await existingAccount();
    await verifyLink({ db, workspaces }, { token: await latestTokenTo(theirs) });
    const { userId } = await signUp();
    at(MINUTE);
    expect(await change(userId, theirs)).toEqual({ ok: true, email: theirs });
    expect((await person(userId)).email).toBe(theirs);
    expect((await emailsTo(theirs)).map((m) => m.subject)).toEqual(Array(2).fill("Confirm your email address"));
  });

  it("treats an address waiting on someone else's verification the same way", async () => {
    const other = await signUp({ ...owner, email: theirs, workspaceAddress: "tom-co" });
    const { userId } = await signUp();
    at(MINUTE);
    expect(await change(userId, theirs)).toEqual({ ok: true, email: theirs });
    expect((await emailsTo(theirs)).at(-1)!.subject).toBe("You already have an account");
    expect((await person(other.userId)).email).toBe(theirs);
    expect((await person(userId)).email).toBe(typo);
  });
});

// The browser that signed up with an email that already had an account (#6) keeps its form and holds its workspace
// address (#44), so that changing away from that email looks and works exactly like any other change.
describe("changing away from an address that already has an unfinished sign-up (#44)", () => {
  const theirs = "tom@example.com";
  const tomsPassword = "toms-password-1";
  const tom: SignUpInput = { email: theirs, password: tomsPassword, workspaceName: "Tom Co", workspaceAddress: "tom-co", timezone: "Europe/London", dataRegion: "eu" };
  // Priya mistypes nothing: she types Tom's address by mistake, with her own workspace and password.
  const priya: SignUpInput = { ...owner, email: theirs };

  async function existingAccount() {
    const signedUp = await signUp(tom);
    return signedUp.userId;
  }
  /** The browser on the holding page, as the next request sees it. */
  async function browser(secret: string) {
    const found = await pendingUser(db, secret);
    if (!found) throw new Error("no holding page");
    return { userId: found.id, existingAccount: found.existingAccount, keptFormId: found.keptFormId };
  }
  const changeFrom = async (secret: string, email: string) => changeEmail(deps(), await browser(secret), { email });

  it("is offered to that browser, as to any other", async () => {
    await existingAccount();
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    expect(await changeEmailOffer(db, await browser(pendingSecret))).toEqual({ state: "offered" });
  });

  it("refuses the address it already has and an invalid one, with the same words", async () => {
    await existingAccount();
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    expect(await changeFrom(pendingSecret, "Tom@Example.com")).toEqual({ ok: false, fieldErrors: { email: SAME_ADDRESS } });
    expect(await changeFrom(pendingSecret, "not-an-email")).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
  });

  it("to a new address: shows it, emails it a link, and verifying opens the kept workspace with the kept password", async () => {
    const tomId = await existingAccount();
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);

    at(2 * MINUTE);
    expect(await changeFrom(pendingSecret, "Priya@Example.com")).toEqual({ ok: true, email: fixed });

    const now = await pendingUser(db, pendingSecret);
    expect(now).toMatchObject({ email: fixed, existingAccount: false });
    expect(now!.id).not.toBe(tomId);
    expect(await holdingPageEmail(db, now!.id)).toBe(fixed);
    expect((await emailsTo(fixed)).map((m) => m.subject)).toEqual(["Confirm your email address"]);

    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret })).toMatchObject({
      status: "hand-over",
      email: fixed,
    });
    const { details, signIn } = await workspaceOf(fixed);
    expect(details).toEqual({ userId: now!.id, name: "Acme", slug: "acme", timezone: "Europe/Berlin", role: "owner" });
    expect((await signIn(fixed, password)).user.id).toBe(now!.id);
    // No kept form is left behind.
    expect(await db.select().from(keptSignUpForm)).toHaveLength(0);
  });

  it("keeps the data region first chosen: verifying the new address makes the database there (#94)", async () => {
    await existingAccount(); // Tom's own workspace will be in EU
    at(MINUTE);
    const { pendingSecret } = await signUp({ ...priya, dataRegion: "uk" });
    expect(uk.created).toBe(0);
    at(2 * MINUTE);
    await changeFrom(pendingSecret, fixed);
    await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret });
    expect((await workspaces.all()).map((w) => w.region)).toEqual(["uk"]);
    expect(uk.created).toBe(1);
  });

  it("never changes that sign-up: its email, password, workspace and sessions", async () => {
    const tomId = await existingAccount();
    const tomSignIn = await auth.api.signInEmail({ body: { email: theirs, password: tomsPassword } });
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    at(2 * MINUTE);
    await changeFrom(pendingSecret, fixed);
    await verifyLink({ db, workspaces }, { token: await latestTokenTo(fixed), secret: pendingSecret });

    expect(await person(tomId)).toMatchObject({ email: theirs });
    expect((await auth.api.signInEmail({ body: { email: theirs, password: tomsPassword } })).user.id).toBe(tomId);
    await expect(auth.api.signInEmail({ body: { email: theirs, password } })).rejects.toThrow();
    const toms = await db
      .select({ slug: workspaceList.slug })
      .from(user)
      .innerJoin(workspaceList, eq(user.workspaceId, workspaceList.id))
      .where(eq(user.id, tomId));
    expect(toms).toEqual([{ slug: "tom-co" }]);
    expect((await db.select().from(session).where(eq(session.token, tomSignIn.token))).length).toBe(1);
  });

  it("counts the 7 days of the new sign-up from the first submit", async () => {
    await existingAccount();
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    at(HOUR);
    await changeFrom(pendingSecret, fixed);
    const now = await pendingUser(db, pendingSecret);
    expect((await person(now!.id)).createdAt).toEqual(new Date(start.getTime() + MINUTE));
  });

  it("to another address with an account: shows it, emails it 'You already have an account', and creates nothing", async () => {
    await existingAccount();
    const sam = await signUp({ email: "sam@example.com", password: "sams-password-1", workspaceName: "Sam", workspaceAddress: "sam", timezone: "Europe/London", dataRegion: "eu" });
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    at(2 * MINUTE);
    expect(await changeFrom(pendingSecret, "sam@example.com")).toEqual({ ok: true, email: "sam@example.com" });

    expect(await pendingUser(db, pendingSecret)).toMatchObject({ email: "sam@example.com", existingAccount: true });
    expect((await emailsTo("sam@example.com")).map((m) => m.subject)).toEqual(["Confirm your email address", "You already have an account"]);
    expect(await db.select().from(user)).toHaveLength(2);
    expect((await person(sam.userId)).email).toBe("sam@example.com");

    // Send the email again goes to the address shown, counted against it.
    at(3 * MINUTE);
    expect((await resendFromHoldingPage(deps(), await browser(pendingSecret))).status).toBe("sent");
    expect((await emailsTo("sam@example.com")).at(-1)!.subject).toBe("You already have an account");
    // And the workspace address stays held.
    expect((await signUpOwner(deps(), { ...owner, email: "x@example.com" })).ok).toBe(false);
  });

  it("allows 3 changes in all, whichever they were, the last to a new address working as usual", async () => {
    await existingAccount();
    await signUp({ email: "sam@example.com", password: "sams-password-1", workspaceName: "Sam", workspaceAddress: "sam", timezone: "Europe/London", dataRegion: "eu" });
    at(MINUTE);
    const { pendingSecret } = await signUp(priya);
    at(2 * MINUTE);
    await changeFrom(pendingSecret, "sam@example.com");
    at(3 * MINUTE);
    expect(await changeFrom(pendingSecret, fixed)).toEqual({ ok: true, email: fixed });
    at(4 * MINUTE);
    expect(await changeFrom(pendingSecret, "a@example.com")).toEqual({ ok: true, email: "a@example.com" });
    expect(await changeEmailOffer(db, await browser(pendingSecret))).toEqual({ state: "used-up" });
    at(5 * MINUTE);
    expect(await changeFrom(pendingSecret, "b@example.com")).toEqual({ ok: false, reason: "used-up" });
    expect(await verifyLink({ db, workspaces }, { token: await latestTokenTo("a@example.com"), secret: pendingSecret })).toMatchObject({
      status: "hand-over",
      email: "a@example.com",
    });
  });
});
