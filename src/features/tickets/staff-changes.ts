// What a staff member changes on a ticket (TKT-02, WS-03): the header's fields (#86), its customer (#88), and a public reply or an
// internal note (#87). How any change is saved, with its history, is ticket-change.ts.
import { and, eq } from "drizzle-orm";
import { CCS_MAX, customer, message, ticketCc, TICKET_PRIORITIES, TICKET_STATUSES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { recordReply, type CustomerEmail } from "@/features/customer-email/customer-email";
import { customerFor, emailInput, emailOf, isId, missingName } from "@/features/customers/customers";
import { attachFiles, inTicket, recordFiles, type FileRefusal, type FilesToAttach } from "@/features/files/files";
import { whatFits } from "@/features/files/storage";
import { canBeSentUploadLink } from "@/features/upload-links/upload-links";
import { canStayAsCc, type Helpdesk } from "./ccs";
import { statusChoices } from "./labels";
import { messageInput, NAME_MISSING, nameInput, noRoom, subjectInput, type TicketErrors } from "./new-ticket";
import { canHaveCcs } from "./sample-ticket";
import type { StaffMember } from "./staff";
import { openForChange, REFUSED, type HeaderField } from "./ticket-change";

/** Change customer's fields (#88). */
export type CustomerErrors = Pick<TicketErrors, "email" | "name">;

/** A change from the ticket's header (#86): a status, a priority, an assignee's ID ("" for Unassigned) or a subject. */
export type TicketChange = { field: HeaderField; value: string };

export type ChangeResult =
  /** changed: false when it already had that value, so nothing was written. */
  | { ok: true; changed: boolean }
  /** A subject refused in place. */
  | { ok: false; error: string }
  /** 400: something the header never sends (New again, Closed, an assignee from another workspace). 404: no such ticket here. 410: it is deleted. */
  | { ok: false; status: 400 | 404 | 410 };

/**
 * Changes one of a ticket's status, priority, assignee or subject as the staff member `by.staffId` (TKT-02). A real
 * change moves the ticket's updated time and writes one history line with the value before and after, together;
 * choosing the value it already has writes nothing. A deleted ticket can't be changed (#92). The ticket's row is locked while it is read, so two changes at
 * once each see the other's result as their "before".
 */
export async function changeTicket(
  db: WorkspaceDb,
  by: { staffId: string; staff: StaffMember[] },
  id: string,
  change: TicketChange,
): Promise<ChangeResult> {
  let value: string | null;
  switch (change.field) {
    case "status":
    case "priority": {
      const known = change.field === "status" ? TICKET_STATUSES : TICKET_PRIORITIES;
      const found = known.find((v) => v === change.value);
      if (!found) return { ok: false, status: 400 };
      value = found;
      break;
    }
    case "assignee": {
      const found = change.value === "" ? null : by.staff.find((s) => s.id === change.value)?.id;
      if (found === undefined) return { ok: false, status: 400 };
      value = found;
      break;
    }
    case "subject": {
      const subject = subjectInput.safeParse(change.value.trim());
      if (!subject.success) return { ok: false, error: subject.error.issues[0].message };
      value = subject.data;
      break;
    }
    default:
      return { ok: false, status: 400 };
  }
  if (!isId(id)) return { ok: false, status: 404 };
  const property = ({ status: "status", priority: "priority", assignee: "assigneeId", subject: "subject" } as const)[change.field];

  return db.transaction(async (tx) => {
    const open = await openForChange(tx, id);
    if (open === "missing" || open === "deleted") return REFUSED[open];
    const before = open.ticket[property];
    if (before === value) return { ok: true as const, changed: false };
    if (change.field === "status" && !(statusChoices(open.ticket.status) as string[]).includes(value!)) return { ok: false as const, status: 400 as const };

    const at = await open.change({ [property]: value });
    await at.line({ kind: "changed", field: change.field, from: before, to: value, by });
    return { ok: true as const, changed: true };
  });
}

/** Who Change customer moves a ticket to (#88): the known customer the form found, or an email with a new one's name. */
export type ChosenCustomer = { customerId: string } | { email: string; name: string };

/** What becomes of the old customer (#194). keepAsCc: whether the box was ticked, or undefined when it wasn't there. */
export type OldCustomer = Helpdesk & { keepAsCc: boolean | undefined };

export type ChangeCustomerResult =
  /** changed: false when it is already their ticket, so nothing was written. */
  | { ok: true; changed: boolean }
  | { ok: false; fieldErrors: CustomerErrors }
  /** 400: a customer this workspace hasn't got. 404: no such ticket here. 410: it is deleted. */
  | { ok: false; status: 400 | 404 | 410 };

/**
 * Moves a ticket that was logged under the wrong person to another customer, as the staff member `by.staffId` (#88):
 * a known one, by ID or by email ignoring case, or a new one made from the email and name. The customer's
 * messages on it become the new customer's too (owner, 23 Dec 2026), but a CC's stay theirs (#193). The move, any new customer, the ticket's updated
 * time and one history line are saved together. One who was a CC no longer is (#192). Its own customer again writes nothing. A deleted ticket can't be moved
 * (#92). old: with keepAsCc the old customer becomes a CC, whose messages stay theirs (#194), unless they can't be one by now: the
 * ticket is then moved all the same.
 */
export async function changeCustomer(db: WorkspaceDb, by: { staffId: string }, id: string, to: ChosenCustomer, old?: OldCustomer): Promise<ChangeCustomerResult> {
  let find: (tx: Pick<WorkspaceDb, "select" | "insert">) => Promise<string | undefined>;
  if ("customerId" in to) {
    const { customerId } = to;
    if (!isId(customerId)) return { ok: false, status: 400 };
    find = async (tx) => (await tx.select({ id: customer.id }).from(customer).where(eq(customer.id, customerId)))[0]?.id;
  } else {
    const email = emailInput.safeParse(emailOf(to.email));
    const name = nameInput.safeParse(to.name.trim());
    const fieldErrors: CustomerErrors = {};
    if (!email.success) fieldErrors.email = email.error.issues[0].message;
    if (!name.success) fieldErrors.name = name.error.issues[0].message;
    if (email.success && name.success && (await missingName(db, email.data, name.data))) fieldErrors.name = NAME_MISSING;
    if (!email.success || !name.success || fieldErrors.name) return { ok: false, fieldErrors };
    find = (tx) => customerFor(tx, email.data, name.data);
  }
  if (!isId(id)) return { ok: false, status: 404 };

  return db.transaction(async (tx) => {
    const open = await openForChange(tx, id);
    if (open === "missing" || open === "deleted") return REFUSED[open];
    const current = open.ticket;
    const customerId = await find(tx);
    if (!customerId) return { ok: false as const, status: 400 as const };
    if (customerId === current.customerId) return { ok: true as const, changed: false };

    // First, so a new customer who was a CC leaves room for the old one.
    await tx.delete(ticketCc).where(and(eq(ticketCc.ticketId, id), eq(ticketCc.customerId, customerId)));
    const person = async (which: string) => (await tx.select().from(customer).where(eq(customer.id, which)))[0];
    const kept =
      old?.keepAsCc === true &&
      canHaveCcs(current, await person(customerId)) &&
      (await tx.$count(ticketCc, eq(ticketCc.ticketId, id))) < CCS_MAX &&
      (await canStayAsCc(tx, old, current, await person(current.customerId)));

    const at = await open.change({ customerId });
    if (kept) await tx.insert(ticketCc).values({ ticketId: id, customerId: current.customerId });
    else {
      await tx
        .update(message)
        .set({ customerId })
        .where(and(eq(message.ticketId, id), eq(message.customerId, current.customerId)));
    }
    // Null when it was asked for but couldn't be done: that isn't a staff member's no.
    const keptAsCc = kept || (old?.keepAsCc === false ? false : null);
    await at.line({ kind: "changed", field: "customer", from: current.customerId, to: customerId, keptAsCc, by });
    return { ok: true as const, changed: true };
  });
}

/** What the composer sends (#87): a public reply with the status to set, and whether its email carries an upload link (#505), or an internal note, which has neither. */
export type NewMessage = { kind: "reply"; body: string; status: string; withUploadLink?: boolean } | { kind: "note"; body: string; withUploadLink?: boolean };

export type AddMessageResult =
  /** email: a public reply's, saved with it and now to be sent, or why it won't be. None for a note. */
  | { ok: true; email?: CustomerEmail<"reply"> }
  /** Files that can't be attached (#195): nothing is saved. */
  | { ok: false; fileErrors: FileRefusal[] }
  /** Refused in place: the text, or because the ticket was deleted meanwhile, so what was typed is kept. */
  | { ok: false; error: string }
  /** A reply that would set New, when the ticket left it meanwhile (#367): refused in place too, about its status. */
  | { ok: false; statusError: string }
  /** A reply with an upload link, to a customer who was suspended, or changed to the sample customer, meanwhile (#505): refused in place too. */
  | { ok: false; uploadLinkError: string }
  /** 400: a kind or status the composer never sends, or a note with an upload link. 404: no such ticket here. */
  | { ok: false; status: 400 | 404 };

/** Under the reply box, when the ticket was deleted while it was being typed (owner, 24 Dec 2026). */
const TICKET_DELETED = "This ticket was deleted. Restore it to add this.";
/** Under the reply's status menu, when it was on New and the ticket left New while the reply was being typed (docs/decisions.md 113). */
const NO_LONGER_NEW = "This ticket is no longer New. Check the status and send again.";

/** Under the reply box, whose tick box is gone by then (docs/decisions/505.md). */
const NO_UPLOAD_LINK = "This customer can't be sent an upload link now. Send your reply again without it.";

/**
 * Adds a public reply or an internal note to a ticket as the staff member `by.staffId` (WS-03): 1 to 20,000
 * characters. A reply also sets the chosen status, with a history line when that changes it; a note never touches the
 * status. The message, the status, its line and the ticket's updated time are saved together, all at the same time, and
 * with them a reply's email to the customer (#142), which the caller then sends: whatever becomes of it, the reply is saved.
 * With an upload link (#505) the history says so; the link itself is made as the email is sent.
 * files: uploaded for a note (#195), and saved with it; a reply takes none until #197.
 */
export async function addMessage(
  db: WorkspaceDb,
  by: { staffId: string },
  id: string,
  input: NewMessage,
  { files, now = new Date() }: { files?: FilesToAttach; now?: Date } = {},
): Promise<AddMessageResult> {
  if (input.kind !== "reply" && input.kind !== "note") return { ok: false, status: 400 };
  const withUploadLink = input.withUploadLink === true;
  if (input.kind === "note" && withUploadLink) return { ok: false, status: 400 };
  const body = messageInput(input.kind === "reply" ? "Enter a reply" : "Enter a note").safeParse(input.body.trim());
  if (!body.success) return { ok: false, error: body.error.issues[0].message };
  if (!isId(id)) return { ok: false, status: 404 };

  return attachFiles(files, inTicket(id), (kept) => db.transaction(async (tx) => {
    if ((await whatFits(tx, kept, now)).leftOut.length > 0) return noRoom;
    const open = await openForChange(tx, id);
    if (open === "missing") return REFUSED[open];
    if (open === "deleted") return { ok: false as const, error: TICKET_DELETED };
    const before = open.ticket.status;
    const status = input.kind === "reply" ? statusChoices(before).find((choice) => choice === input.status) : before;
    // New is offered while the ticket is New, so it has left it.
    if (!status && input.kind === "reply" && input.status === "new") return { ok: false as const, statusError: NO_LONGER_NEW };
    if (!status) return { ok: false as const, status: 400 as const };
    if (withUploadLink) {
      const [to] = await tx.select({ email: customer.email, suspendedAt: customer.suspendedAt }).from(customer).where(eq(customer.id, open.ticket.customerId));
      if (!canBeSentUploadLink(to)) return { ok: false as const, uploadLinkError: NO_UPLOAD_LINK };
    }

    const at = await open.change({ status });
    const [added] = await tx
      .insert(message)
      .values({ ticketId: id, kind: input.kind, addedBy: by.staffId, body: body.data, withUploadLink, createdAt: at.time })
      .returning({ id: message.id });
    await recordFiles(tx, { ticketId: id, messageId: added.id }, kept);
    const email = input.kind === "reply" ? await recordReply(tx, added.id, now) : null;
    if (withUploadLink) await at.line({ kind: "upload_link_sent", by });
    if (status !== before) await at.line({ kind: "changed", field: "status", from: before, to: status, by });
    return email ? { ok: true as const, email } : { ok: true as const };
  }));
}
