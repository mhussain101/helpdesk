// The inbox (#84, docs/DESIGN.md "The list pane", "The open ticket"): the tickets in the list pane, most recently
// updated first, and the open ticket in the main pane. Under 1024 px one shows at a time: the list, or the ticket with
// "Back to inbox". The header changes the status, priority, assignee and subject (#86), each a line in the thread;
// the composer under the thread adds replies and internal notes (#87). The customer panel (#88) is a pane beside the
// ticket from 1280 px, and a side sheet opened from the header under that.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame, EmptyState, Pane } from "@/components/app-frame";
import { Composer } from "@/components/composer";
import { CustomerButton, CustomerPanel, type CustomerPanelProps } from "@/components/customer-panel";
import { Icon, lockIcon } from "@/components/icon";
import { NewTicket } from "@/components/new-ticket";
import { TicketHeader } from "@/components/ticket-header";
import { PriorityMark, StatusBadge } from "@/components/ticket-marks";
import { linkClass, pageTitleClass } from "@/components/ui";
import { getDb } from "@/db/client";
import { frameAccount } from "@/features/app-frame/frame-account";
import { customerName } from "@/features/customers/customers";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/features/tickets/labels";
import { messageParts } from "@/features/tickets/message-text";
import {
  getTicket,
  inboxTickets,
  otherTickets,
  ticketDate,
  ticketTime,
  workspaceStaff,
  type InboxRow,
  type OpenTicket,
  type StaffMember,
  type ThreadEntry,
} from "@/features/tickets/tickets";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { shownPhone } from "@/lib/phone";

const title = pageTitleClass;

/** A staff member's name, from their user ID. */
type Names = (id: string | null) => string;

/** id: the open ticket, if any. */
export async function InboxScreen({ id }: { id?: string }) {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const inWorkspace = await requireWorkspace();
  const { db, staff: you, workspace } = inWorkspace;
  // Another workspace's ticket isn't in this database, so it isn't found either.
  const open = id === undefined ? null : await getTicket(db, id);
  if (id !== undefined && !open) notFound();
  const [{ account, details }, rows, staff, others] = await Promise.all([
    frameAccount(inWorkspace),
    inboxTickets(db),
    workspaceStaff(await getDb(), workspace.id),
    open ? otherTickets(db, open) : [],
  ]);
  const names: Names = (staffId) => (staffId === null ? "Unassigned" : (staff.find((s) => s.id === staffId)?.name ?? "A former staff member"));
  const timezone = workspace.timezone || "UTC";
  const panel: CustomerPanelProps | null = open && {
    ticketId: open.id,
    customer: {
      id: open.customer.id,
      name: customerName(open.customer),
      email: open.customer.email,
      phone: open.customer.phone && shownPhone(open.customer.phone).number,
    },
    others: others.map(({ updatedAt, ...other }) => ({
      ...other,
      updated: { text: ticketTime(updatedAt, timezone), iso: updatedAt.toISOString() },
    })),
  };
  const newTicket = <NewTicket staff={staff} you={{ id: you.id, name: names(you.id) }} />;

  return (
    <AppFrame current="inbox" account={account} details={details}>
      <Pane kind="list" label="Inbox" itemOpen={Boolean(open)}>
        <div className="flex min-h-16 items-center justify-between gap-3 border-b border-line px-4 py-4">
          {/* With nothing open, "Inbox" is the screen's h1; beside an open ticket it is the pane's h2. */}
          {open ? <h2 className="text-lg leading-tight font-semibold text-ink">Inbox</h2> : <h1 className={title}>Inbox</h1>}
          {newTicket}
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No tickets yet." action={newTicket}>
            When customers get in touch, their requests appear here.
          </EmptyState>
        ) : (
          <TicketRows rows={rows} selected={open?.id} names={names} timezone={timezone} />
        )}
      </Pane>
      <Pane kind="main" label={open ? open.subject : "No ticket open"} itemOpen={Boolean(open)}>
        {open && panel ? (
          <TicketPage ticket={open} panel={panel} staff={staff} names={names} timezone={timezone} />
        ) : (
          <EmptyState title="No ticket open.">Choose one from the list.</EmptyState>
        )}
      </Pane>
      {panel && (
        <Pane kind="panel" label="Customer">
          <div className="flex min-h-[69px] items-center border-b border-line px-4 py-4">
            <h2 className="text-lg leading-tight font-semibold text-ink">Customer</h2>
          </div>
          <CustomerPanel key={panel.ticketId} {...panel} />
        </Pane>
      )}
    </AppFrame>
  );
}

