"use client";
// The card of a customer's "Check your email" (#479): its text, and under it "Send the email again" (#486, docs/DESIGN.md "Customer sign-in,
// sign-up and passwords"). The button isn't drawn in the minute after an email, nor after 3 emails in 24 hours.
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Form } from "@/components/form";
import { Button, Card, Notice } from "@/components/ui";
import { sendSignUpEmailAgainAction, type SendAgainState } from "@/features/customer-logins/actions";

export function SendAgainCard({ next, children }: { next: SendAgainState; children: ReactNode }) {
  const [state, formAction, pending] = useActionState(sendSignUpEmailAgainAction, next);
  /** The wait that is over, as each answer brings a new one. */
  const [waited, setWaited] = useState<SendAgainState>();
  /** When the wait ends, by this page's clock: the effect runs again when the customer comes back to the page, and the minute mustn't. */
  const wait = useRef<{ state: SendAgainState; ends: number }>(undefined);
  useEffect(() => {
    if (state.state !== "wait") return;
    if (wait.current?.state !== state) wait.current = { state, ends: performance.now() + state.ms };
    const timer = setTimeout(() => setWaited(state), wait.current.ends - performance.now());
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Card className="mt-6 md:mt-7">
      {state.said === "sent" && (
        <Notice tone="success" role="status">
          We sent a new link. Earlier links no longer work.
        </Notice>
      )}
      {state.said === "too-many" && (
        <Notice tone="danger" role="alert">
          That&apos;s too many tries for now. Try again in an hour.
        </Notice>
      )}
      {state.state === "limit" && (
        <Notice tone="info" role="status">
          We&apos;ve sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder.
        </Notice>
      )}
      {children}
      {(state.state === "ready" || waited === state) && (
        <Form action={formAction} answer="no-refusals" className="mt-5">
          <Button type="submit" look="outline" busy={pending} busyLabel="Sending the email again" className="w-full">
            Send the email again
          </Button>
        </Form>
      )}
    </Card>
  );
}
