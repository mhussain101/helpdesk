// Every form field's look, in one place (#223, docs/DESIGN.md "Forms"): FieldLayout puts the label, the box, and the help
// or error under it; the constants above it decide the box's edge, fill, height and states. Each kind of field below, and
// the ones in phone-field.tsx and switch.tsx, draws only its own box. /components shows them all.
// Errors follow D61/D62: a red edge on the field and a message under it, no summary box. The field hides it once it is changed (#435).
import type { ComponentProps, ReactNode } from "react";
import { useFieldError, type FieldErrorProps } from "./use-field-error";

/** How high the box is: "page" outside the app and in side sheets, "app" on a form inside it, "menu" for a ticket's menus. On a phone the last two are 44 px. */
export type FieldSize = "page" | "app" | "menu";
export const heights: Record<FieldSize, string> = { page: "h-11.5", app: "h-10 max-md:h-11", menu: "h-9 max-md:h-11" };

const shape = "min-w-0 rounded-field text-base";
const errorEdge = "border-2 border-danger";
const plainEdge = "border-[1.5px] border-field-border";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";
// Browsers fade a field that is off; its muted text is already as light as can be read.
const unavailable = "disabled:bg-page disabled:text-muted disabled:opacity-100";

/** A box that is itself the input, select or textarea. note: in an internal note's colours. */
export const box = (error: ReactNode, note = false) =>
  `${shape} ${note ? "bg-note-fill" : "bg-surface"} text-ink ${focusRing} ${unavailable} ${
    error ? errorEdge : `${note ? "border-[1.5px] border-note-edge" : plainEdge} enabled:hover:border-muted`
  }`;

/** A box drawn round an input and something else, such as ".chatnow.help": it takes the input's states. */
const boxAround = (error: ReactNode) =>
  `${shape} bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text has-disabled:bg-page ${
    error ? errorEdge : `${plainEdge} hover:not-has-disabled:border-muted`
  }`;

/** A box drawn under an invisible list just before it (class "peer"), as the phone field's country: it takes the list's states. */
export const boxUnderPeer = `${shape} ${heights.page} ${plainEdge} bg-surface text-ink peer-enabled:peer-hover:border-muted peer-disabled:bg-page peer-disabled:text-muted peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-text`;

/** A checkbox or switch: `surface` when off, violet when on. */
export const tickBox = (error: ReactNode) =>
  `cursor-pointer appearance-none bg-surface checked:bg-accent ${focusRing} disabled:cursor-default ${unavailable} ${
    error ? errorEdge : `${plainEdge} checked:border-accent enabled:hover:border-muted disabled:border-field-border`
  }`;

export const labelClass = "text-sm font-semibold text-ink";

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-danger">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 4.5v4M8 11.2v.1" strokeLinecap="round" />
      </svg>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

/**
 * What the control says of the help or error FieldLayout draws for this ID. describedBy: the ID of anything else that
 * describes it, such as the password rules.
 */
export function describe({ id, error, hint, describedBy }: { id: string; error?: ReactNode; hint?: ReactNode; describedBy?: string }) {
  const message = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [describedBy, message].filter(Boolean).join(" ") || undefined,
  };
}

/**
 * Where the label goes. above: over the box. after: to the right of a checkbox or switch, and pressing it ticks the box.
 * before: to the left in `muted`, for a ticket's menus, and above on a phone. across: the same, but on a phone the box
 * goes to the far right. hidden: for screen readers only.
 */
type LabelPlace = "above" | "after" | "before" | "across" | "hidden";

