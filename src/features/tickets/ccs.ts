// The CCs of a ticket (#192, TKT-05, baseline §1k, §1l; "CC" in CONTEXT.md): an email adds the people it copies in (#193), its customer
// adds someone in the portal (#524), and a staff member adds and removes them above the reply box. Each change is saved at once, with a line in the ticket's history, whether or not a reply follows. Who a
// reply then goes to is src/features/customer-email's to say.
import { and, asc, eq, sql } from "drizzle-orm";
import type { MainDb } from "@/db/client";
import { CCS_MAX, customer, ticket, ticketCc } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerFor, customerName, customerWithEmail, emailInput, emailOf, fillName, isId } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { isOwnAddress, isStaffAddress, supportAddressesOf } from "@/features/receiving/own-addresses";
import type { Person } from "@/lib/mailer";
import { keptOffCcs, openForChange, REFUSED, type MadeTicket, type OpenForChange } from "./ticket-change";
import { canHaveCcs } from "./sample-ticket";

/** 400: a ticket that can't have CCs. 404: no such ticket here. 410: it is deleted. */
type Refusal = { ok: false; status: 400 | 404 | 410 };

export type AddCcResult =
  | { ok: true }
  /** Refused in place: who can't be a CC, and why (baseline §1l). */
  | { ok: false; error: string }
  | Refusal;

/** Someone copied on a ticket (#192). suspended: they are now, so they are emailed nothing. */
export type Cc = { id: string; name: string | null; email: string; suspended: boolean };

/** The people copied on a ticket, in the order they were added. */
export const ticketCcs = (db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<Cc[]> =>
  db
    .select({ id: customer.id, name: customer.name, email: customer.email, suspended: sql<boolean>`${customer.suspendedAt} is not null` })
    .from(ticketCc)
    .innerJoin(customer, eq(ticketCc.customerId, customer.id))
    .where(eq(ticketCc.ticketId, ticketId))
    .orderBy(asc(ticketCc.seq));

/**
 * Everything that stops an address (valid, in lower case) from being copied in on a ticket of this customer, and who has it, if anyone: each way
 * to add one by hand refuses in its own words. id: the ticket's, or null for one that isn't made yet.
 */
async function checkCc(db: Pick<WorkspaceDb, "select">, { main, workspace }: Helpdesk, of: { id: string | null; customerId: string }, address: string) {
  const known = await customerWithEmail(db, address);
  const ccs = of.id === null ? [] : (await db.select({ id: ticketCc.customerId }).from(ticketCc).where(eq(ticketCc.ticketId, of.id))).map(({ id }) => id);
  return {
    known,
    own: await isOwnAddress(main, workspace, await supportAddressesOf(db), address),
    staff: await isStaffAddress(db, address),
    sample: isSampleCustomer(address),
    itsCustomer: known?.id === of.customerId,
    already: known !== null && ccs.includes(known.id),
    suspended: known !== null && known.suspendedAt !== null,
    full: ccs.length >= CCS_MAX,
  };
}

/** Makes this address a CC of the ticket: the customer who has it, or a new one with no name. Returns their ID, for the history line. */
async function saveCc(tx: Pick<WorkspaceDb, "select" | "insert">, { ticket: { id: ticketId } }: OpenForChange, address: string): Promise<string> {
  const customerId = await customerFor(tx, address, "");
  await tx.insert(ticketCc).values({ ticketId, customerId });
  return customerId;
}

const customerOf = async (db: Pick<WorkspaceDb, "select">, id: string) => (await db.select({ id: customer.id, email: customer.email }).from(customer).where(eq(customer.id, id)))[0];

/**
 * Copies someone in on a ticket by their email address, as the staff member `by.staffId`: a known customer, ignoring case,
 * or a new one with no name. main, workspace: whose addresses are the helpdesk's own.
 */
export async function addCc({ db, ...helpdesk }: Helpdesk & { db: WorkspaceDb }, by: { staffId: string }, id: string, rawEmail: string): Promise<AddCcResult> {
  const parsed = emailInput.safeParse(emailOf(rawEmail));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!isId(id)) return { ok: false, status: 404 };
  const email = parsed.data;
  const refused = (error: string) => ({ ok: false as const, error });

  return db.transaction(async (tx): Promise<AddCcResult> => {
    const open = await openForChange(tx, id);
    if (open === "missing" || open === "deleted") return REFUSED[open];
    if (!canHaveCcs(open.ticket, await customerOf(tx, open.ticket.customerId))) return { ok: false, status: 400 };

    const { known, ...is } = await checkCc(tx, helpdesk, open.ticket, email);
    const name = known ? customerName(known) : email;
    if (is.own) return refused("That's one of your helpdesk's own addresses");
    if (is.staff) return refused("A staff member can't be a CC");
    if (is.sample) return refused("The sample customer can't be a CC");
    if (is.itsCustomer) return refused(`${name} is this ticket's customer`);
    if (is.already) return refused(`${name} is already a CC`);
    if (is.suspended) return refused(`${name} is suspended, so they can't be a CC`);
    if (is.full) return refused(`A ticket can have at most ${CCS_MAX} CCs`);

    const cc = await saveCc(tx, open, email);
    await (await open.change()).line({ kind: "cc_added", cc, by });
    return { ok: true };
  });
}

