// How the inbox's list is filtered and sorted (#89, baseline §1d, docs/DESIGN.md "The list pane"), and how that is
// written in the URL, so a refresh or a copied link shows the same list. Kept apart from tickets.ts so the browser's
// menus can use it without the database code.
import { STATUS_LABELS } from "./labels";

/** The Status menu's choices after "All statuses". Closed is never reached in Release 2, so it isn't offered. */
export const INBOX_STATUSES = ["new", "open", "pending", "on_hold", "solved"] as const;

/** What the Status menu can show: a status, or, as its last choice, Deleted tickets (#92). */
export type InboxStatus = (typeof INBOX_STATUSES)[number] | "deleted";

/** The Sort menu, in its order. name: on the button ("Sort: Updated"). item: in the menu (owner, 23 Dec 2026). */
export const INBOX_SORTS = {
  updated: { name: "Updated", item: "Updated, newest first" },
  priority: { name: "Priority", item: "Priority, Urgent first" },
  requester: { name: "Requester", item: "Requester, A to Z" },
  status: { name: "Status", item: "Status, New to Solved" },
  assignee: { name: "Assignee", item: "Assignee, A to Z" },
  number: { name: "Number", item: "Number, newest first" },
} as const;

export type InboxSort = keyof typeof INBOX_SORTS;

/** status: null is "All statuses", which leaves out Solved. */
export type InboxView = { status: InboxStatus | null; sort: InboxSort };

export const DEFAULT_VIEW: InboxView = { status: null, sort: "updated" };

/** A status as the URL writes it: "on-hold", like its label. */
const inUrl = (status: InboxStatus) => status.replace("_", "-");

/** The status and sort a URL asks for. One the inbox hasn't got is the default, never an error. */
export function inboxView(asked: { status?: string; sort?: string }): InboxView {
  return {
    status: [...INBOX_STATUSES, "deleted" as const].find((status) => inUrl(status) === asked.status) ?? DEFAULT_VIEW.status,
    sort: (Object.keys(INBOX_SORTS) as InboxSort[]).find((sort) => sort === asked.sort) ?? DEFAULT_VIEW.sort,
  };
}

/** The page a URL asks for: 1 for none, or for anything that isn't a page number. */
export function askedPage(page: string | undefined): number {
  const number = page === undefined ? 1 : Number(page);
  return Number.isInteger(number) && number >= 1 ? number : 1;
}

/**
 * The inbox at this status, sort and page, with this ticket open, or this customer when a search found them (#91).
 * q: the search shown in place of the list; the rest stays beside it, for Clear search to go back to. Defaults are
 * left out: the plain inbox is "/inbox".
 */
export function inboxHref(view: InboxView & { page?: number; q?: string }, open?: string | { customer: string }): string {
  const query = new URLSearchParams();
  if (view.status) query.set("status", inUrl(view.status));
  if (view.sort !== DEFAULT_VIEW.sort) query.set("sort", view.sort);
  if (view.page && view.page > 1) query.set("page", String(view.page));
  if (view.q) query.set("q", view.q);
  const path = !open ? "/inbox" : typeof open === "string" ? `/inbox/${open}` : `/inbox/customers/${open.customer}`;
  return query.size ? `${path}?${query}` : path;
}

/** The Status button's word: "All", "Deleted", or the status ("Status: On-hold"). */
export const statusName = (status: InboxStatus | null) => (status === "deleted" ? "Deleted" : status ? STATUS_LABELS[status] : "All");
