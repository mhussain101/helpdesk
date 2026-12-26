// Changing the subdomain (#152, baseline §1g, §1k) against a real Postgres (PGlite, in memory), with real sign-ups,
// passwords and sessions, a mail service that records what it is given, and a fake clock.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { runDailyCleanup } from "@/features/auth/daily-cleanup";
import { signIn } from "@/features/auth/sign-in";
import { recentSignIns } from "@/features/auth/sign-in-audit";
import { signUpOwner } from "@/features/auth/sign-up";
import { createWorkspaceDirectory, memoryServer } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import { createAuth, type Auth } from "@/lib/auth";
import type { Mail, Mailer } from "@/lib/mailer";
import { changeSubdomain, newSubdomainError, sendSubdomainChanged, subdomainChangeableOn, type ChangeSubdomainInput } from "./change-subdomain";

let db: Db;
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
let priya: Parameters<typeof changeSubdomain>[1];

async function owner(email: string, name: string, subdomain: string) {
  const result = await signUpOwner(
    { auth, db, mailer },
    { email, password, workspaceName: name, workspaceAddress: subdomain, timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!result.ok) throw new Error(`sign-up failed: ${JSON.stringify(result.fieldErrors)}`);
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, result.userId));
  const [{ id }] = await db.select({ id: organization.id }).from(organization).where(eq(organization.slug, subdomain));
  return { userId: result.userId, workspaceId: id };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  mails = [];
  db = await createPgliteDb("memory://");
  auth = createAuth(db, { mailer, nextjs: false });
  const { userId, workspaceId } = await owner("priya@example.com", "Acme", "acme");
  priya = {
    staff: { id: userId, email: "priya@example.com", role: "owner", firstName: "Priya", surname: "Shah" },
    workspace: { id: workspaceId, name: "Acme", timezone: "Europe/London" },
  };
  mails = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const change = (values: Partial<ChangeSubdomainInput> = {}, who = priya) =>
  changeSubdomain({ auth, db, mailer }, who, { subdomain: "acme-help", password, ...values });

const subdomainNow = async () =>
  (await db.select({ slug: organization.slug }).from(organization).where(eq(organization.id, priya.workspace.id)))[0].slug;