/** Why a customer can't copy an address in: it is their own, it is a CC already, there are as many as there can be, or "cannot", whose reason they aren't told (decision 142). */
export type CustomersCcRefusal = "own" | "already" | "full" | "cannot";

/**
 * Why a customer can't copy in an address (valid, in lower case) on their ticket, or null when they can. id: null for a new request, which isn't a
 * ticket yet. Besides what stops a staff member, one whom staff took off the ticket stays off, as by email (decision 174).
 */
export async function whyCustomerCannotAdd(db: Pick<WorkspaceDb, "select">, helpdesk: Helpdesk, of: { id: string | null; customerId: string }, address: string): Promise<CustomersCcRefusal | null> {
  const { known, ...is } = await checkCc(db, helpdesk, of, address);
  if (is.itsCustomer) return "own";
  // Before the rest: they can see that this person is copied in, whoever it has become since.
  if (is.already) return "already";
  if (is.own || is.staff || is.sample || is.suspended) return "cannot";
  if (known && of.id !== null && (await keptOffCcs(db, of.id)).removed.has(known.id)) return "cannot";
  return is.full ? "full" : null;
}

/** Copies an address (valid, in lower case) in as the ticket's own customer, in the portal (#524), with the line that their email would write; or says why not. */
export async function addCcAsCustomer(tx: Pick<WorkspaceDb, "select" | "insert">, helpdesk: Helpdesk, open: OpenForChange, address: string): Promise<CustomersCcRefusal | null> {
  const { customerId } = open.ticket;
  if (!canHaveCcs(open.ticket, await customerOf(tx, customerId))) return "cannot";
  const refusal = await whyCustomerCannotAdd(tx, helpdesk, open.ticket, address);
  if (refusal) return refusal;
  const cc = await saveCc(tx, open, address);
  await (await open.change()).line({ kind: "copied_in", ccs: [cc], by: { customerId } });
  return null;
}

/** Takes someone off a ticket's CCs, as the staff member `by.staffId`. They stay a customer. One who isn't a CC (any more) changes nothing. */
export async function removeCc(db: WorkspaceDb, by: { staffId: string }, id: string, customerId: string): Promise<{ ok: true } | Refusal> {
  if (!isId(id) || !isId(customerId)) return { ok: false, status: 404 };
  return db.transaction(async (tx) => {
    const open = await openForChange(tx, id);
    if (open === "missing" || open === "deleted") return REFUSED[open];
    const removed = await tx
      .delete(ticketCc)
      .where(and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, customerId)))
      .returning({ id: ticketCc.customerId });
    if (removed.length > 0) await (await open.change()).line({ kind: "cc_removed", cc: customerId, by });
    return { ok: true as const };
  });
}

