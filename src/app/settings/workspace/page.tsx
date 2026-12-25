import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsScreen } from "../settings-screen";

export const metadata: Metadata = { title: "Settings · ChatNow" };

// The Workspace page of Settings (#140), by itself under 1024 px.
export default function WorkspaceSettingsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your settings…</p>}>
      <SettingsScreen page="workspace" pageOpen />
    </Suspense>
  );
}
