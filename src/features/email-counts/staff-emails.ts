// The emails that ChatNow itself sends for a workspace (#287): to staff about tickets, for their accounts, and forwarding tests.
// They all come from one address, so when one bounces nothing in the news says whose it was. The region database therefore
// keeps the mail service's ID for each, with its workspace and no address, until it bounces or 30 days have passed.
import { eq, lte } from "drizzle-orm";
import type { RegionDb, RegionDbs } from "@/db/client";
import { sentStaffEmail } from "@/db/schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import type { ChatNowEmailKind } from "@/features/chatnow-email/chatnow-email";
import type { UndeliveredEmail } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";
import { countEmails } from "./email-counts";

/** Far longer than a mail server's refusal can take to reach us, and as long as forwarding tests are kept (#203). */
const STAFF_EMAILS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** Where an email to staff is counted, and where it is remembered. db: the workspace's own. */
export type StaffEmailDeps = { db: WorkspaceDb; regionDbs: RegionDbs; workspace: { id: string; region: string } };

/**
 * Counts an email, to one address, that the mail service took, and remembers it for its bounce. serviceId: the service's ID
 * for it. Never throws, as countEmails. Between the emails of a list, don't wait for it.
 */
export async function countStaffEmail({ db, regionDbs, workspace }: StaffEmailDeps, kind: ChatNowEmailKind, serviceId: string | null): Promise<void> {
  const remember = async () => {
    if (!serviceId) return;
    try {
      await (await regionDbs(workspace.region)).insert(sentStaffEmail).values({ serviceId, workspaceId: workspace.id, sentAt: new Date() }).onConflictDoNothing();
    } catch (error) {
      console.error(`Email to staff not remembered for its bounce (${kind}). Workspace:`, workspace.id, String(error));
    }
  };
  await Promise.all([countEmails(db, kind, 1), remember()]);
}

/** Counts that such an email bounced, once however often the mail service tells of it. False when it was none of these, or is counted already. */
export async function countStaffBounce(
  { regionDbs, workspaces }: { regionDbs: RegionDbs; workspaces: Pick<WorkspaceDirectory, "open"> },
  { serviceId }: Pick<UndeliveredEmail, "serviceId">,
): Promise<boolean> {
  const theOne = eq(sentStaffEmail.serviceId, serviceId);
  for (const { code } of REGIONS) {
    const regionDb = await regionDbs(code);
    const [email] = await regionDb.select({ workspaceId: sentStaffEmail.workspaceId }).from(sentStaffEmail).where(theOne);
    if (!email) continue;
    // Opened first: when that fails, the service tells us again and the email is still remembered.
    const db = await workspaces.open(email.workspaceId);
    const forgotten = await regionDb.delete(sentStaffEmail).where(theOne).returning({ serviceId: sentStaffEmail.serviceId });
    if (forgotten.length === 0) return false;
    await countEmails(db, "bounced", 1);
    return true;
  }
  return false;
}

/** The daily job: forgets those sent 30 or more days ago. */
export async function forgetOldStaffEmails(db: RegionDb, now = new Date()): Promise<void> {
  await db.delete(sentStaffEmail).where(lte(sentStaffEmail.sentAt, new Date(now.getTime() - STAFF_EMAILS_KEPT_MS)));
}
