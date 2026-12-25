import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsScreen } from "../settings-screen";

export const metadata: Metadata = { title: "Settings · ChatNow" };

// The Email page of Settings (#153), by itself under 1024 px.
export default function EmailSettingsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your settings…</p>}>
      <SettingsScreen page="email" pageOpen />
    </Suspense>
  );
}
