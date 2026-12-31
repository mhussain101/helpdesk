"use client";
// A side sheet (docs/DESIGN.md "Side sheets"): 480 px from the right over the scrim, full screen on a phone. The title
// (20 px bold) and Close at the top, then the sheet's form, whose buttons sit at its bottom. A modal <dialog>, so the
// page behind can't be reached; Escape and Close shut it, unless onEscape takes the Escape. Opening puts focus on its first field.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./icon";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

/** onEscape: what Escape does while the sheet shows something to go back from (#196). Left out, it shuts the sheet. */
export function SideSheet({ title, onEscape, onClose, children }: { title: string; onEscape?: () => void; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const sheet = dialog.current;
    if (!sheet || sheet.open) return;
    sheet.showModal();
    sheet.querySelector<HTMLElement>("input, select, textarea")?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (!onEscape) return;
        event.preventDefault();
        onEscape();
      }}
      onClose={onClose}
      className="fixed inset-y-0 right-0 left-auto m-0 flex h-dvh max-h-none w-full max-w-none flex-col overflow-hidden border-line bg-surface p-0 text-ink shadow-(--float-shadow) backdrop:bg-scrim md:w-120 md:border-l"
    >
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4">
        <h2 id={titleId} className="font-display text-xl leading-tight font-bold text-ink">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
          className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink max-md:size-11 ${focusRing}`}
        >
          <Icon path="M6 6l12 12M18 6L6 18" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/**
 * Closes the sheet the element is in, as Close does: for its Cancel button, and for every link or save in it that opens another
 * page, which an open sheet would block (#385).
 */
export function closeSheetOf(element: HTMLElement) {
  element.closest("dialog")?.close();
}
