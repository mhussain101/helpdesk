// Small shared pieces in ChatNow's look (docs/DESIGN.md): colours come only from the tokens in globals.css.
// Errors follow D61/D62: a red edge on the field and a message under it, no summary box.
import Link from "next/link";
import type { ComponentProps, ReactNode, SelectHTMLAttributes } from "react";
import { Logo } from "./logo";

const fieldEdge = (error: ReactNode) => (error ? "border-2 border-danger" : "border-[1.5px] border-field-border");

export const fieldBox = (error: ReactNode) =>
  `h-11.5 min-w-0 rounded-field bg-surface px-4 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${fieldEdge(
    error,
  )}`;

/** On a form inside the app: its fields are 40 px high, 44 px on a phone (DESIGN "Shape and depth"). */
export const inAppFieldsClass =
  "[&_input]:h-10 max-md:[&_input]:h-11 [&_select]:h-10 max-md:[&_select]:h-11 [&_[data-suffixed]]:h-10 max-md:[&_[data-suffixed]]:h-11";

export const labelClass = "text-sm font-semibold text-ink";

/** A screen's one h1 inside the app (DESIGN "Type"): "Inbox", a customer's name, an open ticket's subject. */
export const pageTitleClass = "font-display text-2xl leading-tight font-bold tracking-[-0.02em] text-ink";

/** Links (and buttons that look like links, such as "Sign out"). */
export const linkClass =
  "font-semibold text-accent-text underline underline-offset-2 hover:text-accent-text-hover focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

/** A small text button inside the app, such as Edit or Cancel: 36 px high, 44 px on a phone. */
export const textButtonClass =
  "inline-flex h-9 items-center rounded-full px-2 text-sm leading-none font-semibold text-accent-text hover:text-accent-text-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text max-md:h-11";

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={linkClass} />;
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-danger">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 4.5v4M8 11.2v.1" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

