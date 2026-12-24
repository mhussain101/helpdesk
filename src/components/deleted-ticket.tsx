"use client";
// Deleting has no dialog (#92, docs/DESIGN.md "Deleting and restoring"): Delete in the ticket's header takes the ticket
// away at once, and the bar at the top of the main pane says so, with Undo. The bar is what a deleted ticket's address
// shows, so it is there after a reload too. Deleted tickets, in the list pane, has a Restore button on each row.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { deleteTicketAction, restoreTicketAction } from "@/features/tickets/actions";
import { goneIn } from "@/features/tickets/labels";
import type { DeletedTicket } from "@/features/tickets/tickets";
import { dangerButtonClass, rowButtonClass, smallButtonClass } from "./ui";

/** A button that does one thing and says so while it does; a second press meanwhile does nothing. */
function useOnce(act: () => Promise<void>) {
  const [busy, start] = useTransition();
  const pressed = useRef(false);
  const press = () => {
    if (pressed.current) return;
    pressed.current = true;
    start(async () => {
      try {
        await act();
      } finally {
        pressed.current = false;
      }
    });
  };
  return { busy, button: { type: "button" as const, onClick: press, "aria-disabled": busy || undefined } };
}

/** Delete, in the open ticket's header. */
export function DeleteButton({ id }: { id: string }) {
  const { busy, button } = useOnce(() => deleteTicketAction(id));
  return (
    <button data-delete-ticket {...button} className={dangerButtonClass}>
      {busy ? "Deleting" : "Delete"}
    </button>
  );
}

/**
 * "Ticket #120 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with Undo. goneAt: that time, written
 * in the workspace's time zone. Always at the top of the main pane, empty unless the ticket at this address (id) is deleted, so a screen reader announces the words as they appear.
 */
export function DeletedBar({ id, deleted }: { id?: string; deleted: (Omit<DeletedTicket, "goneAt"> & { goneAt: { text: string; iso: string } }) | null }) {
  const bar = useRef<HTMLDivElement>(null);
  const isDeleted = deleted !== null;
  const shown = useRef({ id, isDeleted });

  // The button just pressed is gone. After Delete the cursor goes to the bar, so Tab reaches Undo; after Undo, back to Delete.
  useEffect(() => {
    const before = shown.current;
    shown.current = { id, isDeleted };
    if (before.id !== id || before.isDeleted === isDeleted) return;
    if (isDeleted) bar.current?.focus();
    // In this pane: the browser can keep an earlier page, hidden, with a Delete of its own.
    else bar.current?.parentElement?.querySelector<HTMLElement>("[data-delete-ticket]")?.focus();
  }, [id, isDeleted]);

  return (
    <div
      ref={bar}
      role="status"
      tabIndex={-1}
      className={
        deleted
          ? "mx-4 mt-4 flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-field border border-field-border px-4 py-2.5 text-sm text-ink outline-none md:mx-6 md:mt-5"
          : undefined
      }
    >
      {deleted && (
        <>
          <p>
            Ticket #{deleted.number} deleted. It&apos;s deleted for good {goneIn(deleted.daysLeft)}, on{" "}
            <time dateTime={deleted.goneAt.iso}>{deleted.goneAt.text}</time>.
          </p>
          <UndoButton id={deleted.id} />
        </>
      )}
    </div>
  );
}

function UndoButton({ id }: { id: string }) {
  const { busy, button } = useOnce(() => restoreTicketAction(id));
  return (
    <button {...button} className={smallButtonClass("outline")}>
      {busy ? "Restoring" : "Undo"}
    </button>
  );
}

/** Restore, on a row of Deleted tickets: the ticket comes back and opens. describedBy: the ID of the row's subject. */
export function RestoreButton({ id, href, describedBy }: { id: string; href: string; describedBy: string }) {
  const router = useRouter();
  const { busy, button } = useOnce(async () => {
    await restoreTicketAction(id);
    router.push(href);
  });
  return (
    <button {...button} aria-describedby={describedBy} className={rowButtonClass}>
      {busy ? "Restoring" : "Restore"}
    </button>
  );
}
