import { useId, type ReactNode } from "react";
import { labelClass } from "./fields";

/** A value that can't be edited here (DESIGN "Settings"): a label over a box, never a greyed-out field. action: its one button, and a pill if it has one (#205), to the right of the box, or under it when there is no room. */
export function ReadOnlyValue({ label, help, action, children }: { label: string; help?: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={help && `${id}-help`} className="flex flex-col gap-1.5">
      <p id={`${id}-label`} className={labelClass}>
        {label}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-10 min-w-0 flex-[1_1_16rem] items-center rounded-field border border-line bg-page px-4 text-base text-ink">{children}</div>
        {action}
      </div>
      {help && (
        <p id={`${id}-help`} className="text-[13px] text-muted">
          {help}
        </p>
      )}
    </div>
  );
}
