// The Customers area (#82, docs/DESIGN.md "The list pane", "Customer panel and customer page"): the Customers list in
// the list pane, and the open customer's page in the main pane. Under 1024 px one shows at a time: the list, or the
// customer's page with a "Customers" back link. Their page lists their tickets, with New ticket (#85).
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppFrame, ListFooter, Pane } from "@/components/app-frame";
import { EmptyState } from "@/components/empty-state";
import { customersIcon } from "@/components/icon";
import { CustomerRow } from "@/components/list-rows";
import { NewCustomer } from "@/components/new-customer";
import { SearchBox } from "@/components/search-box";
import { SearchAnnouncement, SearchResults } from "@/components/search-results";
import { pageTitleClass } from "@/components/ui";
import { getDb } from "@/db/client";
import { frameAccount } from "@/features/app-frame/frame-account";
import { customerList, customerName, customersHref, getCustomer, type CustomerList } from "@/features/customers/customers";
import { search } from "@/features/search/search";
import { searchText } from "@/features/search/search-text";
import { DEFAULT_VIEW, inboxHref } from "@/features/tickets/inbox-view";
import { staffNames, workspaceStaff } from "@/features/tickets/tickets";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { countryFromHeaders, phoneCountries } from "@/lib/phone";
import { CustomerPage } from "./customer-page";

/** id: the open customer, if any. page, q: the list's page, and the search shown in its place (#91), from the URL. */
export async function CustomersScreen({ id, page, q }: { id?: string; page?: string; q?: string }) {
  const inWorkspace = await requireWorkspace();
  const { db, workspace } = inWorkspace;
  // Another workspace's customer isn't in this database, so it isn't found either.
  const open = id === undefined ? null : await getCustomer(db, id);
  if (id !== undefined && !open) notFound();
  const query = searchText(q ?? "");
  const [{ account, details }, list, results, staff] = await Promise.all([
    frameAccount(inWorkspace),
    customerList(db, { page, selected: open?.id }),
    query ? search(db, query) : null,
    open || query ? workspaceStaff(await getDb(), workspace.id) : [],
  ]);
  const newCustomer = <NewCustomer countries={phoneCountries()} country={countryFromHeaders(await headers())} />;

  return (
    <AppFrame current="customers" account={account} details={details}>
      <Pane kind="list" label="Customers" itemOpen={Boolean(open)}>
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4">
          <div className="flex min-h-9 items-center justify-between gap-3">
            {/* With no customer open, "Customers" is the screen's h1; beside an open one it is the pane's h2. */}
            {open ? (
              <h2 className="text-lg leading-tight font-semibold text-ink">Customers</h2>
            ) : (
              <h1 className={pageTitleClass}>Customers</h1>
            )}
            {newCustomer}
          </div>
          <SearchBox value={query} />
          <SearchAnnouncement results={results} />
        </div>
        {results ? (
          <SearchResults
            query={query}
            results={results}
            under={open ? 2 : 1}
            open={open?.id}
            ticketHref={(ticketId) => inboxHref({ ...DEFAULT_VIEW, q: query }, ticketId)}
            customerHref={(customerId) => customersHref({ page, q: query }, customerId)}
            clearHref={customersHref({ page }, open?.id)}
            names={staffNames(staff)}
            timezone={workspace.timezone || "UTC"}
          />
        ) : list.total === 0 ? (
          <EmptyState icon={customersIcon} title="No customers yet." action={newCustomer}>
            Customers are added when you create a ticket, or here.
          </EmptyState>
        ) : (
          <CustomerRows list={list} selected={open?.id} />
        )}
      </Pane>
      <Pane kind="main" label={open ? customerName(open) : "No customer open"} itemOpen={Boolean(open)}>
        {open ? (
          <CustomerPage
            customer={open}
            inWorkspace={inWorkspace}
            staff={staff}
            back={{ label: "Customers", href: customersHref({ page: list.page > 1 ? String(list.page) : undefined, q: query }) }}
          />
        ) : (
          <EmptyState icon={customersIcon} title="No customer open.">
            Choose one from the list.
          </EmptyState>
        )}
      </Pane>
    </AppFrame>
  );
}

/** The rows, then "1–50 of 64" with Previous and Next where they go somewhere. */
function CustomerRows({ list, selected }: { list: CustomerList; selected?: string }) {
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) => (
          <CustomerRow key={row.id} row={row} href={customersHref({}, row.id)} selected={row.id === selected} />
        ))}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? customersHref({ page: String(list.previous) }, selected) : null}
        next={list.next ? customersHref({ page: String(list.next) }, selected) : null}
      />
    </>
  );
}
