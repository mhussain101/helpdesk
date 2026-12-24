// Settings, Workspace (#140, baseline §1g, §1k): the owner changes the workspace's name and timezone, with sign-up's
// rules and words. The subdomain and the data region are only shown. Each function takes the signed-in staff member
// as requireWorkspace() gives them, and answers null to anyone but the workspace's owner: to them there is no such page.
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { organization } from "@/db/schema";
import type { DataRegion } from "@/features/auth/data-region";
import { signUpInput } from "@/features/auth/sign-up";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";

/** Who is asking, and in which workspace: what these functions need of a StaffInWorkspace. */
type Asking = { staff: Pick<StaffInWorkspace["staff"], "role">; workspace: Pick<StaffInWorkspace["workspace"], "id"> };

/** Whether this staff member is their workspace's owner, the only one who has Settings until roles arrive (Release 4). */
export const isOwner = (staff: Asking["staff"]) => staff.role === "owner";

export type WorkspaceSettings = {
  name: string;
  subdomain: string;
  dataRegion: DataRegion;
  /** "" for a workspace from before sign-up asked for one (#8). */
  timezone: string;
};

export async function workspaceSettings(db: Db, { staff, workspace }: Asking): Promise<WorkspaceSettings | null> {
  if (!isOwner(staff)) return null;
  const [found] = await db
    .select({ name: organization.name, subdomain: organization.slug, dataRegion: organization.dataRegion, timezone: organization.timezone })
    .from(organization)
    .where(eq(organization.id, workspace.id))
    .limit(1);
  if (!found) throw new Error(`Workspace ${workspace.id} not found.`);
  return { ...found, timezone: found.timezone ?? "" };
}

const settingsInput = signUpInput.pick({ workspaceName: true, timezone: true });

export type WorkspaceSettingsValues = { workspaceName: string; timezone: string };
export type WorkspaceSettingsErrors = Partial<Record<keyof WorkspaceSettingsValues, string>>;

/** Saves both together, or nothing: every bad field gets its message. saved: the values as they were stored. */
export async function saveWorkspaceSettings(
  db: Db,
  { staff, workspace }: Asking,
  raw: WorkspaceSettingsValues,
): Promise<{ ok: true; saved: WorkspaceSettingsValues } | { ok: false; fieldErrors: WorkspaceSettingsErrors } | null> {
  if (!isOwner(staff)) return null;
  const parsed = settingsInput.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: WorkspaceSettingsErrors = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as keyof WorkspaceSettingsValues] ??= issue.message;
    return { ok: false, fieldErrors };
  }
  const { workspaceName, timezone } = parsed.data;
  await db.update(organization).set({ name: workspaceName, timezone }).where(eq(organization.id, workspace.id));
  return { ok: true, saved: parsed.data };
}
