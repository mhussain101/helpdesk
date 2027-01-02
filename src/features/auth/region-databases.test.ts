// The region databases (#219, ADR-0010): what is kept of a sign-up, a login's email and the limit counts is in the data
// region it belongs to, and in no other. Real Postgres (PGlite, in memory): the main database, a region database for each
// region, and each workspace's own on its region's server.
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { sentStaffEmail } from "@/db/schema";
import { emailCount } from "@/db/workspace-schema";
import * as list from "@/db/workspace-list";
import type { WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { countSend } from "@/features/web-form/ip-limit";
import { findPublicWorkspace } from "@/features/workspaces/workspaces";
import type { Mail, Mailer } from "@/lib/mailer";
import { REGIONS, type Region } from "@/lib/regions";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner } from "@/test/workspaces";
import { testFileStore } from "@/test/files";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { runDailyCleanup } from "./daily-cleanup";
import { failedSignIns } from "./ip-limit";
import { requestPasswordReset } from "./password-reset";
import { signIn } from "./sign-in";
import { signUpOwner } from "./sign-up";
import { sendSubdomainReminder } from "./subdomain-reminder";
import { signUpOfBrowser } from "./unfinished-sign-ups";
import { verifyLink } from "./verification";

const third: Region = {
  code: "us",
  label: "US (Virginia)",
  countries: ["US"],
  connection: { url: "US_DATABASE_URL", unpooled: "US_DATABASE_URL_UNPOOLED" },
  mail: { place: "us-east-1", domain: "us.mail.chatnow.help" },
  folder: "workspaces-us",
};

let regionDbs: RegionDbs;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let mails: Mail[];
let chatNow: ChatNowMail;
const mailer: Mailer = {
  async send(mail) {
    mails.push(mail);
    return { id: null };
  },
};

