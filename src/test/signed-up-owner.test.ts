// A test's mailbox with a signed-up owner (#475): what was sent, the link in an email, and an owner who signed up, each in one line.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unfinishedSignUp } from "@/db/schema";
import { requestPasswordReset, resetPassword } from "@/features/auth/password-reset";
import { signUpOwner } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { settingsOf } from "@/features/workspaces/workspaces";
import { testChatNowMail, type TestChatNowMail } from "./chatnow-emails";
import { testDatabases, type TestDatabases } from "./databases";
import { signedUpOwner, signUpValues, verifiedOwner } from "./workspaces";

const priya = "priya@example.com";
let dbs: TestDatabases;
let chat: TestChatNowMail;

beforeEach(async () => {
  dbs = await testDatabases({ regions: ["eu", "uk"] });
  chat = testChatNowMail(dbs.regionDbs);
});
afterEach(() => void vi.restoreAllMocks());

it("an owner signs up, the one email to them has the link that confirms them, and a reset email's link resets their password", async () => {
  const owner = await signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "acme" });
  expect(chat.mails).toMatchObject([{ to: priya, subject: "Confirm your email address" }]);
  expect(chat.mailsTo(priya)).toEqual(chat.mails);
  expect(chat.confirmLinkTo(priya)).toEqual(owner.link);
  expect(await verifyLink(dbs, { ...owner.link, cookie: owner.pendingCookie })).toMatchObject({ status: "hand-over", email: priya, subdomain: "acme" });

  // At a second workspace, whose logins verifiedOwner() gives.
  const { auth, db } = await verifiedOwner({ ...dbs, chat }, { email: "sam@example.com", workspaceAddress: "bolt" });
  await requestPasswordReset({ workspace: { auth, db } }, { email: "sam@example.com" });
  expect(await resetPassword({ auth, db }, { ...chat.resetLinkTo("sam@example.com"), password: "brand-new-horse-2" })).toEqual({ ok: true });
  expect(await auth.api.signInEmail({ body: { email: "sam@example.com", password: "brand-new-horse-2" } })).toMatchObject({ user: { email: "sam@example.com" } });
});

describe("the mailbox", () => {
  it("gives each address its own emails in order, and those with one subject", async () => {
    const send = (to: string, subject: string) =>
      chat.chatNow.send([{ to, subject, text: "Hi", html: "<p>Hi</p>", kind: "account", key: "one", whose: { noWorkspaceIn: "eu" } }]);
    for (const [to, subject] of [[priya, "One"], ["sam@example.com", "One"], [priya, "Two"], [priya, "One"]]) await send(to, subject);
    expect(chat.mailsTo(priya).map((mail) => mail.subject)).toEqual(["One", "Two", "One"]);
    expect(chat.mailsTo(priya, "One")).toEqual([chat.mails[0], chat.mails[3]]);
    expect(chat.mailsTo("nobody@example.com")).toEqual([]);
  });

  it("gives the newest link to an address, and throws when it was sent none", async () => {
    const first = await signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "acme" });
    const second = await signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "beta" });
    await signedUpOwner({ ...dbs, chat }, { email: "sam@example.com" });
    expect(second.link.token).not.toBe(first.link.token);
    expect(chat.confirmLinkTo(priya)).toEqual(second.link);
    expect(() => chat.confirmLinkTo("nobody@example.com")).toThrow("nobody@example.com");
    expect(() => chat.resetLinkTo(priya)).toThrow(priya);
  });
});

describe("the signed-up owner", () => {
  it("has the shared values, and waits in the EU with nothing confirmed", async () => {
    const { workspaceId, link } = await signedUpOwner(dbs, { email: priya });
    expect(link).toMatchObject({ region: "eu", href: expect.stringContaining("/verify-email?") });
    expect(await (await dbs.regionDbs("eu")).select().from(unfinishedSignUp)).toMatchObject([{ id: workspaceId, email: priya, workspaceName: "Acme", timezone: "Europe/London" }]);
    expect(await dbs.workspaces.all()).toEqual([]);
  });

  it("has whatever a test says is different", async () => {
    const owner = await signedUpOwner(dbs, { email: priya, workspaceName: "Shah Lamps", workspaceAddress: "lamps", dataRegion: "uk" });
    expect(owner).toMatchObject({ workspaceSlug: "lamps", link: { region: "uk" } });
    await verifyLink(dbs, owner.link);
    expect(await settingsOf(await dbs.workspaces.open(owner.workspaceId))).toMatchObject({ name: "Shah Lamps" });
  });

  it("throws when the sign-up is refused, or its email doesn't go", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "acme" });
    await expect(signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "acme" })).rejects.toThrow("taken");
    chat.failNext(Infinity);
    await expect(signedUpOwner({ ...dbs, chat }, { email: priya, workspaceAddress: "beta" })).rejects.toThrow("didn't go");
  });

  it("can be made by the test itself, from the same values", async () => {
    chat.failNext(Infinity);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await signUpOwner({ ...dbs, chatNow: chat.chatNow }, signUpValues({ email: priya, workspaceAddress: "acme" }))).toMatchObject({ ok: true, workspaceSlug: "acme" });
  });
});