/** The label, the box (children) and the help or error under it, the same for every field. */
export function FieldLayout({
  id,
  label,
  place = "above",
  group = false,
  beside,
  error,
  listen,
  hint,
  live = false,
  keepsLine = live,
  children,
}: {
  /** The control's ID. The help and error take theirs from it: see describe(). */
  id: string;
  label: string;
  place?: LabelPlace;
  /** Two controls under one label, as in the phone field: a fieldset and its legend. */
  group?: boolean;
  /** On the label's row, to its right: the "Available" pill, "Optional", or a switch's "· On". */
  beside?: ReactNode;
  /** useFieldError's, as is `listen`, which hears that the field was changed. */
  error: ReactNode;
  listen: ReturnType<typeof useFieldError>["listen"];
  hint?: ReactNode;
  /** The message changes as the person types: screen readers announce it. */
  live?: boolean;
  /** The message's place, and the 6 px over it, stay while it is empty. */
  keepsLine?: boolean;
  children: ReactNode;
}) {
  const message = (keepsLine || hint || error) && (
    <div aria-live={live ? "polite" : undefined}>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-[13px] text-muted [overflow-wrap:anywhere]">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );

  if (group) {
    return (
      <fieldset {...listen} className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 flex w-full items-baseline justify-between gap-2">
          <span className={labelClass}>{label}</span>
          {beside}
        </legend>
        {children}
        {message}
      </fieldset>
    );
  }

  if (place === "after") {
    return (
      <div {...listen} className="flex flex-col">
        <label htmlFor={id} className="group flex min-h-11 cursor-pointer items-center gap-3 self-start has-disabled:cursor-default">
          {children}
          <span className="min-w-0 text-[15px] text-ink [overflow-wrap:anywhere] group-has-disabled:text-muted">
            <span id={`${id}-label`}>{label}</span> {beside}
          </span>
        </label>
        {message}
      </div>
    );
  }

  if (place === "before" || place === "across") {
    const row = place === "before" ? "flex-col gap-1.5 md:flex-row md:items-center md:gap-2" : "items-center gap-2 max-md:justify-between";
    return (
      <div {...listen} className={`flex flex-col gap-1.5 ${place === "across" ? "max-md:w-full" : ""}`}>
        <div className={`flex ${row}`}>
          <label htmlFor={id} className="text-sm text-muted">
            {label}
          </label>
          {children}
        </div>
        {message}
      </div>
    );
  }

  const name = (
    <label htmlFor={id} className={place === "hidden" ? "sr-only" : labelClass}>
      {label}
    </label>
  );
  return (
    <div {...listen} className={`relative flex flex-col ${place === "hidden" ? "gap-2.5" : "gap-1.5"}`}>
      {beside ? (
        <div className="flex min-h-6 items-center justify-between gap-2">
          {name}
          {beside}
        </div>
      ) : (
        name
      )}
      {children}
      {message}
    </div>
  );
}

/** What every field takes. */
type Shared = {
  label: string;
  name: string;
  /** Its own ID, for a form that can share the page with another one that has a field of this name; else its name. */
  id?: string;
  /** Help under the field, which an error takes the place of. */
  hint?: ReactNode;
} & FieldErrorProps;

/** One line of text. */
export function Field({
  label,
  name,
  id = name,
  error: given,
  answer,
  hint,
  fieldSize = "page",
  suffix,
  ghost,
  live,
  badge,
  "aria-describedby": describedBy,
  ...input
}: Shared & {
  fieldSize?: FieldSize;
  /**
   * Text at the end of the box, e.g. ".chatnow.help" after a workspace address (#50): what is typed is semibold
   * and cut off before it, never under it.
   */
  suffix?: string;
  /** Shown at the right of the label row, e.g. the "Available" pill. */
  badge?: ReactNode;
  /** Grey text drawn after what is typed, e.g. the rest of "gmail.com" (#46). Hidden from screen readers. */
  ghost?: string;
  /** The message under the field changes as the person types: screen readers announce it. */
  live?: boolean;
} & ComponentProps<"input">) {
  const { error, listen } = useFieldError({ error: given, answer });
  let control = (
    <input
      id={id}
      name={name}
      {...describe({ id, error, hint, describedBy })}
      className={
        suffix
          ? "h-full min-w-0 flex-1 bg-transparent text-base font-semibold text-ink outline-none disabled:text-muted disabled:opacity-100"
          : `${box(error)} ${heights[fieldSize]} px-4 ${ghost !== undefined ? "w-full" : ""}`
      }
      {...input}
    />
  );
  if (suffix) {
    // The edge and focus ring sit on the box around both, so the suffix reads as part of the field.
    control = (
      <div className={`flex items-center gap-0.5 px-4 ${heights[fieldSize]} ${boxAround(error)}`}>
        {control}
        <span className="shrink-0 text-base text-muted">{suffix}</span>
      </div>
    );
  }
  if (ghost !== undefined) {
    // Laid over the box at the same inset, padding and size: what is typed drawn invisibly, then the ghost in grey.
    control = (
      <div className="relative flex">
        {control}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute flex items-center overflow-hidden px-4 text-base whitespace-pre ${
            error ? "inset-0.5" : "inset-[1.5px]"
          }`}
        >
          <span className="invisible">{input.value}</span>
          <span className="text-muted">{ghost}</span>
        </div>
      </div>
    );
  }
  return (
    <FieldLayout id={id} label={label} beside={badge} error={error} listen={listen} hint={hint} live={live} keepsLine>
      {control}
    </FieldLayout>
  );
}

/** One date with no time, picked in the browser's own calendar or typed. Its value is YYYY-MM-DD; the browser decides the order it is shown in. */
export function DateField({
  label,
  name,
  id = name,
  error: given,
  answer,
  hint,
  fieldSize = "page",
  "aria-describedby": describedBy,
  ...input
}: Shared & { fieldSize?: FieldSize } & Omit<ComponentProps<"input">, "type">) {
  const { error, listen } = useFieldError({ error: given, answer });
  return (
    <FieldLayout id={id} label={label} error={error} listen={listen} hint={hint}>
      <input
        id={id}
        name={name}
        {...describe({ id, error, hint, describedBy })}
        // Safari on an iPhone otherwise draws its own grey button, as wide as the date and with the date in the middle.
        className={`${box(error)} ${heights[fieldSize]} w-full appearance-none px-4 [&::-webkit-date-and-time-value]:text-left`}
        {...input}
        type="date"
      />
    </FieldLayout>
  );
}

/**
 * A box for longer text, such as a customer's message. look: "reply" and "note" are the composer's, whose label is for screen
 * readers only. dropping: files are being dragged over it (#195), so it has the ring it has with the cursor in it.
 */
export function TextAreaField({
  label,
  name,
  id = name,
  error: given,
  answer,
  hint,
  look = "box",
  dropping = false,
  "aria-describedby": describedBy,
  ...textarea
}: Shared & { look?: "box" | "reply" | "note"; dropping?: boolean } & ComponentProps<"textarea">) {
  const { error, listen } = useFieldError({ error: given, answer });
  return (
    <FieldLayout id={id} label={label} place={look === "box" ? "above" : "hidden"} error={error} listen={listen} hint={hint}>
      <textarea
        id={id}
        name={name}
        {...describe({ id, error, hint, describedBy })}
        className={`${box(error, look === "note")} ${look === "box" ? "min-h-36 resize-y" : "h-24 resize-none"} ${dropping ? "outline-2 outline-offset-2 outline-accent-text" : ""} px-4 py-2.5 leading-normal`}
        {...textarea}
      />
    </FieldLayout>
  );
}

type SelectOption = { value: string; label: string };

/**
 * A list to pick from.
 * options: value and the text shown, or groups of them under a heading ({ label, options }).
 * placeholder: shown while nothing is chosen (value ""); it can't be picked back once something is.
 * labelPlace: for a menu, whose label is to its left.
 */
export function SelectField({
  label,
  name,
  id = name,
  error: given,
  answer,
  hint,
  fieldSize = "page",
  labelPlace = "above",
  options,
  placeholder,
  "aria-describedby": describedBy,
  ...select
}: Shared & {
  fieldSize?: FieldSize;
  labelPlace?: "above" | "before" | "across";
  placeholder?: string;
  options: (SelectOption | { label: string; options: SelectOption[] })[];
} & ComponentProps<"select">) {
  const { error, listen } = useFieldError({ error: given, answer });
  const menu = fieldSize === "menu";
  return (
    <FieldLayout id={id} label={label} place={labelPlace} error={error} listen={listen} hint={hint}>
      <div className="relative">
        <select
          id={id}
          name={name}
          {...describe({ id, error, hint, describedBy })}
          className={`peer w-full appearance-none ${box(error)} ${heights[fieldSize]} ${menu ? "pr-10 pl-3 font-semibold md:w-auto" : "pr-11 pl-4"}`}
          {...select}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((item) =>
            "options" in item ? (
              <optgroup key={item.label} label={item.label}>
                {item.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ),
          )}
        </select>
        <Chevron className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink peer-disabled:text-muted ${menu ? "right-3.5" : "right-4"}`} />
      </div>
    </FieldLayout>
  );
}

/** The down arrow at the end of a list's box. */
export function Chevron({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`size-4 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A box to tick, with its label to the right. Its form sends "on", or nothing when it isn't ticked. */
export function CheckboxField({
  label,
  name,
  id = name,
  error: given,
  answer,
  hint,
  "aria-describedby": describedBy,
  ...input
}: Shared & Omit<ComponentProps<"input">, "type">) {
  const { error, listen } = useFieldError({ error: given, answer });
  return (
    <FieldLayout id={id} label={label} place="after" error={error} listen={listen} hint={hint}>
      <span className="relative size-5 shrink-0">
        <input
          id={id}
          name={name}
          {...describe({ id, error, hint, describedBy })}
          className={`peer absolute inset-0 size-5 rounded-md ${tickBox(error)}`}
          {...input}
          type="checkbox"
        />
        <Tick className="top-1 left-1" />
      </span>
    </FieldLayout>
  );
}

/** The tick in a checkbox or switch (class "peer" just before it), shown while it is on. */
export function Tick({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`pointer-events-none absolute hidden size-3 text-white peer-checked:block peer-disabled:text-muted ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  );
}
