import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { TextLink } from "@/components/ui";
import { senderNameOf } from "@/features/customer-email/sender";
import { customerHere } from "@/features/customer-logins/current-customer";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { SignInForm } from "./sign-in-form";

type Search = Promise<{ verified?: string; email?: string }>;

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Sign in · ${found.workspace.name}`, description: null } : {};
}

// A customer's sign-in at a business (#480); staff's is at /sign-in. The sign-up link of another browser leads here with verified=1.
export default function CustomerSignInPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <CustomerSignIn searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomerSignIn({ searchParams }: { searchParams: Search }) {
  const { workspace } = await requirePublicWorkspace();
  if (await customerHere()) redirect("/");
  const { verified, email } = await searchParams;
  return (
    <PublicPage title="Sign in" line={`See your requests to ${senderNameOf(workspace)} and reply to them.`} business={workspace.name} login>
      <SignInForm email={email} notice={verified === "1" ? "Email address verified" : undefined} />
      <p className="mt-5 text-center text-[15px]">
        New here? <TextLink href="/portal/sign-up">Sign up</TextLink>
      </p>
      <p className="mt-auto pt-8 text-center text-sm text-muted">
        Agent? <TextLink href="/sign-in">Sign in here</TextLink>
      </p>
    </PublicPage>
  );
}
