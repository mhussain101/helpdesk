// "Send the email again" (#5, D82): enabled one minute after each email, at most 3 emails to an address in any
// 24 hours (counting the sign-up email; per address since #42), and only the newest link verifies.
// Imports SignUpAuth as a type only, so lib/auth can use rememberNewestLink without a cycle.
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { emailsSentToAddress, user, verificationEmail } from "@/db/schema";
import type { SignUpAuth } from "@/lib/auth";

export const RESEND_WAIT_MS = 60 * 1000;
export const EMAILS_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type ResendStatus = { state: "ready" } | { state: "wait"; until: Date } | { state: "limit" };

/** Whether another email may go now, given when the earlier ones were sent. */
export function resendStatusFrom(sentAt: Date[], now: Date): ResendStatus {
  const recent = sentAt.filter((t) => now.getTime() - t.getTime() < DAY_MS);
  if (recent.length >= EMAILS_PER_DAY) return { state: "limit" };
  const latest = Math.max(...recent.map((t) => t.getTime()));
  if (now.getTime() - latest < RESEND_WAIT_MS) return { state: "wait", until: new Date(latest + RESEND_WAIT_MS) };
  return { state: "ready" };
}

/** Whether another email may go to this address now. */
export async function getResendStatus(db: Db, address: string): Promise<ResendStatus> {
  const [row] = await db
    .select({ sentAt: emailsSentToAddress.sentAt })
    .from(emailsSentToAddress)
    .where(eq(emailsSentToAddress.email, address.toLowerCase()));
  return resendStatusFrom(row?.sentAt ?? [], new Date());
}

export type ResendResult =
  | { status: "sent"; until: Date }
  | { status: "wait"; until: Date }
  | { status: "limit" }
  | { status: "verified" };

/** Sends the verification email to the person's own address again, if that address's wait and daily limit allow. */
export async function resendVerificationEmail(deps: { auth: SignUpAuth; db: Db }, userId: string): Promise<ResendResult> {
  const [person] = await deps.db.select({ email: user.email, verified: user.emailVerified }).from(user).where(eq(user.id, userId));
  // Verified meanwhile: the person left for their workspace's own database (#215).
  if (!person || person.verified) return { status: "verified" };

  const claim = await claimEmailSend(deps.db, person.email);
  if (claim.status !== "sent") return claim;
  // A server call: the browser's /send-verification-email stays closed. The email hook records the new link.
  await deps.auth.api.sendVerificationEmail({ body: { email: person.email } });
  return claim;
}

export type ClaimResult = Exclude<ResendResult, { status: "verified" }>;

const DAY_AGO = (now: Date) => sql`${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`;
const SENT_AT = sql.raw(`"emails_sent_to_address"."sent_at"`);

/**
 * Records one more email to this address if its wait and daily limit allow it, and says whether it may go.
 * Every email from the holding page counts here, whichever it is: verification or "You already have an account".
 */
export async function claimEmailSend(db: Db, address: string): Promise<ClaimResult> {
  // One statement, so two presses at once can't both pass the wait or the limit.
  // The conditions are resendStatusFrom's, in SQL.
  const now = new Date();
  const email = address.toLowerCase();
  const dayAgo = DAY_AGO(now);
  const waitAgo = sql`${new Date(now.getTime() - RESEND_WAIT_MS).toISOString()}::timestamptz`;
  const claimed = await db
    .insert(emailsSentToAddress)
    .values({ email, sentAt: [now] })
    .onConflictDoUpdate({
      target: emailsSentToAddress.email,
      set: { sentAt: sql`array(select t from unnest(${SENT_AT}) t where t > ${dayAgo}) || ${now.toISOString()}::timestamptz` },
      setWhere: sql`(select count(*) from unnest(${SENT_AT}) t where t > ${dayAgo}) < ${EMAILS_PER_DAY}
        and coalesce((select max(t) from unnest(${SENT_AT}) t), '-infinity') <= ${waitAgo}`,
    })
    .returning({ email: emailsSentToAddress.email });

  if (claimed.length === 0) {
    const status = await getResendStatus(db, email);
    if (status.state === "limit") return { status: "limit" };
    return { status: "wait", until: status.state === "wait" ? status.until : new Date(now.getTime() + RESEND_WAIT_MS) };
  }
  return { status: "sent", until: new Date(now.getTime() + RESEND_WAIT_MS) };
}

/** Records an email to this address that goes whatever the limits: the one sign-up sends. */
async function recordEmailSend(db: Db, address: string): Promise<void> {
  const now = new Date();
  await db
    .insert(emailsSentToAddress)
    .values({ email: address.toLowerCase(), sentAt: [now] })
    .onConflictDoUpdate({
      target: emailsSentToAddress.email,
      set: { sentAt: sql`array(select t from unnest(${SENT_AT}) t where t > ${DAY_AGO(now)}) || ${now.toISOString()}::timestamptz` },
    });
}

/**
 * The daily cleanup (#47): forgets every address with no email in the last 24 hours, since its record no longer
 * limits anything. That takes away the addresses a deleted sign-up used, including ones it changed away from.
 */
export async function forgetQuietAddresses(db: Db): Promise<void> {
  await db.delete(emailsSentToAddress).where(sql`not (${DAY_AGO(new Date())} < any(${SENT_AT}))`);
}

/** Called once a verification email has gone: its link becomes the only one that verifies. */
export async function rememberNewestLink(db: Db, person: { id: string; email: string }, token: string): Promise<void> {
  const latestTokenHash = hashToken(token);
  // A sign-up email has no row yet: it starts one, and counts as the first send to its address. A resend or a change
  // of address already claimed its send.
  const started = await db
    .insert(verificationEmail)
    .values({ userId: person.id, latestTokenHash })
    .onConflictDoNothing()
    .returning({ userId: verificationEmail.userId });
  if (started.length > 0) {
    await recordEmailSend(db, person.email);
    return;
  }
  await db.update(verificationEmail).set({ latestTokenHash }).where(eq(verificationEmail.userId, person.id));
}

/**
 * Stops every verification link sent so far from working, until the next one is sent: a value no link's hash equals.
 * Used when the holding page's address changes (#42).
 */
export const NO_LINK_YET = "none: the address changed";

/**
 * False when a newer verification email has been sent since this link's. Doesn't check the signature:
 * readVerificationToken (lib/auth) does.
 */
export async function isNewestLink(db: Db, token: string): Promise<boolean> {
  let userId: unknown;
  try {
    userId = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).userId;
  } catch {
    return true;
  }
  if (typeof userId !== "string") return true;
  const [row] = await db
    .select({ latestTokenHash: verificationEmail.latestTokenHash })
    .from(verificationEmail)
    .where(eq(verificationEmail.userId, userId));
  // Links sent before this check existed have nothing to compare against.
  if (!row?.latestTokenHash) return true;
  return row.latestTokenHash === hashToken(token);
}
