"use client";
// A switch (docs/DESIGN.md "Switches"): a pill with a knob, its label, then "· On" or "· Off", so the state never rests on
// colour. A checkbox underneath: Space turns it, and its form's Save changes saves it, as "on" or nothing.
import { useId } from "react";
import { describe, FieldLayout, Tick, tickBox } from "./fields";
import { useFieldError, type FieldErrorProps } from "./use-field-error";

export function Switch({
  label,
  name,
  id: ownId,
  checked,
  onChange,
  error: given,
  answer,
  hint,
  disabled,
}: {
  label: string;
  name: string;
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
} & FieldErrorProps) {
  const { error, listen } = useFieldError({ error: given, answer });
  const madeId = useId();
  const id = ownId ?? madeId;
  return (
    <FieldLayout
      id={id}
      label={label}
      place="after"
      beside={<span className="text-[13px] font-semibold whitespace-nowrap text-muted">· {checked ? "On" : "Off"}</span>}
      error={error}
      listen={listen}
      hint={hint}
    >
      <span className="relative h-7 w-12 shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          name={name}
          aria-labelledby={`${id}-label`}
          {...describe({ id, error, hint })}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className={`peer absolute inset-0 h-7 w-12 rounded-full ${tickBox(error)}`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 size-5 rounded-full bg-field-border transition-transform peer-checked:translate-x-5 peer-checked:bg-white peer-disabled:bg-field-border motion-reduce:transition-none"
        />
        <Tick className="top-2 left-2" />
      </span>
    </FieldLayout>
  );
}
