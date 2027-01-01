import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { RequestStatusBadge } from "@/components/ticket-marks";
import { ButtonLink, Card } from "@/components/ui";
import { requireCustomer } from "@/features/portal/require-customer";
import { myRequests, type RequestRow } from "@/features/portal/requests";
import { ticketTime } from "@/features/tickets/tickets";
import { publicWorkspace } from "@/features/workspaces/public-workspace";

type Search = Promise<{ show?: string | string[] }>;

const TITLE = "My requests";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// A signed-in customer's own requests (#518, docs/DESIGN.md "The portal"). How many show is in the address, so that Back keeps them.
export default function MyRequestsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <MyRequests searchParams={searchParams} />
    </Suspense>
  );
}

async function MyRequests({ searchParams }: { searchParams: Search }) {
  const { workspace, timezone, ...visitor } = await requireCustomer();
  const { show } = await searchParams;
  const { requests, showMore } = await myRequests(visitor, String(show ?? ""));
  return (
    <PublicPage title={TITLE} business={workspace.name}>
      {requests.length === 0 ? (
        <Card className="mt-6 md:mt-7">
          <p className="text-center">You haven&apos;t sent a request yet.</p>
        </Card>
      ) : (
        <ul
          aria-label={TITLE}
          className="mt-6 w-full max-w-115 divide-y divide-line overflow-hidden rounded-card-phone border border-card-edge bg-surface shadow-(--card-shadow) md:mt-7 md:rounded-card"
        >
          {requests.map((request) => (
            <Row key={request.number} request={request} timezone={timezone} />
          ))}
        </ul>
      )}
      {showMore && (
        <ButtonLink href={`/portal?show=${showMore}`} replace scroll={false} look="outline" size="field" className="mt-5">
          Show more
        </ButtonLink>
      )}
    </PublicPage>
  );
}

function Row({ request: { number, subject, status, lastUpdate }, timezone }: { request: RequestRow; timezone: string }) {
  return (
    <li>
      <Link
        href={`/portal/${number}`}
        className="flex flex-col gap-1.5 px-5 py-3.5 hover:bg-selected-row focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
      >
        <span className="line-clamp-2 font-semibold text-ink [overflow-wrap:anywhere]">{subject}</span>
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <span className="text-[13px] text-muted">
            #{number} · <time dateTime={lastUpdate.toISOString()}>{ticketTime(lastUpdate, timezone)}</time>
          </span>
          <RequestStatusBadge status={status} />
        </span>
      </Link>
    </li>
  );
}
