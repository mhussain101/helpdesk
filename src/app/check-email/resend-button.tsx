"use client";

import { useActionState, useEffect, useState } from "react";
import { Form } from "@/components/form";
import { Notice, SubmitButton } from "@/components/ui";
import { resendVerificationAction, type ResendState } from "@/features/auth/actions";

/**
 * "Send the email again" (D82): disabled until a minute after the last email; stops after 3 emails a day. Refused,
 * with the button left as it was, after 5 presses an hour from one IP address (#45). bounced: the page says that the last
 * email bounced (#274), so this no longer says that it went.
 */
export function ResendButton({ initial, bounced }: { initial: ResendState; bounced: boolean }) {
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
      <Notice tone="info" role="status">
        We&apos;ve sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in
        your spam or junk folder.
      </Notice>
    );
  }

  const secondsLeft = until === null || now === null ? null : Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = until !== null && (now === null || secondsLeft! > 0);
  return (
    <Form action={formAction} answer="no-refusals" className="mb-6">
      {state.tooManyTries && <TooManyTries />}
      {state.sent && !bounced && (
        <Notice tone="success" role="status">
          We sent a new link. Links in earlier emails no longer work.
        </Notice>
      )}
      <SubmitButton pending={pending} busyLabel="Sending the email again" waiting={waiting}>
        Send the email again
      </SubmitButton>
      {waiting && secondsLeft !== null && (
        <p className="mt-2 text-sm text-muted">
          You can send it again in {secondsLeft} {secondsLeft === 1 ? "second" : "seconds"}.
        </p>
      )}
    </Form>
  );
}

/** A limit of presses an hour per IP address: the holding page's, on this button and on the change-email page (#45, D87), and Forgot password's (#555). */
export function TooManyTries() {
  return (
    <Notice tone="danger" role="alert">
      That&apos;s too many tries for now. Try again in an hour.
    </Notice>
  );
}
