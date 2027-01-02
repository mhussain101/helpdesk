import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card } from "@/components/ui";
import { getCustomerAuth } from "@/features/customer-logins/auth";
import { resetLinkWorks } from "@/features/customer-logins/password-reset";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { ResetPasswordForm } from "./reset-password-form";

type Search = Promise<{ token?: string | string[] }>;

const TITLE = "Choose a new password";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  // The address holds the link's token, which no other site may be told.
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null, referrer: "no-referrer" } : {};
}

// Where the link of a customer's "Choose a new password" email leads (#483); staff's is at /reset-password.
export default function ChooseCustomerPasswordPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <ChooseCustomerPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ChooseCustomerPassword({ searchParams }: { searchParams: Search }) {
  const { workspace, db } = await requirePublicWorkspace();
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await resetLinkWorks({ auth: getCustomerAuth(db) }, token))) {
    return (
      <PublicPage title="This link no longer works" business={workspace.name} login>
        <Card className="mt-6 md:mt-7">
          <p>This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes.</p>
          <ButtonLink href="/portal/forgot-password" look="primary" className="mt-5 w-full">
            Send a new link
          </ButtonLink>
        </Card>
      </PublicPage>
    );
  }
  return (
    <PublicPage title={TITLE} business={workspace.name} login>
      <ResetPasswordForm token={token} />
    </PublicPage>
  );
}
