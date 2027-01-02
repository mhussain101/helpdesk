import type { Metadata } from "next";
import { Suspense } from "react";
import { senderNameOf } from "@/features/customer-email/sender";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { FULL, FullStore } from "../full-store";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${FULL} · ${found.workspace.name}`, description: null } : {};
}

// After "Send files", when the files chosen don't fit (#506). Back leads to them, still chosen.
export default function FilesDontFitPage() {
  return (
    <Suspense fallback={null}>
      <FilesDontFit />
    </Suspense>
  );
}

async function FilesDontFit() {
  const { workspace } = await requirePublicWorkspace();
  return <FullStore business={workspace.name} sender={senderNameOf(workspace)} />;
}