/** Signs in at a subdomain, and returns the request headers of the browser's new session. */
async function browserSignedIn(email: string): Promise<Headers> {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  return new Headers({ cookie: response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
}
const isSignedIn = async (headers: Headers) => (await auth.api.getSession({ headers })) !== null;

describe("a change of subdomain", () => {
  it("takes effect at once: staff sign in at the new one, and no longer at the old one", async () => {
    expect(await change()).toMatchObject({ ok: true, changed: { from: "acme", to: "acme-help" } });
    expect(await subdomainNow()).toBe("acme-help");
    expect(await signIn({ auth, db, subdomain: "acme-help" }, { email: "priya@example.com", password })).toMatchObject({ ok: true });
    expect(await signIn({ auth, db, subdomain: "acme" }, { email: "priya@example.com", password })).toEqual({ ok: false, error: "wrong" });
  });

  it("signs every staff member of the workspace out, with a line saying why, and nobody else", async () => {
    // Sam becomes Acme's second staff member; Bo owns another workspace.
    const sam = await owner("sam@example.com", "Sam's", "sams");
    await db.update(member).set({ organizationId: priya.workspace.id, role: "member" }).where(eq(member.userId, sam.userId));
    await owner("bo@example.com", "Bolt", "bolt");
    const [priyas, phone, sams, bos] = await Promise.all(
      ["priya@example.com", "priya@example.com", "sam@example.com", "bo@example.com"].map(browserSignedIn),
    );

    expect(await change()).toMatchObject({ ok: true });

    expect(await Promise.all([priyas, phone, sams, bos].map(isSignedIn))).toEqual([false, false, false, true]);
    expect((await recentSignIns(db, sam.userId)).map(({ event }) => event)).toEqual(["Signed out: subdomain changed", "Signed in"]);
    // Nor does switching back bring an earlier session to life.
    expect(await change({ subdomain: "acme" })).toMatchObject({ ok: true });
    expect(await isSignedIn(priyas)).toBe(false);
  });

  it.each(["admin", "agent", "member"])("isn't for a staff member whose role is %s", async (role) => {
    const agent = { ...priya, staff: { ...priya.staff, role } };
    expect(await change({}, agent)).toBeNull();
    expect(await newSubdomainError(db, agent, "acme-help")).toBeNull();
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
      expect(await newSubdomainError(db, priya, subdomain)).toBe(message);
    }
    expect(await newSubdomainError(db, priya, "acme-help")).toBeNull();
    expect(await subdomainNow()).toBe("acme");
    expect(await subdomainChangeableOn(db, priya)).toBeNull();
  });

  it("is taken for the loser when two workspaces want it at the same moment", async () => {
    const bo = await owner("bo@example.com", "Bolt", "bolt");
    const boss = { ...priya, staff: { ...priya.staff, id: bo.userId, email: "bo@example.com" }, workspace: { ...priya.workspace, id: bo.workspaceId } };
    const results = await Promise.all([change({ subdomain: "helpful" }), change({ subdomain: "helpful" }, boss)]);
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
    expect((await recentSignIns(db, priya.staff.id)).map(({ event }) => event)).toEqual(["Wrong password"]);
  });

  it("locks the account at the 5th wrong try in a row, sign-in's included, and then not even the right one is taken", async () => {
    await signIn({ auth, db, subdomain: "acme" }, { email: "priya@example.com", password: wrong });
    for (let tries = 2; tries <= 4; tries++) expect(await change({ password: wrong })).toMatchObject({ fieldErrors: { password: "That password is wrong" } });
    const locked = { ok: false, problem: "This account is locked for 15 minutes after too many wrong passwords." };
    expect(await change({ password: wrong })).toEqual(locked);
    expect(await change()).toEqual(locked);
    expect(mails.map(({ to, subject }) => [to, subject])).toEqual([["priya@example.com", "Your account was locked"]]);
    expect(await signIn({ auth, db, subdomain: "acme" }, { email: "priya@example.com", password })).toEqual({ ok: false, error: "locked" });

    vi.setSystemTime(new Date(start.getTime() + 16 * 60 * 1000));
    expect(await change()).toMatchObject({ ok: true });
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
    expect(await subdomainChangeableOn(db, priya)).toBeNull();
    expect(await change({ subdomain: "acme" })).toMatchObject({ ok: true });

    // 24 December and 30 days.
    day(29);
    expect(await subdomainChangeableOn(db, priya)).toBe("23 Jan 2027");
    // Before anything else: a wrong password here isn't a try.
    expect(await change({ subdomain: "acme-3", password: wrong })).toEqual({ ok: false, changeableOn: "23 Jan 2027" });
    expect(await subdomainNow()).toBe("acme");

    day(30);
    expect(await subdomainChangeableOn(db, priya)).toBeNull();
    expect(await change({ subdomain: "acme-3" })).toMatchObject({ ok: true });
    // The two are now of day 10 and day 30.
    expect(await subdomainChangeableOn(db, priya)).toBe("2 Feb 2027");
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
      { auth, db, mailer },
      { email: `new-${subdomain}@example.com`, password, workspaceName: "New", workspaceAddress: subdomain, timezone: "Europe/London", dataRegion: "eu" },
    );

  it("leads to the workspace's subdomain of the day for 90 days, then to nothing", async () => {
    await change();
    day(20);
    await change({ subdomain: "acme-3" });
    expect(await helpdeskAt(db, "acme")).toBe("acme-3");
    expect(await helpdeskAt(db, "acme-help")).toBe("acme-3");
    expect(await helpdeskAt(db, "acme-3")).toBe("acme-3");

    day(89.9);
    expect(await helpdeskAt(db, "acme")).toBe("acme-3");
    day(90);
    expect(await helpdeskAt(db, "acme")).toBeNull();
    // Its own 90 days count from when it was left.
    expect(await helpdeskAt(db, "acme-help")).toBe("acme-3");
  });

  it("is nobody else's to take for 90 days, by a sign-up or a change, and its own workspace's all along", async () => {
    const bo = await owner("bo@example.com", "Bolt", "bolt");
    const boss = { ...priya, staff: { ...priya.staff, id: bo.userId, email: "bo@example.com" }, workspace: { ...priya.workspace, id: bo.workspaceId } };
    await change();
    day(89.9);
    expect(await signUpAt("acme")).toEqual({ ok: false, fieldErrors: { workspaceAddress: "That subdomain is taken" } });
    expect(await change({ subdomain: "acme" }, boss)).toEqual({ ok: false, fieldErrors: { subdomain: "That subdomain is taken" } });
    expect(await newSubdomainError(db, priya, "acme")).toBeNull();

    day(90);
    expect(await signUpAt("acme")).toMatchObject({ ok: true });
    expect(await helpdeskAt(db, "acme")).toBe("acme");
    expect(await newSubdomainError(db, priya, "acme")).toBe("That subdomain is taken");
  });

  it("is the workspace's own again after a switch back, and the one left behind leads there", async () => {
    await change();
    day(1);
    await change({ subdomain: "acme" });
    expect(await helpdeskAt(db, "acme")).toBe("acme");
    expect(await helpdeskAt(db, "acme-help")).toBe("acme");
  });

  it("is released by the daily job after 90 days", async () => {
    const workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
    await change();
    day(89.9);
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ releasedSubdomains: 0 });
    day(90);
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ releasedSubdomains: 1 });
    expect(await runDailyCleanup({ db, workspaces })).toMatchObject({ releasedSubdomains: 0 });
  });
});

