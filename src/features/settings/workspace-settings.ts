// Settings, Workspace (#140, baseline §1g, §1k): the owner changes the workspace's name and timezone, with sign-up's
// rules and words, in the workspace's own database (#214). The subdomain and the data region are only shown, from the
// main database. Each function takes the signed-in staff member
// as requireWorkspace() gives them, and answers null to anyone but the workspace's owner: to them there is no such page.
import { eq } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { settings } from "@/db/workspace-schema";
import { signUpInput } from "@/features/auth/sign-up";
import { senderNameOf } from "@/features/workspace-mail/workspace-mail";
import { isOwner, settingsOf, type StaffInWorkspace } from "@/features/workspaces/workspaces";

/** Who is asking, and their workspace's database: what these functions need of a StaffInWorkspace. */
export type Asking = { staff: Pick<StaffInWorkspace["staff"], "role">; db: StaffInWorkspace["db"] };

export type WorkspaceSettings = {
  name: string;
  subdomain: string;
  /** The region's code: see regionLabel(). */
  dataRegion: string;
  /** "" for a workspace from before sign-up asked for one (#8). */
  timezone: string;
};

export async function workspaceSettings(
  main: MainDb,
  { staff, workspace, db }: Asking & { workspace: Pick<StaffInWorkspace["workspace"], "id"> },
): Promise<WorkspaceSettings | null> {
  if (!isOwner(staff)) return null;
  const [found] = await main
    .select({ subdomain: workspaceList.slug, dataRegion: workspaceList.dataRegion })
    .from(workspaceList)
    .where(eq(workspaceList.id, workspace.id))
    .limit(1);
  if (!found) throw new Error(`Workspace ${workspace.id} not found.`);
  const { name, timezone } = await settingsOf(db);
  return { ...found, name, timezone: timezone ?? "" };
}

const settingsInput = signUpInput.pick({ workspaceName: true, timezone: true });

export type WorkspaceSettingsValues = { workspaceName: string; timezone: string };
/** The name customers see on the workspace's emails, before and after. */
export type SenderNameChange = { from: string; to: string };
export type WorkspaceSettingsErrors = Partial<Record<keyof WorkspaceSettingsValues, string>>;

/**
 * Saves both together, or nothing: every bad field gets its message. saved: the values as they were stored. A new name
 * also changes a sender name made from it (#153), so unless renameSender says the owner agreed, it is not saved, and
 * senderNameChange says what would change (owner, 25 Dec 2026).
 */
export async function saveWorkspaceSettings(
  { staff, db }: Asking,
  raw: WorkspaceSettingsValues,
  { renameSender }: { renameSender: boolean } = { renameSender: false },
): Promise<
  { ok: true; saved: WorkspaceSettingsValues } | { ok: false; fieldErrors: WorkspaceSettingsErrors; senderNameChange?: SenderNameChange } | null
> {
  if (!isOwner(staff)) return null;
  const parsed = settingsInput.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: WorkspaceSettingsErrors = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as keyof WorkspaceSettingsValues] ??= issue.message;
    return { ok: false, fieldErrors };
  }
  const { workspaceName, timezone } = parsed.data;
  if (!renameSender) {
    const now = await settingsOf(db);
    const senderNameChange = { from: senderNameOf(now), to: senderNameOf({ ...now, name: workspaceName }) };
    if (senderNameChange.from !== senderNameChange.to) return { ok: false, fieldErrors: {}, senderNameChange };
  }
  await db.update(settings).set({ name: workspaceName, timezone });
  return { ok: true, saved: parsed.data };
}
