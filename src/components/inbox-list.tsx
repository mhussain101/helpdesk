// The inbox's rows (docs/DESIGN.md "The list pane", "The Held list"): a page of tickets, or of the messages that aren't tickets yet
// (#147), with its place in the list under it. What is in them, and where they go, is decided in features/tickets/inbox-page.ts.
import { customerName } from "@/features/customers/customers";
import type { HeldList } from "@/features/held-messages/held-messages";
import type { InboxLinks, Names } from "@/features/tickets/inbox-page";
import type { InboxSearch } from "@/features/tickets/inbox-view";
import type { InboxList } from "@/features/tickets/inbox-list";
import { ListFooter } from "./app-frame";
import { DeletedRow, HeldMessageRow, TicketRow } from "./list-rows";

/** The rows, then "1–50 of 64" with Previous and Next where they go somewhere. selected: the open ticket's ID. */
export function TicketRows({
  list,
  selected,
  links,
  names,
  timezone,
}: {
  list: InboxList;
  selected?: string;
  links: InboxLinks;
  names: Names;
  timezone: string;
}) {
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) =>
          row.goneAt === null ? (
            <TicketRow key={row.id} row={row} href={links.ticket(row.id)} selected={row.id === selected} timezone={timezone}>
              {customerName(row.customer)} · {names(row.assigneeId)}
            </TicketRow>
          ) : (
            <DeletedRow key={row.id} row={row} goneAt={row.goneAt} timezone={timezone} href={links.ticket(row.id)} />
          ),
        )}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? links.page(list.previous) : null}
        next={list.next ? links.page(list.next) : null}
      >
        {list.status === "deleted" ? "Deleted tickets stay 30 days, then they're gone for good." : undefined}
      </ListFooter>
    </>
  );
}

/** The held messages, then "1–50 of 64" as TicketRows. asked: what the address asks for, which the buttons go back to. */
export function HeldRows({
  list,
  selected,
  asked,
  links,
  timezone,
}: {
  list: HeldList;
  selected?: string;
  asked: InboxSearch;
  links: InboxLinks;
  timezone: string;
}) {
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) => (
          <HeldMessageRow
            key={row.id}
            row={row}
            href={links.held(row.id)}
            selected={row.id === selected}
            place={{ sort: asked.sort, page: asked.page, open: row.id === selected }}
            timezone={timezone}
          />
        ))}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? links.page(list.previous) : null}
        next={list.next ? links.page(list.next) : null}
      />
    </>
  );
}
