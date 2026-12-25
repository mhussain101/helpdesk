"use client";
// A dialog (docs/DESIGN.md "Dialogs"): a card alone on the scrim, 480 px wide, for an action that can't be undone at once
// and needs the person's password. A modal <dialog>, so the page behind can't be reached. Opening puts focus on its first
// field, or on its button when it has none.
import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * onClose: it was shut, by Escape or closeDialogOf; put focus back on the button that opened it. busy: its action is
 * running and can't be stopped, so Escape does nothing.
 */
export function Dialog({ title, busy = false, onClose, children }: { title: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const card = dialog.current;
    if (!card || card.open) return;
    card.showModal();
    card.querySelector<HTMLElement>("input:not([hidden])")?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-120 overflow-y-auto rounded-[20px] border border-card-edge bg-surface p-7 text-[15px] leading-normal text-ink shadow-(--card-shadow) backdrop:bg-scrim"
    >
      <h2 id={titleId} className="mb-3 text-xl leading-tight font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

/** Shuts the dialog the element is in, as Escape does: for its Cancel or Close button. */
export function closeDialogOf(element: HTMLElement) {
  element.closest("dialog")?.close();
}
