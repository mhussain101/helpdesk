import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · Helpdesk" };

type Search = Promise<{ verified?: string; email?: string; error?: string }>;

export default function SignInPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <SignIn searchParams={searchParams} />
    </Suspense>
  );
}

async function SignIn({ searchParams }: { searchParams: Search }) {
  const { verified, email, error } = await searchParams;
  const notice =
    verified === "1"
      ? "Email address verified"
      : error === "invalid-link"
        ? "That link has expired or is no longer valid."
        : undefined;
  return <SignInForm email={verified === "1" ? (email ?? "") : ""} notice={notice} />;
}
