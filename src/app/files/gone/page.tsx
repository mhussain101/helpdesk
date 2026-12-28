import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card } from "@/components/ui";
import { senderNameOf } from "@/features/workspace-mail/workspace-mail";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

const TITLE = "This link no longer works";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// Where a file's link (#197) leads after 30 days, or while its ticket is deleted.
export default function FileGonePage() {
  return (
    <Suspense fallback={null}>
      <FileGone />
    </Suspense>
  );
}

async function FileGone() {
  const { workspace } = await requirePublicWorkspace();
  return (
    <PublicPage title={TITLE} business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        <p className="[overflow-wrap:anywhere]">Ask {senderNameOf(workspace)} to send the file again.</p>
        <ButtonLink href="/contact" look="primary" className="mt-5 w-full">
          Contact us
        </ButtonLink>
      </Card>
    </PublicPage>
  );
}
