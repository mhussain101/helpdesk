"use client";
// What the side sheet and the dialog share: a modal <dialog> that is open for as long as it is on the page.
import { useLayoutEffect, useRef } from "react";

/**
 * Opens the dialog, with focus on its first field that matches `firstField`. Next keeps a page you leave, hidden, with its
 * state ("Preserving UI state" in its docs), so an open dialog comes back with it: it is shut while its page is hidden, when it
 * would block the page shown, and opened again with what was typed (#404).
 *
 * onClose: the person shut it, by Escape, Close or Cancel. Not called when it only goes with its page.
 */
export function useModal(firstField: string, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  // Shut by its page being hidden, and not by the person.
  const hidden = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    hidden.current = false;
    dialog.showModal();
    dialog.querySelector<HTMLElement>(firstField)?.focus();
    return () => {
      hidden.current = dialog.open;
      dialog.close();
    };
  }, [firstField]);

  return {
    ref,
    // The browser says that it closed a moment later. By then it can be open again: in development React runs each effect twice.
    onClose: () => {
      if (!hidden.current && !ref.current?.open) onClose();
    },
  };
}
