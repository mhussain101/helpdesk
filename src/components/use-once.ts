"use client";
import { useRef, useTransition } from "react";

/** A button that does one thing and says so while it does; a second press meanwhile does nothing. */
export function useOnce(act: () => Promise<void>) {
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
