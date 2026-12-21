// Small shared pieces in ChatNow's look (docs/DESIGN.md): colours come only from the tokens in globals.css.
// Errors follow D61/D62: a red edge on the field and a message under it, no summary box.
import Link from "next/link";
import type { ComponentProps, ReactNode, SelectHTMLAttributes } from "react";
import { Logo } from "./logo";

const fieldBox = (error: string | undefined) =>
  `h-11.5 min-w-0 rounded-field bg-surface px-4 text-base text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text ${
    error ? "border-2 border-danger" : "border-[1.5px] border-field-border"
  }`;

const labelClass = "text-sm font-semibold text-ink";

/** Links (and buttons that look like links, such as "Sign out"). */
export const linkClass =
  "font-semibold text-accent-text underline underline-offset-2 hover:text-accent-text-hover focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={linkClass} />;
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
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
  error,
  hint,
  suffix,
  ghost,
  live,
  ...input
}: {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  /** Text after the box, e.g. the domain after a workspace address. */
  suffix?: string;
  /** Grey text drawn after what is typed, e.g. the rest of "gmail.com" (#46). Hidden from screen readers. */
  ghost?: string;
  /** The message under the field changes as the person types: screen readers announce it. */
  live?: boolean;
} & ComponentProps<"input">) {
  const errorId = `${name}-error`;
  let box = (
    <input
      id={name}
      name={name}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className={`${fieldBox(error)} ${suffix ? "flex-1" : ""} ${ghost !== undefined ? "w-full" : ""}`}
      {...input}
    />
  );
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
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      {suffix ? (
        <div className="flex items-center gap-1.5">
          {box}
          <span className="text-muted">{suffix}</span>
        </div>
      ) : (
        box
      )}
      <div aria-live={live ? "polite" : undefined}>
        {hint && !error && <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{hint}</p>}
        {error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    </div>
  );
}

type SelectOption = { value: string; label: string };

/**
 * A list to pick from, with the same label, edge and message as Field.
 * options: value and the text shown, or groups of them under a heading ({ label, options }).
 * placeholder: shown while nothing is chosen (value ""); it can't be picked back once something is.
 */
export function SelectField({
  label,
  name,
  error,
  options,
  placeholder,
  ...select
}: {
  label: string;
  name: string;
  error?: string;
  placeholder?: string;
  options: (SelectOption | { label: string; options: SelectOption[] })[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <select
          id={name}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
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
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

// The pill button. Label centred with flex at a fixed height; hover, pressed and keyboard focus as on the
// canvas "Button states" artboard. With reduced motion the 1 px move and the glow transition are dropped.
const pill = "inline-flex h-12.5 items-center justify-center rounded-full px-6 text-base leading-none font-semibold whitespace-nowrap";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent-text";
const primary = `${pill} ${focusRing} bg-accent text-white transition-[background-color,box-shadow] hover:bg-accent-hover hover:shadow-glow active:translate-y-px active:bg-accent-pressed active:shadow-none motion-reduce:transition-none motion-reduce:hover:shadow-none motion-reduce:active:translate-y-0`;
const outline = `${pill} ${focusRing} border-[1.5px] border-accent-text text-accent-text hover:border-accent-text-hover hover:text-accent-text-hover`;
const busy = `${pill} ${focusRing} cursor-default bg-busy text-white`;

/**
 * The form's one primary button. While its action runs (pending) it turns grey and says busyLabel
 * ("Creating workspace": the -ing form, no dots or spinner); a second press, or Enter in a field, does nothing.
 * waiting: not available yet (e.g. "Send the email again" during its minute): grey and disabled, label unchanged.
 */
export function SubmitButton({
  pending,
  busyLabel,
  waiting = false,
  children,
}: {
  pending: boolean;
  busyLabel: string;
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
      className={`w-full ${pending || waiting ? busy : primary}`}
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
  return <Link {...link} className={`${variant === "primary" ? primary : outline} ${className}`} />;
}

/** A message at the top of a card: a confirmation (success), a refusal (danger), or plain information. */
export function Notice({
  tone,
  role,
  children,
}: {
  tone: "success" | "danger" | "info";
  role: "status" | "alert";
  children: ReactNode;
}) {
  const colours = { success: "border-success text-success", danger: "border-danger text-danger", info: "border-field-border text-ink" };
  return (
    <div role={role} className={`mb-5 rounded-field border px-4 py-3 text-sm ${colours[tone]}`}>
      {children}
    </div>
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
      <div className="w-full max-w-115 rounded-card-phone border border-card-edge bg-surface p-5 text-ink shadow-(--card-shadow) md:rounded-card md:p-8">
        {children}
      </div>
    </main>
  );
}
