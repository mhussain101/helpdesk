// Small shared pieces in ChatNow's look (docs/DESIGN.md): colours come only from the tokens in globals.css.
// Form fields are in fields.tsx.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "./logo";

/** A screen's one h1 inside the app (DESIGN "Type"): "Inbox", a customer's name, an open ticket's subject. */
export const pageTitleClass = "font-display text-2xl leading-tight font-bold tracking-[-0.02em] text-ink";

/** Links (and buttons that look like links, such as "Sign out"). */
export const linkClass =
  "font-semibold text-accent-text underline underline-offset-2 hover:text-accent-text-hover focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={linkClass} />;
}

// The button (#224, DESIGN "Buttons"): label centred with flex at a fixed height; mouse over, pressed and keyboard focus as
// on the canvas "Button states" artboard. With reduced motion the 1 px move and the glow transition are dropped.
const pillShape = "inline-flex items-center justify-center rounded-full leading-none font-semibold whitespace-nowrap";
const pillSizes = {
  /** 50 px: sign-up and the other single-card pages, and a side sheet's own buttons. */
  page: "h-12.5 px-6 text-base",
  /** 44 px: a button among a page's fields, such as Choose files. */
  field: "h-11 px-5 text-base",
  /** 40 px, 44 px on a phone: the app's main button. */
  app: "h-10 px-5 text-sm max-md:h-11",
  /** 36 px, 44 px on a phone: list and pane headers, Previous and Next. */
  small: "h-9 px-4 text-sm max-md:h-11",
  /** 32 px, 44 px on a phone: a list row's. */
  row: "h-8 px-3.5 text-sm max-md:h-11",
};
/** A text button has one size: 36 px, 44 px on a phone. */
const textShape = "inline-flex h-9 items-center justify-center rounded-full px-2 text-sm leading-none font-semibold max-md:h-11";

const pillFocus = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent-text";
const textFocus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";
const pressedMove = "active:translate-y-px motion-reduce:active:translate-y-0";
const looks = {
  primary: `bg-accent text-white transition-[background-color,box-shadow] hover:bg-accent-hover hover:shadow-glow active:bg-accent-pressed active:shadow-none motion-reduce:transition-none motion-reduce:hover:shadow-none ${pressedMove}`,
  outline: `border-[1.5px] border-accent-text text-accent-text hover:border-accent-text-hover hover:text-accent-text-hover active:border-accent-text-hover active:text-accent-text-hover ${pressedMove}`,
  danger: `border-[1.5px] border-danger text-danger hover:border-pill-taken-text hover:bg-pill-taken hover:text-pill-taken-text active:border-pill-taken-text active:bg-pill-taken active:text-pill-taken-text ${pressedMove}`,
  text: `text-accent-text hover:text-accent-text-hover active:text-accent-text-hover ${pressedMove}`,
};
/** Busy or unavailable. An outlined button keeps its edge, in the fill's grey, so it stays as wide. */
const offLooks = {
  primary: "cursor-default bg-busy text-white",
  outline: "cursor-default border-[1.5px] border-busy bg-busy text-white",
  danger: "cursor-default border-[1.5px] border-busy bg-busy text-white",
  text: "cursor-default text-muted",
};

/** look: one primary per card or area; danger for Delete and the like. size: "page" when left out; a text button has only one. */
type ButtonLook = { look: "primary" | "outline" | "danger"; size?: keyof typeof pillSizes } | { look: "text"; size?: never };

function buttonClass({ look, size = "page" }: ButtonLook, off: boolean, className: string) {
  const shape = look === "text" ? `${textShape} ${textFocus}` : `${pillShape} ${pillSizes[size]} ${pillFocus}`;
  return `${shape} ${off ? offLooks[look] : looks[look]} ${className}`;
}

/**
 * Every button with words. While its action runs (busy) it turns grey and says busyLabel ("Creating workspace": the -ing
 * form, no dots or spinner); a second press, or Enter in its form's fields, does nothing.
 * unavailable: it can't be pressed for now (e.g. "Send the email again" during its minute): grey and disabled, label unchanged.
 */
export function Button({
  look,
  size,
  busy = false,
  busyLabel,
  unavailable = false,
  type = "button",
  className = "",
  onClick,
  children,
  ...button
}: ButtonLook & { busy?: boolean; busyLabel?: string; unavailable?: boolean } & Omit<ComponentProps<"button">, "disabled">) {
  return (
    <button
      {...button}
      type={type}
      disabled={unavailable}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
      className={buttonClass({ look, size } as ButtonLook, busy || unavailable, className)}
    >
      {busyLabel === undefined ? children : <span aria-live="polite">{busy ? busyLabel : children}</span>}
    </button>
  );
}

/**
 * The form's one primary button. pending: its action is running, and it says busyLabel. waiting: not available yet.
 * inApp: 40 px and as wide as its words, as inside the app; on a phone 44 px and full width.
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
    <Button
      type="submit"
      look="primary"
      size={inApp ? "app" : "page"}
      busy={pending}
      busyLabel={busyLabel}
      unavailable={waiting}
      className={inApp ? "w-full md:w-auto" : "w-full"}
    >
      {children}
    </Button>
  );
}

/** A link that looks like a button. */
export function ButtonLink({ look, size, className = "", ...link }: ButtonLook & ComponentProps<typeof Link>) {
  return <Link {...link} className={buttonClass({ look, size } as ButtonLook, false, className)} />;
}

/** The same for an address that isn't a page, such as a file's: a plain link, so Next doesn't fetch it ahead. */
export function FileButtonLink({ look, size, className = "", ...link }: ButtonLook & ComponentProps<"a">) {
  return <a {...link} className={buttonClass({ look, size } as ButtonLook, false, className)} />;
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
 * with a bar, "unverified" (#205, in Solved's colours) a clock; the word is what it says.
 */
export function Pill({ tone, children }: { tone: keyof typeof pillIcons; children: ReactNode }) {
  const taken = "border-pill-taken-text bg-pill-taken text-pill-taken-text";
  const colours = {
    available: "border-pill-available-text bg-pill-available text-pill-available-text",
    taken,
    suspended: taken,
    unverified: "border-pill-solved-text bg-pill-solved text-pill-solved-text",
  };
  return (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[13px] leading-none font-semibold ${colours[tone]}`}>
      <PillIcon tone={tone} />
      {children}
    </span>
  );
}

const pillIcons = {
  available: "M4 10.5l4 4 8-9",
  taken: "M5.5 5.5l9 9M14.5 5.5l-9 9",
  suspended: "M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15zM6 10h8",
  unverified: "M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15zM10 6v4l2.5 1.5",
};

/** A pill's icon, also for the same word inside something else, such as a CC's chip (#192). */
export function PillIcon({ tone }: { tone: keyof typeof pillIcons }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={pillIcons[tone]} />
    </svg>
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

/**
 * The one page title of a screen: Space Grotesk, 30 px on a phone, 44 px from 768 px wide.
 * long: for one that runs longer than a page's name, such as a request's subject (#518): 26 px, then 36 px.
 */
export function PageTitle({ children, long = false, className = "" }: { children: ReactNode; long?: boolean; className?: string }) {
  return (
    <h1 className={`font-display leading-[1.1] font-bold tracking-[-0.02em] text-ink ${long ? "text-[26px] md:text-[36px]" : "text-[30px] md:text-[44px]"} ${className}`}>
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
