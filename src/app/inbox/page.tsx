import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen } from "./inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

// The inbox (#84), with no ticket open.
export default function InboxPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your inbox…</p>}>
      <InboxScreen />
    </Suspense>
  );
}
