"use client";
// A dialog (docs/DESIGN.md "Dialogs"): a card alone on the scrim, 480 px wide, for the few actions that ask first. A modal <dialog>, so the page behind can't be reached. Opening puts focus on its first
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

/**
 * For a dialog whose action takes away what it was opened from, and so the dialog too: moves focus once it is gone, as nothing behind an open
 * dialog can have it. Say in the ref that the action is on its way before it runs, and take that back if it is refused.
 */
export function useFocusOnceGone(moveFocus: () => void) {
  const onItsWay = useRef(false);
  const latest = useRef(moveFocus);
  useEffect(() => {
    latest.current = moveFocus;
  });
  useEffect(
    () => () => {
      if (onItsWay.current) latest.current();
    },
    [],
  );
  return onItsWay;
}

/** Shuts the dialog the element is in, as Escape does: for its Cancel or Close button. */
export function closeDialogOf(element: HTMLElement) {
  element.closest("dialog")?.close();
}
