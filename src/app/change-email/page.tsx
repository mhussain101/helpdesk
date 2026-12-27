import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { changeEmailOfferForRequest, waitingSignUp } from "@/features/auth/current-user";
import { ChangeEmailForm } from "./change-email-form";

export const metadata: Metadata = { title: "Change email address · ChatNow" };

export default function ChangeEmailPage() {
  return (
    <Suspense fallback={null}>
      <ChangeEmail />
    </Suspense>
  );
}

// Only for whoever the holding page offers "Change email address" (#42): anyone else goes back to the holding page,
// which signs a stranger out to "Sign in" and shows the "changed 3 times" line to someone out of changes.
async function ChangeEmail() {
  const offer = await changeEmailOfferForRequest();
  if (offer?.state !== "offered") redirect("/check-email");
  const signUp = await waitingSignUp();
  return <ChangeEmailForm email={signUp!.email} />;
}
