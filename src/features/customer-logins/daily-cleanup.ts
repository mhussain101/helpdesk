// What customers' logins leave behind (#488, docs/requirements/later/portal.md), deleted in one workspace's database by the daily job
// (src/features/auth/daily-cleanup.ts). A login or a customer is never deleted here, and nobody is emailed.
import { lte } from "drizzle-orm";
import { customerSession, customerSignUp, customerVerification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerResendPresses, customerResetPresses, failedCustomerSignIns } from "./ip-limit";
import { forgetQuietAddresses } from "./sign-up-emails";

/** How long an unfinished sign-up is kept from when it was first sent, however often its email was sent again. */
const SIGN_UP_KEPT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Deletes unfinished sign-ups that are too old, with the browsers that wait on them; reset links past their time (a used one went as it was
 * used); sessions that have ended; and what the limits counted, once it limits nothing.
 */
export async function cleanUpCustomerLogins(db: WorkspaceDb): Promise<void> {
  const now = new Date();
  await db.delete(customerSignUp).where(lte(customerSignUp.createdAt, new Date(now.getTime() - SIGN_UP_KEPT_MS)));
  await db.delete(customerVerification).where(lte(customerVerification.expiresAt, now));
  // Nothing is written about a session that ends here.
  await db.delete(customerSession).where(lte(customerSession.expiresAt, now));
  for (const limit of [failedCustomerSignIns, customerResendPresses, customerResetPresses]) await limit.forgetOld(db, now);
  await forgetQuietAddresses(db);
}
