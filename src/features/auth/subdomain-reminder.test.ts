// "Forgot your subdomain?" (#79, baseline §1g): a verified staff login is emailed its subdomain, linking to its
// sign-in page, or every helpdesk it signs in at (#217). Every well-formed email gets the same answer, so nobody
// learns who has an account. Per address: a one-minute wait and 3 reminders in 24 hours. Per IP: 5 presses an hour
// with a well-formed email, known or not.
// Both counts are the reminder's own, apart from the holding page's. Real Postgres (PGlite, in memory), the
// file-capturing mailer and a fake clock.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { reminderPressByIp } from "@/db/main-schema";
import { subdomainReminderSent } from "@/db/schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { readCapturedEmails } from "@/lib/captured-emails";
import { fileMailer, type Mailer } from "@/lib/mailer";
import { testChatNowMail } from "@/test/chatnow-emails";
import { testDatabases } from "@/test/databases";
import { verifiedOwner } from "@/test/workspaces";
import { testFileStore } from "@/test/files";
import { runDailyCleanup } from "./daily-cleanup";
import { getResendStatus } from "./verification-email";
import { signUpOwner } from "./sign-up";
import { sendSubdomainReminder } from "./subdomain-reminder";

let regionDbs: RegionDbs;
/** The EU's region database, where these sign-ups are. */
let db: RegionDb;
let main: MainDb;
let workspaces: WorkspaceDirectory;
let mailer: Mailer;
let chatNow: ChatNowMail;
let emailDir: string;