/** Whose addresses are the helpdesk's own: the main database, and the workspace. */
export type Helpdesk = { main: MainDb; workspace: { slug: string; region: string } };

/**
 * Whether the ticket's customer can stay on it as a CC when it moves to another one (#194), if it has room: not on a sample,
 * nor one whom Add CC would refuse as suspended, staff or the helpdesk's own address.
 */
export async function canStayAsCc(
  db: Pick<WorkspaceDb, "select">,
  { main, workspace }: Helpdesk,
  open: Pick<typeof ticket.$inferSelect, "source" | "createdBy">,
  old: { email: string; suspendedAt: Date | null },
): Promise<boolean> {
  const address = emailOf(old.email);
  return canHaveCcs(open, old) && old.suspendedAt === null && !(await isStaffAddress(db, address)) && !(await isOwnAddress(main, workspace, await supportAddressesOf(db), address));
}

/**
 * Makes CCs of the people a customer's email copies in (#193), or their new request from the portal (#524), in the order given, with one history line: each a customer, new
 * if need be, and named by the email if they had no name. Not the ticket's customer, the sender, staff, the sample customer
 * or a suspended one, nor someone a staff member took off this ticket's CCs, or didn't keep as one when changing its customer (#194). Past CCS_MAX each other one gets a line, once per
 * ticket. sender: the address (in lower case) of the customer who wrote. copied: without the helpdesk's built-in addresses; its support addresses (#203) are left out here. at: the change that added
 * their message, or made its ticket, in this transaction, so the ticket is locked already; the lines are at its time.
 */
export async function copyIn(tx: Pick<WorkspaceDb, "select" | "insert" | "update" | "$count">, ticketId: string, at: MadeTicket, sender: string, copied: Person[]): Promise<void> {
  if (copied.length === 0) return;
  const [current] = await tx.select().from(ticket).where(eq(ticket.id, ticketId));
  if (!canHaveCcs(current, await customerOf(tx, current.customerId))) return;
  const by = (await customerWithEmail(tx, sender))!.id;
  const ccs = new Set((await tx.select({ id: ticketCc.customerId }).from(ticketCc).where(eq(ticketCc.ticketId, ticketId))).map(({ id }) => id));
  const { removed, leftOut: named } = await keptOffCcs(tx, ticketId);

  // One may have been added while the email was held.
  const support = await supportAddressesOf(tx);

  const added: string[] = [];
  const leftOut: { address: string; name: string }[] = [];
  for (const { name, address } of copied) {
    // As in addCc: one address that the mail service can't send to would stop the whole reply, the customer's too.
    if (!emailInput.safeParse(address).success) continue;
    if (support.has(address) || isSampleCustomer(address) || (await isStaffAddress(tx, address))) continue;
    const known = await customerWithEmail(tx, address);
    const isCc = known !== null && ccs.has(known.id);
    // One who was taken off and is a CC again is a CC like any other, so the email may name them (#419).
    if (known && (known.suspendedAt || known.id === by || known.id === current.customerId || (!isCc && removed.has(known.id)))) continue;
    if (!isCc && ccs.size >= CCS_MAX) {
      if (!named.has(address)) leftOut.push({ address, name: known ? customerName(known) : (name ?? address) });
      continue;
    }
    if (known) await fillName(tx, address, name);
    if (isCc) continue;
    const customerId = known?.id ?? (await customerFor(tx, address, name ?? ""));
    await tx.insert(ticketCc).values({ ticketId, customerId });
    ccs.add(customerId);
    added.push(customerId);
  }
  if (added.length > 0) await at.line({ kind: "copied_in", ccs: added, by: { customerId: by } });
  await at.line(...leftOut.map((person) => ({ kind: "cc_left_out" as const, ...person })));
}
