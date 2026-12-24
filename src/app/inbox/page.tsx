import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen, inboxSearch, type SearchParams } from "./inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

// The inbox (#84), with no ticket open. The list's status, sort and page are in the URL (#89).
export default function InboxPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your inbox…</p>}>
      <Inbox searchParams={searchParams} />
    </Suspense>
  );
}

async function Inbox({ searchParams }: { searchParams: SearchParams }) {
  return <InboxScreen search={inboxSearch(await searchParams)} />;
}
