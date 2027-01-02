import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Strong, TextLink } from "@/components/ui";
import { waitingSignUpHere } from "@/features/customer-logins/current-customer";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { SendAgainCard } from "./send-again";

const TITLE = "Check your email";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// After a customer's "Sign up" (#479), for as long as this browser waits for the emailed link. It says the same whether or not an
// email went, as that would tell who has a login: "Send the email again" too (#486), which goes by what was asked for, not by what went.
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
      {/* key: the browser keeps a page it leaves, so another sign-up would get the last one's card. */}
      <SendAgainCard key={waiting.id} next={waiting.next}>
        <p>
          We sent a link to <Strong>{waiting.email}</Strong>. Open it to finish signing up.
        </p>
        <p className="mt-3">The link works for 24 hours.</p>
      </SendAgainCard>
      <p className="mt-5 text-center text-[15px]">
        <TextLink href="/portal/sign-in">Back to sign in</TextLink>
      </p>
    </PublicPage>
  );
}
