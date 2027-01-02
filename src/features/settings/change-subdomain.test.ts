// Changing the subdomain (#152, baseline §1g, §1k) against a real Postgres (PGlite, in memory), with real sign-ups,
// passwords and sessions, a mail service that records what it is given, and a fake clock.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDbs } from "@/db/client";
import { account, user } from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import { runDailyCleanup } from "@/features/auth/daily-cleanup";
import { signIn } from "@/features/auth/sign-in";
import { recentSignIns } from "@/features/auth/sign-in-audit";
import { signUpOwner } from "@/features/auth/sign-up";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { findWorkspace } from "@/features/workspaces/workspaces";
import { type Auth } from "@/lib/auth";
import type { Mail, Mailer } from "@/lib/mailer";
import { testChatNowMail, type TestChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner } from "@/test/workspaces";
import { testFileStore } from "@/test/files";
import { changeSubdomain, newSubdomainError, sendSubdomainChanged, subdomainChangeableOn, type ChangeSubdomainInput } from "./change-subdomain";

type Asking = Parameters<typeof changeSubdomain>[1];

let regionDbs: RegionDbs;
let main: MainDb;
let workspaces: WorkspaceDirectory;
/** What sends Acme's "Your account was locked", its emails in the one list. */
let chat: TestChatNowMail;
/** Acme's own logins, and the unfinished sign-ups'. */
let auth: Auth;
let mails: Mail[];
const mailer: Mailer = {
  async send(mail) {
    mails.push(mail);
    return { id: `service-${mails.length}` };
  },
};

