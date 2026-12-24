// The words for a ticket's status and priority (TKT-01, baseline §1d). Kept apart from tickets.ts so the browser's
// forms can use them without the database code. The database's own lists are in src/db/workspace-schema.ts.

export const STATUS_LABELS = {
  new: "New",
  open: "Open",
  pending: "Pending",
  on_hold: "On-hold",
  solved: "Solved",
  closed: "Closed",
} as const;

export type TicketStatus = keyof typeof STATUS_LABELS;

/** Low to Urgent, the order the menu shows them. */
export const PRIORITY_LABELS = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" } as const;

export type TicketPriority = keyof typeof PRIORITY_LABELS;

/** When a deleted ticket is deleted for good (#92): "in 29 days", "in 1 day", or "today" once its days are up. */
export const goneIn = (daysLeft: number) => (daysLeft === 0 ? "today" : `in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`);

/**
 * The status menu's choices for a ticket now in `status` (baseline §1d, §1e): Open, Pending, On-hold and Solved at any
 * time; New only while it is still New, since it never goes back; Closed never in Release 2.
 */
export function statusChoices(status: TicketStatus): TicketStatus[] {
  return [...(status === "new" ? (["new"] as const) : []), "open", "pending", "on_hold", "solved"];
}
