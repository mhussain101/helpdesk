// When the holding page's emails may go (#5, D82): "Send the email again" is enabled one minute after each email, and an
// address gets at most 3 in any 24 hours, counting the sign-up email and whichever sign-up each was for (#42, #216).
// Counted in the sign-up's region database: an address that signs up in two regions has a count in each (#219).
import { eq, sql } from "drizzle-orm";
import type { RegionDb } from "@/db/client";
import { emailsSentToAddress } from "@/db/schema";

export const RESEND_WAIT_MS = 60 * 1000;
export const EMAILS_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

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
export async function getResendStatus(db: RegionDb, address: string): Promise<ResendStatus> {
  const [row] = await db
    .select({ sentAt: emailsSentToAddress.sentAt })
    .from(emailsSentToAddress)
    .where(eq(emailsSentToAddress.email, address.toLowerCase()));
  return resendStatusFrom(row?.sentAt ?? [], new Date());
}

export type ClaimResult = { status: "sent"; until: Date } | { status: "wait"; until: Date } | { status: "limit" };

const DAY_AGO = (now: Date) => sql`${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`;
const SENT_AT = sql.raw(`"emails_sent_to_address"."sent_at"`);

/**
 * Records one more email to this address if its wait and daily limit allow it, and says whether it may go.
 * wait: false for the email sign-up itself sends, which has only the daily limit: someone who signs up twice within a
 * minute gets both links.
 */
export async function claimEmailSend(db: RegionDb, address: string, { wait = true }: { wait?: boolean } = {}): Promise<ClaimResult> {
  // One statement, so two presses at once can't both pass the wait or the limit.
  // The conditions are resendStatusFrom's, in SQL.
  const now = new Date();
  const email = address.toLowerCase();
  const dayAgo = DAY_AGO(now);
  const waitAgo = sql`${new Date(now.getTime() - (wait ? RESEND_WAIT_MS : 0)).toISOString()}::timestamptz`;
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

/**
 * The daily cleanup (#47): forgets every address with no email in the last 24 hours, since its record no longer
 * limits anything. That takes away the addresses a deleted sign-up used, including ones it changed away from.
 */
export async function forgetQuietAddresses(db: RegionDb): Promise<void> {
  await db.delete(emailsSentToAddress).where(sql`not (${DAY_AGO(new Date())} < any(${SENT_AT}))`);
}
