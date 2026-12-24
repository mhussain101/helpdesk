// What a search found (#91, docs/DESIGN.md "Search"), in place of the Inbox's or Customers' list: "Tickets · 3", then
// "Customers · 1", each its first 50. A ticket found by its text shows the matching words in line 2.
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { customerName } from "@/features/customers/customers";
import { SHOWN, type SearchResults as Results } from "@/features/search/search";
import { foundLine } from "@/features/search/search-text";
import { EmptyState } from "./app-frame";
import { CustomerRow, TicketRow } from "./list-rows";
import { smallButtonClass } from "./ui";

/** How many were found, for a screen reader. Always on the page, empty with no search, so each new count is read out. */
export function SearchAnnouncement({ results }: { results: Results | null }) {
  return (
    <p role="status" className="sr-only">
      {results && foundLine(results.tickets.total, results.customers.total)}
    </p>
  );
}

export function SearchResults({
  query,
  results: { tickets, customers },
  under,
  open,
  ticketHref,
  customerHref,
  clearHref,
  names,
  timezone,
}: {
  query: string;
  results: Results;
  /** The level of the pane's own title, which the groups' headings come under. */
  under: 1 | 2;
  /** The ID of the open ticket or customer. */
  open?: string;
  ticketHref: (id: string) => string;
  customerHref: (id: string) => string;
  /** The list as it was. */
  clearHref: string;
  /** An assignee's name, from their user ID. */
  names: (id: string | null) => string;
  timezone: string;
}) {
  if (!tickets.total && !customers.total) {
    return (
      <EmptyState
        title={`No tickets or customers match "${query}".`}
        action={
          <Link href={clearHref} className={smallButtonClass("outline")}>
            Clear search
          </Link>
        }
      />
    );
  }
  return (
    <div className="flex-1 overflow-y-auto">
      <Group name="Tickets" total={tickets.total} under={under}>
        {tickets.rows.map((row) => (
          <TicketRow key={row.id} row={row} href={ticketHref(row.id)} selected={row.id === open} timezone={timezone}>
            {row.excerpt
              ? row.excerpt.map((part, i) =>
                  part.match ? (
                    <strong key={i} className="font-semibold text-ink">
                      {part.text}
                    </strong>
                  ) : (
                    part.text
                  ),
                )
              : `${customerName(row.customer)} · ${names(row.assigneeId)}`}
          </TicketRow>
        ))}
      </Group>
      <Group name="Customers" total={customers.total} under={under}>
        {customers.rows.map((row) => (
          <CustomerRow key={row.id} row={row} href={customerHref(row.id)} selected={row.id === open} />
        ))}
      </Group>
    </div>
  );
}

/** "Tickets · 3" and its rows; nothing at all when none were found. */
function Group({ name, total, under, children }: { name: string; total: number; under: 1 | 2; children: ReactNode }) {
  const titleId = useId();
  const Heading = under === 1 ? "h2" : "h3";
  if (!total) return null;
  return (
    <section aria-labelledby={titleId} className="border-b border-line last:border-b-0">
      <Heading id={titleId} className="border-b border-line px-4 pt-4 pb-2 text-[13px] font-bold text-muted">
        {name} · {total}
      </Heading>
      <ul className="divide-y divide-line">{children}</ul>
      {total > SHOWN && (
        <p className="border-t border-line px-4 py-3 text-[13px] text-muted">Showing the first {SHOWN}. Add a word to narrow it down.</p>
      )}
    </section>
  );
}
