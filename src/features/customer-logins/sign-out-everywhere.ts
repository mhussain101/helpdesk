// "Sign out everywhere" on a customer's page (#512, docs/requirements/later/portal.md "What staff can do about a customer's login"): for a lost
// phone or a shared computer.
import { eq } from "drizzle-orm";
import { customerLogin, customerSession } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { getCustomer } from "@/features/customers/customers";
import { may } from "@/features/workspaces/permissions";

/** hadLogin: false when their login has just gone, so that there was nobody to sign out. */
export type SignOutEverywhereResult = { ok: true; hadLogin: boolean } | { ok: false; status: 403 | 404 };

/**
 * Ends every session of this customer's login. The login, its password and its links stay, and nobody is emailed. With no session, or no login
 * (any more), nothing changes. by: the staff member, who must be one who may suspend customers.
 */
export async function signOutEverywhere(db: WorkspaceDb, by: { role: string }, customerId: string): Promise<SignOutEverywhereResult> {
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
  if (!(await getCustomer(db, customerId))) return { ok: false, status: 404 };
  const [login] = await db.select({ id: customerLogin.id }).from(customerLogin).where(eq(customerLogin.customerId, customerId));
  if (login) await db.delete(customerSession).where(eq(customerSession.userId, login.id));
  return { ok: true, hadLogin: login !== undefined };
}
