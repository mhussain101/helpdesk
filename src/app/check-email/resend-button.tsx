"use client";

import { useActionState, useEffect, useState } from "react";
import { resendVerificationAction, type ResendState } from "@/features/auth/actions";

/** "Send the email again" (D82): disabled until a minute after the last email; stops after 3 emails a day. */
export function ResendButton({ initial }: { initial: ResendState }) {
  const [state, formAction, pending] = useActionState(resendVerificationAction, initial);
  const until = state.state === "wait" && state.until ? new Date(state.until).getTime() : null;
  // The clock is read only in the browser, so the server's HTML and the first render agree.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (until === null) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [until]);

  if (state.state === "limit") {
    return (
      <p role="status" className="mb-6 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        We&apos;ve sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in
        your spam or junk folder.
      </p>
    );
  }

  const secondsLeft = until === null || now === null ? null : Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = until !== null && (now === null || secondsLeft! > 0);
  return (
    <form action={formAction} className="mb-6">
      {state.sent && (
        <p role="status" className="mb-3 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          We sent a new link. Links in earlier emails no longer work.
        </p>
      )}
      <button
        type="submit"
        disabled={pending || waiting}
        className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {pending ? "Please wait…" : "Send the email again"}
      </button>
      {waiting && secondsLeft !== null && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          You can send it again in {secondsLeft} {secondsLeft === 1 ? "second" : "seconds"}.
        </p>
      )}
    </form>
  );
}
