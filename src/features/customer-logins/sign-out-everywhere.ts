// "Sign out everywhere" on a customer's page (#512, docs/requirements/later/portal.md "What staff can do about a customer's login"): for a lost
// phone or a shared computer.
import { eq, inArray } from "drizzle-orm";
import { customerLogin, customerSession } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { getCustomer } from "@/features/customers/customers";
import { may } from "@/features/workspaces/permissions";

export type SignOutEverywhereResult = { ok: true } | { ok: false; status: 403 | 404 };

/**
 * Ends every session of this customer's login. The login, its password and its links stay, and nobody is emailed. With no session, or no login
 * (any more), there is nothing to end. by: the staff member, who must be one who may suspend customers.
 */
export async function signOutEverywhere(db: WorkspaceDb, by: { role: string }, customerId: string): Promise<SignOutEverywhereResult> {
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
  if (!(await getCustomer(db, customerId))) return { ok: false, status: 404 };
  const login = db.select({ id: customerLogin.id }).from(customerLogin).where(eq(customerLogin.customerId, customerId));
  await db.delete(customerSession).where(inArray(customerSession.userId, login));
  return { ok: true };
}
