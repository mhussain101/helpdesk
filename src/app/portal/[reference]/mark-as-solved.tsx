"use client";
// "Mark as solved" under the reply card of a request (#525, docs/DESIGN.md "The portal"), and the line above the messages once it is solved.
import { useEffect, useRef } from "react";
import { Icon, tickIcon } from "@/components/icon";
import { Button, Notice } from "@/components/ui";
import { useOnce } from "@/components/use-once";
import { markAsSolvedAction } from "@/features/portal/actions";

/** solved: nothing is drawn. It stays on the page then, as it still has to move the cursor. */
export function MarkAsSolved({ reference, solved }: { reference: number; solved: boolean }) {
  const place = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const { busy, button } = useOnce(async () => {
    pressed.current = true;
    await markAsSolvedAction(String(reference));
  });

  // The button just pressed is gone: the cursor goes to the line that says so, which may be far above it on a phone.
  useEffect(() => {
    if (!solved || !pressed.current) return;
    pressed.current = false;
    // On this page: the browser can keep an earlier one, hidden, with a line of its own.
    place.current?.closest("main")?.querySelector<HTMLElement>("[data-solved-line]")?.focus();
  }, [solved]);

  return (
    <div ref={place} className="w-full max-w-115">
      {!solved && (
        <Button {...button} look="outline" busy={busy} busyLabel="Marking as solved" className="mt-5 w-full">
          <span className="inline-flex items-center gap-2">
            <Icon path={tickIcon} className="size-4.5" />
            Mark as solved
          </span>
        </Button>
      )}
    </div>
  );
}

/** byYou: the customer solved it last, not staff. */
export function SolvedLine({ byYou }: { byYou: boolean }) {
  return (
    <div data-solved-line tabIndex={-1} className="mt-6 -mb-5 w-full max-w-115 outline-none">
      <Notice tone="info">{byYou ? "You marked this request as solved." : "This request is solved."} Reply to open it again.</Notice>
    </div>
  );
}
