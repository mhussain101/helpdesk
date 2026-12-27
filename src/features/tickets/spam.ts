// Mark as spam (#187, baseline §1l): one click deletes a junk ticket and suspends its sender, and Undo takes both back.
// Both lock the customer, then the ticket, as an incoming email does (suspendedSender), so what the customer sends at that
// moment is either on a ticket already or held.
import { and, eq, isNull } from "drizzle-orm";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { letThroughFrom, type LetThrough } from "@/features/held-messages/held-messages";
import { isOwner } from "@/features/workspaces/workspaces";
import { setDeletedIn, suspendedWith, type DeleteResult } from "./tickets";

type By = { staffId: string; role: string };
type Refused = Extract<DeleteResult, { ok: false }>;

/** The ticket's customer, locked until the transaction ends. */
async function lockCustomerOf(tx: Pick<WorkspaceDb, "select">, ticketId: string) {
  const [of] = await tx.select({ customerId: ticket.customerId }).from(ticket).where(eq(ticket.id, ticketId));
  if (!of) return null;
  const [locked] = await tx.select().from(customer).where(eq(customer.id, of.customerId)).for("no key update");
  return locked;
}

/** The ticket was moved to another customer in the moment before it was locked: nothing is saved, rather than suspend the wrong one. */
function checkStillTheirs(changed: { customerId: string }, sender: { id: string }) {
  if (changed.customerId !== sender.id) throw new Error("The ticket was moved to another customer at the same moment.");
}

/**
 * "Mark as spam": deletes a ticket, as deleteTicket does, and suspends its customer; their other tickets stay as they are.
 * One suspended already stays so, since when they first were. A ticket that is already deleted stays as it is, and its
 * customer too. 400: the sample customer's, who can't be suspended. 403, 404: as deleteTicket.
 */
export async function markAsSpam(db: WorkspaceDb, by: By, id: string): Promise<{ ok: true } | Refused | { ok: false; status: 400 }> {
  if (!isOwner(by)) return { ok: false, status: 403 };
  if (!isId(id)) return { ok: false, status: 404 };
  return db.transaction(async (tx) => {
    const sender = await lockCustomerOf(tx, id);
    if (!sender) return { ok: false as const, status: 404 as const };
    if (isSampleCustomer(sender.email)) return { ok: false as const, status: 400 as const };
    const changed = await setDeletedIn(tx, by, id, "marked_as_spam");
    if (!changed) return { ok: false as const, status: 404 as const };
    checkStillTheirs(changed, sender);
    if (changed.before === null) {
      // The same time as the ticket's: how Undo knows that this suspended them (suspendedWith).
      await tx
        .update(customer)
        .set({ suspendedAt: changed.after })
        .where(and(eq(customer.id, sender.id), isNull(customer.suspendedAt)));
    }
    return { ok: true as const };
  });
}

/**
 * Undo, on the bar a deleted ticket shows: restores it, as restoreTicket does, and, when marking it as spam is what
 * suspended its customer, lifts that and lets through what was held from them meanwhile. The ticket is back first, so a
 * held reply to it joins it. receipts, news: to send now (sendLetThrough).
 */
export async function undoDelete(
  db: WorkspaceDb,
  by: By,
  id: string,
  now = new Date(),
): Promise<({ ok: true } & Pick<LetThrough, "receipts" | "news">) | Refused> {
  if (!isOwner(by)) return { ok: false, status: 403 };
  if (!isId(id)) return { ok: false, status: 404 };
  return db.transaction(async (tx) => {
    const sender = await lockCustomerOf(tx, id);
    const changed = sender && (await setDeletedIn(tx, by, id, "restored", now));
    if (!changed) return { ok: false as const, status: 404 as const };
    checkStillTheirs(changed, sender);
    if (!suspendedWith(changed.before, sender.suspendedAt)) return { ok: true as const, receipts: [], news: [] };
    await tx.update(customer).set({ suspendedAt: null }).where(eq(customer.id, sender.id));
    const { receipts, news } = await letThroughFrom(tx, by, sender.id, now);
    return { ok: true as const, receipts, news };
  });
}
