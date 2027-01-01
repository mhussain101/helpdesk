import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { senderNameOf } from "@/features/customer-email/sender";
import { botCheckBox } from "@/features/web-form/bot-check";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { SignUpForm } from "./sign-up-form";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Sign up · ${found.workspace.name}`, description: null } : {};
}

// A customer's sign-up at a business (#479). Nothing leads here yet: "Sign in" on the business's page does once every customer login
// page is there (#491).
export default function CustomerSignUpPage() {
  return (
    <Suspense fallback={null}>
      <CustomerSignUp />
    </Suspense>
  );
}

async function CustomerSignUp() {
  const { workspace } = await requirePublicWorkspace();
  return (
    <PublicPage title="Sign up" line={`Create a login to see your requests to ${senderNameOf(workspace)} and reply to them.`} business={workspace.name} login>
      <SignUpForm box={botCheckBox()} />
    </PublicPage>
  );
}
