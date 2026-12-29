"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { emailBouncedAction } from "@/features/auth/actions";

/** Mail servers mostly answer within a minute. */
const LOOK_MS = 10_000;
const LOOK_FOR_MS = 3 * 60_000;

/** Brings the news that the email bounced (#274) to the open page: it asks for the first 3 minutes, while the page is in view, and draws nothing. */
export function BounceWatch() {
  const router = useRouter();
  useEffect(() => {
    const since = Date.now();
    let looking = false;
    const timer = setInterval(async () => {
      if (Date.now() - since > LOOK_FOR_MS) return clearInterval(timer);
      if (looking || document.visibilityState !== "visible") return;
      looking = true;
      try {
        if (await emailBouncedAction()) router.refresh();
      } catch {
        // Offline for a moment: it asks again.
      } finally {
        looking = false;
      }
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
