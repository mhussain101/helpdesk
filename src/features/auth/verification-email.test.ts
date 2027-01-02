// "Send the email again" (#5, D82): a one-minute wait, at most 3 emails in 24 hours, only the newest link works.
// Real Postgres (PGlite, in memory), a mail service that is a list and a fake clock.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { sentStaffEmail, unfinishedSignUp } from "@/db/schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { resendFromHoldingPage } from "./change-email";
import { getResendStatus } from "./verification-email";
import { signUpOwner } from "./sign-up";
import { findSignUp } from "./unfinished-sign-ups";
import { verifyLink } from "./verification";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let by: TestChatNowMail;

const start = new Date("2026-12-20T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  ({ main, regionDbs, workspaces } = await testDatabases());
  db = await regionDbs("eu");
  by = testChatNowMail(regionDbs);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const email = "priya@example.com";

async function signUp(workspaceAddress = "acme") {
  const result = await signUpOwner({ regionDbs, main, chatNow: by.chatNow }, { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress, timezone: "Europe/London", dataRegion: "eu" });
  if (!result.ok) throw new Error("sign-up failed");
  return result.workspaceId;
}
const emailsTo = async (to: string) => by.mails.filter((m) => m.to === to);
const tokenIn = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
const latestToken = async () => tokenIn((await emailsTo(email)).at(-1)!.text);
const resend = (signUpId: string) => resendFromHoldingPage({ db, region: "eu", chatNow: by.chatNow }, signUpId);
/** Whether the sign-up still waits in the region database: verifying takes it out (#215). */
const isWaiting = async (signUpId: string) => (await db.$count(unfinishedSignUp, eq(unfinishedSignUp.id, signUpId))) === 1;

describe("the email (#464)", () => {
  const MARKED = { region: "eu", subject: "Confirm your email address", headers: { "Auto-Submitted": "auto-generated" } };
  const savedLink = async (id: string) => {
    const { linkHash, linkExpiresAt, emailServiceId } = (await findSignUp(db, id))!;
    return { linkHash, linkExpiresAt, emailServiceId };
  };

  it("is tried three times at sign-up and when sent again, under a key of its own that holds no token and no address", async () => {
    by.failNext(2);
    const signUpId = await signUp();
    expect(by.tries).toHaveLength(3);
    at(MINUTE);
    by.failNext(2);
    await resend(signUpId);
    expect(by.tries).toHaveLength(6);
    expect(by.mails).toMatchObject([MARKED, MARKED]);

    const keys = by.tries.map((mail) => mail.idempotencyKey!);
    expect(new Set(keys.slice(0, 3)).size).toBe(1);
    expect(new Set(keys.slice(3)).size).toBe(1);
    expect(keys[0]).not.toBe(keys[3]);
    for (const [i, mail] of by.tries.entries()) {
      // The token is the sign-up's ID and a secret.
      for (const part of tokenIn(mail.text).split(".")) expect(keys[i]).not.toContain(part);
      expect(keys[i]).not.toContain("@");
    }
  });

  it("saves its link with the mail service's ID once it has gone, and leaves the last link working when it can't go", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    by.failNext(3);
    const signUpId = await signUp();
    expect(await savedLink(signUpId)).toEqual({ linkHash: null, linkExpiresAt: null, emailServiceId: null });

    at(MINUTE);
    expect((await resend(signUpId)).status).toBe("sent");
    const saved = await savedLink(signUpId);
    expect(saved).toMatchObject({ linkHash: expect.any(String), emailServiceId: "service-1" });

    at(2 * MINUTE);
    by.failNext(3);
    await resend(signUpId);
    expect(await savedLink(signUpId)).toEqual(saved);
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestToken() })).toMatchObject({ status: "verified", email });
  });

  it("is remembered for a bounce by its sign-up alone", async () => {
    await signUp();
    expect(await db.$count(sentStaffEmail)).toBe(0);
  });
});