/** The rows, 76 px each: the subject and time, then "#132 · Priya Shah · Unassigned", the priority and the status. */
function TicketRows({ rows, selected, names, timezone }: { rows: InboxRow[]; selected?: string; names: Names; timezone: string }) {
  return (
    <ul className="flex-1 divide-y divide-line overflow-y-auto">
      {rows.map((row) => {
        const isSelected = row.id === selected;
        return (
          <li key={row.id}>
            <Link
              href={`/inbox/${row.id}`}
              aria-current={isSelected ? "page" : undefined}
              className={`flex min-h-19 flex-col justify-center gap-1 px-4 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text ${
                isSelected ? "bg-selected-row shadow-[inset_3px_0_0_var(--color-accent-text)]" : "hover:bg-selected-row"
              }`}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-semibold text-ink">{row.subject}</span>
                <time dateTime={row.updatedAt.toISOString()} className="shrink-0 text-[13px] text-muted">
                  {ticketTime(row.updatedAt, timezone)}
                </time>
              </span>
              <span className="flex items-center justify-between gap-3">
                <span className="truncate text-[13px] text-muted">
                  #{row.number} · {customerName(row.customer)} · {names(row.assigneeId)}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <PriorityMark priority={row.priority} />
                  <StatusBadge status={row.status} />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The open ticket: its header (with the menus and Edit) and the thread, which scroll, then the composer, which stays. */
function TicketPage({
  ticket,
  panel,
  staff,
  names,
  timezone,
}: {
  ticket: OpenTicket;
  panel: CustomerPanelProps;
  staff: StaffMember[];
  names: Names;
  timezone: string;
}) {
  // A former staff member still assigned stays in the menu, so it shows who has the ticket.
  const assignees =
    ticket.assigneeId === null || staff.some((s) => s.id === ticket.assigneeId)
      ? staff
      : [...staff, { id: ticket.assigneeId, name: names(ticket.assigneeId) }];
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
        <p className="text-sm lg:hidden">
          <Link href="/inbox" className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
            <Icon path="M15 6l-6 6 6 6" className="size-4.5" />
            Back to inbox
          </Link>
        </p>
        <TicketHeader
          id={ticket.id}
          number={ticket.number}
          created={{ date: ticketDate(ticket.createdAt, timezone), iso: ticket.createdAt.toISOString(), by: names(ticket.createdBy) }}
          subject={ticket.subject}
          status={ticket.status}
          priority={ticket.priority}
          assigneeId={ticket.assigneeId}
          assignees={assignees}
        >
          <CustomerButton key={ticket.id} {...panel} />
        </TicketHeader>
        <ol id="conversation" aria-label="Conversation" className="flex flex-col gap-4 border-t border-line pt-5">
          {ticket.thread.map((entry) =>
            entry.kind === "message" ? (
              <Message key={entry.id} entry={entry} customer={customerName(ticket.customer)} names={names} timezone={timezone} />
            ) : (
              <li key={entry.id} className="text-center text-[13px] text-muted [overflow-wrap:anywhere]">
                <HistoryLine entry={entry} names={names} /> · <time dateTime={entry.at.toISOString()}>{ticketTime(entry.at, timezone)}</time>
              </li>
            ),
          )}
        </ol>
      </div>
      <Composer key={ticket.id} id={ticket.id} status={ticket.status} threadId="conversation" latest={ticket.thread.at(-1)!.id} />
    </>
  );
}

const messageLook = {
  customer: "bg-message-fill",
  reply: "border border-line bg-surface",
  note: "border border-note-edge bg-note-fill",
};

/**
 * A message in the thread. The customer's own says who typed it in; a public reply says "Not emailed" (until Release
 * 3); an internal note has a lock and the words "Internal note", so the two never differ by colour alone (WS-03).
 */
function Message({
  entry,
  customer,
  names,
  timezone,
}: {
  entry: Extract<ThreadEntry, { kind: "message" }>;
  customer: string;
  names: Names;
  timezone: string;
}) {
  return (
    <li className={`flex flex-col gap-1.5 rounded-xl px-4 py-3 ${messageLook[entry.type]}`}>
      {entry.type === "note" && (
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-note-text">
          <Icon path={lockIcon} className="size-4" />
          Internal note
        </p>
      )}
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm font-semibold text-ink">{entry.type === "customer" ? customer : names(entry.addedBy)}</span>
        <time dateTime={entry.at.toISOString()} className="text-[13px] text-muted">
          {ticketTime(entry.at, timezone)}
        </time>
      </p>
      <MessageBody text={entry.body} />
      {entry.type === "customer" && <p className="text-[13px] text-muted">Added by {names(entry.addedBy)}</p>}
      {entry.type === "reply" && <p className="text-[13px] text-muted">Not emailed</p>}
    </li>
  );
}

/**
 * A history line's words (TKT-02, owner 23 Dec 2026): "**Aisha Khan** created the ticket", or "**Aisha Khan** changed
 * status from **New** to **Pending**", and the same for priority, assignee, subject and customer.
 */
function HistoryLine({ entry, names }: { entry: Exclude<ThreadEntry, { kind: "message" }>; names: Names }) {
  const actor = <span className="font-semibold text-ink">{names(entry.actorId)}</span>;
  if (entry.kind === "created") return <>{actor} created the ticket</>;
  const word = (value: string | null) => {
    switch (entry.field) {
      case "status":
        return STATUS_LABELS[value as keyof typeof STATUS_LABELS];
      case "priority":
        return PRIORITY_LABELS[value as keyof typeof PRIORITY_LABELS];
      case "assignee":
        return names(value);
      case "subject":
      case "customer":
        return value;
    }
  };
  return (
    <>
      {actor} changed {entry.field} from <span className="font-semibold text-ink">{word(entry.from)}</span> to{" "}
      <span className="font-semibold text-ink">{word(entry.to)}</span>
    </>
  );
}

/** Plain text with its line breaks; web addresses are links that open in a new tab and tell that page nothing. */
function MessageBody({ text }: { text: string }) {
  return (
    <p className="text-[15px] whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">
      {messageParts(text).map((part, i) =>
        part.href ? (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

