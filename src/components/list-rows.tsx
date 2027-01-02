// The rows of the list pane (docs/DESIGN.md "The list pane"), as the inbox, the Customers list and search results
// (#91) show them.
import Link from "next/link";
import { useId, type ReactNode } from "react";
import type { HeldPlace } from "@/features/held-messages/actions";
import { HELD_REASON_LABELS, type HeldRow } from "@/features/held-messages/held-messages";
import { goneIn } from "@/features/tickets/labels";
import { customerName, type CustomerRow as Customer } from "@/features/customers/customers";
import type { InboxRow } from "@/features/tickets/inbox-list";
import { ticketTime } from "@/features/tickets/ticket-times";
import { SuspendedPill } from "./customer-suspension";
import { RestoreButton } from "./deleted-ticket";
import { HeldRowButtons } from "./held-message";
import { PriorityMark, StatusBadge } from "./ticket-marks";

const rowFocusRing = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text";
const selectedClass = "bg-selected-row shadow-[inset_3px_0_0_var(--color-accent-text)]";

function RowLink({ href, selected, className, children }: { href: string; selected: boolean; className: string; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={selected ? "page" : undefined}
        className={`flex flex-col justify-center px-4 py-2.5 ${rowFocusRing} ${selected ? selectedClass : "hover:bg-selected-row"} ${className}`}
      >
        {children}
      </Link>
    </li>
  );
}

/** A ticket, 76 px: the subject and time, then "#132 · " and `children`, the priority and the status. */
export function TicketRow({ row, href, selected, timezone, children }: { row: InboxRow; href: string; selected: boolean; timezone: string; children: ReactNode }) {
  return (
    <RowLink href={href} selected={selected} className="min-h-19 gap-1">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-semibold text-ink">{row.subject}</span>
        <time dateTime={row.updatedAt.toISOString()} className="shrink-0 text-[13px] text-muted">
          {ticketTime(row.updatedAt, timezone)}
        </time>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-[13px] text-muted">
          #{row.number} · {children}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <PriorityMark priority={row.priority} />
          <StatusBadge status={row.status} />
        </span>
      </span>
    </RowLink>
  );
}

/**
 * A deleted ticket (#92): the subject, then "#120 · Priya Shah" (and "· Marked as spam", #187), then "Deleted for good on 23 Jan 2027, 14:05" on a line
 * of its own (owner, 24 Dec 2026), and Restore. It can't be opened until it is restored. href: where it opens once it is.
 */
export function DeletedRow({ row, goneAt, timezone, href }: { row: InboxRow & { spam: boolean }; goneAt: Date; timezone: string; href: string }) {
  const subjectId = useId();
  return (
    <li className="flex min-h-19 items-center justify-between gap-3 px-4 py-2.5">
      <span className="flex min-w-0 flex-col gap-1">
        <span id={subjectId} className="truncate text-sm font-semibold text-ink">
          {row.subject}
        </span>
        <span className="text-[13px] text-muted [overflow-wrap:anywhere]">
          #{row.number} · {customerName(row.customer)}
          {row.spam && " · Marked as spam"}
        </span>
        {/* The widest dates are a few pixels too long for the 380 px pane: they use the gap before Restore, not a second line. */}
        <span className="text-[13px] text-muted lg:whitespace-nowrap">
          Deleted for good on <time dateTime={goneAt.toISOString()}>{ticketTime(goneAt, timezone)}</time>
        </span>
      </span>
      <RestoreButton id={row.id} href={href} describedBy={subjectId} />
    </li>
  );
}

/**
 * A held message (#147): the subject and time, the sender, the reason, "Deleted for good in 7 days", which open it, then
 * its two buttons. place: where those are, for what shows after a press.
 */
export function HeldMessageRow({ row, href, selected, place, timezone }: { row: HeldRow; href: string; selected: boolean; place: HeldPlace; timezone: string }) {
  const subjectId = useId();
  return (
    <li className={selected ? selectedClass : "hover:bg-selected-row"}>
      <Link href={href} aria-current={selected ? "page" : undefined} className={`flex flex-col gap-1 px-4 pt-2.5 pb-2 ${rowFocusRing}`}>
        <span className="flex items-baseline justify-between gap-3">
          <span id={subjectId} className="truncate text-sm font-semibold text-ink">
            {row.subject}
          </span>
          <time dateTime={row.receivedAt.toISOString()} className="shrink-0 text-[13px] text-muted">
            {ticketTime(row.receivedAt, timezone)}
          </time>
        </span>
        <span className="truncate text-[13px] text-muted">
          {row.senderName && `${row.senderName} · `}
          {row.senderEmail}
        </span>
        <span className="text-[13px] text-ink">{HELD_REASON_LABELS[row.reason]}</span>
        <span className="text-[13px] text-muted">Deleted for good {goneIn(row.daysLeft)}</span>
      </Link>
      <div className="px-4 pb-3">
        <HeldRowButtons id={row.id} place={place} describedBy={subjectId} />
      </div>
    </li>
  );
}

/** A customer, 64 px: their name (or email), then their email, with the "Suspended" pill at the right when they are (#185). */
export function CustomerRow({ row, href, selected }: { row: Customer; href: string; selected: boolean }) {
  return (
    <RowLink href={href} selected={selected} className="min-h-16">
      <span className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-semibold text-ink">{customerName(row)}</span>
          <span className="truncate text-[13px] text-muted">{row.email}</span>
        </span>
        {row.suspendedAt && <SuspendedPill />}
      </span>
    </RowLink>
  );
}
