// Workspace routing (#75, ADR-0002): the one place that turns a subdomain into "this workspace, in its own
// database", and its signed-in person into one of its staff (#215). Pages and actions call requireWorkspace() (require-workspace.ts), which uses this. A public
// page's visitor has no staff session: they get the subdomain's workspace, through public-workspace.ts (#141).
import { and, eq, isNotNull } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { settings } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";

export type WorkspaceSettingsRow = Omit<typeof settings.$inferSelect, "one">;

/** A workspace's name and settings, from its own database (#214). */
export async function settingsOf(db: WorkspaceDb): Promise<WorkspaceSettingsRow> {
  const { name, timezone, teamSize, senderName, poweredByOnEmails } = settings;
  const [row] = await db.select({ name, timezone, teamSize, senderName, poweredByOnEmails }).from(settings);
  if (!row) throw new Error("This workspace database has no settings.");
  return row;
}

/** region: its data region's code. senderName: the owner's own, or null (senderNameOf, src/features/customer-email/sender.ts). poweredByOnEmails: the switch in Settings, Email (#153). */
type WorkspaceShown = { id: string; name: string; slug: string; region: string; senderName: string | null; poweredByOnEmails: boolean };

export type StaffInWorkspace = {
  staff: { id: string; email: string; role: string; firstName: string | null; surname: string | null };
  workspace: WorkspaceShown & { timezone: string | null };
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
  const { id, slug, region, db } = workspace;
  const { name, timezone, senderName, poweredByOnEmails } = await settingsOf(db);
  return { staff, workspace: { id, name, slug, region, timezone, senderName, poweredByOnEmails }, db };
}

/** A workspace with its own database, and no other's. region: its data region's code. */
export type OpenWorkspace = { id: string; slug: string; region: string; db: WorkspaceDb };

/**
 * The workspace a subdomain belongs to, in its own database. Null when no workspace has it, and for one an
 * unfinished sign-up holds, which nobody has verified and so has no database. A subdomain that its workspace left in the last 90 days still finds it (#152), at its slug of the day.
 */
export async function findWorkspace(
  deps: { main: MainDb; workspaces: WorkspaceDirectory },
  subdomain: string,
  now = new Date(),
): Promise<OpenWorkspace | null> {
  const current = await helpdeskAt(deps.main, subdomain, now);
  if (!current) return null;
  const [found] = await deps.main
    .select({ id: workspaceList.id, slug: workspaceList.slug, region: workspaceList.dataRegion })
    .from(workspaceList)
    .where(and(eq(workspaceList.slug, current), isNotNull(workspaceList.databaseName)));
  return found ? { ...found, db: await deps.workspaces.open(found.id) } : null;
}

export type PublicWorkspace = {
  workspace: WorkspaceShown;
  /** This workspace's own database, and no other. */
  db: WorkspaceDb;
};

/** As findWorkspace, with what a customer's page shows of it: for a visitor with no staff session (#141). */
export async function findPublicWorkspace(...asked: Parameters<typeof findWorkspace>): Promise<PublicWorkspace | null> {
  const found = await findWorkspace(...asked);
  if (!found) return null;
  const { id, slug, region, db } = found;
  const { name, senderName, poweredByOnEmails } = await settingsOf(db);
  return { workspace: { id, slug, region, name, senderName, poweredByOnEmails }, db };
}
