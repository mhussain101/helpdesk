"use client";
// What the forms of Settings' pages share (#140, #153): a refused save keeps what was typed and puts focus on the first
// bad field, and "Changes saved" is gone when you leave the page and come back.
import { startTransition, useActionState, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";

export function useSettingsForm<State extends { saved: boolean }>(
  action: (previous: Awaited<State>, data: FormData) => Promise<State>,
  initial: Awaited<State>,
) {
  const [state, formAction, pending] = useActionState(action, initial);
  const form = useRef<HTMLFormElement>(null);

  // Next keeps a page you leave, hidden, with its state as it was.
  const [left, setLeft] = useState<Awaited<State> | null>(null);
  useLayoutEffect(() => () => setLeft(state), [state]);

  useEffect(() => {
    if (!state.saved) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  const send = (data: FormData) => startTransition(() => formAction(data));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(new FormData(event.currentTarget));
  }

  /** answered: the state is this visit's, not one from before the page was left. */
  return { state, pending, form, formAction, submit, send, answered: state !== left };
}
