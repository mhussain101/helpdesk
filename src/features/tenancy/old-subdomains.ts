// A workspace's old subdomains (#152, baseline §1g, §1k). For 90 days after a change the one left behind takes everyone to
// the workspace's subdomain of the day, still receives its email, and is taken for everyone but that workspace. Counted
// from the change itself, whenever the daily job, which then deletes its row, runs.
import { and, desc, eq, gt, lte, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { subdomainChange, workspaceList } from "@/db/schema";

const OLD_SUBDOMAIN_MS = 90 * 24 * 60 * 60 * 1000;

const endedBy = (now: Date) => new Date(now.getTime() - OLD_SUBDOMAIN_MS);
const isKept = (subdomain: string, now: Date) => and(eq(subdomainChange.oldSubdomain, subdomain), gt(subdomainChange.changedAt, endedBy(now)));

/** Where the workspace that left this subdomain is now, or null: nobody left it in the last 90 days, or they came back. */
export async function newSubdomainOf(db: Db, subdomain: string, now = new Date()): Promise<string | null> {
  const [found] = await db
    .select({ slug: workspaceList.slug })
    .from(subdomainChange)
    .innerJoin(workspaceList, eq(workspaceList.id, subdomainChange.workspaceId))
    .where(and(isKept(subdomain, now), ne(workspaceList.slug, subdomain)))
    .limit(1);
  return found?.slug ?? null;
}

/** The subdomain of the workspace this one leads to: itself, or the one its workspace has moved to. Null when none has it. */
export async function helpdeskAt(db: Db, subdomain: string, now = new Date()): Promise<string | null> {
  const [found] = await db.select({ slug: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.slug, subdomain)).limit(1);
  return found?.slug ?? newSubdomainOf(db, subdomain, now);
}

/** Whether a workspace other than this one (or any, without one) left this subdomain in the last 90 days. */
export async function isKeptForAnother(db: Db, subdomain: string, workspaceId?: string, now = new Date()): Promise<boolean> {
  const others = workspaceId === undefined ? undefined : ne(subdomainChange.workspaceId, workspaceId);
  return (await db.$count(subdomainChange, and(isKept(subdomain, now), others))) > 0;
}

/** When the workspace last changed its subdomain, the latest first, since this moment. */
export async function subdomainChangesSince(db: Db, workspaceId: string, since: Date): Promise<Date[]> {
  const rows = await db
    .select({ at: subdomainChange.changedAt })
    .from(subdomainChange)
    .where(and(eq(subdomainChange.workspaceId, workspaceId), gt(subdomainChange.changedAt, since)))
    .orderBy(desc(subdomainChange.changedAt));
  return rows.map(({ at }) => at);
}

/** The daily job: lets go of every subdomain left 90 days ago, and returns how many. */
export async function releaseOldSubdomains(db: Db, now = new Date()): Promise<number> {
  const released = await db.delete(subdomainChange).where(lte(subdomainChange.changedAt, endedBy(now))).returning({ id: subdomainChange.id });
  return released.length;
}
