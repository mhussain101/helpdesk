// "Forgot your subdomain?" (#79, baseline §1g). On the root site, a work email gets a reminder of the subdomain its
// staff login works at, with a link to that subdomain's sign-in page, or of every one if it has several (#217, §1m). Only a
// verified staff login is emailed. Every well-formed email gets the same answer, so the page never tells who has an
// account (§1a).
// Every data region is asked, and each that finds the address sends a reminder of its own, naming the helpdesks there
// (#219): someone with helpdesks in two regions gets two.
// Limits (owner, 22 Dec 2026), as the holding page's but counted apart from it:
// - Per address: a one-minute wait and at most 3 reminders in any 24 hours. Past either, nothing is sent.
//   Counted in each region apart, by that region's reminders.
// - Per IP: at most 5 presses an hour, the hour starting at the first. Every press with a well-formed email counts,
//   whether or not it sends: counting only the ones that send would tell who has an account. Counted once, in the main
//   database, by the address scrambled (#218).
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { reminderPressByIp } from "@/db/main-schema";
import { subdomainReminderSent, verifiedStaffEmail } from "@/db/schema";
import { workspaces } from "@/db/workspace-list";
import type { ChatNowEmail, ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { ipLimit } from "@/lib/ip-limit";
import { REGIONS } from "@/lib/regions";
import { scramble } from "@/lib/secret";
import { signUpInput } from "./sign-up";
import { EMAILS_PER_DAY, RESEND_WAIT_MS } from "./verification-email";

export const REMINDER_ANSWER = "If that email has a workspace, we've sent a reminder";
export const REMINDER_PRESSES_PER_IP = 5;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Presses this hour, by the scrambled address: never the address as it is, so nothing outside this file counts them. */
const reminderPresses = ipLimit(reminderPressByIp, { countColumn: "presses", atMost: REMINDER_PRESSES_PER_IP, withinMs: HOUR_MS });
const scrambledIp = (ip: string) => scramble("subdomain reminder: IP address", ip);
/** For the daily cleanup: forgets the addresses whose hour has passed, which no later press has. */
export const forgetOldPresses = reminderPresses.forgetOld;

export type ReminderResult = { ok: true } | { ok: false; fieldErrors: { email: string } } | { ok: false; reason: "too-many" };

/** ip: the client's IP address, for the per-IP limit. Null if unknown: then that limit doesn't apply. */
type Deps = { regionDbs: RegionDbs; main: MainDb; chatNow: ChatNowMail; ip?: string | null };

export async function sendSubdomainReminder(deps: Deps, raw: { email: string }): Promise<ReminderResult> {
  // The sign-up form's check and message. Trimmed first, so a pasted address with spaces is still well formed.
  const parsed = signUpInput.shape.email.safeParse(raw.email.trim());
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;

  if (deps.ip && !(await reminderPresses.count(deps.main, scrambledIp(deps.ip), new Date()))) return { ok: false, reason: "too-many" };

  // One region that can't be reached, or whose reminder can't be sent, doesn't keep the others from sending; then the page says that something went wrong.
  const regions = await Promise.allSettled(REGIONS.map(({ code }) => remindFrom(deps, code, email)));
  const failed = regions.find((region) => region.status === "rejected");
  if (failed) throw failed.reason;
  return { ok: true };
}

/** One region's reminder, if it has helpdesks where this email signs in, and its wait and daily limit allow. */
async function remindFrom({ regionDbs, main, chatNow }: Deps, region: string, email: string): Promise<void> {
  const db = await regionDbs(region);
  const subdomains = await staffSubdomains({ db, main }, email);
  if (subdomains.length === 0 || !(await claimReminder(db, email))) return;
  const [answer] = await chatNow.send([
    { ...reminderEmail(email, subdomains), kind: "account", key: `subdomain-reminder/${randomUUID()}`, whose: { noWorkspaceIn: region } },
  ]);
  if (!answer.taken) throw new Error(`Subdomain reminder not sent. Region: ${region}`);
}

/** The subdomain of each of a region's workspaces where this email has a verified staff login, A to Z. */
async function staffSubdomains({ db, main }: { db: RegionDb; main: MainDb }, email: string): Promise<string[]> {
  const theirs = await db.select({ id: verifiedStaffEmail.workspaceId }).from(verifiedStaffEmail).where(eq(verifiedStaffEmail.email, email));
  if (theirs.length === 0) return [];
  const found = await workspaces(main, theirs.map(({ id }) => id));
  return found.map(({ subdomain }) => subdomain).sort();
}

/** One email, however many helpdesks (at least one). */
function reminderEmail(to: string, subdomains: string[]): Pick<ChatNowEmail, "to" | "subject" | "text" | "html"> {
  const here = deployment();
  const helpdesks = subdomains.map((subdomain) => ({
    subdomain,
    // A preview has no address per workspace to name.
    address: here.preview ? null : `${subdomain}.${new URL(here.rootUrl).host}`,
    // On a preview the link opens the preview's sign-in, which asks for the subdomain.
    signIn: `${workspaceOrigin(subdomain, here)}/sign-in?email=${encodeURIComponent(to)}`,
  }));
  const asked = "You asked for a reminder of your helpdesk's address.";
  const ignore = "If this wasn't you, you can ignore this email. Nothing has changed.";

  if (helpdesks.length === 1) {
    const [{ subdomain, address, signIn }] = helpdesks;
    const at = address ? `, so your helpdesk is at ${address}` : "";
    return {
      to,
      subject: "Your helpdesk's address",
      text: `${asked}\n\nYour subdomain is ${subdomain}${at}.\n\nSign in:\n${signIn}\n\n${ignore}`,
      html:
        `<p>${asked}</p><p>Your subdomain is <strong>${subdomain}</strong>${at}.</p>` +
        `<p><a href="${signIn}">Sign in</a></p><p>${ignore}</p>`,
    };
  }

  const intro = `${asked} This email address signs in at ${helpdesks.length} helpdesks.`;
  return {
    to,
    subject: "Your helpdesks' addresses",
    text: [intro, ...helpdesks.map((h) => `${h.address ?? h.subdomain}\nSign in:\n${h.signIn}`), ignore].join("\n\n"),
    html:
      `<p>${intro}</p>` +
      helpdesks.map((h) => `<p><strong>${h.address ?? h.subdomain}</strong><br><a href="${h.signIn}">Sign in</a></p>`).join("") +
      `<p>${ignore}</p>`,
  };
}

const SENT_AT = sql.raw(`"subdomain_reminder_sent"."sent_at"`);
const ago = (now: Date, ms: number) => sql`${new Date(now.getTime() - ms).toISOString()}::timestamptz`;

/**
 * Records one more reminder to this address if its wait and daily limit allow it, and says whether it may go. One
 * statement, so two presses at once can't both pass.
 */
async function claimReminder(db: RegionDb, email: string): Promise<boolean> {
  const now = new Date();
  const dayAgo = ago(now, DAY_MS);
  const claimed = await db
    .insert(subdomainReminderSent)
    .values({ email, sentAt: [now] })
    .onConflictDoUpdate({
      target: subdomainReminderSent.email,
      set: { sentAt: sql`array(select t from unnest(${SENT_AT}) t where t > ${dayAgo}) || ${now.toISOString()}::timestamptz` },
      setWhere: sql`(select count(*) from unnest(${SENT_AT}) t where t > ${dayAgo}) < ${EMAILS_PER_DAY}
        and coalesce((select max(t) from unnest(${SENT_AT}) t), '-infinity') <= ${ago(now, RESEND_WAIT_MS)}`,
    })
    .returning({ email: subdomainReminderSent.email });
  return claimed.length > 0;
}

/** The daily cleanup (#47): forgets every address with no reminder in the last 24 hours. */
export async function forgetQuietReminders(db: RegionDb): Promise<void> {
  await db.delete(subdomainReminderSent).where(sql`not (${ago(new Date(), DAY_MS)} < any(${SENT_AT}))`);
}
