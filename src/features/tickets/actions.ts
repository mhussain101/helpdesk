"use server";

import { refresh } from "next/cache";
import type { Chosen, FileDeps, FileRefusal, FilesToAttach } from "@/features/files/files";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { recordAgain } from "@/features/customer-email/customer-email";
import { sendAfterResponse } from "@/features/customer-email/send-afterwards";
import { knownCustomer, type KnownCustomer } from "@/features/customers/customers";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { getMainDb } from "@/db/client";
import { createFileStore } from "@/lib/file-store";
import { addCc, removeCc } from "./ccs";
import { newTicketValues } from "./new-ticket-values";
import { deleteTicket, restoreTicket, type DeleteResult } from "./deleted-tickets";
import { createTicket, type NewTicketInput, type TicketErrors } from "./new-ticket";
import { workspaceStaff } from "./staff";
import { addMessage, changeCustomer, changeTicket, type ChosenCustomer, type CustomerErrors, type NewMessage, type TicketChange } from "./staff-changes";
import { sendPlaced } from "./send-placed";
import { markAsSpam, undoDelete } from "./spam";

export type NewTicketState = {
  values: NewTicketInput;
  fieldErrors: TicketErrors;
  /** Files that can't be attached (#195): the ticket isn't made. */
  fileErrors?: FileRefusal[];
  /** The ticket just made: the sheet shuts and it opens. */
  created?: string;
};

/**
 * Makes a ticket in the signed-in staff member's own workspace, as them. An assignee from outside the workspace, or a
 * priority that doesn't exist, is a bad request: it is refused and nothing is saved. The browser's saved copies of
 * pages are dropped, so Back to a customer's page (#85) or the inbox lists the new ticket. The other staff it concerns are
 * emailed about it afterwards (#154). chosen: the files uploaded for its message (#195).
 */
export async function createTicketAction(_prev: NewTicketState, formData: FormData, chosen: Chosen[] = []): Promise<NewTicketState> {
  const { db, staff, workspace } = await requireWorkspace();
  const values = newTicketValues(formData);
  const result = await createTicket(db, { staffId: staff.id, staff: await workspaceStaff(db) }, values, filesFor(workspace, chosen));
  if (!result.ok) {
    if ("fileErrors" in result) return { values, fieldErrors: {}, fileErrors: result.fileErrors };
    if ("status" in result) throw new Error(`Bad request (${result.status}): an assignee or priority this workspace hasn't got.`);
    return { values, fieldErrors: result.fieldErrors };
  }
  sendNewsAfterwards({ db, workspace }, { kind: "new_ticket", ticketId: result.id, by: staff.id });
  refresh();
  return { values, fieldErrors: {}, created: result.id };
}

/** For a ticket deleted meanwhile, in another tab (#92): redraws the screen, which shows that with Undo. Whether it was one. */
function redrawIfDeleted(result: { ok: boolean; status?: number }): boolean {
  const deleted = !result.ok && result.status === 410;
  if (deleted) refresh();
  return deleted;
}

/** What the browser says it uploaded, for the workspace whose store it can be in. */
const filesFor = (workspace: FileDeps["workspace"], chosen: Chosen[]): FilesToAttach => ({
  store: createFileStore(),
  workspace,
  chosen: chosen.map(({ uploadId, name }) => ({ uploadId: String(uploadId), name: String(name) })),
});

/** "Known customer: Priya Shah" under the email as it is typed, from the signed-in staff member's own workspace. */
export async function knownCustomerAction(email: string): Promise<KnownCustomer | null> {
  const { db } = await requireWorkspace();
  return knownCustomer(db, email);
}

/**
 * Changes the status, priority, assignee or subject of a ticket in the signed-in staff member's own workspace, as them
 * (#86), then redraws the screen so the header, the thread and the inbox row show it. A subject refused in place comes
 * back as its error. Something the header never sends (New once the ticket has left it, Closed, an assignee from
 * another workspace) or another workspace's ticket is a bad request: it is refused and nothing changes. So is a change
 * to a ticket deleted meanwhile, in another tab (#92): the screen redraws, which shows that with Undo.
 */
