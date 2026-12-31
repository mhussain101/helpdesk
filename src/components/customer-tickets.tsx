// A customer's tickets, on their page (#85) and beside an open ticket (#88), docs/DESIGN.md "Customer panel and customer
// page": a table where there's room for its four columns, else a list, each ticket opening from its subject.
import type { MouseEventHandler } from "react";
import Link from "next/link";
import type { TicketStatus } from "@/features/tickets/labels";
import { CcTag, StatusBadge } from "./ticket-marks";

export type ShownTicket = {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  /** The customer is only copied in on it (#192). Never beside an open ticket, which lists their own. */
  cc?: boolean;
  /** As the inbox writes it, and for <time>. */
  updated: { text: string; iso: string };
};

const focusRing = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text";

/** One to a row: the subject, then "#132 · 23 Dec 2026, 09:31" and the status. onOpen: a ticket's link was clicked. */
export function TicketList({ tickets, onOpen }: { tickets: ShownTicket[]; onOpen?: MouseEventHandler<HTMLAnchorElement> }) {
  return (
    <ul className="divide-y divide-line">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link href={`/inbox/${ticket.id}`} onClick={onOpen} className={`flex min-h-11 flex-col gap-1 rounded-sm py-2.5 hover:bg-selected-row ${focusRing}`}>
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-ink">{ticket.subject}</span>
              {ticket.cc && <CcTag />}
            </span>
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="text-[13px] text-muted">
                #{ticket.number} · <time dateTime={ticket.updated.iso}>{ticket.updated.text}</time>
              </span>
              <StatusBadge status={ticket.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** #, Subject, Status and Updated. labelledBy: the ID of the heading that names it. */
export function TicketTable({ tickets, labelledBy }: { tickets: ShownTicket[]; labelledBy: string }) {
  const heading = "h-10 px-3.5 text-[13px] font-semibold";
  const cell = "h-12 px-3.5";
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table aria-labelledby={labelledBy} className="w-full table-fixed text-left text-sm text-muted">
        <thead>
          <tr>
            <th scope="col" className={`${heading} w-19`}>
              #
            </th>
            <th scope="col" className={heading}>
              Subject
            </th>
            <th scope="col" className={`${heading} w-32`}>
              Status
            </th>
            <th scope="col" className={`${heading} w-44`}>
              Updated
            </th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="border-t border-line hover:bg-selected-row">
              <td className={cell}>#{ticket.number}</td>
              <td className={cell}>
                <div className="flex items-center gap-2">
                  <Link href={`/inbox/${ticket.id}`} className={`truncate rounded-sm py-2 font-semibold text-ink hover:text-accent-text ${focusRing}`}>
                    {ticket.subject}
                  </Link>
                  {ticket.cc && <CcTag />}
                </div>
              </td>
              <td className={cell}>
                <StatusBadge status={ticket.status} />
              </td>
              <td className={cell}>
                <time dateTime={ticket.updated.iso}>{ticket.updated.text}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
