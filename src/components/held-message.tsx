"use client";
// A held message's two buttons (#147, docs/DESIGN.md "The Held list"), on its row and above the open message. Neither
// has a dialog, and Delete has no Undo.
import { useEffect, useRef, type ReactNode } from "react";
import { deleteHeldMessageAction, makeTicketAction, type HeldPlace } from "@/features/held-messages/actions";
import { Button } from "./ui";
import { useOnce } from "./use-once";

type ButtonProps = { id: string; place: HeldPlace; size: "row" | "small"; className?: string; describedBy?: string };

function MakeTicketButton({ id, place, size, className, describedBy }: ButtonProps) {
  const { busy, button } = useOnce(() => makeTicketAction(id, place));
  return (
    <Button
      {...button}
      look={size === "row" ? "outline" : "primary"}
      size={size}
      aria-describedby={describedBy}
      busy={busy}
      busyLabel="Making ticket"
      className={className}
    >
      Make a ticket
    </Button>
  );
}

function DeleteHeldButton({ id, place, size, className, describedBy }: ButtonProps) {
  const { busy, button } = useOnce(() => deleteHeldMessageAction(id, place));
  return (
    <Button {...button} look="danger" size={size} aria-describedby={describedBy} busy={busy} busyLabel="Deleting" className={className}>
      Delete
    </Button>
  );
}

/** On a row: 32 px. describedBy: the ID of the row's subject, which says which message each button is for. */
export function HeldRowButtons({ id, place, describedBy }: { id: string; place: HeldPlace; describedBy: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <MakeTicketButton id={id} place={place} describedBy={describedBy} size="row" />
      <DeleteHeldButton id={id} place={place} describedBy={describedBy} size="row" />
    </div>
  );
}

/** Above the open message: 36 px, and on a phone full width under each other, the main one first. */
export function HeldMessageButtons({ id, place }: { id: string; place: HeldPlace }) {
  return (
    <div className="flex gap-2 max-md:w-full max-md:flex-col-reverse">
      <DeleteHeldButton id={id} place={place} size="small" className="max-md:w-full" />
      <MakeTicketButton id={id} place={place} size="small" className="max-md:w-full" />
    </div>
  );
}

/** Around the Held list: when the row whose button was pressed goes, the focus stays here, not back at the top of the page. */
export function HeldListFocus({ ids, children }: { ids: string[]; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(ids);
  useEffect(() => {
    const lost = shown.current.some((id) => !ids.includes(id)) && document.activeElement === document.body;
    shown.current = ids;
    if (lost) box.current?.focus();
  }, [ids]);
  return (
    <div ref={box} role="group" aria-label="Held" tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
      {children}
    </div>
  );
}
