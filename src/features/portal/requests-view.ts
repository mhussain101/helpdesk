// What My requests is asked to show (#520, docs/requirements/later/portal.md): a search, a status and how many, as the page's address has them,
// so that a reload or the back button keeps them. Without database code, so the browser can use it.
import { searchText } from "@/features/search/search-text";
import { REQUEST_STATUS_LABELS, type RequestStatus } from "./request-status";

/** As the address writes it. */
export type RequestsAsked = { q?: string; status?: string; show?: string };

/** q: "" for no search. status: null for every one. show: how many, in steps of AT_A_TIME. */
export type RequestsView = { q: string; status: RequestStatus | null; show: number };

export const AT_A_TIME = 20;

/** The status menu's choices after "All", in its order. */
export const REQUEST_STATUSES = Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[];

/** A status as the address writes it: "awaiting-reply", as the inbox writes "on-hold". */
const inAddress = (status: RequestStatus) => status.replace("_", "-");

/** What an address asks for. A status or a number that there isn't is as if left out, never an error. */
export function requestsView({ q = "", status, show = "" }: RequestsAsked): RequestsView {
  const asked = /^\d{1,6}$/.test(show) ? Number(show) : 0;
  return {
    q: searchText(q),
    status: REQUEST_STATUSES.find((one) => inAddress(one) === status) ?? null,
    show: Math.max(1, Math.ceil(asked / AT_A_TIME)) * AT_A_TIME,
  };
}

/** My requests, showing this. What is as usual is left out: the plain list is "/portal". */
export function requestsHref({ q, status, show }: RequestsView): string {
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (status) query.set("status", inAddress(status));
  if (show > AT_A_TIME) query.set("show", String(show));
  return query.size ? `/portal?${query}` : "/portal";
}

const NONE_WITH: Record<RequestStatus, string> = {
  open: "No open requests.",
  awaiting_reply: "No requests awaiting your reply.",
  solved: "No solved requests.",
};

/** Why the list is empty. */
export function nothingIn({ q, status }: RequestsView): string {
  if (q) return `No requests match "${q}".`;
  return status ? NONE_WITH[status] : "You haven't sent a request yet.";
}

/** What a screen reader is told of a search, as staff's box tells them. more: there are more than these. */
export function requestsFoundLine(shown: number, more: boolean): string {
  if (!shown) return "No requests found";
  return `${more ? "More than " : ""}${shown} ${shown === 1 ? "request" : "requests"} found`;
}
