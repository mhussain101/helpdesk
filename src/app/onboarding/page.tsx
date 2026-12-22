import { Suspense } from "react";
import { FirstUnfinishedStep } from "./step";

// /onboarding: the person's first unfinished step, or the inbox once onboarding is finished.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <FirstUnfinishedStep />
    </Suspense>
  );
}
