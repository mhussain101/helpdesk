// "Send the email again" (#5, D82): enabled one minute after each email, at most 3 emails to a person in any
// 24 hours (counting the sign-up email), and only the newest link verifies.
// Imports Auth as a type only, so lib/auth can use rememberNewestLink and isNewestLink without a cycle.
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user, verificationEmail } from "@/db/schema";
import type { Auth } from "@/lib/auth";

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

export async function getResendStatus(db: Db, userId: string): Promise<ResendStatus> {
  const [row] = await db.select({ sentAt: verificationEmail.sentAt }).from(verificationEmail).where(eq(verificationEmail.userId, userId));
  return resendStatusFrom(row?.sentAt ?? [], new Date());
}

export type ResendResult =
  | { status: "sent"; until: Date }
  | { status: "wait"; until: Date }
  | { status: "limit" }
  | { status: "verified" };

export async function resendVerificationEmail(deps: { auth: Auth; db: Db }, userId: string): Promise<ResendResult> {
  const [person] = await deps.db.select({ email: user.email, verified: user.emailVerified }).from(user).where(eq(user.id, userId));
  if (!person) throw new Error("No such user");
  if (person.verified) return { status: "verified" };

  const claim = await claimEmailSend(deps.db, userId);
  if (claim.status !== "sent") return claim;
  // A server call: the browser's /send-verification-email stays closed. The email hook records the new link.
  await deps.auth.api.sendVerificationEmail({ body: { email: person.email } });
  return claim;
}

export type ClaimResult = Exclude<ResendResult, { status: "verified" }>;

/**
 * Records one more email to this person if the wait and the daily limit allow it, and says whether it may go.
 * Every email from the holding page counts here, whichever it is: verification or "You already have an account".
 */
export async function claimEmailSend(db: Db, userId: string): Promise<ClaimResult> {
  // One statement, so two presses at once can't both pass the wait or the limit.
  // The conditions are resendStatusFrom's, in SQL.
  const now = new Date();
  const dayAgo = sql`${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`;
  const waitAgo = sql`${new Date(now.getTime() - RESEND_WAIT_MS).toISOString()}::timestamptz`;
  const sentAt = sql.raw(`"verification_email"."sent_at"`);
  const claimed = await db
    .insert(verificationEmail)
    .values({ userId, sentAt: [now] })
    .onConflictDoUpdate({
      target: verificationEmail.userId,
      set: { sentAt: sql`array(select t from unnest(${sentAt}) t where t > ${dayAgo}) || ${now.toISOString()}::timestamptz` },
      setWhere: sql`(select count(*) from unnest(${sentAt}) t where t > ${dayAgo}) < ${EMAILS_PER_DAY}
        and coalesce((select max(t) from unnest(${sentAt}) t), '-infinity') <= ${waitAgo}`,
    })
    .returning({ userId: verificationEmail.userId });

  if (claimed.length === 0) {
    const status = await getResendStatus(db, userId);
    if (status.state === "limit") return { status: "limit" };
    return { status: "wait", until: status.state === "wait" ? status.until : new Date(now.getTime() + RESEND_WAIT_MS) };
  }
  return { status: "sent", until: new Date(now.getTime() + RESEND_WAIT_MS) };
}

/** Called once a verification email has gone: its link becomes the only one that verifies. */
export async function rememberNewestLink(db: Db, userId: string, token: string): Promise<void> {
  const latestTokenHash = hashToken(token);
  // A sign-up email has no row yet: it starts one, counting as the first send. A resend already claimed its send.
  await db
    .insert(verificationEmail)
    .values({ userId, latestTokenHash, sentAt: [new Date()] })
    .onConflictDoUpdate({ target: verificationEmail.userId, set: { latestTokenHash } });
}

/**
 * False when a newer verification email has been sent since this link's. Doesn't check the signature: Better
 * Auth does that next, so a made-up link is refused either way.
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
