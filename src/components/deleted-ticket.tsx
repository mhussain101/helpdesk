"use client";
// Deleting has no dialog (#92, docs/DESIGN.md "Deleting and restoring"): Delete in the ticket's header takes the ticket
// away at once, and the bar at the top of the main pane says so, with Undo. The bar is what a deleted ticket's address
// shows, so it is there after a reload too. Deleted tickets, in the list pane, has a Restore button on each row. Mark as
// spam (#187) works the same way, with its own sentence, and its Undo also lifts the suspension it set.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { deleteTicketAction, markAsSpamAction, restoreTicketAction, undoDeleteAction } from "@/features/tickets/actions";
import { goneIn } from "@/features/tickets/labels";
import type { DeletedTicket } from "@/features/tickets/deleted-tickets";
import { Button } from "./ui";
import { useOnce } from "./use-once";

/** Delete, in the open ticket's header. */
export function DeleteButton({ id }: { id: string }) {
  const { busy, button } = useOnce(() => deleteTicketAction(id));
  return (
    <Button data-delete-ticket {...button} look="danger" size="small" busy={busy} busyLabel="Deleting">
      Delete
    </Button>
  );
}

/** Mark as spam, before Delete in the open ticket's header. */
export function SpamButton({ id }: { id: string }) {
  const { busy, button } = useOnce(() => markAsSpamAction(id));
  return (
    <Button data-spam-ticket {...button} look="danger" size="row" busy={busy} busyLabel="Marking as spam">
      Mark as spam
    </Button>
  );
}

/**
 * "Ticket #120 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with Undo, or
 * "Ticket #101 marked as spam and deleted, and Tom Baker is suspended. …". goneAt: that time, written
 * in the workspace's time zone. Always at the top of the main pane, empty unless the ticket at this address (id) is deleted, so a screen reader announces the words as they appear.
 */
export function DeletedBar({ id, deleted }: { id?: string; deleted: (Omit<DeletedTicket, "goneAt"> & { goneAt: { text: string; iso: string } }) | null }) {
  const bar = useRef<HTMLDivElement>(null);
  const isDeleted = deleted !== null;
  const spam = deleted?.spam ?? false;
  const shown = useRef({ id, isDeleted, spam });

  // The button just pressed is gone. After Delete the cursor goes to the bar, so Tab reaches Undo; after Undo, back to the button.
  useEffect(() => {
    const before = shown.current;
    shown.current = { id, isDeleted, spam };
    if (before.id !== id || before.isDeleted === isDeleted) return;
    if (isDeleted) bar.current?.focus();
    // In this pane: the browser can keep an earlier page, hidden, with a Delete of its own.
    else bar.current?.parentElement?.querySelector<HTMLElement>(before.spam ? "[data-spam-ticket]" : "[data-delete-ticket]")?.focus();
  }, [id, isDeleted, spam]);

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
          <p className="min-w-0 [overflow-wrap:anywhere]">
            Ticket #{deleted.number} {spam && "marked as spam and "}deleted{deleted.suspended !== null && `, and ${deleted.suspended} is suspended`}. It&apos;s deleted for good {goneIn(deleted.daysLeft)}, on{" "}
            <time dateTime={deleted.goneAt.iso}>{deleted.goneAt.text}</time>.
          </p>
          <UndoButton id={deleted.id} />
        </>
      )}
    </div>
  );
}

function UndoButton({ id }: { id: string }) {
  const { busy, button } = useOnce(() => undoDeleteAction(id));
  return (
    <Button {...button} look="outline" size="small" busy={busy} busyLabel="Restoring">
      Undo
    </Button>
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
    <Button {...button} look="outline" size="row" aria-describedby={describedBy} busy={busy} busyLabel="Restoring">
      Restore
    </Button>
  );
}
