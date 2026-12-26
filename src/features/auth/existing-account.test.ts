// Signing up with an email that already has an unfinished sign-up (#6, #215): the screen says nothing different, no account is
// created (the form is kept and its workspace address held, #44), and the address is told "You already have an account". Real Postgres (PGlite, in memory), the
// file-capturing mailer and a fake clock.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createPgliteDb, type Db } from "@/db/client";
import { keptSignUpForm, user, workspaceList } from "@/db/schema";
import { account } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { createSignUpAuth, type SignUpAuth } from "@/lib/auth";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { verifiedOwner } from "@/test/workspaces";
import { addressAvailability } from "./address-availability";
import { resendExistingAccountEmail } from "./existing-account";
import { signUpOwner, type SignUpInput } from "./sign-up";
import { getResendStatus, resendVerificationEmail } from "./verification-email";
import { holdingPageView, pendingUser, verifyLink } from "./verification";

let db: Db;
let auth: SignUpAuth;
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
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
});
afterEach(() => vi.useRealTimers());

const email = "priya@example.com";
const owner = { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" };
const stranger = { email: "Priya@Example.com", password: "another-password-9", workspaceName: "Taken Name", workspaceAddress: "taken-name", timezone: "Europe/London", dataRegion: "eu" };

async function signUp(input: SignUpInput) {
  const result = await signUpOwner({ auth, db, mailer }, input);
  if (!result.ok) throw new Error("sign-up failed");
  return result;
}
const emailsTo = async (to: string) => (await readCapturedEmails(emailDir)).filter((m) => m.to === to);
const tokenIn = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;


describe("signing up with an email that already has an unfinished sign-up", () => {
  it("is told a taken subdomain is taken, like anyone else", async () => {
    await signUp(owner);
    const again = await signUpOwner({ auth, db, mailer }, { ...stranger, workspaceAddress: "acme", timezone: "Europe/London", dataRegion: "eu" });
    expect(again).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
  });

  it("answers like a new sign-up, creates no account, and holds the subdomain it chose (#44)", async () => {
    const first = await signUp(owner);
    at(2 * MINUTE);
    const again = await signUpOwner({ auth, db, mailer }, stranger);

    expect(again).toEqual({ ok: true, email, userId: first.userId, workspaceId: expect.any(String), workspaceSlug: "taken-name", pendingSecret: expect.any(String) });
    expect(await db.select().from(user)).toHaveLength(1);

    // The address the stranger typed is held, as for any sign-up: the live check and others see it taken.
    expect(await addressAvailability(db, "taken-name")).toBe("taken");
    const other = await signUpOwner({ auth, db, mailer }, { email: "tom@example.com", password: "correct-horse-2", workspaceName: "Taken Name", workspaceAddress: "taken-name", timezone: "Europe/London", dataRegion: "eu" });
    expect(other).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });

    // The existing account is unchanged: its password, its one workspace and nobody added to the held one.
    await expect(auth.api.signInEmail({ body: { email, password: stranger.password } })).rejects.toThrow();
    expect((await auth.api.signInEmail({ body: { email, password: owner.password } })).user.email).toBe(email);
    expect(await db.select({ slug: workspaceList.slug }).from(user).innerJoin(workspaceList, eq(user.workspaceId, workspaceList.id))).toEqual([{ slug: "acme" }]);
  });

  it("keeps the form, with the password only as a hash (#44)", async () => {
    await signUp(owner);
    at(2 * MINUTE);
    await signUp(stranger);

    const [form] = await db.select().from(keptSignUpForm);
    expect(form.passwordHash).not.toContain(stranger.password);
    expect(await (await auth.$context).password.verify({ hash: form.passwordHash, password: stranger.password })).toBe(true);
    const [held] = await db.select().from(workspaceList).where(eq(workspaceList.id, form.organizationId));
    expect(held).toMatchObject({ name: "Taken Name", slug: "taken-name", timezone: "Europe/London" });
    expect(JSON.stringify(await db.select().from(keptSignUpForm))).not.toContain(stranger.password);
  });

  it("emails 'You already have an account' with sign-in and reset links, and no verification link", async () => {
    await signUp(owner);
    at(2 * MINUTE);
    await signUp(stranger);

    const mails = await emailsTo(email);
    expect(mails).toHaveLength(2);
    const mail = mails[1];
    expect(mail.subject).toBe("You already have an account");
    expect(mail.text).toContain("http://acme.localhost:3000/sign-in?email=priya%40example.com");
    expect(mail.text).toContain("http://acme.localhost:3000/forgot-password");
    expect(mail.text).not.toContain("verify-email");
    expect(mail.html).toContain('href="http://acme.localhost:3000/sign-in?email=priya%40example.com"');
  });

  it("keeps that browser on the holding page with Send the email again and Sign out, as for a new sign-up", async () => {
    const { userId } = await signUp(owner);
    at(2 * MINUTE);
    const { pendingSecret } = await signUp(stranger);

    const person = await pendingUser(db, pendingSecret);
    expect(person).toMatchObject({ id: userId, email, existingAccount: true });
    expect(holdingPageView({ waitingEmail: person!.email })).toEqual({ email, action: "sign-out" });
    expect(await getResendStatus(db, email)).toEqual({ state: "wait", until: new Date(start.getTime() + 3 * MINUTE) });
  });

  it("sends the same email again on Send the email again, under the same wait and daily limit", async () => {
    await signUp(owner);
    // The sign-up email no longer counts after 24 hours.
    at(24 * HOUR);
    await signUp(stranger);
    const resend = () => resendExistingAccountEmail({ db, mailer }, email);

    at(24 * HOUR + 59 * SECOND);
    expect(await resend()).toEqual({ status: "wait", until: new Date(start.getTime() + 24 * HOUR + MINUTE) });
    at(24 * HOUR + MINUTE);
    expect(await resend()).toEqual({ status: "sent", until: new Date(start.getTime() + 24 * HOUR + 2 * MINUTE) });
    at(25 * HOUR);
    expect((await resend()).status).toBe("sent");
    at(26 * HOUR);
    expect(await resend()).toEqual({ status: "limit" });

    const mails = (await emailsTo(email)).slice(1);
    expect(mails.map((m) => m.subject)).toEqual(Array(3).fill("You already have an account"));
  });

  it("sends nothing more from the sign-up form once the daily limit is reached, and still shows the holding page", async () => {
    await signUp(owner);
    // Each with its own workspace address: the one before holds its own (#44).
    const again = (n: number) => signUpOwner({ auth, db, mailer }, { ...stranger, workspaceAddress: `taken-name-${n}` });
    at(MINUTE);
    expect((await again(1)).ok).toBe(true);
    at(2 * MINUTE);
    expect((await again(2)).ok).toBe(true);
    at(3 * MINUTE);
    expect((await again(3)).ok).toBe(true);
    // Within a minute of the last email: nothing goes either.
    at(3 * MINUTE + 10 * SECOND);
    expect((await again(4)).ok).toBe(true);
    expect(await emailsTo(email)).toHaveLength(3);
  });
});

