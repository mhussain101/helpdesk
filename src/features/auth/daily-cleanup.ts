// Daily cleanup (#47, D65, baseline §1b), run once a day by Vercel Cron through /api/cron/daily-cleanup.
// In every data region's database (#219), and for the subdomains held there, in the main one:
// - An unfinished sign-up is deleted 7 days after it was first submitted, whatever resends or changes happened since:
//   the sign-up, the browsers waiting on it and the subdomain it holds, which is free again. No email is sent. Verified
//   workspaces are never touched.
// - A subdomain held for over 8 days with no sign-up behind it (one that failed half way) is let go (#216).
// - Addresses with no email, or no subdomain reminder (#79), in the last 24 hours are forgotten.
// - The emails sent to staff 30 days ago are forgotten, by the mail service's IDs (#287).
// In the main database:
// - A subdomain that its workspace left 90 days ago is released (#152).
// - The scrambled IP addresses of "Forgot your subdomain?" whose hour has passed are forgotten, if no press has done it (#218).
// In every workspace's own database, every expired session gets its "Signed out after 12 hours idle" row and is closed
//   (#43), a ticket deleted 30 days ago is erased with its files (#93, #195, TKT-09), and so is a held message whose days are up (#147, EML-04): 7 for an unconfirmed web form request.
//   Forwarding tests sent 30 days ago are forgotten (#203).
import { timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull, lte, notExists } from "drizzle-orm";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { emailsSentToAddress, unfinishedSignUp } from "@/db/schema";
import type { WorkspaceDirectory } from "@/db/workspaces";
import { forgetOldStaffEmails } from "@/features/email-counts/staff-emails";
import { deleteExpiredHeldMessages } from "@/features/held-messages/held-messages";
import { forgetOldForwardingTests } from "@/features/settings/support-addresses";
import type { FileStore } from "@/lib/file-store";
import { REGIONS } from "@/lib/regions";
import { releaseOldSubdomains } from "@/features/tenancy/old-subdomains";
import { eraseDeletedTickets } from "@/features/tickets/tickets";
import { closeEveryExpiredSession } from "./sign-in-audit";
import { forgetOldPresses, forgetQuietReminders } from "./subdomain-reminder";
import { forgetQuietAddresses } from "./verification-email";

export const UNFINISHED_SIGN_UP_DAYS = 7;
/** A day more than a sign-up lives, so its own cleanup always comes first. */
export const EMPTY_HOLD_DAYS = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * In every data region, one after another. One whose database fails is logged and counted, and doesn't stop the rest; its
 * sign-ups and the subdomains they hold wait for the next day's job.
 */
export async function cleanUpRegions(regionDbs: RegionDbs, main: MainDb) {
  let deletedSignUps = 0;
  let failedRegions = 0;
  for (const { code } of REGIONS) {
    try {
      const db = await regionDbs(code);
      deletedSignUps += await deleteUnfinishedSignUps({ db, main }, code);
      await forgetQuietAddresses(db);
      await forgetQuietReminders(db);
      await forgetOldStaffEmails(db);
    } catch (error) {
      failedRegions += 1;
      console.error("Daily cleanup: a data region not all cleaned up; tomorrow's job tries again. Region:", code, String(error));
    }
  }
  return { deletedSignUps, failedRegions };
}

/** Deletes the region's unfinished sign-ups first submitted 7 or more days ago, with the subdomains they hold, and returns how many. */
async function deleteUnfinishedSignUps({ db, main }: { db: RegionDb; main: MainDb }, region: string): Promise<number> {
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
  const deleted = await db.transaction(async (tx) => {
    // A verification at this moment holds its sign-up's row: this waits, then finds it gone and leaves its workspace alone.
    const signUps = await tx
      .delete(unfinishedSignUp)
      .where(lte(unfinishedSignUp.firstSubmittedAt, daysAgo(UNFINISHED_SIGN_UP_DAYS)))
      .returning({ id: unfinishedSignUp.id, email: unfinishedSignUp.email });
    if (signUps.length > 0) {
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
    return signUps.map(({ id }) => id);
  });
  // Then their subdomains, in the main database. Any missed, if this fails now, are over 8 days old tomorrow.
  await letGo(main, deleted);
  const held = await main
    .select({ id: workspaceList.id })
    .from(workspaceList)
    .where(and(isHold, eq(workspaceList.dataRegion, region), lte(workspaceList.createdAt, daysAgo(EMPTY_HOLD_DAYS))));
  const oldIds = held.map(({ id }) => id);
  const waiting = await db.select({ id: unfinishedSignUp.id }).from(unfinishedSignUp).where(inArray(unfinishedSignUp.id, oldIds));
  const stillWaiting = new Set(waiting.map(({ id }) => id));
  await letGo(main, oldIds.filter((id) => !stillWaiting.has(id)));
  return deleted.length;
}

/** No workspace behind the subdomain: it has no database. */
const isHold = isNull(workspaceList.databaseName);

async function letGo(main: MainDb, ids: string[]) {
  await main.delete(workspaceList).where(and(inArray(workspaceList.id, ids), isHold));
}

/**
 * In every workspace database, one after another: closes expired sessions, and erases deleted tickets and held messages
 * whose days are up. One that fails is logged and counted, and doesn't stop the rest; the next day's job tries it again.
 */
async function cleanUpWorkspaces(workspaces: WorkspaceDirectory, store: FileStore) {
  let idleSignOuts = 0;
  let erasedTickets = 0;
  let deletedHeldMessages = 0;
  let failedWorkspaces = 0;
  for (const { workspaceId, region } of await workspaces.all()) {
    try {
      const db = await workspaces.open(workspaceId);
      idleSignOuts += await closeEveryExpiredSession(db);
      await forgetOldForwardingTests(db);
      // Last: they need the file store too, which must not hold up the rest when it is down.
      const files = { store, workspace: { id: workspaceId, region } };
      deletedHeldMessages += await deleteExpiredHeldMessages(db, files);
      erasedTickets += await eraseDeletedTickets(db, files);
    } catch (error) {
      failedWorkspaces += 1;
      console.error("Daily cleanup: a workspace not all cleaned up; tomorrow's job tries again. Workspace:", workspaceId, String(error));
    }
  }
  return { idleSignOuts, erasedTickets, deletedHeldMessages, failedWorkspaces };
}

export type DailyCleanupResult = {
  deletedSignUps: number;
  failedRegions: number;
  releasedSubdomains: number;
  idleSignOuts: number;
  erasedTickets: number;
  deletedHeldMessages: number;
  failedWorkspaces: number;
};

export async function runDailyCleanup({
  regionDbs,
  main,
  workspaces,
  store,
}: {
  regionDbs: RegionDbs;
  main: MainDb;
  workspaces: WorkspaceDirectory;
  store: FileStore;
}): Promise<DailyCleanupResult> {
  const regions = await cleanUpRegions(regionDbs, main);
  await forgetOldPresses(main);
  const releasedSubdomains = await releaseOldSubdomains(main);
  return { ...regions, releasedSubdomains, ...(await cleanUpWorkspaces(workspaces, store)) };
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
