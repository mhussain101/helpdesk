import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingStep } from "../step";

export const metadata: Metadata = { title: "Set up your helpdesk · ChatNow" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OnboardingStep step="team-size" />
    </Suspense>
  );
}
