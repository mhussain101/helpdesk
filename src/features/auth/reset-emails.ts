// When a password reset email may go, and which emailed links still work (#343): one login gets at most one email a minute,
// and each cancels the links in the ones before it. The auth factory sends the email, so it says here how that went.
import { and, eq, isNull, like, lte, ne, or } from "drizzle-orm";
import { user, verification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

const RESET_EMAIL_WAIT_MS = 60 * 1000;

/** How Better Auth names a reset link's row, whose value is the login's ID. */
export const resetId = (token: string) => `reset-password:${token}`;

/** Whether this email has a login that may be sent a reset link now. One statement, so two presses at once can't both get one. */
export async function claimResetEmail(db: WorkspaceDb, email: string): Promise<boolean> {
  const now = new Date();
  const waited = lte(user.resetEmailSentAt, new Date(now.getTime() - RESET_EMAIL_WAIT_MS));
  const claimed = await db
    .update(user)
    .set({ resetEmailSentAt: now })
    .where(and(eq(user.email, email), or(isNull(user.resetEmailSentAt), waited)))
    .returning({ id: user.id });
  return claimed.length > 0;
}

/** The email with this link has gone: the login's earlier links stop working. */
export async function cancelEarlierLinks(db: WorkspaceDb, { userId, token }: { userId: string; token: string }): Promise<void> {
  await db
    .delete(verification)
    .where(and(eq(verification.value, userId), like(verification.identifier, resetId("%")), ne(verification.identifier, resetId(token))));
}

/** It couldn't be sent: the person may ask again at once. */
export async function giveBackResetEmail(db: WorkspaceDb, userId: string): Promise<void> {
  await db.update(user).set({ resetEmailSentAt: null }).where(eq(user.id, userId));
}
