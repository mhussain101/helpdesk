import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card, Strong, TextLink } from "@/components/ui";
import { waitingSignUpHere } from "@/features/customer-logins/current-customer";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

const TITLE = "Check your email";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// After a customer's "Sign up" (#479), for as long as this browser waits for the emailed link. It says the same whether or not an
// email went, as that would tell who has a login.
export default function CheckCustomerEmailPage() {
  return (
    <Suspense fallback={null}>
      <CheckCustomerEmail />
    </Suspense>
  );
}

async function CheckCustomerEmail() {
  const { workspace } = await requirePublicWorkspace();
  const waiting = await waitingSignUpHere();
  if (!waiting) redirect("/portal/sign-up");
  return (
    <PublicPage title={TITLE} business={workspace.name} login>
      <Card className="mt-6 md:mt-7">
        <p>
          We sent a link to <Strong>{waiting.email}</Strong>. Open it to finish signing up.
        </p>
        <p className="mt-3">The link works for 24 hours.</p>
      </Card>
      <p className="mt-5 text-center text-[15px]">
        <TextLink href="/portal/sign-in">Back to sign in</TextLink>
      </p>
    </PublicPage>
  );
}
