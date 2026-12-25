// Workspace routing (#75, ADR-0002): the one place that turns a signed-in person into "this staff member, in this
// workspace's database". Pages and actions call requireWorkspace() (require-workspace.ts), which uses this. A public
// page's visitor has no staff session: they get the subdomain's workspace, through public-workspace.ts (#141).
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import type { MailingWorkspace } from "@/features/workspace-mail/workspace-mail";

export type UserWorkspace = MailingWorkspace & { id: string; role: string; timezone: string | null };

/** What is read of a workspace wherever one is found: which it is, and what its emails to customers need. */
export const workspaceColumns = {
  id: organization.id,
  name: organization.name,
  slug: organization.slug,
  senderName: organization.senderName,
  poweredByOnEmails: organization.poweredByOnEmails,
};

/** The workspace a person belongs to (one per login, ADR-0001 amended), with their role in it. Null if none. */
export async function userWorkspace(db: Db, userId: string): Promise<UserWorkspace | null> {
  const [workspace] = await db
    .select({ ...workspaceColumns, role: member.role, timezone: organization.timezone })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .limit(1);
  return workspace ?? null;
}

export type StaffInWorkspace = {
  staff: { id: string; email: string; role: string; firstName: string | null; surname: string | null };
  workspace: Omit<UserWorkspace, "role">;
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
  const { role, ...workspace } = user.workspace;
  const staff = { id: user.id, email: user.email, role, firstName: user.firstName, surname: user.surname };
  return { staff, workspace, db: await workspaces.open(workspace.id) };
}

export type PublicWorkspace = {
  workspace: MailingWorkspace & { id: string };
  /** Opens this workspace's own database, and no other. Not opened until asked: most visits only need the name. */
  openDb: () => Promise<WorkspaceDb>;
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
  const [workspace] = await deps.db
    .select(workspaceColumns)
    .from(organization)
    .innerJoin(member, eq(member.organizationId, organization.id))
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(organization.slug, current), eq(user.emailVerified, true)))
    .limit(1);
  return workspace ? { workspace, openDb: () => deps.workspaces.open(workspace.id) } : null;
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
