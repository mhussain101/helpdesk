// The Customers area (#82, docs/DESIGN.md "The list pane", "Customer panel and customer page"): the Customers list in
// the list pane, and the open customer's page in the main pane. Under 1024 px one shows at a time: the list, or the
// customer's page with a "Customers" back link. Their page lists their tickets, with New ticket (#85).
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppFrame, customersIcon, EmptyState, ListFooter, Pane } from "@/components/app-frame";
import { CustomerDetailsForm, EmailMenu } from "@/components/customer-details";
import { TicketList, TicketTable, type ShownTicket } from "@/components/customer-tickets";
import { Icon } from "@/components/icon";
import { NewCustomer } from "@/components/new-customer";
import { NewTicket, type NewTicketProps } from "@/components/new-ticket";
import { linkClass, pageTitleClass } from "@/components/ui";
import { getDb } from "@/db/client";
import { frameAccount } from "@/features/app-frame/frame-account";
import {
  customerForm,
  customerList,
  customerName,
  customerSince,
  customerTime,
  getCustomer,
  type Customer,
  type CustomerList,
} from "@/features/customers/customers";
import { customerTickets, ticketTime, workspaceStaff } from "@/features/tickets/tickets";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { countryFromHeaders, phoneCountries, type CountryOption } from "@/lib/phone";

const title = pageTitleClass;

/** id: the open customer, if any. page: the list's page, from the URL. */
export async function CustomersScreen({ id, page }: { id?: string; page?: string }) {
  const inWorkspace = await requireWorkspace();
  const { db, staff: you, workspace } = inWorkspace;
  // Another workspace's customer isn't in this database, so it isn't found either.
  const open = id === undefined ? null : await getCustomer(db, id);
  if (id !== undefined && !open) notFound();
  const [{ account, details }, list, staff, tickets] = await Promise.all([
    frameAccount(inWorkspace),
    customerList(db, { page, selected: open?.id }),
    open ? workspaceStaff(await getDb(), workspace.id) : [],
    open ? customerTickets(db, open.id) : [],
  ]);
  const timezone = workspace.timezone || "UTC";
  const countries = phoneCountries();
  const country = countryFromHeaders(await headers());
  const newCustomer = <NewCustomer countries={countries} country={country} />;

  return (
    <AppFrame current="customers" account={account} details={details}>
      <Pane kind="list" label="Customers" itemOpen={Boolean(open)}>
        <div className="flex min-h-16 items-center justify-between gap-3 border-b border-line px-4 py-4">
          {/* With no customer open, "Customers" is the screen's h1; beside an open one it is the pane's h2. */}
          {open ? (
            <h2 className="text-lg leading-tight font-semibold text-ink">Customers</h2>
          ) : (
            <h1 className={title}>Customers</h1>
          )}
          {newCustomer}
        </div>
        {list.total === 0 ? (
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
            tickets={tickets.map(({ updatedAt, ...ticket }) => ({
              ...ticket,
              updated: { text: ticketTime(updatedAt, timezone), iso: updatedAt.toISOString() },
            }))}
            staff={staff}
            you={staff.find((s) => s.id === you.id)!}
            timezone={timezone}
            listPage={list.page}
            countries={countries}
            country={country}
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

/** The rows, 64 px each, then "1–50 of 64" with Previous and Next where they go somewhere. */
function CustomerRows({ list, selected }: { list: CustomerList; selected?: string }) {
  const here = selected ? `/customers/${selected}` : "/customers";
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) => {
          const isSelected = row.id === selected;
          return (
            <li key={row.id}>
              <Link
                href={`/customers/${row.id}`}
                aria-current={isSelected ? "page" : undefined}
                className={`flex min-h-16 flex-col justify-center gap-0.5 px-4 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text ${
                  isSelected ? "bg-selected-row shadow-[inset_3px_0_0_var(--color-accent-text)]" : "hover:bg-selected-row"
                }`}
              >
                <span className="truncate text-sm font-semibold text-ink">{customerName(row)}</span>
                <span className="truncate text-[13px] text-muted">{row.email}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? `${here}?page=${list.previous}` : null}
        next={list.next ? `${here}?page=${list.next}` : null}
      />
    </>
  );
}

/**
 * "Customer since 21 Dec", their name (or email) as the h1 with the email's menu under it; then the details form with
 * Created and Updated; then their tickets, under the form, or beside it once the pane has room for both.
 */
function CustomerPage({
  customer,
  tickets,
  staff,
  you,
  timezone,
  listPage,
  countries,
  country,
}: {
  customer: Customer;
  tickets: ShownTicket[];
  staff: NewTicketProps["staff"];
  you: NewTicketProps["you"];
  timezone: string;
  listPage: number;
  countries: CountryOption[];
  /** The visitor's country, chosen for the phone when none is saved. */
  country: string;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
      <p className="text-sm lg:hidden">
        <Link href={listPage > 1 ? `/customers?page=${listPage}` : "/customers"} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
          <Icon path="M15 6l-6 6 6 6" className="size-4.5" />
          Customers
        </Link>
      </p>
      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] text-muted">
          <time dateTime={customer.createdAt.toISOString()}>{customerSince(customer.createdAt, timezone)}</time>
        </p>
        <h1 className={`${title} [overflow-wrap:anywhere]`}>{customerName(customer)}</h1>
        <EmailMenu email={customer.email} />
      </div>
      <div className="@container">
        <div className="flex flex-col gap-8 @min-[1064px]:flex-row @min-[1064px]:items-start @min-[1064px]:gap-6">
          <section aria-labelledby="customer-details" className="flex flex-col gap-4 @min-[1064px]:w-md @min-[1064px]:shrink-0">
            <h2 id="customer-details" className="text-lg leading-tight font-semibold text-ink">
              Details
            </h2>
            <CustomerDetailsForm key={customer.id} id={customer.id} values={customerForm(customer, country)} countries={countries} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px] text-muted">
              <dt>Created</dt>
              <dd>
                <time dateTime={customer.createdAt.toISOString()}>{customerTime(customer.createdAt, timezone)}</time>
              </dd>
              <dt>Updated</dt>
              <dd>
                <time dateTime={customer.updatedAt.toISOString()}>{customerTime(customer.updatedAt, timezone)}</time>
              </dd>
            </dl>
          </section>
          <section aria-labelledby="customer-tickets" className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <h2 id="customer-tickets" className="text-lg leading-tight font-semibold text-ink">
                Tickets
              </h2>
              <NewTicket key={customer.id} staff={staff} you={you} customer={{ id: customer.id, name: customerName(customer), email: customer.email }} />
            </div>
            {tickets.length === 0 ? (
              <p className="rounded-xl border border-line px-4 py-6 text-center text-[15px] text-muted">No tickets yet</p>
            ) : (
              <>
                {/* One of the two is on screen: the table once its four columns fit, else (a phone) the list. */}
                <div className="hidden @min-[600px]:block">
                  <TicketTable tickets={tickets} labelledBy="customer-tickets" />
                </div>
                <div className="border-t border-line @min-[600px]:hidden">
                  <TicketList tickets={tickets} />
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
