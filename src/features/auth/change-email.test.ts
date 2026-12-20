// "Change email address" on the holding page (#42, D79, D84): up to 3 changes per unfinished sign-up, a new link to
// the new address, earlier links dead, and the limit of 3 emails a day counted per address. Real Postgres (PGlite,
// in memory), the file-capturing mailer, a real auth instance and a fake clock.
import { eq } from "drizzle-orm";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { changeEmail, changeEmailOffer, holdingPageEmail, resendFromHoldingPage } from "./change-email";
import { signUpOwner, type SignUpInput } from "./sign-up";
import { getResendStatus } from "./verification-email";
import { pendingUser, verifyLink } from "./verification";

let db: Db;
let auth: Auth;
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
  auth = createAuth(db, { mailer, nextjs: false });
});
afterEach(() => vi.useRealTimers());

const typo = "priya@exmaple.com";
const fixed = "priya@example.com";
const password = "correct-horse-1";
const owner: SignUpInput = { email: typo, password, workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/Berlin" };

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

  it("is nobody else: a signed-out visitor, a verified person, or a browser that signed up with a known email", async () => {
    expect(await changeEmailOffer(db, null)).toBeNull();

    const { userId, pendingSecret } = await signUp({ ...owner, email: fixed });
    // Not yet in this release (#44): the browser that typed an email that already had an account.
    at(MINUTE);
    const stranger = await signUp({ ...owner, email: fixed, workspaceAddress: "other" });
    const known = await pendingUser(db, stranger.pendingSecret);
    expect(known).toMatchObject({ id: userId, existingAccount: true });
    expect(await changeEmailOffer(db, { userId: known!.id, existingAccount: true })).toBeNull();
    expect(await changeEmail(deps(), { userId: known!.id, existingAccount: true }, { email: "new@example.com" })).toEqual({
      ok: false,
      reason: "not-offered",
    });

    await verifyLink({ auth, db }, { token: tokenIn((await emailsTo(fixed))[0].text), secret: pendingSecret });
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
    expect(await verifyLink({ auth, db }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });
    expect((await person(userId)).emailVerified).toBe(false);
  });

  it("signs the same browser in with the new link, keeping the workspace name, address and timezone", async () => {
    const { userId, pendingSecret } = await signUp();
    at(MINUTE);
    await change(userId, fixed);

    expect(await verifyLink({ auth, db }, { token: await latestTokenTo(fixed), secret: pendingSecret })).toEqual({
      status: "signed-in",
      email: fixed,
    });
    const [workspace] = await db
      .select({ name: organization.name, slug: organization.slug, timezone: organization.timezone, role: member.role })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(eq(member.userId, userId));
    expect(workspace).toEqual({ name: "Acme", slug: "acme", timezone: "Europe/Berlin", role: "owner" });
    // The new address and the original password sign in; the mistyped one no longer does.
    expect((await auth.api.signInEmail({ body: { email: fixed, password } })).user.id).toBe(userId);
    await expect(auth.api.signInEmail({ body: { email: typo, password } })).rejects.toThrow();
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
    expect(await verifyLink({ auth, db }, { token: await latestTokenTo(typo) })).toEqual({ status: "verified", email: typo });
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
    expect(await verifyLink({ auth, db }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });

    at(MINUTE);
    expect((await resend(userId)).status).toBe("sent");
    expect(await verifyLink({ auth, db }, { token: await latestTokenTo(typo), secret: pendingSecret })).toEqual({
      status: "signed-in",
      email: typo,
    });
  });
});

describe("changing to an address that already has an account", () => {
  const theirs = "tom@example.com";

  async function existingAccount() {
    const tom = await signUp({ email: theirs, password: "toms-password-1", workspaceName: "Tom Co", workspaceAddress: "tom-co", timezone: "Europe/London" });
    await verifyLink({ auth, db }, { token: await latestTokenTo(theirs) });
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
    expect(await person(tomId)).toMatchObject({ email: theirs, emailVerified: true });
    expect((await auth.api.signInEmail({ body: { email: theirs, password: "toms-password-1" } })).user.id).toBe(tomId);
    // Earlier links stop working, as after any change.
    expect(await verifyLink({ auth, db }, { token: firstLink, secret: pendingSecret })).toEqual({ status: "invalid" });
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
    expect(await verifyLink({ auth, db }, { token: await latestTokenTo(fixed), secret: pendingSecret })).toEqual({
      status: "signed-in",
      email: fixed,
    });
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
