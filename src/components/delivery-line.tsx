"use client";
// The last line inside a public reply (#142, docs/DESIGN.md "Emailing a reply"): what became of its email. Each state
// has its own icon and words, never colour alone. While it says "Sending" the screen is redrawn every two seconds, so
// the outcome shows without a reload, and a screen reader hears it politely; past a minute the server says "Not sent",
// so this always ends. One that couldn't be delivered after all (#151) can't be sent again: its address is wrong.
// Nothing is sent to a suspended customer (#185), so there is no Send again until that is lifted.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { sendReplyAgainAction } from "@/features/tickets/actions";
import { DAILY_EMAIL_LIMIT } from "@/features/workspace-mail/daily-limit";
import type { Delivery } from "@/features/workspace-mail/workspace-mail";
import { alertIcon, circledTickIcon, clockIcon, crossedEnvelopeIcon, Icon } from "./icon";
import { linkClass } from "./ui";

const LOOK_AGAIN_MS = 2_000;

/** look: the icon's size and colour, when it isn't 14 px in the words' colour. */
function lineFor(delivery: Delivery | null): { icon: string; look?: string; words: string } {
  switch (delivery?.state) {
    case undefined:
      return { icon: crossedEnvelopeIcon, words: "Not emailed" };
    case "sending":
      return { icon: clockIcon, words: "Sending" };
    case "sent":
      return { icon: circledTickIcon, look: "size-4 text-success", words: `Emailed to ${delivery!.to}` };
    case "failed":
      return { icon: alertIcon, words: "Not sent" };
    case "limit":
      return { icon: alertIcon, words: `Not sent: today's limit of ${DAILY_EMAIL_LIMIT} emails is used up` };
    case "bounced":
      return { icon: alertIcon, words: `Couldn't be delivered to ${delivery!.to}` };
    case "suspended":
      return { icon: crossedEnvelopeIcon, words: "Not emailed: the customer was suspended" };
  }
}

/** The states drawn as something gone wrong. */
const BAD: (Delivery["state"] | undefined)[] = ["failed", "limit", "bounced"];
/** The states with Send again. */
const UNSENT: (Delivery["state"] | undefined)[] = ["failed", "limit", "suspended"];

/**
 * delivery: null for a reply that was never emailed: one from before replies were, or to the sample customer.
 * customerSuspended: whether the ticket's customer is suspended now.
 */
export function DeliveryLine({ messageId, delivery, customerSuspended }: { messageId: string; delivery: Delivery | null; customerSuspended: boolean }) {
  const [pressed, startSending] = useTransition();
  // Set at the first press, before anything redraws, so a second press sends nothing.
  const once = useRef(false);
  const line = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const sending = delivery?.state === "sending";

  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => router.refresh(), LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [sending, router]);

  const sendAgain = () => {
    if (once.current) return;
    once.current = true;
    // The button goes while it sends: the cursor stays on its line.
    line.current?.focus();
    startSending(async () => {
      try {
        await sendReplyAgainAction(messageId);
      } finally {
        once.current = false;
      }
    });
  };

  const now: Delivery | null = pressed && delivery ? { ...delivery, state: "sending" } : delivery;
  const { icon, look = "size-3.5", words } = lineFor(now);
  const canSendAgain = UNSENT.includes(now?.state) && !customerSuspended;
  return (
    <p
      ref={line}
      tabIndex={-1}
      className={`flex flex-wrap items-center gap-x-1.5 text-[13px] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${BAD.includes(now?.state) ? "font-semibold text-danger" : "text-muted"}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <Icon path={icon} className={`shrink-0 ${look}`} />
        <span aria-live="polite" className="min-w-0 [overflow-wrap:anywhere]">
          {words}
        </span>
      </span>
      {canSendAgain && (
        <>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={sendAgain} className={`${linkClass} cursor-pointer max-md:min-h-11`}>
            Send again
          </button>
        </>
      )}
    </p>
  );
}