const start = new Date("2026-12-24T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const day = (days: number) => vi.setSystemTime(new Date(start.getTime() + days * DAY));

const password = "correct-horse-1";
const wrong = "wrong-horse-9";

/** Priya, Acme's owner, as requireWorkspace() gives her. */
let priya: Asking;

/** A verified owner of a workspace, and what these functions ask of them there. */
async function owner(email: string, name: string, subdomain: string) {
  const made = await verifiedOwner({ regionDbs, main, workspaces, mailer }, { email, password, workspaceName: name, workspaceAddress: subdomain });
  const asking: Asking = {
    staff: { id: made.userId, email, role: "owner", firstName: "Priya", surname: "Shah" },
    workspace: { id: made.workspaceId, name, region: "eu", timezone: "Europe/London" },
    db: made.db,
  };
  return { ...made, asking };
}

/** Sam, Acme's second staff member, with the owner's password. */
async function addSam() {
  const [hers] = await priya.db.select().from(account);
  await priya.db.insert(user).values({ id: "u-sam", name: "Sam", email: "sam@example.com", emailVerified: true, role: "member" });
  await priya.db.insert(account).values({ ...hers, id: "a-sam", accountId: "u-sam", userId: "u-sam" });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  mails = [];
  ({ main, regionDbs, workspaces } = await testDatabases());
  const acme = await owner("priya@example.com", "Acme", "acme");
  auth = acme.auth;
  chat = acme.chat;
  priya = acme.asking;
  mails = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const change = (values: Partial<ChangeSubdomainInput> = {}, who = priya, theirAuth = auth) =>
  changeSubdomain({ auth: theirAuth, region: "eu", main, chatNow: chat.chatNow }, who, { subdomain: "acme-help", password, ...values });

const subdomainNow = async () => (await list.workspace(main, priya.workspace.id))!.subdomain;

/** Signs in as the action does at a subdomain: with the logins of the workspace that is there now, if any. */
async function signInAt(subdomain: string, given: string) {
  const found = await findWorkspace({ main, workspaces }, subdomain);
  const staffAuth = found?.slug === subdomain ? auth : null;
  return signIn({ regionDbs, main, staffAuth, subdomain }, { email: "priya@example.com", password: given });
}

/** Signs in, and returns the request headers of the browser's new session. */
async function browserSignedIn(email: string, auth: Auth): Promise<Headers> {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  return new Headers({ cookie: response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
}
const isSignedIn = async (headers: Headers, auth: Auth) => (await auth.api.getSession({ headers })) !== null;

describe("a change of subdomain", () => {
  it("takes effect at once: staff sign in at the new one, and no longer at the old one", async () => {
    expect(await change()).toMatchObject({ ok: true, changed: { from: "acme", to: "acme-help" } });
    expect(await subdomainNow()).toBe("acme-help");
    expect(await signInAt("acme-help", password)).toMatchObject({ ok: true });
    expect(await signInAt("acme", password)).toEqual({ ok: false, error: "wrong" });
  });

  it("signs every staff member of the workspace out, with a line saying why, and nobody else", async () => {
    // Sam becomes Acme's second staff member; Bo owns another workspace.
    await addSam();
    const bo = await owner("bo@example.com", "Bolt", "bolt");
    const [priyas, phone, sams] = await Promise.all(["priya@example.com", "priya@example.com", "sam@example.com"].map((email) => browserSignedIn(email, auth)));
    const bos = await browserSignedIn("bo@example.com", bo.auth);

    expect(await change()).toMatchObject({ ok: true });

    expect(await Promise.all([priyas, phone, sams].map((browser) => isSignedIn(browser, auth)))).toEqual([false, false, false]);
    expect(await isSignedIn(bos, bo.auth)).toBe(true);
    expect((await recentSignIns(priya.db, "u-sam")).map(({ event }) => event)).toEqual(["Signed out: subdomain changed", "Signed in"]);
    // Nor does switching back bring an earlier session to life.
    expect(await change({ subdomain: "acme" })).toMatchObject({ ok: true });
    expect(await isSignedIn(priyas, auth)).toBe(false);
  });

  it.each(["admin", "agent", "member"])("isn't for a staff member whose role is %s", async (role) => {
    const agent = { ...priya, staff: { ...priya.staff, role } };
    expect(await change({}, agent)).toBeNull();
    expect(await newSubdomainError(main, agent, "acme-help")).toBeNull();
    expect(await subdomainNow()).toBe("acme");
  });
});

describe("the new subdomain", () => {
  it("follows sign-up's rules, can't be another workspace's or the one it is now, and nothing changes when refused", async () => {
    await owner("bo@example.com", "Bolt", "bolt");
    const refusals = {
      "": "Use at least 3 characters",
      ab: "Use at least 3 characters",
      "Acme Help": "Use only lowercase letters, numbers and hyphens",
      support: "That subdomain is reserved",
      bolt: "That subdomain is taken",
      acme: "That's already your subdomain",
    };
    for (const [subdomain, message] of Object.entries(refusals)) {
      expect(await change({ subdomain })).toEqual({ ok: false, fieldErrors: { subdomain: message } });
      expect(await newSubdomainError(main, priya, subdomain)).toBe(message);
    }
    expect(await newSubdomainError(main, priya, "acme-help")).toBeNull();
    expect(await subdomainNow()).toBe("acme");
    expect(await subdomainChangeableOn(main, priya)).toBeNull();
  });

  it("is taken for the loser when two workspaces want it at the same moment", async () => {
    const bo = await owner("bo@example.com", "Bolt", "bolt");
    const results = await Promise.all([change({ subdomain: "helpful" }), change({ subdomain: "helpful" }, bo.asking, bo.auth)]);
    expect(results.filter((result) => result?.ok)).toHaveLength(1);
    expect(results.find((result) => !result?.ok)).toEqual({ ok: false, fieldErrors: { subdomain: "That subdomain is taken" } });
  });
});

describe("the owner's password", () => {
  it("must be given and right; every bad field gets its message", async () => {
    expect(await change({ password: wrong })).toEqual({ ok: false, fieldErrors: { password: "That password is wrong" } });
    expect(await change({ password: "", subdomain: "ab" })).toEqual({
      ok: false,
      fieldErrors: { subdomain: "Use at least 3 characters", password: "Enter your password" },
    });
    expect(await subdomainNow()).toBe("acme");
    // An empty one isn't a try.
    expect((await recentSignIns(priya.db, priya.staff.id)).map(({ event }) => event)).toEqual(["Wrong password"]);
  });

  it("locks the account at the 5th wrong try in a row, sign-in's included, and then not even the right one is taken", async () => {
    await signInAt("acme", wrong);
    for (let tries = 2; tries <= 4; tries++) expect(await change({ password: wrong })).toMatchObject({ fieldErrors: { password: "That password is wrong" } });
    const locked = { ok: false, problem: "This account is locked for 15 minutes after too many wrong passwords." };
    expect(await change({ password: wrong })).toEqual(locked);
    expect(await change()).toEqual(locked);
    expect(mails.map(({ to, subject, region }) => [to, subject, region])).toEqual([["priya@example.com", "Your account was locked", "eu"]]);
    expect(mails[0].headers).toEqual({ "Auto-Submitted": "auto-generated" });
    expect(await signInAt("acme", password)).toEqual({ ok: false, error: "locked" });

    vi.setSystemTime(new Date(start.getTime() + 16 * 60 * 1000));
    expect(await change()).toMatchObject({ ok: true });
  });

  it("says the account is locked even when the email about it can't be sent, after three tries (#463)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let tries = 1; tries <= 4; tries++) await change({ password: wrong });
    chat.failNext(Infinity);
    const locked = { ok: false, problem: "This account is locked for 15 minutes after too many wrong passwords." };
    expect(await change({ password: wrong })).toEqual(locked);
    expect(chat.tries).toHaveLength(3);
    expect(log.mock.calls.flat().join(" ")).not.toContain("priya@example.com");
    expect(await change()).toEqual(locked);
    expect(chat.tries).toHaveLength(3);
    expect(mails).toEqual([]);
  });

  it("starts the count of wrong tries again when it is right", async () => {
    for (let tries = 1; tries <= 4; tries++) await change({ password: wrong });
    // Refused for its subdomain, but the password was right.
    await change({ subdomain: "support" });
    expect(await change({ password: wrong })).toEqual({ ok: false, fieldErrors: { password: "That password is wrong" } });
  });
});

describe("the limit of 2 changes in any 30 days", () => {
  it("refuses the third, a switch back included, until the oldest of the two is 30 days old", async () => {
    expect(await change()).toMatchObject({ ok: true });
    day(10);
    expect(await subdomainChangeableOn(main, priya)).toBeNull();
    expect(await change({ subdomain: "acme" })).toMatchObject({ ok: true });

    // 24 December and 30 days.
    day(29);
    expect(await subdomainChangeableOn(main, priya)).toBe("23 Jan 2027");
    // Before anything else: a wrong password here isn't a try.
    expect(await change({ subdomain: "acme-3", password: wrong })).toEqual({ ok: false, changeableOn: "23 Jan 2027" });
    expect(await subdomainNow()).toBe("acme");

    day(30);
    expect(await subdomainChangeableOn(main, priya)).toBeNull();
    expect(await change({ subdomain: "acme-3" })).toMatchObject({ ok: true });
    // The two are now of day 10 and day 30.
    expect(await subdomainChangeableOn(main, priya)).toBe("2 Feb 2027");
  });

  it("holds for two changes at the same moment", async () => {
    await change();
    const results = await Promise.all([change({ subdomain: "acme-2" }), change({ subdomain: "acme-3" })]);
    expect(results.filter((result) => result?.ok)).toHaveLength(1);
    expect(results.find((result) => !result?.ok)).toEqual({ ok: false, changeableOn: "23 Jan 2027" });
  });
});

describe("the old subdomain", () => {
  const signUpAt = (subdomain: string) =>
    signUpOwner(
      { regionDbs, main, chatNow: testChatNowMail(regionDbs).chatNow },
      { email: `new-${subdomain}@example.com`, password, workspaceName: "New", workspaceAddress: subdomain, timezone: "Europe/London", dataRegion: "eu" },
    );

  it("is nobody else's to take for 90 days, by a sign-up or a change, and its own workspace's all along", async () => {
    const bo = await owner("bo@example.com", "Bolt", "bolt");
    await change();
    day(89.9);
    expect(await signUpAt("acme")).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
    expect(await change({ subdomain: "acme" }, bo.asking, bo.auth)).toEqual({ ok: false, fieldErrors: { subdomain: "That subdomain is taken" } });
    expect(await newSubdomainError(main, priya, "acme")).toBeNull();

    day(90);
    expect(await signUpAt("acme")).toMatchObject({ ok: true });
    expect(await list.at(main, "acme")).toMatchObject({ held: { region: "eu" } });
    expect(await newSubdomainError(main, priya, "acme")).toBe("That subdomain is taken");
  });

  it("is released by the daily job after 90 days", async () => {
    await change();
    day(89.9);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ releasedSubdomains: 0 });
    day(90);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ releasedSubdomains: 1 });
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ releasedSubdomains: 0 });
  });
});

