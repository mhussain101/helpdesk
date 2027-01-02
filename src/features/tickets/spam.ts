// Mark as spam (#187, baseline §1l): one click deletes a junk ticket and suspends its sender, and Undo takes both back.
// Both lock the customer, then the ticket, as an incoming email does (suspendedSender), so what the customer sends at that
// moment is either on a ticket already or held.
import { and, eq, isNull } from "drizzle-orm";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import type { FileDeps } from "@/features/files/files";
import { storingFiles } from "@/features/files/incoming-files";
import { letThroughFrom } from "@/features/held-messages/held-messages";
import { may } from "@/features/workspaces/permissions";
import type { Placed } from "./place";
import { setDeletedIn, suspendedWith, type DeleteResult } from "./deleted-tickets";
import { canBeSpam } from "./sample-ticket";

type By = { staffId: string; role: string };
type Refused = Extract<DeleteResult, { ok: false }>;

/** The ticket, and its customer locked until the transaction ends. */
async function lockCustomerOf(tx: Pick<WorkspaceDb, "select">, ticketId: string) {
  const [found] = await tx.select().from(ticket).where(eq(ticket.id, ticketId));
  if (!found) return null;
  const [sender] = await tx.select().from(customer).where(eq(customer.id, found.customerId)).for("no key update");
  return { found, sender };
}

/** The ticket was moved to another customer in the moment before it was locked: nothing is saved, rather than suspend the wrong one. */
function checkStillTheirs(changed: { customerId: string }, sender: { id: string }) {
  if (changed.customerId !== sender.id) throw new Error("The ticket was moved to another customer at the same moment.");
}

/**
 * "Mark as spam": deletes a ticket, as deleteTicket does, and suspends its customer; their other tickets stay as they are.
 * One suspended already stays so, since when they first were. A ticket that is already deleted stays as it is, and its
 * customer too. 400: the sample ticket, or the sample customer's (canBeSpam). 403, 404: as deleteTicket.
 */
export async function markAsSpam(db: WorkspaceDb, by: By, id: string): Promise<{ ok: true } | Refused | { ok: false; status: 400 }> {
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
  if (!isId(id)) return { ok: false, status: 404 };
  return db.transaction(async (tx) => {
    const locked = await lockCustomerOf(tx, id);
    if (!locked) return { ok: false as const, status: 404 as const };
    const { found, sender } = locked;
    if (!canBeSpam(found, sender)) return { ok: false as const, status: 400 as const };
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
 * held reply to it joins it. placed: what each became, to send what is left of (sendPlaced).
 */
export async function undoDelete(
  db: WorkspaceDb,
  deps: FileDeps,
  by: By,
  id: string,
  now = new Date(),
): Promise<{ ok: true; placed: Placed[] } | Refused> {
  if (!may(by, "delete tickets")) return { ok: false, status: 403 };
  if (!isId(id)) return { ok: false, status: 404 };
  return storingFiles(deps, (files) => db.transaction(async (tx) => {
    const locked = await lockCustomerOf(tx, id);
    const changed = locked && (await setDeletedIn(tx, by, id, "restored", now));
    if (!changed) return { ok: false as const, status: 404 as const };
    const { sender } = locked;
    checkStillTheirs(changed, sender);
    if (!suspendedWith(changed.before, sender.suspendedAt)) return { ok: true as const, placed: [] };
    await tx.update(customer).set({ suspendedAt: null }).where(eq(customer.id, sender.id));
    return { ok: true as const, placed: await letThroughFrom(tx, files, by, sender.id, now) };
  }));
}
