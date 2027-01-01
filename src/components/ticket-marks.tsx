// How a ticket's status and priority look (docs/DESIGN.md "Pills and status badges"): the status as a pill with an
// 8 px dot and its word, which is what a screen reader hears; the priority only for High and Urgent, as a chevron and
// its word. Never colour alone.
import { REQUEST_STATUS_LABELS, type RequestStatus } from "@/features/portal/request-status";
import { PRIORITY_LABELS, STATUS_LABELS, type TicketPriority, type TicketStatus } from "@/features/tickets/labels";
import { Icon } from "./icon";

// Closed isn't shown until Release 7 and has no colours yet: it borrows Solved's.
const badgeColours: Record<TicketStatus, { pill: string; dot: string }> = {
  new: { pill: "border-pill-new-text bg-pill-new text-pill-new-text", dot: "bg-accent-text" },
  open: { pill: "border-pill-open-text bg-pill-open text-pill-open-text", dot: "bg-pill-open-dot" },
  pending: { pill: "border-pill-pending-text bg-pill-pending text-pill-pending-text", dot: "bg-pill-pending-dot" },
  on_hold: { pill: "border-pill-on-hold-text bg-pill-on-hold text-pill-on-hold-text", dot: "bg-pill-on-hold-dot" },
  solved: { pill: "border-pill-solved-text bg-pill-solved text-pill-solved-text", dot: "bg-pill-solved-dot" },
  closed: { pill: "border-pill-solved-text bg-pill-solved text-pill-solved-text", dot: "bg-pill-solved-dot" },
};

export const StatusBadge = ({ status }: { status: TicketStatus }) => <Badge look={status}>{STATUS_LABELS[status]}</Badge>;

/** The badge that each status a customer sees borrows its colours from (#518, DESIGN "The portal"). */
const requestLooks: Record<RequestStatus, TicketStatus> = { open: "open", awaiting_reply: "pending", solved: "solved" };

/** A request's status, as its customer sees it. */
export const RequestStatusBadge = ({ status }: { status: RequestStatus }) => <Badge look={requestLooks[status]}>{REQUEST_STATUS_LABELS[status]}</Badge>;

function Badge({ look, children }: { look: TicketStatus; children: string }) {
  const colours = badgeColours[look];
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] leading-none font-semibold ${colours.pill}`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${colours.dot}`} />
      {children}
    </span>
  );
}

/** After the subject of a ticket that a customer is only copied in on (#192), and after the name of a CC who wrote a message (#193). */
export function CcTag() {
  return <span className="inline-flex h-5 shrink-0 items-center rounded-md border border-field-border px-1.5 text-xs leading-none font-semibold text-muted">CC</span>;
}

/** High: a chevron and "High"; Urgent: a double chevron and "Urgent" in danger. Low and Normal show nothing. */
export function PriorityMark({ priority }: { priority: TicketPriority }) {
  if (priority !== "high" && priority !== "urgent") return null;
  const urgent = priority === "urgent";
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 text-[13px] ${urgent ? "font-bold text-danger" : "font-semibold text-ink"}`}>
      <Icon path={urgent ? "M7 13l5-5 5 5M7 18l5-5 5 5" : "M7 15l5-5 5 5"} className="size-4" />
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
