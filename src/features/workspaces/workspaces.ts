// Workspace routing (#75, ADR-0002): the one place that turns a signed-in person into "this staff member, in this
// workspace's database". Pages and actions call requireWorkspace() (require-workspace.ts), which uses this. A public
// page's visitor has no staff session: they get the subdomain's workspace, through public-workspace.ts (#141).
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { settings } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import type { MailingWorkspace } from "@/features/workspace-mail/workspace-mail";

export type UserWorkspace = { id: string; slug: string; role: string };

export type WorkspaceSettingsRow = Omit<typeof settings.$inferSelect, "one">;

/** A workspace's name and settings, from its own database (#214). */
export async function settingsOf(db: WorkspaceDb): Promise<WorkspaceSettingsRow> {
  const { name, timezone, teamSize, senderName, poweredByOnEmails } = settings;
  const [row] = await db.select({ name, timezone, teamSize, senderName, poweredByOnEmails }).from(settings);
  if (!row) throw new Error("This workspace database has no settings. A workspace from before #214 gets them from the move (#220).");
  return row;
}

/** The workspace a person belongs to (one per login, ADR-0001 amended), with their role in it. Null if none. */
export async function userWorkspace(db: Db, userId: string): Promise<UserWorkspace | null> {
  const [workspace] = await db
    .select({ id: organization.id, slug: organization.slug, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .limit(1);
  return workspace ?? null;
}

export type StaffInWorkspace = {
  staff: { id: string; email: string; role: string; firstName: string | null; surname: string | null };
  workspace: MailingWorkspace & { id: string; timezone: string | null };
  /** This workspace's own database, and no other. */
  db: WorkspaceDb;
};

/** Whether this staff member is their workspace's owner, the only one who has Settings (#140) until roles arrive (Release 4). */
export const isOwner = (staff: Pick<StaffInWorkspace["staff"], "role">) => staff.role === "owner";

/** A signed-in, verified person in their own workspace's database (made now if the workspace has none yet). */
export async function openStaffWorkspace(
  workspaces: WorkspaceDirectory,
  user: { id: string; email: string; firstName: string | null; surname: string | null; workspace: UserWorkspace | null },
): Promise<StaffInWorkspace> {
  if (!user.workspace) throw new Error(`Signed-in person ${user.id} has no workspace.`);
  const { id, slug, role } = user.workspace;
  const staff = { id: user.id, email: user.email, role, firstName: user.firstName, surname: user.surname };
  const db = await workspaces.open(id);
  const { name, timezone, senderName, poweredByOnEmails } = await settingsOf(db);
  return { staff, workspace: { id, name, slug, timezone, senderName, poweredByOnEmails }, db };
}

export type PublicWorkspace = {
  workspace: MailingWorkspace & { id: string };
  /** This workspace's own database, and no other. */
  db: WorkspaceDb;
};

/**
 * The workspace a subdomain belongs to, for a visitor with no staff session (#141). Null when no workspace has it, and
 * for an unfinished sign-up's, which nobody has verified (nor has one held by a sign-up with a known email, #44). A
 * subdomain that its workspace left in the last 90 days still finds it (#152).
 */
export async function findPublicWorkspace(
  deps: { db: Db; workspaces: WorkspaceDirectory },
  subdomain: string,
  now = new Date(),
): Promise<PublicWorkspace | null> {
  const current = await helpdeskAt(deps.db, subdomain, now);
  if (!current) return null;
  const [found] = await deps.db
    .select({ id: organization.id, slug: organization.slug })
    .from(organization)
    .innerJoin(member, eq(member.organizationId, organization.id))
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(organization.slug, current), eq(user.emailVerified, true)))
    .limit(1);
  if (!found) return null;
  const db = await deps.workspaces.open(found.id);
  const { name, senderName, poweredByOnEmails } = await settingsOf(db);
  return { workspace: { ...found, name, senderName, poweredByOnEmails }, db };
}

/**
 * At email verification: make the person's workspace database. A failure is logged, not thrown, so the email still
 * counts as verified; the workspace's first use tries again.
 */
export async function provisionAtVerification(deps: { db: Db; workspaces: WorkspaceDirectory }, userId: string) {
  const workspace = await userWorkspace(deps.db, userId);
  if (!workspace) return;
  try {
    await deps.workspaces.provision(workspace.id);
  } catch (error) {
    console.error("Workspace database not made at verification; its first use tries again:", workspace.id, String(error));
  }
}
