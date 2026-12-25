import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsScreen } from "./settings-screen";

export const metadata: Metadata = { title: "Settings · ChatNow" };

// Settings (#140) opens on its menu under 1024 px, and with the Workspace page beside the menu from there.
export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your settings…</p>}>
      <SettingsScreen page="workspace" pageOpen={false} />
    </Suspense>
  );
}
