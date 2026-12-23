import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen, inboxSearch, type SearchParams } from "../inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

type Params = Promise<{ id: string }>;

// An open ticket (#84), beside the inbox. An ID this workspace hasn't got shows the not-found page. The list keeps
// the status, sort and page in the URL (#89).
export default function TicketPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading this ticket…</p>}>
      <Ticket params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Ticket({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  return <InboxScreen id={id} search={inboxSearch(search)} />;
}