const start = new Date("2026-12-22T09:00:00Z");
const at = (ms: number) => vi.setSystemTime(new Date(start.getTime() + ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  vi.stubEnv("BETTER_AUTH_URL", "https://chatnow.help");
  vi.stubEnv("VERCEL_ENV", "");
  ({ main, regionDbs, workspaces } = await testDatabases());
  db = await regionDbs("eu");
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  mailer = fileMailer(emailDir);
  chatNow = testChatNowMail(regionDbs, { through: mailer }).chatNow;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const HOME = "203.0.113.7";
const OTHER = "198.51.100.20";

const emailsTo = async (to: string) => (await readCapturedEmails(emailDir)).filter((m) => m.to === to);
const reminderTo = async (to: string) => (await emailsTo(to)).find((m) => m.subject === "Your helpdesk's address")!;
const emailCount = async () => (await readCapturedEmails(emailDir)).length;

async function signUp(email: string, subdomain: string) {
  const result = await signUpOwner(
    { regionDbs, main, chatNow },
    { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: subdomain, timezone: "Europe/London", dataRegion: "eu" },
  );
  if (!result.ok) throw new Error("sign-up failed");
  return result;
}

const owner = (email = "priya@example.com", subdomain = "acme") =>
  verifiedOwner({ regionDbs, main, workspaces, mailer }, { email, workspaceAddress: subdomain });

const remind = (email: string, ip: string | null = HOME) => sendSubdomainReminder({ regionDbs, main, chatNow, ip }, { email });
const SENT = { ok: true };
const TOO_MANY = { ok: false, reason: "too-many" };

describe("a verified staff login", () => {
  it("is emailed its subdomain, linking to its sign-in page with the email filled in", async () => {
    await owner();
    at(MINUTE);
    expect(await remind("priya@example.com")).toEqual(SENT);
    const reminder = await reminderTo("priya@example.com");
    expect(reminder.text).toBe(
      "You asked for a reminder of your helpdesk's address.\n\n" +
        "Your subdomain is acme, so your helpdesk is at acme.chatnow.help.\n\n" +
        "Sign in:\nhttps://acme.chatnow.help/sign-in?email=priya%40example.com\n\n" +
        "If this wasn't you, you can ignore this email. Nothing has changed.",
    );
    expect(reminder.html).toContain('href="https://acme.chatnow.help/sign-in?email=priya%40example.com"');
  });

  it("is found whatever the email's case and spaces", async () => {
    await owner();
    expect(await remind("  Priya@Example.COM ")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(2);
  });

  it("on a preview, links to the preview's own sign-in page, which asks for the subdomain", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://helpdesk-git-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    await owner();
    await remind("priya@example.com");
    const reminder = await reminderTo("priya@example.com");
    expect(reminder.text).toContain("Your subdomain is acme.");
    expect(reminder.text).not.toContain("acme.helpdesk-git-x");
    expect(reminder.text).toContain("https://helpdesk-git-x.vercel.app/sign-in?email=priya%40example.com");
  });
});

describe("an email with logins at several helpdesks (#217)", () => {
  const several = (to: string) => emailsTo(to).then((all) => all.filter((m) => m.subject === "Your helpdesks' addresses"));

  it("gets one email naming each, A to Z, with its address and its own sign-in link", async () => {
    await owner("priya@example.com", "bolt");
    at(2 * MINUTE);
    await owner("priya@example.com", "acme");
    at(4 * MINUTE);
    await owner("sam@example.com", "someone-elses");
    await signUp("priya@example.com", "aardvark"); // unfinished: not a login, so not named or counted
    const before = await emailCount();
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailCount()).toBe(before + 1);
    const [reminder] = await several("priya@example.com");
    expect(reminder.text).toBe(
      "You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks.\n\n" +
        "acme.chatnow.help\nSign in:\nhttps://acme.chatnow.help/sign-in?email=priya%40example.com\n\n" +
        "bolt.chatnow.help\nSign in:\nhttps://bolt.chatnow.help/sign-in?email=priya%40example.com\n\n" +
        "If this wasn't you, you can ignore this email. Nothing has changed.",
    );
    expect(reminder.html).toBe(
      "<p>You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks.</p>" +
        '<p><strong>acme.chatnow.help</strong><br><a href="https://acme.chatnow.help/sign-in?email=priya%40example.com">Sign in</a></p>' +
        '<p><strong>bolt.chatnow.help</strong><br><a href="https://bolt.chatnow.help/sign-in?email=priya%40example.com">Sign in</a></p>' +
        "<p>If this wasn't you, you can ignore this email. Nothing has changed.</p>",
    );
  });

  it("gives the real number of helpdesks", async () => {
    for (const [i, subdomain] of ["cobalt", "acme", "bolt"].entries()) {
      at(i * 2 * MINUTE);
      await owner("priya@example.com", subdomain);
    }
    await remind("priya@example.com");
    const [reminder] = await several("priya@example.com");
    expect(reminder.text).toContain("signs in at 3 helpdesks.");
    expect(reminder.text.match(/^\w+\.chatnow\.help$/gm)).toEqual(["acme.chatnow.help", "bolt.chatnow.help", "cobalt.chatnow.help"]);
  });

  it("is counted once against the minute's wait and the 3 in 24 hours", async () => {
    await owner("priya@example.com", "bolt");
    at(2 * MINUTE);
    await owner("priya@example.com", "acme");
    for (const [i, sent] of [1, 2, 3, 3].entries()) {
      at((10 + i) * MINUTE);
      await remind("priya@example.com");
      at((10 + i) * MINUTE + 30 * SECOND);
      await remind("priya@example.com"); // within the minute: nothing
      expect(await several("priya@example.com")).toHaveLength(sent);
    }
  });

  it("on a preview, names each by its subdomain and links to the preview's own sign-in page", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://helpdesk-git-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    await owner("priya@example.com", "bolt");
    at(2 * MINUTE);
    await owner("priya@example.com", "acme");
    await remind("priya@example.com");
    const [reminder] = await several("priya@example.com");
    const link = "https://helpdesk-git-x.vercel.app/sign-in?email=priya%40example.com";
    expect(reminder.text).toContain(`\n\nacme\nSign in:\n${link}\n\nbolt\nSign in:\n${link}\n\n`);
  });
});

