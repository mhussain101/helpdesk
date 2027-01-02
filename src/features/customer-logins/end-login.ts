// Ending a customer's login (#487, docs/requirements/later/portal.md "When staff change the email address of a customer who has a login").
// Whoever ends one calls this, and deletes no login row itself.
import { eq } from "drizzle-orm";
import { customerLogin, customerVerification } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

/**
 * Ends this customer's login, if they have one: their password, sessions and links go with it. The customer and their tickets stay, nobody is
 * emailed, and they can sign up again. Returns whether they had one. tx: the caller's transaction, so that it ends together with what ended it.
 */
export async function endLogin(tx: Pick<WorkspaceDb, "select" | "delete">, customerId: string): Promise<boolean> {
  // The login first, then its links, as a reset locks them (./password-reset).
  const [login] = await tx.select({ id: customerLogin.id }).from(customerLogin).where(eq(customerLogin.customerId, customerId)).for("update");
  if (!login) return false;
  // Nothing ties a link's row to the login; the password and the sessions are deleted with it.
  await tx.delete(customerVerification).where(eq(customerVerification.value, login.id));
  await tx.delete(customerLogin).where(eq(customerLogin.id, login.id));
  return true;
}
