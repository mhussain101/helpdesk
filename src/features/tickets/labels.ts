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
