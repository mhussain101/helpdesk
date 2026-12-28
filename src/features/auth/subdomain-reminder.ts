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
import { asc, eq, inArray, lte, sql } from "drizzle-orm";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { reminderPressByIp, workspaceList } from "@/db/main-schema";
import { subdomainReminderSent, verifiedStaffEmail } from "@/db/schema";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import type { Mail, Mailer } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";
import { scramble } from "@/lib/secret";
import { signUpInput } from "./sign-up";
import { EMAILS_PER_DAY, RESEND_WAIT_MS } from "./verification-email";

export const REMINDER_ANSWER = "If that email has a workspace, we've sent a reminder";
export const REMINDER_PRESSES_PER_IP = 5;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type ReminderResult = { ok: true } | { ok: false; fieldErrors: { email: string } } | { ok: false; reason: "too-many" };

/** ip: the client's IP address, for the per-IP limit. Null if unknown: then that limit doesn't apply. */
type Deps = { regionDbs: RegionDbs; main: MainDb; mailer: Mailer; ip?: string | null };

export async function sendSubdomainReminder(deps: Deps, raw: { email: string }): Promise<ReminderResult> {
  // The sign-up form's check and message. Trimmed first, so a pasted address with spaces is still well formed.
  const parsed = signUpInput.shape.email.safeParse(raw.email.trim());
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;

  if (deps.ip && (await countPress(deps.main, deps.ip)) > REMINDER_PRESSES_PER_IP) return { ok: false, reason: "too-many" };

  // One region that can't be reached doesn't keep the others from sending; then the page says that something went wrong.
  const regions = await Promise.allSettled(REGIONS.map(({ code }) => remindFrom(deps, code, email)));
  const failed = regions.find((region) => region.status === "rejected");
  if (failed) throw failed.reason;
  return { ok: true };
}

/** One region's reminder, if it has helpdesks where this email signs in, and its wait and daily limit allow. */
async function remindFrom({ regionDbs, main, mailer }: Deps, region: string, email: string): Promise<void> {
  const db = await regionDbs(region);
  const subdomains = await staffSubdomains({ db, main }, email);
  if (subdomains.length > 0 && (await claimReminder(db, email))) await mailer.send({ ...reminderEmail(email, subdomains), region });
}

/** The subdomain of each of a region's workspaces where this email has a verified staff login, A to Z. */
async function staffSubdomains({ db, main }: { db: RegionDb; main: MainDb }, email: string): Promise<string[]> {
  const theirs = await db.select({ id: verifiedStaffEmail.workspaceId }).from(verifiedStaffEmail).where(eq(verifiedStaffEmail.email, email));
  if (theirs.length === 0) return [];
  const found = await main
    .select({ slug: workspaceList.slug })
    .from(workspaceList)
    .where(inArray(workspaceList.id, theirs.map(({ id }) => id)))
    .orderBy(asc(workspaceList.slug));
  return found.map(({ slug }) => slug);
}

/** One email, however many helpdesks (at least one). */
function reminderEmail(to: string, subdomains: string[]): Omit<Mail, "region"> {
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

/**
 * Counts one press from this IP and returns its presses this hour, this one included. One atomic upsert, so two
 * presses at once are both counted. A new hour starts once the last one has passed.
 */
async function countPress(main: MainDb, ipAddress: string): Promise<number> {
  const ip = scramble("subdomain reminder: IP address", ipAddress);
  const now = new Date();
  const hourAgo = new Date(now.getTime() - HOUR_MS);
  const expired = sql`${reminderPressByIp.windowStartedAt} <= ${hourAgo.toISOString()}::timestamptz`;
  const [row] = await main
    .insert(reminderPressByIp)
    .values({ ip, presses: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: reminderPressByIp.ip,
      set: {
        presses: sql`case when ${expired} then 1 else ${reminderPressByIp.presses} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${reminderPressByIp.windowStartedAt} end`,
      },
    })
    .returning({ presses: reminderPressByIp.presses });
  await forgetOldPresses(main);
  return row.presses;
}

/** IP addresses are personal data: every press clears out those whose hour has passed, and the daily cleanup any left. */
export async function forgetOldPresses(main: MainDb): Promise<void> {
  await main.delete(reminderPressByIp).where(lte(reminderPressByIp.windowStartedAt, new Date(Date.now() - HOUR_MS)));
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
