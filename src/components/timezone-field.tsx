"use client";
// The workspace's timezone (D74), as sign-up (#8) and Settings (#140) ask for it: places grouped by region, each with
// its offset from UTC on the day the page was opened.
import { useSyncExternalStore } from "react";
import { isTimezone, timezoneGroups } from "@/features/auth/timezone";
import { SelectField, type FieldSize } from "./fields";
import type { FieldErrorProps } from "./use-field-error";

/** id: its own ID, else its name. fieldSize: how high it is, as SelectField. timezones: the IANA names to offer (timezoneList()). value: the one chosen, or "" for none yet. */
export function TimezoneField({
  id,
  fieldSize,
  timezones,
  value,
  onChange,
  error,
  answer,
  hint,
  disabled,
}: {
  id?: string;
  fieldSize?: FieldSize;
  timezones: string[];
  value: string;
  onChange: (timezone: string) => void;
  hint?: string;
  disabled?: boolean;
} & FieldErrorProps) {
  // Offsets only once in the browser: the page may be built in advance, and they change with summer time.
  const now = useSyncExternalStore(noSubscription, readPageOpened, () => null);
  // The browser may spell its timezone differently from the server's list (Asia/Kolkata, Asia/Calcutta): offer it too.
  const offered = !isTimezone(value) || timezones.includes(value) ? timezones : [value, ...timezones];
  return (
    <SelectField
      label="Timezone"
      name="timezone"
      id={id}
      fieldSize={fieldSize}
      required
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={timezoneGroups(offered, now)}
      placeholder="Choose a timezone"
      error={error}
      answer={answer}
      hint={hint}
    />
  );
}

// The day the page was opened never changes, so there is nothing to subscribe to.
const noSubscription = () => () => {};
let pageOpened: Date | undefined;
const readPageOpened = () => (pageOpened ??= new Date());
