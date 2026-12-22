import type { Metadata } from "next";
import { Suspense } from "react";
import { AppFrame, EmptyState, Pane } from "@/components/app-frame";
import { addressDomain } from "@/features/auth/address-availability";
import { initials, staffName } from "@/features/app-frame/staff-name";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

export default function InboxPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your inbox…</p>}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const { staff, workspace } = await requireWorkspace();
  const account = {
    initials: initials(staff),
    name: staffName(staff),
    email: staff.email,
    workspaceName: workspace.name,
    address: `${workspace.slug}.${addressDomain()}`,
  };
  return (
    <AppFrame current="inbox" account={account}>
      <Pane kind="list" label="Inbox">
        <div className="flex min-h-16 items-center border-b border-line px-4 py-4">
          {/* With nothing open, "Inbox" is the screen's h1 (DESIGN "The open ticket"). */}
          <h1 className="font-display text-2xl leading-tight font-bold tracking-[-0.02em] text-ink">Inbox</h1>
        </div>
        <EmptyState title="No tickets yet.">When customers get in touch, their requests appear here.</EmptyState>
      </Pane>
      <Pane kind="main" label="No ticket open">
        <EmptyState title="No ticket open.">Choose one from the list.</EmptyState>
      </Pane>
    </AppFrame>
  );
}