const start = new Date("2026-12-27T09:00:00Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
  vi.stubEnv("VERCEL_ENV", "");
  mails = [];
  ({ main, regionDbs, workspaces } = await testDatabases({ regions: ["eu", "uk", "us"] }));
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});
afterEach(() => {
  const added = REGIONS.indexOf(third);
  if (added >= 0) REGIONS.splice(added, 1);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const email = "priya@example.com";
const password = "correct-horse-1";
const wrong = "wrong-horse-9";
const IP = "203.0.113.7";
const from = (ip: string) => new Headers({ "x-forwarded-for": ip });

async function signUp(dataRegion: string, subdomain = `acme-${dataRegion}`, as = email) {
  const made = await signUpOwner(
    { regionDbs, main, chatNow },
    { email: as, password, workspaceName: "Acme", workspaceAddress: subdomain, timezone: "Europe/London", dataRegion },
  );
  if (!made.ok) throw new Error(`Sign-up refused: ${JSON.stringify(made.fieldErrors)}`);
  return { ...made, link: new URL(mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]) };
}

const open = (link: URL, cookie?: string) =>
  verifyLink({ regionDbs, main, workspaces }, { region: link.searchParams.get("region"), token: link.searchParams.get("token") ?? "", cookie });
const owner = (dataRegion: string, subdomain: string, as = email) =>
  verifiedOwner({ regionDbs, main, workspaces, mailer }, { email: as, password, workspaceAddress: subdomain, dataRegion });
const remind = (ip: string | null = null) => sendSubdomainReminder({ regionDbs, main, chatNow, ip }, { email });

/** The tables of a region database that name this text, whichever tables it really has. */
async function tablesNaming(db: RegionDb, text: string): Promise<string[]> {
  const rows = async (query: ReturnType<typeof sql>) => ((await db.execute(query)) as unknown as { rows: Record<string, unknown>[] }).rows;
  const tables = await rows(sql`select table_name as name from information_schema.tables where table_schema = 'public' order by 1`);
  const naming: string[] = [];
  for (const { name } of tables) {
    if (JSON.stringify(await rows(sql`select * from ${sql.identifier(String(name))}`)).includes(text)) naming.push(String(name));
  }
  return naming;
}

describe.each([
  ["uk", "eu"],
  ["eu", "uk"],
])("a sign-up in %s", (region, other) => {
  it("is kept in that region's database and not in the other's, and leaves only its verified email there", async () => {
    const { link, workspaceId } = await signUp(region);
    expect(await tablesNaming(await regionDbs(region), email)).toEqual(["emails_sent_to_address", "unfinished_sign_up"]);
    expect(await tablesNaming(await regionDbs(region), workspaceId)).toEqual(["signing_up_browser", "unfinished_sign_up"]);

    expect(await open(link)).toEqual({ status: "verified", email, subdomain: `acme-${region}` });
    expect(await tablesNaming(await regionDbs(region), email)).toEqual(["emails_sent_to_address", "verified_staff_email"]);
    expect(await tablesNaming(await regionDbs(region), workspaceId)).toEqual(["verified_staff_email"]);
    for (const text of [email, workspaceId]) expect(await tablesNaming(await regionDbs(other), text)).toEqual([]);
  });

  it("is verified by its own link, which names the region, and hands over the browser that signed up", async () => {
    const { link, pendingCookie } = await signUp(region);
    expect(link.href).toMatch(new RegExp(`^https://chatnow\\.help/verify-email\\?region=${region}&token=`));
    expect(pendingCookie).toMatch(new RegExp(`^${region}\\.`));
    expect(await signUpOfBrowser(regionDbs, pendingCookie)).toMatchObject({ email, region });
    expect(await open(link, pendingCookie)).toMatchObject({ status: "hand-over", subdomain: `acme-${region}` });
    // Pressed again, from any browser.
    expect(await open(link)).toMatchObject({ status: "verified", subdomain: `acme-${region}` });
  });

  it("is verified in a browser that waits on another region's sign-up, even when that region's database can't be reached", async () => {
    const { pendingCookie } = await signUp(other);
    const { link } = await signUp(region);
    const reachable = regionDbs;
    regionDbs = async (code) => {
      if (code === other) throw new Error("unreachable");
      return reachable(code);
    };
    expect(await open(link, pendingCookie)).toEqual({ status: "verified", email, subdomain: `acme-${region}` });
  });

  it("isn't verified by its link with the region removed or changed, before or after it is finished", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { link, workspaceId } = await signUp(region);
    const changed = [other, "", "fr", region.toUpperCase(), null].map((to) => {
      const bad = new URL(link);
      if (to === null) bad.searchParams.delete("region");
      else bad.searchParams.set("region", to);
      return bad;
    });
    for (const bad of changed) expect(await open(bad), bad.search).toEqual({ status: "invalid" });
    await expect(workspaces.open(workspaceId)).rejects.toThrow(/has no database/);

    expect(await open(link)).toMatchObject({ status: "verified" });
    for (const bad of changed) expect(await open(bad), bad.search).toEqual({ status: "invalid" });
    vi.mocked(console.warn).mockRestore();
  });

  it("isn't found by its cookie with the region removed or changed", async () => {
    const { pendingCookie } = await signUp(region);
    const secret = pendingCookie.slice(region.length + 1);
    for (const cookie of [secret, `${other}.${secret}`, `fr.${secret}`, `.${secret}`, region, `${region}.`, "", undefined]) {
      expect(await signUpOfBrowser(regionDbs, cookie), cookie).toBeNull();
    }
  });

  it("gives its holding page to who signs in at its subdomain before verifying", async () => {
    await signUp(region);
    const attempt = (pw: string) =>
      signIn({ regionDbs, main, staffAuth: null, subdomain: `acme-${region}`, headers: from(IP) }, { email, password: pw });
    expect(await attempt(wrong)).toEqual({ ok: false, error: "wrong" });
    const result = await attempt(password);
    expect(await signUpOfBrowser(regionDbs, result.ok && !result.verified ? result.pendingCookie : undefined)).toMatchObject({ email, region });
    // The wrong one was counted in its region.
    expect(await tablesNaming(await regionDbs(region), IP)).toEqual(["sign_in_failure_by_ip"]);
    expect(await tablesNaming(await regionDbs(other), IP)).toEqual([]);
  });

  it("sends every email about its login for its region", async () => {
    const acme = await owner(region, "acme");
    await requestPasswordReset({ workspace: acme }, { email });
    for (let i = 0; i < 5; i++) await signIn({ regionDbs, main, staffAuth: acme.auth, subdomain: "acme" }, { email, password: wrong });
    at(2 * MINUTE);
    await remind();
    expect(mails.map((mail) => [mail.subject, mail.region])).toEqual([
      ["Confirm your email address", region],
      ["Reset your password", region],
      ["Your account was locked", region],
      ["Your helpdesk's address", region],
    ]);
  });
});

