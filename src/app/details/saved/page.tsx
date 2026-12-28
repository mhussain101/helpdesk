import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";
import { senderNameOf } from "@/features/workspace-mail/workspace-mail";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Details saved · ${found.workspace.name}`, description: null } : {};
}

// After "Save details" (#202).
export default function DetailsSavedPage() {
  return (
    <Suspense fallback={null}>
      <DetailsSaved />
    </Suspense>
  );
}

async function DetailsSaved() {
  const { workspace } = await requirePublicWorkspace();
  return (
    <PublicPage title="Details saved" business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        <p className="[overflow-wrap:anywhere]">Thanks. {senderNameOf(workspace)} has your details.</p>
      </Card>
    </PublicPage>
  );
}
