import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen, inboxSearch, type SearchParams } from "../../inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

type Params = Promise<{ id: string }>;

// A customer found by a search in the inbox (#91): their page beside the inbox, so the results stay and the rail stays
// on Inbox. An ID this workspace hasn't got shows the not-found page.
export default function InboxCustomerPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading this customer…</p>}>
      <Customer params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Customer({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, asked] = await Promise.all([params, searchParams]);
  return <InboxScreen customerId={id} asked={inboxSearch(asked)} />;
}