describe("\"Forgot your subdomain?\"", () => {
  const reminders = () =>
    mails
      .filter((mail) => mail.subject.startsWith("Your helpdesk"))
      .map((mail) => ({ region: mail.region, names: [...mail.text.matchAll(/([a-z-]+)\.chatnow\.help(?!\/)/g)].map((m) => m[1]) }))
      .sort((a, b) => a.region.localeCompare(b.region));

  it("sends one reminder from each region that has the address, naming the helpdesks there", async () => {
    await owner("eu", "nordwind");
    await owner("uk", "bolt");
    await owner("uk", "acme");
    expect(await remind()).toEqual({ ok: true });
    expect(reminders()).toEqual([
      { region: "eu", names: ["nordwind"] },
      { region: "uk", names: ["acme", "bolt"] },
    ]);
  });

  it("keeps each region's own wait and 3 a day", async () => {
    await owner("eu", "nordwind");
    await remind();
    await owner("uk", "acme");
    // Within the EU's minute, the UK's first may go.
    at(30 * 1000);
    await remind();
    expect(reminders().map((r) => r.region)).toEqual(["eu", "uk"]);
    // The EU has sent its 3 of the day before the UK has.
    at(70 * 1000);
    await remind();
    at(3 * MINUTE);
    await remind();
    at(5 * MINUTE);
    await remind();
    expect(reminders().map((r) => r.region)).toEqual(["eu", "eu", "eu", "uk", "uk", "uk"]);
  });

  it("counts a press once for each IP address, however many regions there are", async () => {
    await owner("eu", "nordwind");
    await owner("uk", "acme");
    for (let i = 0; i < 5; i++) expect(await remind(IP)).toEqual({ ok: true });
    expect(await remind(IP)).toEqual({ ok: false, reason: "too-many" });
    for (const { code } of REGIONS) expect(await tablesNaming(await regionDbs(code), IP)).toEqual([]);
  });

  it("still sends the other regions' reminders when one region's database can't be reached", async () => {
    await owner("uk", "acme");
    const lost: RegionDbs = (region) => (region === "eu" ? Promise.reject(new Error("eu is down")) : regionDbs(region));
    await expect(sendSubdomainReminder({ regionDbs: lost, main, chatNow }, { email })).rejects.toThrow("eu is down");
    expect(reminders()).toEqual([{ region: "uk", names: ["acme"] }]);
  });

  it("tries each region's three times under a key of its own, and leaves it out of the workspace's count and the records for a bounce (#464)", async () => {
    const { db: acme } = await owner("uk", "acme");
    await owner("eu", "nordwind");
    const by = testChatNowMail(regionDbs);
    by.failNext(2);
    expect(await sendSubdomainReminder({ regionDbs, main, chatNow: by.chatNow }, { email })).toEqual({ ok: true });
    expect(by.tries).toHaveLength(4);
    expect(by.mails.map((mail) => mail.region).sort()).toEqual(["eu", "uk"]);
    for (const mail of by.mails) expect(mail.headers).toEqual({ "Auto-Submitted": "auto-generated" });
    const keysOf = (region: string) => [...new Set(by.tries.filter((mail) => mail.region === region).map((mail) => mail.idempotencyKey!))];
    const keys = [...keysOf("eu"), ...keysOf("uk")];
    expect(new Set(keys).size).toBe(2);
    expect(keys).toHaveLength(2);
    for (const key of keys) expect(key).not.toContain("@");
    expect(await acme.$count(emailCount)).toBe(0);
    for (const region of ["eu", "uk"]) expect(await (await regionDbs(region)).$count(sentStaffEmail)).toBe(0);
  });

  it("still sends the other regions' when one region's can't be sent, and then says that something went wrong, with no address (#464)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await owner("uk", "acme");
    await owner("eu", "nordwind");
    const euIsDown: Mailer = { send: (mail) => (mail.region === "eu" ? Promise.reject(new Error(`down for ${mail.to}`)) : mailer.send(mail)) };
    const by = testChatNowMail(regionDbs, { through: euIsDown });
    const asked = sendSubdomainReminder({ regionDbs, main, chatNow: by.chatNow }, { email });
    await expect(asked).rejects.toThrow("eu");
    await expect(asked).rejects.not.toThrow("@");
    expect(by.tries.filter((mail) => mail.region === "eu")).toHaveLength(3);
    expect(reminders()).toEqual([{ region: "uk", names: ["acme"] }]);
  });
});