export function Field({
  label,
  name,
  id = name,
  error,
  hint,
  suffix,
  ghost,
  live,
  badge,
  ...input
}: {
  label: string;
  name: string;
  /** Its own ID, for a form that can share the page with another one that has a field of this name; else its name. */
  id?: string;
  /** Usually words; may hold a link too, e.g. "Another customer has that email." with the way to that customer. */
  error?: ReactNode;
  hint?: ReactNode;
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
  const errorId = `${id}-error`;
  let box = (
    <input
      id={id}
      name={name}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={
        suffix
          ? "h-full min-w-0 flex-1 bg-transparent text-base font-semibold text-ink outline-none"
          : `${fieldBox(error)} ${ghost !== undefined ? "w-full" : ""}`
      }
      {...input}
    />
  );
  if (suffix) {
    // The edge and focus ring sit on the box around both, so the suffix reads as part of the field.
    box = (
      <div
        data-suffixed
        className={`flex h-11.5 items-center gap-0.5 rounded-field bg-surface px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text ${fieldEdge(
          error,
        )}`}
      >
        {box}
        <span className="shrink-0 text-base text-muted">{suffix}</span>
      </div>
    );
  }
  if (ghost !== undefined) {
    // Laid over the box at the same inset, padding and size: what is typed drawn invisibly, then the ghost in grey.
    box = (
      <div className="relative flex">
        {box}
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
    <div className="flex flex-col gap-1.5">
      {badge ? (
        <div className="flex min-h-6 items-center justify-between gap-2">
          <label htmlFor={id} className={labelClass}>
            {label}
          </label>
          {badge}
        </div>
      ) : (
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
      )}
      {box}
      <div aria-live={live ? "polite" : undefined}>
        {hint && !error && <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{hint}</p>}
        {error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    </div>
  );
}

/** A box for longer text, such as a customer's message, with the same label, edge, help and message as Field. */
export function TextAreaField({
  label,
  name,
  id = name,
  error,
  hint,
  ...textarea
}: { label: string; name: string; error?: ReactNode; hint?: ReactNode } & ComponentProps<"textarea">) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`${fieldBox(error)} h-auto min-h-36 resize-y py-2.5 leading-normal`}
        {...textarea}
      />
      {hint && !error && (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

type SelectOption = { value: string; label: string };

/**
 * A list to pick from, with the same label, edge, help and message as Field.
 * options: value and the text shown, or groups of them under a heading ({ label, options }).
 * placeholder: shown while nothing is chosen (value ""); it can't be picked back once something is.
 */
export function SelectField({
  label,
  name,
  id = name,
  error,
  hint,
  options,
  placeholder,
  ...select
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  placeholder?: string;
  options: (SelectOption | { label: string; options: SelectOption[] })[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`${fieldBox(error)} w-full appearance-none pr-11`}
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
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {hint && !error && (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

// The pill button. Label centred with flex at a fixed height; hover, pressed and keyboard focus as on the
// canvas "Button states" artboard. With reduced motion the 1 px move and the glow transition are dropped.
const pillShape = "inline-flex items-center justify-center rounded-full leading-none font-semibold whitespace-nowrap";
const pill = `${pillShape} h-12.5 px-6 text-base`;
/** The small app button (DESIGN "Shape and depth"): 36 px, in list and pane headers and for Previous and Next; 44 px on a phone. */
const smallPill = `${pillShape} h-9 px-4 text-sm max-md:h-11`;
/** The app's main button (DESIGN "Shape and depth"): 40 px, 44 px on a phone. */
const appPill = `${pillShape} h-10 px-5 text-sm max-md:h-11`;
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent-text";
const primaryLook = `${focusRing} bg-accent text-white transition-[background-color,box-shadow] hover:bg-accent-hover hover:shadow-glow active:translate-y-px active:bg-accent-pressed active:shadow-none motion-reduce:transition-none motion-reduce:hover:shadow-none motion-reduce:active:translate-y-0`;
const outlineLook = `${focusRing} border-[1.5px] border-accent-text text-accent-text hover:border-accent-text-hover hover:text-accent-text-hover`;
const primary = `${pill} ${primaryLook}`;
export const outlineButtonClass = `${pill} ${outlineLook}`;

/** A small button's classes, for a <button> or a link: the primary pill or the outline one. */
export const smallButtonClass = (variant: "primary" | "outline") => `${smallPill} ${variant === "primary" ? primaryLook : outlineLook}`;
const dangerLook = `${focusRing} border-[1.5px] border-danger text-danger hover:border-pill-taken-text hover:bg-pill-taken hover:text-pill-taken-text`;
/** Delete's outline (DESIGN "The open ticket"): the small button in `danger`; the red pill's colours under the pointer. */
export const dangerButtonClass = `${smallPill} ${dangerLook}`;
const rowPill = `${pillShape} h-8 px-3.5 text-sm max-md:h-11`;
/** A list row's outline button, such as Restore: 32 px, 44 px on a phone. */
export const rowButtonClass = `${rowPill} ${outlineLook}`;
/** The same in `danger`: Delete on a held message's row (#147), and Suspend customer (#185). */
export const rowDangerButtonClass = `${rowPill} ${dangerLook}`;
/** Sign in in a customer page's top bar (DESIGN "What customers see"): outline, 40 px, 44 px on a phone. */
export const barButtonClass = `${pillShape} h-10 px-5 text-sm max-md:h-11 ${outlineLook}`;
const busyLook = `${focusRing} cursor-default bg-busy text-white`;

/**
 * The form's one primary button. While its action runs (pending) it turns grey and says busyLabel
 * ("Creating workspace": the -ing form, no dots or spinner); a second press, or Enter in a field, does nothing.
 * inApp: 40 px and as wide as its words, as inside the app; on a phone 44 px and full width.
 * waiting: not available yet (e.g. "Send the email again" during its minute): grey and disabled, label unchanged.
 */
export function SubmitButton({
  pending,
  busyLabel,
  waiting = false,
  inApp = false,
  children,
}: {
  pending: boolean;
  busyLabel: string;
  inApp?: boolean;
  waiting?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={waiting}
      aria-disabled={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
      className={`${inApp ? `${appPill} w-full md:w-auto` : `${pill} w-full`} ${pending || waiting ? busyLook : primaryLook}`}
    >
      <span aria-live="polite">{pending ? busyLabel : children}</span>
    </button>
  );
}

/** A link that looks like a button: the primary pill, or the outline one for the other actions. */
export function ButtonLink({
  variant,
  className = "",
  ...link
}: { variant: "primary" | "outline"; className?: string } & ComponentProps<typeof Link>) {
  return <Link {...link} className={`${variant === "primary" ? primary : outlineButtonClass} ${className}`} />;
}

/**
 * A message at the top of a card: a confirmation (success), a refusal (danger), or plain information.
 * role: left out when it is drawn inside a live region that is always on the page.
 */
export function Notice({
  tone,
  role,
  children,
}: {
  tone: "success" | "danger" | "info";
  role?: "status" | "alert";
  children: ReactNode;
}) {
  const colours = { success: "border-success text-success", danger: "border-danger text-danger", info: "border-field-border text-ink" };
  return (
    <div role={role} className={`mb-5 rounded-field border px-4 py-3 text-sm ${colours[tone]}`}>
      {children}
    </div>
  );
}

/**
 * A pill (docs/DESIGN.md, Pills): fully rounded, 24 px high, 13 px semibold, an icon then a word, with a 1 px
 * outline in its text colour. "available" has a tick, "taken" an X, "suspended" (#185, in Taken's colours) a circle
 * with a bar; the word is what it says.
 */
export function Pill({ tone, children }: { tone: "available" | "taken" | "suspended"; children: ReactNode }) {
  const taken = "border-pill-taken-text bg-pill-taken text-pill-taken-text";
  const colours = {
    available: "border-pill-available-text bg-pill-available text-pill-available-text",
    taken,
    suspended: taken,
  };
  const icons = {
    available: "M4 10.5l4 4 8-9",
    taken: "M5.5 5.5l9 9M14.5 5.5l-9 9",
    suspended: "M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15zM6 10h8",
  };
  return (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[13px] leading-none font-semibold ${colours[tone]}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={icons[tone]} />
      </svg>
      {children}
    </span>
  );
}

/** A strip across the very top of a page, for plain information about the whole page (docs/DESIGN.md, Layout). */
export function PageBanner({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="border-b border-field-border bg-surface px-4 py-2.5 text-sm text-ink">
      <p className="mx-auto flex max-w-115 items-start justify-center gap-1.5 text-center">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7.5v4M8 4.8v.1" strokeLinecap="round" />
        </svg>
        <span>{children}</span>
      </p>
    </div>
  );
}

/** The one page title of a screen: Space Grotesk, 30 px on a phone, 44 px from 768 px wide. */
export function PageTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h1 className={`font-display text-[30px] leading-[1.1] font-bold tracking-[-0.02em] text-ink md:text-[44px] ${className}`}>
      {children}
    </h1>
  );
}

/** A page outside the app: the logo, the centred title, then one centred card. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8 md:py-14">
      <Logo />
      <PageTitle className="mt-8 mb-6 text-center md:mb-7">{title}</PageTitle>
      <Card>{children}</Card>
    </main>
  );
}

/** The one thing to notice in a sentence, such as an address or a reference, in semibold; a long one wraps anywhere. */
export function Strong({ children }: { children: ReactNode }) {
  return <span className="font-semibold [overflow-wrap:anywhere]">{children}</span>;
}

/** A card alone on a page (460 px): a soft shadow in light mode, a 1 px card-edge border in dark. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`w-full max-w-115 rounded-card-phone border border-card-edge bg-surface p-5 text-ink shadow-(--card-shadow) md:rounded-card md:p-8 ${className}`}
    >
      {children}
    </div>
  );
}