describe("the one-minute wait", () => {
  it("refuses a resend within a minute of the last email, and sends one after", async () => {
    const signUpId = await signUp();
    expect(await getResendStatus(db, email)).toEqual({ state: "wait", until: new Date(start.getTime() + MINUTE) });

    at(59 * SECOND);
    expect(await resend(signUpId)).toEqual({ status: "wait", until: new Date(start.getTime() + MINUTE) });
    expect(await emailsTo(email)).toHaveLength(1);

    at(MINUTE);
    expect(await getResendStatus(db, email)).toEqual({ state: "ready" });
    expect(await resend(signUpId)).toEqual({ status: "sent", until: new Date(start.getTime() + 2 * MINUTE) });
    const mails = await emailsTo(email);
    expect(mails).toHaveLength(2);
    expect(mails[1].subject).toBe("Confirm your email address");
    expect(mails[1].text).toContain("The link works for 24 hours.");

    // The wait starts again from the new email.
    at(MINUTE + 30 * SECOND);
    expect((await resend(signUpId)).status).toBe("wait");
    expect(await emailsTo(email)).toHaveLength(2);
  });

  it("sends one email when the button is pressed twice at once", async () => {
    const signUpId = await signUp();
    at(MINUTE);
    const results = await Promise.all([resend(signUpId), resend(signUpId)]);
    expect(results.map((r) => r.status).sort()).toEqual(["sent", "wait"]);
    expect(await emailsTo(email)).toHaveLength(2);
  });
});

describe("the daily limit", () => {
  it("allows 3 emails in 24 hours counting the first, then refuses until the first is a day old", async () => {
    const signUpId = await signUp();
    at(HOUR);
    expect((await resend(signUpId)).status).toBe("sent");
    at(2 * HOUR);
    expect((await resend(signUpId)).status).toBe("sent");
    expect(await emailsTo(email)).toHaveLength(3);

    at(3 * HOUR);
    expect(await getResendStatus(db, email)).toEqual({ state: "limit" });
    expect(await resend(signUpId)).toEqual({ status: "limit" });
    at(24 * HOUR - SECOND);
    expect(await resend(signUpId)).toEqual({ status: "limit" });
    expect(await emailsTo(email)).toHaveLength(3);

    // 24 hours after the first email, it no longer counts: one more may go, and then the limit holds again.
    at(24 * HOUR);
    expect((await resend(signUpId)).status).toBe("sent");
    at(24 * HOUR + 30 * MINUTE);
    expect(await resend(signUpId)).toEqual({ status: "limit" });
    expect(await emailsTo(email)).toHaveLength(4);
  });
});

describe("only the newest link works", () => {
  it("refuses links from earlier emails", async () => {
    const signUpId = await signUp();
    const first = await latestToken();
    at(MINUTE);
    await resend(signUpId);
    const second = await latestToken();
    at(2 * MINUTE);
    await resend(signUpId);
    const third = await latestToken();
    expect(new Set([first, second, third]).size).toBe(3);

    for (const old of [first, second]) {
      expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: old })).toEqual({ status: "invalid" });
    }
    expect(await isWaiting(signUpId)).toBe(true);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: third })).toMatchObject({ status: "verified", email });
    expect(await isWaiting(signUpId)).toBe(false);
  });
});

describe("after verifying", () => {
  it("sends nothing more", async () => {
    const signUpId = await signUp();
    await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: await latestToken() });
    at(MINUTE);
    expect(await resend(signUpId)).toMatchObject({ status: "verified" });
    expect(await emailsTo(email)).toHaveLength(1);
  });
});

describe("two sign-ups with one email (#216)", () => {
  it("share its wait and its 3 emails a day, and each keeps its own newest link", async () => {
    const acme = await signUp();
    const acmeLink = await latestToken();
    at(10 * SECOND); // no wait at sign-up
    const beta = await signUp("beta"); // the 2nd
    const betaLink = await latestToken();
    expect((await resend(acme)).status).toBe("wait");
    at(MINUTE + 10 * SECOND);
    expect((await resend(beta)).status).toBe("sent"); // the 3rd
    const betaNewest = await latestToken();
    at(3 * MINUTE);
    expect([await resend(acme), await resend(beta)]).toEqual([{ status: "limit" }, { status: "limit" }]);
    expect(await emailsTo(email)).toHaveLength(3);

    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: betaLink })).toEqual({ status: "invalid" });
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: acmeLink })).toMatchObject({ status: "verified", subdomain: "acme" });
    expect(await verifyLink({ regionDbs, main, workspaces }, { region: "eu", token: betaNewest })).toMatchObject({ status: "verified", subdomain: "beta" });
  });
});
