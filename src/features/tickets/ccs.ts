// The CCs of a ticket (#192, TKT-05, baseline §1k, §1l; "CC" in CONTEXT.md): a staff member adds and removes them above the
// reply box. Each change is saved at once, with a line in the ticket's history, whether or not a reply follows. Who a
// reply then goes to is src/features/workspace-mail's to say.
import { and, eq, sql } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { CCS_MAX, customer, ticket, ticketCc, ticketEvent } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerName, isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { isOwnAddress, isStaffAddress } from "@/features/receiving/receiving";
import { canHaveCcs, customerFor, customerWithEmail, emailInput, emailOf } from "./tickets";

/** 400: a ticket that can't have CCs. 404: no such ticket here. 410: it is deleted. */
type Refusal = { ok: false; status: 400 | 404 | 410 };

export type AddCcResult =
  | { ok: true }
  /** Refused in place: who can't be a CC, and why (baseline §1l). */
  | { ok: false; error: string }
  | Refusal;

type Tx = Pick<WorkspaceDb, "select" | "insert" | "update" | "delete" | "$count">;

/** The ticket, locked until the transaction ends, so changes to its CCs take turns; or why it can't be changed. */
async function lockTicket(tx: Tx, id: string) {
  const [current] = await tx.select().from(ticket).where(eq(ticket.id, id)).for("update");
  if (!current) return { ok: false as const, status: 404 as const };
  if (current.deletedAt) return { ok: false as const, status: 410 as const };
  return { ok: true as const, ticket: current };
}

/** Moves the ticket's updated time and writes the history line, at the same time, as every change to a ticket does. */
async function writeLine(tx: Tx, by: { staffId: string }, ticketId: string, kind: "cc_added" | "cc_removed", customerId: string): Promise<void> {
  const [{ at }] = await tx
    .update(ticket)
    .set({ updatedAt: sql`clock_timestamp()` })
    .where(eq(ticket.id, ticketId))
    .returning({ at: ticket.updatedAt });
  await tx.insert(ticketEvent).values({ ticketId, actorId: by.staffId, kind, toValue: customerId, createdAt: at });
}

/**
 * Copies someone in on a ticket by their email address, as the staff member `by.staffId`: a known customer, ignoring case,
 * or a new one with no name. main, workspace: whose addresses are the helpdesk's own.
 */
export async function addCc(
  { main, db, workspace }: { main: MainDb; db: WorkspaceDb; workspace: { slug: string; region: string } },
  by: { staffId: string },
  id: string,
  rawEmail: string,
): Promise<AddCcResult> {
  const parsed = emailInput.safeParse(emailOf(rawEmail));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!isId(id)) return { ok: false, status: 404 };
  const email = parsed.data;
  const refused = (error: string) => ({ ok: false as const, error });
  const own = await isOwnAddress(main, workspace, email);

  return db.transaction(async (tx): Promise<AddCcResult> => {
    const found = await lockTicket(tx, id);
    if (!found.ok) return found;
    const [theirs] = await tx.select({ id: customer.id, email: customer.email }).from(customer).where(eq(customer.id, found.ticket.customerId));
    if (!canHaveCcs(found.ticket, theirs)) return { ok: false, status: 400 };

    if (own) return refused("That's one of your helpdesk's own addresses");
    if (await isStaffAddress(tx, email)) return refused("A staff member can't be a CC");
    if (isSampleCustomer(email)) return refused("The sample customer can't be a CC");
    const known = await customerWithEmail(tx, email);
    if (known?.id === theirs.id) return refused(`${customerName(known)} is this ticket's customer`);
    const already = known && (await tx.$count(ticketCc, and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, known.id))));
    if (already) return refused(`${customerName(known)} is already a CC`);
    if (known?.suspendedAt) return refused(`${customerName(known)} is suspended, so they can't be a CC`);
    if ((await tx.$count(ticketCc, eq(ticketCc.ticketId, id))) >= CCS_MAX) return refused(`A ticket can have at most ${CCS_MAX} CCs`);

    const customerId = known?.id ?? (await customerFor(tx, email, ""));
    await tx.insert(ticketCc).values({ ticketId: id, customerId });
    await writeLine(tx, by, id, "cc_added", customerId);
    return { ok: true };
  });
}

/** Takes someone off a ticket's CCs, as the staff member `by.staffId`. They stay a customer. One who isn't a CC (any more) changes nothing. */
export async function removeCc(db: WorkspaceDb, by: { staffId: string }, id: string, customerId: string): Promise<{ ok: true } | Refusal> {
  if (!isId(id) || !isId(customerId)) return { ok: false, status: 404 };
  return db.transaction(async (tx) => {
    const found = await lockTicket(tx, id);
    if (!found.ok) return found;
    const removed = await tx
      .delete(ticketCc)
      .where(and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, customerId)))
      .returning({ id: ticketCc.customerId });
    if (removed.length > 0) await writeLine(tx, by, id, "cc_removed", customerId);
    return { ok: true as const };
  });
}
