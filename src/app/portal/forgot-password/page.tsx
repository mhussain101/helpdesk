import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { TextLink } from "@/components/ui";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { ForgotPasswordForm } from "./forgot-password-form";

const TITLE = "Forgot password";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// Where a customer asks a business for a link to choose a new password (#483); staff's is at /forgot-password.
export default function ForgotCustomerPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotCustomerPassword />
    </Suspense>
  );
}

async function ForgotCustomerPassword() {
  const { workspace } = await requirePublicWorkspace();
  return (
    <PublicPage title={TITLE} line="Enter your email and we'll send you a link to choose a new password." business={workspace.name} login>
      <ForgotPasswordForm />
      <p className="mt-5 text-center text-[15px]">
        <TextLink href="/portal/sign-in">Back to sign in</TextLink>
      </p>
    </PublicPage>
  );
}