export async function changeTicketAction(id: string, change: TicketChange): Promise<{ error?: string }> {
  const { db, staff } = await requireWorkspace();
  const result = await changeTicket(db, { staffId: staff.id, staff: await workspaceStaff(db) }, id, {
    field: change.field,
    value: String(change.value),
  });
  if (redrawIfDeleted(result)) return {};
  if (!result.ok) {
    if ("status" in result) throw new Error(`Bad request (${result.status}): that change can't be made to ticket ${id}.`);
    return { error: result.error };
  }
  if (result.changed) refresh();
  return {};
}

/**
 * Moves a ticket in the signed-in staff member's own workspace to another customer, as them (#88), then redraws the
 * screen so the panel, the thread and the inbox row show it. A bad email or name comes back as its field's error.
 * Another workspace's customer or ticket is a bad request: it is refused and nothing changes. A ticket deleted
 * meanwhile is refused as in changeTicketAction. keepAsCc: whether the box to keep the old customer as a CC was ticked, or
 * undefined when it wasn't there (#194).
 */
export async function changeCustomerAction(id: string, to: ChosenCustomer, keepAsCc?: boolean): Promise<{ fieldErrors?: CustomerErrors }> {
  const { db, staff, workspace } = await requireWorkspace();
  const chosen = "customerId" in to ? { customerId: String(to.customerId) } : { email: String(to.email), name: String(to.name) };
  const result = await changeCustomer(db, { staffId: staff.id }, id, chosen, {
    main: await getMainDb(),
    workspace,
    keepAsCc: keepAsCc === undefined ? undefined : keepAsCc === true,
  });
  if (redrawIfDeleted(result)) return {};
  if (!result.ok) {
    if ("status" in result) throw new Error(`Bad request (${result.status}): ticket ${id} can't be moved to that customer.`);
    return { fieldErrors: result.fieldErrors };
  }
  if (result.changed) refresh();
  return {};
}

/**
 * Copies someone in on a ticket in the signed-in staff member's own workspace, as them (#192), then redraws the screen, so the
 * reply box and the history show it. An address refused in place comes back as its error. The sample ticket, or another
 * workspace's, is a bad request: it is refused and nothing changes. A ticket deleted meanwhile is refused as in changeTicketAction.
 */
export async function addCcAction(id: string, email: string): Promise<{ error?: string }> {
  const { db, staff, workspace } = await requireWorkspace();
  const result = await addCc({ main: await getMainDb(), db, workspace }, { staffId: staff.id }, String(id), String(email));
  if (redrawIfDeleted(result)) return {};
  if (!result.ok && "error" in result) return { error: result.error };
  if (!result.ok) throw new Error(`Bad request (${result.status}): nobody can be copied in on ticket ${id}.`);
  refresh();
  return {};
}

/** Takes a CC off a ticket (#192), as addCcAction adds one. */
export async function removeCcAction(id: string, customerId: string): Promise<void> {
  const { db, staff } = await requireWorkspace();
  const result = await removeCc(db, { staffId: staff.id }, String(id), String(customerId));
  if (redrawIfDeleted(result)) return;
  if (!result.ok) throw new Error(`Bad request (${result.status}): that CC can't be removed from ticket ${id}.`);
  refresh();
}

/**
 * Adds a public reply (with the status to set) or an internal note to a ticket in the signed-in staff member's own
 * workspace, as them (#87), then redraws the screen. A reply is emailed once that is done (#142), so nobody waits for
 * the mail service; its mark shows what became of it. A text refused in place comes back as its error. So does New once
 * the ticket has left it, in another tab (#367): as statusError, and the screen redraws, so the menu offers what is allowed. So does an upload link for a customer who can't be
 * sent one any more (#505), with the screen redrawn, which takes its tick box away. Any other status the
 * composer doesn't offer, or another workspace's ticket, is a bad request: it is refused and nothing is saved. chosen: the
 * files uploaded for it (#195, #197); when one can't be attached, nothing is saved either.
 */
