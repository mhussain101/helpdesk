// Workspace routing (#75, ADR-0002): the one place that turns a subdomain into "this workspace, in its own
// database", and its signed-in person into one of its staff (#215). Pages and actions call requireWorkspace() (require-workspace.ts), which uses this. A public
// page's visitor has no staff session: they get the subdomain's workspace, through public-workspace.ts (#141).
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { workspaceDatabase, workspaceList } from "@/db/schema";
import { settings } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import type { MailingWorkspace } from "@/features/workspace-mail/workspace-mail";

export type WorkspaceSettingsRow = Omit<typeof settings.$inferSelect, "one">;

/** A workspace's name and settings, from its own database (#214). */
export async function settingsOf(db: WorkspaceDb): Promise<WorkspaceSettingsRow> {
  const { name, timezone, teamSize, senderName, poweredByOnEmails } = settings;
  const [row] = await db.select({ name, timezone, teamSize, senderName, poweredByOnEmails }).from(settings);
  if (!row) throw new Error("This workspace database has no settings. A workspace from before #214 gets them from the move (#220).");
  return row;
}

export type StaffInWorkspace = {
  staff: { id: string; email: string; role: string; firstName: string | null; surname: string | null };
  workspace: MailingWorkspace & { id: string; timezone: string | null };
  /** This workspace's own database, and no other. */
  db: WorkspaceDb;
};

/** Whether this staff member is their workspace's owner, the only one who has Settings (#140) until roles arrive (Release 4). */
export const isOwner = (staff: Pick<StaffInWorkspace["staff"], "role">) => staff.role === "owner";

/** A signed-in staff member with their workspace's name and settings. */
export async function openStaffWorkspace(user: {
  id: string;
  email: string;
  role: string;
  firstName: string | null;
  surname: string | null;
  workspace: OpenWorkspace;
}): Promise<StaffInWorkspace> {
  const { workspace, ...staff } = user;
  const { id, slug, db } = workspace;
  const { name, timezone, senderName, poweredByOnEmails } = await settingsOf(db);
  return { staff, workspace: { id, name, slug, timezone, senderName, poweredByOnEmails }, db };
}

/** A workspace with its own database, and no other's. */
export type OpenWorkspace = { id: string; slug: string; db: WorkspaceDb };

/**
 * The workspace a subdomain belongs to, in its own database. Null when no workspace has it, and for an unfinished
 * sign-up's, which nobody has verified and so has no database (nor has one held by a sign-up with a known email, #44). A
 * subdomain that its workspace left in the last 90 days still finds it (#152), at its slug of the day.
 */
export async function findWorkspace(
  deps: { db: Db; workspaces: WorkspaceDirectory },
  subdomain: string,
  now = new Date(),
): Promise<OpenWorkspace | null> {
  const current = await helpdeskAt(deps.db, subdomain, now);
  if (!current) return null;
  const [found] = await deps.db
    .select({ id: workspaceList.id, slug: workspaceList.slug })
    .from(workspaceList)
    .innerJoin(workspaceDatabase, eq(workspaceDatabase.workspaceId, workspaceList.id))
    .where(eq(workspaceList.slug, current));
  return found ? { ...found, db: await deps.workspaces.open(found.id) } : null;
}

export type PublicWorkspace = {
  workspace: MailingWorkspace & { id: string };
  /** This workspace's own database, and no other. */
  db: WorkspaceDb;
};

/** As findWorkspace, with what a customer's page shows of it: for a visitor with no staff session (#141). */
export async function findPublicWorkspace(...asked: Parameters<typeof findWorkspace>): Promise<PublicWorkspace | null> {
  const found = await findWorkspace(...asked);
  if (!found) return null;
  const { id, slug, db } = found;
  const { name, senderName, poweredByOnEmails } = await settingsOf(db);
  return { workspace: { id, slug, name, senderName, poweredByOnEmails }, db };
}