describe("the email to staff", () => {
  /** ChatNow email, whose emails go on into the one list. */
  const sender = (through = mailer) => testChatNowMail(regionDbs, { through });
  const changed = async () => {
    const result = await change();
    if (!result?.ok) throw new Error("not changed");
    return result.changed;
  };

  it("goes to every staff member, the owner too, and says who changed it, both subdomains and the new email address", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "chatnow.help");
    await addSam();
    await owner("bo@example.com", "Bolt", "bolt");
    mails = [];

    await sendSubdomainChanged({ db: priya.db, chatNow: sender().chatNow }, await changed());

    expect(mails.map(({ to }) => to).sort()).toEqual(["priya@example.com", "sam@example.com"]);
    for (const mail of mails) {
      expect(mail.subject).toBe("Acme's helpdesk has a new address");
      expect(mail).toMatchObject({ region: "eu" });
      expect(mail.from).toBeUndefined();
      expect(mail.headers).toEqual({ "Auto-Submitted": "auto-generated" });
      expect(mail.text).toBe(
        "Priya Shah changed the subdomain from acme to acme-help.\n\n" +
          "Sign in at acme-help.chatnow.help. The old address takes you there for 90 days.\n\n" +
          "Your helpdesk's email address is now acme-help@mail.chatnow.help. The old one keeps receiving for 90 days.",
      );
      expect(mail.html).toContain('<a href="https://acme-help.chatnow.help/sign-in">acme-help.chatnow.help</a>');
    }
    // Each person's has a key of its own, with no address in it.
    const keys = mails.map(({ idempotencyKey }) => idempotencyKey!);
    expect(new Set(keys).size).toBe(2);
    expect(keys.join()).not.toContain("@");
  });

  it("still goes to the others when one can't be sent, and names are only text in it", async () => {
    await addSam();
    priya = { ...priya, staff: { ...priya.staff, firstName: "<b>Priya" } };
    mails = [];
    const failing: Mailer = { send: async (mail) => (mail.to === "priya@example.com" ? Promise.reject(new Error("down")) : mailer.send(mail)) };
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const chat = sender(failing);

    await sendSubdomainChanged({ db: priya.db, chatNow: chat.chatNow }, await changed());

    expect(mails.map(({ to }) => to)).toEqual(["sam@example.com"]);
    // Tried three times, under one key.
    const hers = chat.tries.filter(({ to }) => to === "priya@example.com");
    expect(hers).toHaveLength(3);
    expect(new Set(hers.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1);
    expect(mails[0].html).toContain("&lt;b&gt;Priya Shah changed");
  });
});
