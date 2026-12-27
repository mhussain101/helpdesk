// Daily cleanup (#47, D65, baseline §1b), run once a day by Vercel Cron through /api/cron/daily-cleanup.
// - An unfinished sign-up is deleted 7 days after it was first submitted, whatever resends or changes happened since:
//   the sign-up, the browsers waiting on it and the subdomain it holds, which is free again. No email is sent. Verified
//   workspaces are never touched.
// - A subdomain held for over 8 days with no sign-up behind it (one that failed half way) is let go (#216).
// - Addresses with no email, or no subdomain reminder (#79), in the last 24 hours are forgotten.
// - A subdomain that its workspace left 90 days ago is released (#152).
// - In every workspace's own database, every expired session gets its "Signed out after 12 hours idle" row and is closed
//   (#43), a ticket deleted 30 days ago is erased (#93, TKT-09), and so is a held message whose days are up (#147, EML-04): 7 for an unconfirmed web form request.
import { timingSafeEqual } from "node:crypto";
import { and, eq, inArray, lte, notExists } from "drizzle-orm";
import type { Db } from "@/db/client";
import { emailsSentToAddress, organization, unfinishedSignUp, workspaceDatabase, workspaceList } from "@/db/schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { deleteExpiredHeldMessages } from "@/features/held-messages/held-messages";
import { releaseOldSubdomains } from "@/features/tenancy/old-subdomains";
import { eraseDeletedTickets } from "@/features/tickets/tickets";
import { closeEveryExpiredSession } from "./sign-in-audit";
import { forgetQuietReminders } from "./subdomain-reminder";
import { forgetQuietAddresses } from "./verification-email";

export const UNFINISHED_SIGN_UP_DAYS = 7;
/** A day more than a sign-up lives, so its own cleanup always comes first. */
export const EMPTY_HOLD_DAYS = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes every unfinished sign-up first submitted 7 or more days ago, with the subdomain it holds, and returns how many. */
export async function deleteUnfinishedSignUps(db: Db): Promise<number> {
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  const deleted = await db.transaction(async (tx) => {
    // A verification at this moment holds its sign-up's row: this waits, then finds it gone and leaves its workspace alone.
    const signUps = await tx
      .delete(unfinishedSignUp)
      .where(lte(unfinishedSignUp.firstSubmittedAt, daysAgo(UNFINISHED_SIGN_UP_DAYS)))
      .returning({ id: unfinishedSignUp.id, email: unfinishedSignUp.email });

    // No workspace behind the subdomain: neither its database, nor (until #221) a workspace from before each had its own.
    const isHold = and(
      notExists(tx.select({ id: workspaceDatabase.workspaceId }).from(workspaceDatabase).where(eq(workspaceDatabase.workspaceId, workspaceList.id))),
      notExists(tx.select({ id: organization.id }).from(organization).where(eq(organization.id, workspaceList.id))),
    );
    if (signUps.length > 0) {
      await tx.delete(workspaceList).where(and(inArray(workspaceList.id, signUps.map((s) => s.id)), isHold));
      // The record of emails to their own address goes too, even from the last 24 hours, unless another sign-up waits on it.
      await tx
        .delete(emailsSentToAddress)
        .where(
          and(
            inArray(emailsSentToAddress.email, signUps.map((s) => s.email)),
            notExists(tx.select({ id: unfinishedSignUp.id }).from(unfinishedSignUp).where(eq(unfinishedSignUp.email, emailsSentToAddress.email))),
          ),
        );
    }
    await tx
      .delete(workspaceList)
      .where(
        and(
          lte(workspaceList.createdAt, daysAgo(EMPTY_HOLD_DAYS)),
          notExists(tx.select({ id: unfinishedSignUp.id }).from(unfinishedSignUp).where(eq(unfinishedSignUp.id, workspaceList.id))),
          isHold,
        ),
      );
    return signUps.length;
  });
  await forgetQuietAddresses(db);
  await forgetQuietReminders(db);
  return deleted;
}

/**
 * In every workspace database, one after another: closes expired sessions, and erases deleted tickets and held messages
 * whose days are up. One that fails is logged and counted, and doesn't stop the rest; the next day's job tries it again.
 */
async function cleanUpWorkspaces(workspaces: WorkspaceDirectory) {
  let idleSignOuts = 0;
  let erasedTickets = 0;
  let deletedHeldMessages = 0;
  let failedWorkspaces = 0;
  for (const { workspaceId } of await workspaces.all()) {
    try {
      const db = await workspaces.open(workspaceId);
      idleSignOuts += await closeEveryExpiredSession(db);
      erasedTickets += await eraseDeletedTickets(db);
      deletedHeldMessages += await deleteExpiredHeldMessages(db);
    } catch (error) {
      failedWorkspaces += 1;
      console.error("Daily cleanup: a workspace not all cleaned up; tomorrow's job tries again. Workspace:", workspaceId, String(error));
    }
  }
  return { idleSignOuts, erasedTickets, deletedHeldMessages, failedWorkspaces };
}

export type DailyCleanupResult = {
  deletedSignUps: number;
  releasedSubdomains: number;
  idleSignOuts: number;
  erasedTickets: number;
  deletedHeldMessages: number;
  failedWorkspaces: number;
};

export async function runDailyCleanup({ db, workspaces }: { db: Db; workspaces: WorkspaceDirectory }): Promise<DailyCleanupResult> {
  const deletedSignUps = await deleteUnfinishedSignUps(db);
  const releasedSubdomains = await releaseOldSubdomains(db);
  return { deletedSignUps, releasedSubdomains, ...(await cleanUpWorkspaces(workspaces)) };
}

/**
 * Whether a request comes from Vercel Cron: it carries `Authorization: Bearer <CRON_SECRET>`. With no secret set,
 * nothing is let through.
 */
export function isCronRequest(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