describe("the email to staff", () => {
  const changed = async () => {
    const result = await change();
    if (!result?.ok) throw new Error("not changed");
    return result.changed;
  };

  it("goes to every staff member, the owner too, and says who changed it, both subdomains and the new email address", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "chatnow.help");
    const sam = await owner("sam@example.com", "Sam's", "sams");
    await db.update(member).set({ organizationId: priya.workspace.id, role: "member" }).where(eq(member.userId, sam.userId));
    await owner("bo@example.com", "Bolt", "bolt");
    mails = [];

    await sendSubdomainChanged({ db, mailer }, await changed());

    expect(mails.map(({ to }) => to).sort()).toEqual(["priya@example.com", "sam@example.com"]);
    for (const mail of mails) {
      expect(mail.subject).toBe("Acme's helpdesk has a new address");
      expect(mail.from).toBeUndefined();
      expect(mail.text).toBe(
        "Priya Shah changed the subdomain from acme to acme-help.\n\n" +
          "Sign in at acme-help.chatnow.help. The old address takes you there for 90 days.\n\n" +
          "Your helpdesk's email address is now acme-help@mail.chatnow.help. The old one keeps receiving for 90 days.",
      );
      expect(mail.html).toContain('<a href="https://acme-help.chatnow.help/sign-in">acme-help.chatnow.help</a>');
    }
  });

  it("still goes to the others when one can't be sent, and names are only text in it", async () => {
    const sam = await owner("sam@example.com", "Sam's", "sams");
    await db.update(member).set({ organizationId: priya.workspace.id, role: "member" }).where(eq(member.userId, sam.userId));
    priya = { ...priya, staff: { ...priya.staff, firstName: "<b>Priya" } };
    mails = [];
    const failing: Mailer = { send: async (mail) => (mail.to === "priya@example.com" ? Promise.reject(new Error("down")) : mailer.send(mail)) };
    vi.spyOn(console, "error").mockImplementationOnce(() => {});

    await sendSubdomainChanged({ db, mailer: failing }, await changed());

    expect(mails.map(({ to }) => to)).toEqual(["sam@example.com"]);
    expect(mails[0].html).toContain("&lt;b&gt;Priya Shah changed");
  });
});
