// The status a customer sees of a request (#518, docs/requirements/later/portal.md): the one mapping from a ticket's own, for every page of the
// portal. Without database code, so the browser can use it.
import type { TicketStatus } from "@/features/tickets/labels";

export const REQUEST_STATUS_LABELS = { open: "Open", awaiting_reply: "Awaiting your reply", solved: "Solved" } as const;

export type RequestStatus = keyof typeof REQUEST_STATUS_LABELS;

export const REQUEST_STATUS: Record<TicketStatus, RequestStatus> = {
  new: "open",
  open: "open",
  on_hold: "open",
  pending: "awaiting_reply",
  solved: "solved",
  closed: "solved",
};
