"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { searchText } from "@/features/search/search-text";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { askedPage, inboxHref, inboxView } from "@/features/tickets/inbox-view";
import { sendReceipt } from "@/features/customer-email/customer-email";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createFileStore } from "@/lib/file-store";
import { createMailer } from "@/lib/mailer";
import { deleteHeldMessage, ticketFromHeldMessage } from "./held-messages";

/** Where a held message's button is: the list's sort and page and any search, as its URL has them, and whether that message is open. */
export type HeldPlace = { sort?: string; page?: string; q?: string; open: boolean };

/** The Held list the button is in, with this ticket open or, for null, nothing. */
const heldHref = ({ sort, page, q }: HeldPlace, ticketId: string | null) =>
  inboxHref({ status: "held", sort: inboxView({ sort }).sort, page: askedPage(page), q: searchText(q ?? "") }, ticketId ?? undefined);

/**
 * "Make a ticket" on a held message in the signed-in owner's own workspace (#147), as them: opens the ticket beside the
 * list, and its receipt, and the emails to the other staff (#154), are sent after that. One that is already a ticket opens that; for one that is gone, the list
 * shows without it.
 */
export async function makeTicketAction(id: string, place: HeldPlace): Promise<void> {
  const { db, staff, workspace } = await requireWorkspace();
  const result = await ticketFromHeldMessage(db, { store: createFileStore(), workspace }, { staffId: staff.id, role: staff.role }, String(id));
  if (!result.ok) throw new Error(`Refused (${result.status}): ${staff.id} can't make a ticket of held message ${id}.`);
  const { ticketId, receipt, news } = result;
  if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
  sendNewsAfterwards({ db, workspace }, news);
  leave(place, ticketId);
}

/** "Delete" on a held message in the signed-in owner's own workspace (#147): gone at once. One that became a ticket meanwhile opens it. */
export async function deleteHeldMessageAction(id: string, place: HeldPlace): Promise<void> {
  const { db, staff, workspace } = await requireWorkspace();
  const result = await deleteHeldMessage(db, { store: createFileStore(), workspace }, { staffId: staff.id, role: staff.role }, String(id));
  if (!result.ok) throw new Error(`Refused (${result.status}): ${staff.id} can't delete held message ${id}.`);
  leave(place, result.ticketId);
}

/** Redraws the screen without the message: at its ticket, at the list when the message was the open one, or as it is. */
function leave(place: HeldPlace, ticketId: string | null): void {
  refresh();
  // The message's own address has nothing to show any more, so Back doesn't return to it.
  if (ticketId || place.open) redirect(heldHref(place, ticketId), place.open ? RedirectType.replace : RedirectType.push);
}