describe("the first sign-up's own link", () => {
  it("still works, and never signs in the other browser, which waits on: its form is now the email's unfinished sign-up (#215)", async () => {
    const first = await signUp(owner);
    const token = tokenIn((await emailsTo(email))[0].text);
    at(2 * MINUTE);
    const { pendingSecret } = await signUp(stranger);

    expect((await emailsTo(email)).map((m) => m.subject)).toEqual(["Confirm your email address", "You already have an account"]);
    expect(await pendingUser(db, pendingSecret)).toMatchObject({ id: first.userId, email, existingAccount: true });

    // The stranger's browser is never signed in by the owner's link, and keeps its holding page.
    expect(await verifyLink({ db, workspaces }, { token, secret: pendingSecret })).toMatchObject({ status: "verified", email });
    const waiting = await pendingUser(db, pendingSecret);
    expect(waiting).toEqual({ id: expect.any(String), email, existingAccount: false });
    expect(waiting!.id).not.toBe(first.userId);
    expect(await db.select().from(keptSignUpForm)).toEqual([]);

    // Its next email's link finishes it, with the password typed there, and the first login keeps its own.
    at(4 * MINUTE);
    expect(await resendVerificationEmail({ auth, db }, waiting!.id)).toMatchObject({ status: "sent" });
    const next = tokenIn((await emailsTo(email)).at(-1)!.text);
    expect(await verifyLink({ db, workspaces }, { token: next, secret: pendingSecret })).toMatchObject({ status: "hand-over", subdomain: "taken-name" });
    const hashes: string[] = [];
    for (const { workspaceId } of await workspaces.all()) hashes.push((await (await workspaces.open(workspaceId)).select().from(account))[0].password!);
    const { password } = await auth.$context;
    const opens = (typed: string) => Promise.all(hashes.map((hash) => password.verify({ hash, password: typed })));
    expect((await opens(owner.password)).sort()).toEqual([false, true]);
    expect(await opens(stranger.password)).toEqual((await opens(owner.password)).map((yes) => !yes));
  });

  it("still signs in the owner's own browser with its link", async () => {
    const first = await signUp(owner);
    const token = tokenIn((await emailsTo(email))[0].text);
    at(2 * MINUTE);
    await signUp(stranger);
    expect(await verifyLink({ db, workspaces }, { token, secret: first.pendingSecret })).toMatchObject({ status: "hand-over", email });
  });
});

describe("signing up with an email that has a verified login (#215)", () => {
  it("is a sign-up like any other: its own verification email, and a second login at the new workspace", async () => {
    const first = await verifiedOwner({ accounts: db, workspaces, mailer }, owner);
    at(2 * MINUTE);
    const second = await signUp(stranger);
    expect(second.userId).not.toBe(first.userId);
    expect((await emailsTo(email)).map((m) => m.subject)).toEqual(Array(2).fill("Confirm your email address"));
    expect(await pendingUser(db, second.pendingSecret)).toEqual({ id: second.userId, email, existingAccount: false });
  });
});