export async function addMessageAction(id: string, input: NewMessage, chosen: Chosen[] = []): Promise<{ error?: string; statusError?: string; fileErrors?: FileRefusal[] }> {
  const inWorkspace = await requireWorkspace();
  const { db, staff } = inWorkspace;
  const body = String(input.body);
  // A note's too, so that addMessage refuses it.
  const withUploadLink = input.withUploadLink === true;
  const message: NewMessage = input.kind === "reply" ? { kind: "reply", body, status: input.status, withUploadLink } : { kind: input.kind, body, withUploadLink };
  const result = await addMessage(db, { staffId: staff.id }, id, message, { files: filesFor(inWorkspace.workspace, chosen) });
  if (!result.ok) {
    if ("fileErrors" in result) return { fileErrors: result.fileErrors };
    if ("statusError" in result) {
      refresh();
      return { statusError: result.statusError };
    }
    if ("uploadLinkError" in result) {
      refresh();
      return { error: result.uploadLinkError };
    }
    if ("status" in result) throw new Error(`Bad request (${result.status}): that message can't be added to ticket ${id}.`);
    return { error: result.error };
  }
  sendAfterResponse(inWorkspace, result.email ?? null);
  refresh();
  return {};
}

/**
 * "Send again" on a public reply in the signed-in staff member's own workspace (#142): the same reply, once more, then
 * redraws the screen. When there is nothing to send again (it went from another tab, the ticket was deleted, the
 * customer is suspended, #185, or today's limit is used up, #143), it only redraws, which shows that.
 */
export async function sendReplyAgainAction(messageId: string): Promise<void> {
  const inWorkspace = await requireWorkspace();
  sendAfterResponse(inWorkspace, await recordAgain(inWorkspace.db, { reply: String(messageId) }));
  refresh();
}

/**
 * Deletes a ticket in the signed-in staff member's own workspace, as them (#92), then redraws the screen: the ticket's
 * address now says so, with Undo. Anyone who may not delete tickets, or another workspace's ticket, is refused and nothing changes.
 */
export async function deleteTicketAction(id: string): Promise<void> {
  await deleteOrRestore(id, deleteTicket);
}

/**
 * "Mark as spam" on a ticket in the signed-in staff member's own workspace, as them (#187): deletes it and suspends its
 * customer, then redraws the screen, as deleteTicketAction does. The sample ticket is refused too.
 */
export async function markAsSpamAction(id: string): Promise<void> {
  const { db, staff } = await requireWorkspace();
  const result = await markAsSpam(db, { staffId: staff.id, role: staff.role }, String(id));
  if (!result.ok && result.status !== 404) throw new Error(`Refused (${result.status}): ticket ${id} can't be marked as spam by ${staff.id}.`);
  refresh();
}

/**
 * Undo: restores as restoreTicketAction does and, for a ticket marked as spam, lifts the suspension that set (#187). What
 * was held meanwhile is let through, and its emails are sent once the response has gone.
 */
export async function undoDeleteAction(id: string): Promise<void> {
  const { db, staff, workspace } = await requireWorkspace();
  const result = await undoDelete(db, { store: createFileStore(), workspace }, { staffId: staff.id, role: staff.role }, String(id));
  if (result.ok) sendPlaced({ db, workspace }, result.placed);
  else if (result.status !== 404) throw new Error(`Refused (${result.status}): deleting ticket ${id} can't be undone by ${staff.id}.`);
  refresh();
}

/**
 * Restore: puts a deleted ticket back, refused as deleteTicketAction is, then redraws the screen. One that is
 * gone for good by now (#93) isn't an error: redrawn, its address is "not found" (owner, 24 Dec 2026).
 */
export async function restoreTicketAction(id: string): Promise<void> {
  await deleteOrRestore(id, restoreTicket);
}

async function deleteOrRestore(id: string, act: typeof deleteTicket): Promise<void> {
  const { db, staff } = await requireWorkspace();
  const result: DeleteResult = await act(db, { staffId: staff.id, role: staff.role }, String(id));
  if (!result.ok && result.status !== 404) throw new Error(`Refused (${result.status}): ticket ${id} can't be deleted or restored by ${staff.id}.`);
  refresh();
}
