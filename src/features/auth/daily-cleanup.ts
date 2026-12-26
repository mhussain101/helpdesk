// Daily cleanup (#47, D65, baseline §1b), run once a day by Vercel Cron through /api/cron/daily-cleanup.
// - An unfinished sign-up is deleted 7 days after it was first submitted, whatever resends or changes happened since:
//   the person, their workspace, their waiting rows and a kept sign-up form (#44). Its workspace address is freed. No
//   email is sent. Verified logins, each in its workspace's own database, are never touched.
// - Addresses with no email, or no subdomain reminder (#79), in the last 24 hours are forgotten.
// - A subdomain that its workspace left 90 days ago is released (#152).
// - In every workspace's own database, every expired session gets its "Signed out after 12 hours idle" row and is closed
//   (#43), a ticket deleted 30 days ago is erased (#93, TKT-09), and so is a held message whose days are up (#147, EML-04): 7 for an unconfirmed web form request.
import { timingSafeEqual } from "node:crypto";
import { and, eq, inArray, lte, notExists } from "drizzle-orm";
import type { Db } from "@/db/client";
import { emailsSentToAddress, keptSignUpForm, pendingVerification, user, workspaceDatabase, workspaceList } from "@/db/schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { deleteExpiredHeldMessages } from "@/features/held-messages/held-messages";
import { releaseOldSubdomains } from "@/features/tenancy/old-subdomains";
import { eraseDeletedTickets } from "@/features/tickets/tickets";
import { closeEveryExpiredSession } from "./sign-in-audit";
import { forgetQuietReminders } from "./subdomain-reminder";
import { forgetQuietAddresses } from "./verification-email";

export const UNFINISHED_SIGN_UP_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes every unfinished sign-up first submitted 7 or more days ago, and returns how many. A person's createdAt is
 * their first submit, even for a sign-up made by changing away from a known email (#44), which starts at its form's.
 * A kept form is the sign-up of a browser that typed a known email: only the form, its waiting row and its held
 * workspace go, never the account it pointed at.
 */
export async function deleteUnfinishedSignUps(db: Db): Promise<number> {
  const cutoff = new Date(Date.now() - UNFINISHED_SIGN_UP_DAYS * DAY_MS);
  const deleted = await db.transaction(async (tx) => {
    // Locked, so a verification at this moment waits for the cleanup and then finds the sign-up gone, rather than
    // verifying a person whose workspace is being deleted.
    const people = await tx
      .select({ id: user.id, email: user.email, workspaceId: user.workspaceId })
      .from(user)
      .where(and(eq(user.emailVerified, false), lte(user.createdAt, cutoff)))
      .for("update");
    const forms = await tx
      .select({ id: keptSignUpForm.pendingVerificationId, organizationId: keptSignUpForm.organizationId })
      .from(keptSignUpForm)
      .where(lte(keptSignUpForm.createdAt, cutoff))
      .for("update");

    const userIds = people.map((p) => p.id);
    const workspaceIds = forms.map((f) => f.organizationId);
    if (userIds.length > 0) {
      workspaceIds.push(...people.flatMap((p) => p.workspaceId ?? []));
      // The rest goes with the person: sessions, password, waiting rows and link record.
      await tx.delete(user).where(and(inArray(user.id, userIds), eq(user.emailVerified, false)));
      // The record of emails to their own address goes too, even from the last 24 hours.
      await tx.delete(emailsSentToAddress).where(inArray(emailsSentToAddress.email, people.map((p) => p.email)));
    }
    // The kept form goes with its waiting row.
    if (forms.length > 0) await tx.delete(pendingVerification).where(inArray(pendingVerification.id, forms.map((f) => f.id)));
    // A workspace goes once no sign-up holds it, which frees its address. One with a database has staff: never.
    if (workspaceIds.length > 0) {
      await tx
        .delete(workspaceList)
        .where(
          and(
            inArray(workspaceList.id, workspaceIds),
            notExists(tx.select({ id: user.id }).from(user).where(eq(user.workspaceId, workspaceList.id))),
            notExists(tx.select({ id: workspaceDatabase.workspaceId }).from(workspaceDatabase).where(eq(workspaceDatabase.workspaceId, workspaceList.id))),
          ),
        );
    }
    return people.length + forms.length;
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
