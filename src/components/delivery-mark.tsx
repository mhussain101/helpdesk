"use client";
// What became of a public reply's email (#142, #250, docs/DESIGN.md "Emailing a reply"): a mark beside the reply's date and
// time, whose details say it in words, person by person, never by colour alone. One that wasn't sent has a line too (not-sent-line.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { deliveryDetails, deliveryLook, type DeliveryLook } from "@/features/customer-email/delivery-words";
import type { Delivery } from "@/features/customer-email/customer-email";
import { alertIcon, circledTickIcon, clockIcon, crossedEnvelopeIcon, Icon } from "./icon";
import { useReplyEmail } from "./reply-email";

const looks: Record<DeliveryLook, { icon: string; colour: string }> = {
  sending: { icon: clockIcon, colour: "text-muted" },
  emailed: { icon: circledTickIcon, colour: "text-muted" },
  delivered: { icon: circledTickIcon, colour: "text-success" },
  failed: { icon: alertIcon, colour: "text-danger" },
  not_emailed: { icon: crossedEnvelopeIcon, colour: "text-muted" },
};

export function DeliveryIcon({ look }: { look: DeliveryLook }) {
  return <Icon path={looks[look].icon} className={`size-4 shrink-0 ${looks[look].colour}`} />;
}

/**
 * The mark. Its details open under a mouse, by keyboard focus and by a tap, and shut with Escape, or a tap elsewhere; a
 * screen reader hears their words as the button's own. delivery: null for a reply that was never emailed: one from before
 * replies were, or to the sample customer. Its row is "relative": the
 * details start under the mark, or further left when there's no room for them in the row.
 */
export function DeliveryMark({ delivery: saved }: { delivery: Delivery | null }) {
  const reply = useReplyEmail();
  const delivery: Delivery | null = saved && reply?.sending ? { ...saved, state: "sending" } : saved;
  /** How far into its row the mark is while the details are open, else null. */
  const [openAt, setOpenAt] = useState<number | null>(null);
  const open = openAt !== null;
  const setOpen = (shown: boolean) => setOpenAt(shown ? (mark.current?.offsetLeft ?? 0) : null);
  const mark = useRef<HTMLSpanElement>(null);
  const lines = deliveryDetails(delivery);

  // Next keeps a page you leave, hidden, with its state: coming back doesn't find them open.
  useLayoutEffect(() => () => setOpenAt(null), []);

  useEffect(() => {
    if (!open) return;
    const elsewhere = (event: PointerEvent) => {
      if (!mark.current?.contains(event.target as Node)) setOpenAt(null);
    };
    // On the page, as the details can be open under the mouse while the cursor is elsewhere.
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenAt(null);
    };
    document.addEventListener("pointerdown", elsewhere);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", elsewhere);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <span
      ref={mark}
      className="self-center"
      onPointerEnter={(event) => event.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setOpen(false)}
    >
      <button
        ref={reply?.mark}
        type="button"
        onClick={() => setOpen(true)}
        onFocus={(event) => event.currentTarget.matches(":focus-visible") && setOpen(true)}
        onBlur={() => setOpen(false)}
        className="relative -my-1 flex size-6 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-accent-text max-md:after:absolute max-md:after:-inset-2.5"
      >
        <DeliveryIcon look={deliveryLook(delivery)} />
        <span className="sr-only">{lines.map((line) => line.words).join(", ")}</span>
      </button>
      {open && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full z-10 flex">
          {/* Gives way when the details need its room. */}
          <span className="shrink" style={{ width: openAt }} />
          <span className="pointer-events-auto flex max-w-full shrink-0 flex-col gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] font-semibold text-ink shadow-(--float-shadow)">
            {lines.map((line) => (
              <span key={line.words} className="flex items-start gap-1.5">
                <span className="mt-0.5">
                  <DeliveryIcon look={line.look} />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{line.words}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