describe("a limit for each IP address", () => {
  it("counts failed sign-ins across a region's workspaces and not another's", async () => {
    const [acme, bolt, nordwind] = [await owner("uk", "acme"), await owner("uk", "bolt"), await owner("eu", "nordwind")];
    await signUp("uk", "waiting");
    const attempt = (at: { auth: typeof acme.auth; subdomain: string }, pw: string, who = email) =>
      signIn({ regionDbs, main, staffAuth: at.auth, subdomain: at.subdomain, headers: from(IP) }, { email: who, password: pw });
    // One at each workspace, and the rest straight into the region's count: each real one is a slow password check.
    for (let i = 0; i < 18; i++) await failedSignIns.count(await regionDbs("uk"), IP, new Date());
    for (const at of [acme, bolt]) expect(await attempt(at, wrong, "nobody@example.com")).toEqual({ ok: false, error: "wrong" });
    const blocked = { ok: false, error: "too-many" };
    expect(await attempt(acme, password)).toEqual(blocked);
    expect(await attempt(bolt, password)).toEqual(blocked);
    // An unfinished sign-up in the region too.
    expect(await signIn({ regionDbs, main, staffAuth: null, subdomain: "waiting", headers: from(IP) }, { email, password })).toEqual(blocked);
    expect(await attempt(nordwind, password)).toEqual({ ok: true, verified: true });
  });

  it("counts the holding page's presses across a region's sign-ups and not another's", async () => {
    const press = async (region: string, name: string) => {
      const { workspaceId } = await signUp(region, name, `${name}@example.com`);
      return changeEmail({ db: await regionDbs(region), region, chatNow, ip: IP }, workspaceId, { email: `${name}-new@example.com` });
    };
    for (const name of ["a-one", "b-two", "c-three", "d-four", "e-five"]) expect(await press("uk", name)).toMatchObject({ ok: true });
    expect(await press("uk", "f-six")).toEqual({ ok: false, reason: "too-many" });
    expect(await press("eu", "g-seven")).toMatchObject({ ok: true });
  });

  it("counts web form sends in the region the form's workspace is in", async () => {
    await owner("uk", "acme");
    await owner("uk", "bolt");
    await owner("eu", "nordwind");
    // As the web form's action does: the workspace at the subdomain says which region.
    const send = async (subdomain: string) => {
      const found = await findPublicWorkspace({ main, workspaces }, subdomain);
      return countSend(await regionDbs(found!.workspace.region), IP, new Date());
    };
    for (let i = 0; i < 10; i++) expect(await send(i % 2 ? "acme" : "bolt")).toBe(true);
    expect(await send("acme")).toBe(false);
    expect(await send("bolt")).toBe(false);
    expect(await send("nordwind")).toBe(true);
  });
});

