// Sign-in audit rows (#43, D8, D9, baseline §1b): every sign-in, failed sign-in and sign-out of a staff member, with its
// time, IP address and browser, in the workspace's own database (#215). The auth factory's hooks write them, so Better Auth's own /api/auth paths can't skip
// them. "Your recent sign-ins" shows a person their own last 10.
import { and, desc, eq, lte, type SQL } from "drizzle-orm";
import { session as sessionTable, signInEvent, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { browserLabel } from "./browser-label";

const EVENTS = {
  "signed-in": "Signed in",
  "wrong-password": "Wrong password",
  locked: "Sign-in refused: account locked",
  "signed-out": "Signed out",
  idle: "Signed out after 12 hours idle",
  "password-reset": "Signed out: password reset",
  "subdomain-changed": "Signed out: subdomain changed",
} as const;

export type SignInEventKind = keyof typeof EVENTS;

type AuditedSession = {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/** A session was opened: by the password, the verification link, or the sign-in after a password reset. */
export async function recordSignIn(db: WorkspaceDb, session: AuditedSession): Promise<void> {
  await db.insert(signInEvent).values({
    userId: session.userId,
    event: "signed-in",
    at: session.createdAt,
    ipAddress: session.ipAddress || null,
    userAgent: session.userAgent || null,
    sessionId: session.id,
  });
}

/**
 * Before a sign-in: the person's sessions that expired unseen are closed, each with its "Signed out after 12 hours
 * idle" row timed at its expiry. Deleting first means two sign-ins at once can't both write one session's row.
 */
export async function closeExpiredSessions(db: WorkspaceDb, userId: string): Promise<void> {
  await closeExpired(db, eq(sessionTable.userId, userId));
}

/**
 * The daily cleanup (#47): every staff member's expired sessions, closed the same way. Whichever of this and the person's next
 * sign-in comes first writes the row; the other finds the session gone. Returns how many it closed.
 */
export async function closeEveryExpiredSession(db: WorkspaceDb): Promise<number> {
  return closeExpired(db);
}

async function closeExpired(db: WorkspaceDb, whose?: SQL): Promise<number> {
  const expired = await db
    .delete(sessionTable)
    .where(and(whose, lte(sessionTable.expiresAt, new Date())))
    .returning();
  for (const ended of expired) await recordSessionEnd(db, ended, { path: null, request: { ipAddress: null, userAgent: null } });
  return expired.length;
}

/** A change of the workspace's subdomain (#152): ends every session of every staff member, each with its line. */
export async function endWorkspaceSessions(db: WorkspaceDb): Promise<void> {
  const ended = await db.delete(sessionTable).returning();
  for (const session of ended) {
    await recordSessionEnd(db, session, { path: null, because: "subdomain-changed", request: { ipAddress: null, userAgent: null } });
  }
}

/**
 * A password reset at the moment of a sign-in with the old password (#554): ends that sign-in's session, each with its line.
 * whose: every session of a person, or one by its token.
 */
export async function endSessionsForReset(db: WorkspaceDb, whose: { userId: string } | { token: string }): Promise<void> {
  const ended = await db
    .delete(sessionTable)
    .where("token" in whose ? eq(sessionTable.token, whose.token) : eq(sessionTable.userId, whose.userId))
    .returning();
  for (const session of ended) {
    await recordSessionEnd(db, session, { path: null, because: "password-reset", request: { ipAddress: null, userAgent: null } });
  }
}

/** Where a request came from: its IP address and user-agent, when known. */
export type RequestOrigin = { ipAddress: string | null; userAgent: string | null };

/**
 * A wrong password, or a sign-in refused because the account is locked. Nothing for an email with no account: the
 * per-IP limit covers those (#12).
 */
export async function recordFailedSignIn(
  db: WorkspaceDb,
  input: { email: string; event: "wrong-password" | "locked" } & RequestOrigin,
): Promise<void> {
  const [person] = await db.select({ id: user.id }).from(user).where(eq(user.email, input.email));
  if (!person) return;
  await db.insert(signInEvent).values({
    userId: person.id,
    event: input.event,
    at: new Date(),
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
}

/**
 * A session ended, so there are never two sign-ins without a sign-out between them. One row per session, however
 * it ended (a second is ignored):
 * - already expired: "Signed out after 12 hours idle", timed when it expired, from where it last was;
 * - by a password reset or a change of subdomain: "Signed out: password reset" or "Signed out: subdomain changed", from
 *   where that session was;
 * - otherwise by the person (Sign out): "Signed out", from where they pressed it.
 * path: the auth endpoint that ended it; because: why, when it wasn't one; request: where that request came from.
 */
export async function recordSessionEnd(
  db: WorkspaceDb,
  session: AuditedSession,
  ending: { path: string | null; because?: "subdomain-changed" | "password-reset"; request: RequestOrigin },
): Promise<void> {
  const now = new Date();
  const fromSession = { ipAddress: session.ipAddress || null, userAgent: session.userAgent || null };
  const because = ending.path === "/reset-password" ? "password-reset" : ending.because;
  const row =
    session.expiresAt <= now
      ? { event: "idle" as const, at: session.expiresAt, ...fromSession }
      : because
        ? { event: because, at: now, ...fromSession }
        : {
            event: "signed-out" as const,
            at: now,
            ipAddress: ending.request.ipAddress ?? fromSession.ipAddress,
            userAgent: ending.request.userAgent ?? fromSession.userAgent,
          };
  await db
    .insert(signInEvent)
    .values({ userId: session.userId, sessionId: session.id, ...row })
    .onConflictDoNothing();
}

export const RECENT_SIGN_INS = 10;

export type RecentSignIn = { at: Date; event: string; ipAddress: string | null; browser: string };

/** The person's own last 10 events, newest first. */
export async function recentSignIns(db: WorkspaceDb, userId: string): Promise<RecentSignIn[]> {
  const rows = await db
    .select()
    .from(signInEvent)
    .where(eq(signInEvent.userId, userId))
    .orderBy(desc(signInEvent.at), desc(signInEvent.id))
    .limit(RECENT_SIGN_INS);
  return rows.map((row) => ({
    at: row.at,
    event: EVENTS[row.event as SignInEventKind] ?? row.event,
    ipAddress: row.ipAddress,
    browser: browserLabel(row.userAgent),
  }));
}

/** When an event happened, in the workspace's timezone: "20 Dec 2026, 09:05". */
export function signInTime(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}
