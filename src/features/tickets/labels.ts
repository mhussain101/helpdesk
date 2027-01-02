// The words for a ticket's status and priority (TKT-01, baseline §1d), and for how it came. Kept apart from the files that read and change tickets so the browser's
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

/** How a ticket its customer started came, on the web form (#144), by email (#148) or from the portal (#521): in its header and history, and on its first message. Every message sent by email says so too (#149). */
export const CAME = {
  web_form: { how: "from the web form", label: "From the web form" },
  email: { how: "by email", label: "By email" },
  /** Nothing tells staff that it came from the portal (decision 172). */
  portal: { how: "", label: "" },
} as const;

export type CameBy = (typeof CAME)[keyof typeof CAME];

/** How long a deleted ticket has left (#92): "in 29 days", or "in 1 day" on its last. */
export const goneIn = (daysLeft: number) => `in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;

/**
 * The status menu's choices for a ticket now in `status` (baseline §1d, §1e): Open, Pending, On-hold and Solved at any
 * time; New only while it is still New, since it never goes back; Closed never in Release 2.
 */
export function statusChoices(status: TicketStatus): TicketStatus[] {
  return [...(status === "new" ? (["new"] as const) : []), "open", "pending", "on_hold", "solved"];
}