it("an address's emails are counted in each region: 3 a day in one leave it 3 in the other", async () => {
  const { workspaceId } = await signUp("uk");
  const resend = async (region: string, id: string) => resendFromHoldingPage({ db: await regionDbs(region), region, chatNow }, id);
  for (const minutes of [2, 4]) {
    at(minutes * MINUTE);
    expect(await resend("uk", workspaceId)).toMatchObject({ status: "sent" });
  }
  at(6 * MINUTE);
  expect(await resend("uk", workspaceId)).toEqual({ status: "limit" });
  const before = mails.length;
  await signUp("eu");
  expect(mails.length).toBe(before + 1);
});

it("a third region on the list gets its sign-ups, logins, limits, reminders and daily job with no other change", async () => {
  REGIONS.push(third);
  const { link, pendingCookie, workspaceId } = await signUp("us", "liberty");
  expect(link.searchParams.get("region")).toBe("us");
  expect(await open(link, pendingCookie)).toMatchObject({ status: "hand-over", subdomain: "liberty" });
  expect(await tablesNaming(await regionDbs("us"), workspaceId)).toEqual(["verified_staff_email"]);
  await owner("uk", "acme");
  await remind();
  const reminded = mails.filter((mail) => mail.subject === "Your helpdesk's address");
  expect(reminded.map((mail) => mail.region).sort()).toEqual(["uk", "us"]);

  await signUp("us", "waiting");
  at(7 * DAY);
  expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ deletedSignUps: 1, failedRegions: 0 });
  expect(await tablesNaming(await regionDbs("us"), email)).toEqual(["verified_staff_email"]);
});

describe("the daily job", () => {
  it("deletes 7-day-old sign-ups with their subdomains, and forgets quiet addresses, in every region", async () => {
    for (const region of ["eu", "uk"]) {
      await owner(region, `kept-${region}`, "sam@example.com");
      await signUp(region);
    }
    await sendSubdomainReminder({ regionDbs, main, chatNow }, { email: "sam@example.com" });
    at(7 * DAY);
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ deletedSignUps: 2, failedRegions: 0, failedWorkspaces: 0 });
    for (const region of ["eu", "uk"]) {
      expect(await tablesNaming(await regionDbs(region), email)).toEqual([]);
      expect(await tablesNaming(await regionDbs(region), "sam@example.com")).toEqual(["verified_staff_email"]);
      expect(await list.at(main, `acme-${region}`)).toBeNull();
    }
    expect((await list.workspaces(main)).map(({ subdomain }) => subdomain).sort()).toEqual(["kept-eu", "kept-uk"]);
  });

  it("does the other regions when one can't be reached, and keeps the subdomains held there", async () => {
    await signUp("eu");
    await signUp("uk");
    at(9 * DAY);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const lost: RegionDbs = (region) => (region === "eu" ? Promise.reject(new Error("eu is down")) : regionDbs(region));
    expect(await runDailyCleanup({ regionDbs: lost, main, workspaces, store: testFileStore() })).toMatchObject({ deletedSignUps: 1, failedRegions: 1 });
    error.mockRestore();
    expect(await list.at(main, "acme-eu")).toMatchObject({ held: { region: "eu" } });
    expect(await list.at(main, "acme-uk")).toBeNull();
    expect(await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() })).toMatchObject({ deletedSignUps: 1, failedRegions: 0 });
    expect(await list.at(main, "acme-eu")).toBeNull();
  });
});
