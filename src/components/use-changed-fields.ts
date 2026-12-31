"use client";
import { useState, type FormEvent } from "react";

/**
 * Which of a form's fields were changed since its last answer (state), so that a field's message goes as soon as that field is
 * changed (docs/decisions.md 103). changed: whether the field of this name was. onChange: goes on the form. change: says that the
 * field of this name was, for one whose change the form can't hear.
 */
export function useChangedFields<State>(state: State) {
  const [changes, setChanges] = useState<{ since: State; names: string[] }>({ since: state, names: [] });
  const names = changes.since === state ? changes.names : [];
  function change(name: string) {
    if (!names.includes(name)) setChanges({ since: state, names: [...names, name] });
  }
  return {
    changed: (name: string) => names.includes(name),
    onChange(event: FormEvent<HTMLFormElement>) {
      change((event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).name);
    },
    change,
  };
}
