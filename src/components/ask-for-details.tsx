"use client";
// "Ask for details" (#202, docs/DESIGN.md "Ask for details"), on a customer's page and in the ticket's customer panel: the
// button with its help or, for 7 days after, when they were asked.
import { useEffect, useId, useRef, useState } from "react";
import { askForDetailsAction } from "@/features/details-request/actions";
import type { DetailsAsk } from "@/features/details-request/details-request";
import { FieldError } from "./fields";
import { Button } from "./ui";
import { useOnce } from "./use-once";

/** beside: the help is to the button's right while there is room, else under it. Give each customer their own (key). */
export function AskForDetails({ customerId, ask, beside = false }: { customerId: string; ask: DetailsAsk; beside?: boolean }) {
  const id = useId();
  const [error, setError] = useState<string>();
  const asked = "asked" in ask ? ask.asked : null;
  const line = useRef<HTMLDivElement>(null);
  /** The button was pressed here, not in another tab. */
  const pressed = useRef(false);
  const press = useOnce(async () => {
    setError(undefined);
    pressed.current = true;
    setError((await askForDetailsAction(customerId)).error);
  });

  // The button just pressed is gone: the cursor goes to the line in its place.
  useEffect(() => {
    if (!asked || !pressed.current) return;
    pressed.current = false;
    line.current?.focus();
  }, [asked]);

  return (
    <div className="flex flex-col gap-1.5">
      {"help" in ask && (
        <div className={beside ? "flex flex-wrap items-center gap-x-3 gap-y-1.5" : "flex flex-col items-start gap-1.5"}>
          <Button
            {...press.button}
            look="outline"
            size="small"
            busy={press.busy}
            busyLabel="Sending email"
            aria-describedby={error ? `${id}-error` : `${id}-help`}
            className="shrink-0"
          >
            Ask for details
          </Button>
          <p id={`${id}-help`} className={`text-[13px] text-muted [overflow-wrap:anywhere] ${beside ? "min-w-48 flex-1" : ""}`}>
            {ask.help}
          </p>
        </div>
      )}
      {/* Always on the page, so a screen reader announces the words as they appear. */}
      <div ref={line} role="status" tabIndex={-1} className="text-[13px] text-muted outline-none">
        {asked ?? (error && <FieldError id={`${id}-error`}>{error}</FieldError>)}
      </div>
    </div>
  );
}
