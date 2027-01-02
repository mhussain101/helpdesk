// A workspace's staff by name, as its tickets, its customers and its lists name them.
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { staffName } from "@/features/app-frame/staff-name";

/** A staff member as a ticket names them: the assignee menu, "created by", "Added by". */
export type StaffMember = { id: string; name: string };

/** The workspace's staff, by name: until Release 4 only its owner. */
export async function workspaceStaff(db: WorkspaceDb): Promise<StaffMember[]> {
  const rows = await db
    .select({ id: user.id, email: user.email, firstName: user.firstName, surname: user.surname })
    .from(user);
  return rows
    .map((row) => ({ id: row.id, name: staffName(row) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }) || a.id.localeCompare(b.id));
}

/** An assignee's name from their user ID, given the workspace's staff: none is "Unassigned". */
export const staffNames = (staff: StaffMember[]) => (id: string | null) =>
  id === null ? "Unassigned" : (staff.find((s) => s.id === id)?.name ?? "A former staff member");
