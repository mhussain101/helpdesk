import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card } from "@/components/ui";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

const TITLE = "This link no longer works";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// Where a customer's sign-up link (#479) leads after 24 hours, or once its address has a login.
export default function SignUpLinkGonePage() {
  return (
    <Suspense fallback={null}>
      <SignUpLinkGone />
    </Suspense>
  );
}

async function SignUpLinkGone() {
  const { workspace } = await requirePublicWorkspace();
  return (
    <PublicPage title={TITLE} business={workspace.name} login>
      <Card className="mt-6 md:mt-7">
        <p>Sign up again to get a new link.</p>
        <ButtonLink href="/portal/sign-up" look="primary" className="mt-5 w-full">
          Sign up
        </ButtonLink>
      </Card>
    </PublicPage>
  );
}
