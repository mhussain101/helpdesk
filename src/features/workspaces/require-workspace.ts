import "server-only";
import { requireUser } from "@/features/auth/current-user";
import { getWorkspaceDirectory } from "./directory";
import { openStaffWorkspace, type StaffInWorkspace } from "./workspaces";

/**
 * The signed-in staff member, in their own workspace's database. The only way a staff page or action reaches a
 * workspace database (a customer's uses requirePublicWorkspace()). Redirects as requireUser does: to sign-in, to the
 * holding page until the email is verified, or to onboarding until it is finished. ticketId: as requireUser's.
 */
export async function requireWorkspace(ticketId?: string): Promise<StaffInWorkspace> {
  const user = await requireUser(ticketId);
  return openStaffWorkspace(await getWorkspaceDirectory(), user);
}
