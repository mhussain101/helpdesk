"use client";
// A switch (docs/DESIGN.md "Switches"): a pill with a knob, its label, then "· On" or "· Off", so the state never rests on
// colour. A checkbox underneath: Space turns it, and its form's Save changes saves it, as "on" or nothing.
import { useId } from "react";

export function Switch({ label, name, checked, onChange }: { label: string; name: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 self-start">
      <span className="relative h-7 w-12 shrink-0">
        {/* The size is forced: a form inside the app sets the height of its inputs. */}
        <input
          type="checkbox"
          role="switch"
          name={name}
          aria-labelledby={id}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer absolute inset-0 h-7! w-12 cursor-pointer appearance-none rounded-full border-[1.5px] border-field-border bg-surface checked:border-accent checked:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 size-5 rounded-full bg-field-border transition-transform peer-checked:translate-x-5 peer-checked:bg-white motion-reduce:transition-none"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="pointer-events-none absolute top-2 left-2 hidden size-3 text-white peer-checked:block"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 10.5l4 4 8-9" />
        </svg>
      </span>
      <span className="text-[15px] text-ink">
        <span id={id}>{label}</span>{" "}
        <span className="text-[13px] font-semibold whitespace-nowrap text-muted">· {checked ? "On" : "Off"}</span>
      </span>
    </label>
  );
}