describe("the same answer, and no email,", () => {
  it("for an email with no account", async () => {
    expect(await remind("nobody@example.com")).toEqual(SENT);
    expect(await emailCount()).toBe(0);
  });

  it("for an unfinished sign-up's email", async () => {
    await signUp("priya@example.com", "acme");
    at(MINUTE);
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(1); // only the sign-up's own email
  });

  it("for a 2nd reminder within a minute, but a reminder goes once the minute is up", async () => {
    await owner();
    await remind("priya@example.com");
    at(59 * SECOND);
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(2);
    at(MINUTE);
    await remind("priya@example.com");
    expect(await emailsTo("priya@example.com")).toHaveLength(3);
  });

  it("for a 4th reminder in 24 hours, until the first is a day old", async () => {
    await owner();
    for (let i = 0; i < 3; i++) {
      at(i * HOUR);
      await remind("priya@example.com", `203.0.113.${i + 10}`);
    }
    at(3 * HOUR);
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(4); // the sign-up's email and 3 reminders
    at(24 * HOUR);
    await remind("priya@example.com");
    expect(await emailsTo("priya@example.com")).toHaveLength(5);
  });
});

it("refuses a badly formed email, and doesn't count it", async () => {
  expect(await remind("not-an-email")).toEqual({ ok: false, fieldErrors: { email: "Enter a valid email address" } });
  expect(await main.select().from(reminderPressByIp)).toHaveLength(0);
});

describe("its counts are its own:", () => {
  it("the holding page's emails don't hold back a reminder", async () => {
    await owner();
    // The sign-up's email counts against the holding page's wait, not the reminder's.
    expect((await getResendStatus(db, "priya@example.com")).state).toBe("wait");
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(2);
  });

  it("a reminder doesn't hold back the holding page", async () => {
    await owner();
    at(MINUTE);
    await remind("priya@example.com");
    expect((await getResendStatus(db, "priya@example.com")).state).toBe("ready");
  });
});

describe("from one IP address", () => {
  it("the 6th press in an hour is refused, for known and unknown emails alike, and sends nothing", async () => {
    await owner();
    for (let i = 1; i <= 5; i++) expect(await remind(`nobody-${i}@example.com`)).toEqual(SENT);
    at(MINUTE);
    expect(await remind("priya@example.com")).toEqual(TOO_MANY);
    expect(await remind("nobody-6@example.com")).toEqual(TOO_MANY);
    expect(await emailsTo("priya@example.com")).toHaveLength(1);
  });

  it("counts presses that sent nothing because of the address's wait", async () => {
    await owner();
    for (let i = 1; i <= 5; i++) await remind("priya@example.com");
    expect(await remind("nobody@example.com")).toEqual(TOO_MANY);
  });

  it("other IP addresses are unaffected", async () => {
    await owner();
    for (let i = 1; i <= 5; i++) await remind(`nobody-${i}@example.com`);
    expect(await remind("priya@example.com", OTHER)).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(2);
  });

  it("a new hour starts once the first press's hour has passed, and no row outlives its hour", async () => {
    await owner();
    for (let i = 1; i <= 5; i++) await remind(`nobody-${i}@example.com`);
    at(HOUR - SECOND);
    expect(await remind("priya@example.com")).toEqual(TOO_MANY);
    at(HOUR);
    expect(await remind("priya@example.com")).toEqual(SENT);
    expect(await emailsTo("priya@example.com")).toHaveLength(2);
    await remind("nobody@example.com", OTHER);
    at(2 * HOUR + MINUTE);
    await remind("nobody@example.com", "192.0.2.1");
    // Only the last press's row, begun just now.
    expect((await main.select().from(reminderPressByIp)).map((r) => [r.presses, r.windowStartedAt])).toEqual([[1, new Date()]]);
  });

  it("with no known IP address, the limit doesn't apply", async () => {
    for (let i = 1; i <= 6; i++) expect(await remind(`nobody-${i}@example.com`, null)).toEqual(SENT);
  });
});

it("the daily cleanup forgets addresses with no reminder in the last 24 hours", async () => {
  await owner("priya@example.com", "acme");
  await owner("sam@example.com", "beta");
  await remind("priya@example.com");
  at(12 * HOUR);
  await remind("sam@example.com");
  at(25 * HOUR);
  await runDailyCleanup({ regionDbs, main, workspaces, store: testFileStore() });
  expect((await db.select().from(subdomainReminderSent)).map((r) => r.email)).toEqual(["sam@example.com"]);
});
