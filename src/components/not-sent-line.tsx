"use client";
// Under a reply that wasn't sent (#142, #250, docs/DESIGN.md "Emailing a reply"): why, and Send again. One that couldn't be
// delivered (#151) has none, as its address is wrong. Nothing is sent to a suspended customer (#185), so there is no Send
// again until that is lifted.
import { useRef, useTransition } from "react";
import { sendReplyAgainAction } from "@/features/tickets/actions";
import { notSentWords } from "@/features/workspace-mail/delivery-words";
import type { Delivery } from "@/features/workspace-mail/workspace-mail";
import { alertIcon, crossedEnvelopeIcon, Icon } from "./icon";
import { linkClass } from "./ui";

/** The last line of a reply that wasn't sent; nothing for any other. customerSuspended: whether the ticket's customer is suspended now. */
export function NotSentLine({ messageId, delivery, customerSuspended }: { messageId: string; delivery: Delivery | null; customerSuspended: boolean }) {
  const [pressed, startSending] = useTransition();
  // Set at the first press, before anything redraws, so a second press sends nothing.
  const once = useRef(false);
  const line = useRef<HTMLParagraphElement>(null);
  const words = notSentWords(delivery);
  if (words === null || pressed) return null;

  const sendAgain = () => {
    if (once.current) return;
    once.current = true;
    // The line goes while it sends: the cursor moves to the reply's mark, which says how it goes.
    line.current?.closest("[data-message]")?.querySelector<HTMLElement>("[data-delivery-mark]")?.focus();
    startSending(async () => {
      try {
        await sendReplyAgainAction(messageId);
      } finally {
        once.current = false;
      }
    });
  };

  const suspended = delivery?.state === "suspended";
  return (
    <p ref={line} className={`flex flex-wrap items-center gap-x-1.5 text-[13px] ${suspended ? "text-muted" : "font-semibold text-danger"}`}>
      <span className="flex min-w-0 items-center gap-1.5">
        <Icon path={suspended ? crossedEnvelopeIcon : alertIcon} className="size-3.5 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{words}</span>
      </span>
      {!customerSuspended && (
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
