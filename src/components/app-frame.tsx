// The app's frame (#80, docs/DESIGN.md "The app (Release 2)"): the 72 px rail on the left from 768 px, or the 64 px
// bottom bar on a phone, around the panes. The rail holds the ChatNow mark, one icon link per area that exists, and
// the owner's Settings cog (#140) above the avatar menu; on a phone, More holds the cog and the avatar menu's items.
// "Your details" (#81) opens from that menu.
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu, type AccountMenuProps } from "./account-menu";
import type { DetailsValues } from "@/features/your-details/actions";
import { phoneCountries } from "@/lib/phone";
import { Icon } from "./icon";
import { smallButtonClass } from "./ui";
import { YourDetails } from "./your-details";

const inboxIcon = "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z";
export const customersIcon =
  "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7";

const settingsIcon =
  "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.88 1.2V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-2.91-1.21l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0-1.2-2.88H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.3 7.08l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 2.88 1.2l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0 1.2 2.88H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z";

/** The areas of the app (DESIGN "Rail and avatar menu"): only those that exist. Settings (#140) sits apart from them. */
type Area = "inbox" | "customers" | "settings";

const areas: { area: Area; label: string; href: string; icon: string }[] = [
  { area: "inbox", label: "Inbox", href: "/inbox", icon: inboxIcon },
  { area: "customers", label: "Customers", href: "/customers", icon: customersIcon },
];

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

export function AppFrame({
  current,
  account,
  details,
  children,
}: {
  current: Area;
  account: AccountMenuProps;
  /** What "Your details" opens with (src/features/app-frame/frame-account.ts). */
  details: DetailsValues;
  children: ReactNode;
}) {
  return (
    <YourDetails details={details} countries={phoneCountries()}>
      <Frame current={current} account={account}>
        {children}
      </Frame>
    </YourDetails>
  );
}

function Frame({ current, account, children }: { current: Area; account: AccountMenuProps; children: ReactNode }) {
  // --app-height: the height left above a phone's keyboard while the composer is typed in (composer.tsx).
  return (
    <div className="flex h-(--app-height,100dvh) flex-col overflow-hidden bg-page md:flex-row">
      <nav
        aria-label="Main"
        className="hidden w-18 shrink-0 flex-col items-center gap-5 border-r border-line bg-surface py-4 md:flex"
      >
        <svg role="img" aria-label="ChatNow" viewBox="0 0 32 32" className="size-8">
          <circle cx="16" cy="16" r="16" className="fill-accent-text" />
          <path
            d="M10 13.5c0-2 1.6-3.5 3.6-3.5h4.8c2 0 3.6 1.5 3.6 3.5v3c0 2-1.6 3.5-3.6 3.5H15l-3.5 2.5V19.6c-.9-.6-1.5-1.7-1.5-3.1z"
            className="fill-surface"
          />
        </svg>
        <ul className="flex flex-col gap-2">
          {areas.map(({ area, label, href, icon }) => (
            <li key={area}>
              <RailLink label={label} href={href} icon={icon} current={area === current} />
            </li>
          ))}
        </ul>
        <span className="flex-1" />
        {account.hasSettings && <RailLink label="Settings" href="/settings" icon={settingsIcon} current={current === "settings"} />}
        <AccountMenu trigger="avatar" inSettings={current === "settings"} {...account} />
      </nav>
      <div className="flex min-h-0 flex-1 md:gap-4 md:p-4">{children}</div>
      <nav aria-label="Main" className="flex h-16 shrink-0 border-t border-line bg-surface px-2 py-1 md:hidden">
        {areas.map(({ area, label, href, icon }) => (
          <Link
            key={area}
            href={href}
            aria-current={area === current ? "page" : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs ${
              area === current ? "font-bold text-accent-text" : "font-medium text-muted"
            } ${focusRing}`}
          >
            <span
              className={`inline-flex h-7 w-12 items-center justify-center rounded-full ${area === current ? "bg-selected-row" : ""}`}
            >
              <Icon path={icon} />
            </span>
            {label}
          </Link>
        ))}
        <div className="flex-1">
          <AccountMenu trigger="more" inSettings={current === "settings"} {...account} />
        </div>
      </nav>
    </div>
  );
}

/** One icon link in the rail, with its tooltip. */
function RailLink({ label, href, icon, current }: { label: string; href: string; icon: string; current: boolean }) {
  return (
    <div className="group relative">
      <Link
        href={href}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        className={`flex size-11 items-center justify-center rounded-xl ${
          current ? "bg-selected-row text-accent-text shadow-[inset_3px_0_0_var(--color-accent-text)]" : "text-muted hover:text-ink"
        } ${focusRing}`}
      >
        <Icon path={icon} />
      </Link>
      {/* The tooltip: shown on hover and on keyboard focus; the link's own label is what screen readers hear. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-full z-10 ml-3 hidden -translate-y-1/2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] font-semibold whitespace-nowrap text-ink shadow-(--float-shadow) group-hover:block group-has-focus-visible:block"
      >
        {label}
      </span>
    </div>
  );
}

/**
 * One pane: a flat card from 768 px; on a phone it fills the screen. list: the 380 px list pane. main: the open item.
 * panel: the 300 px customer panel, only from 1280 px (#88). menu: Settings' 260 px menu, in the list's place (#140).
 * From 1024 px both show. Under 1024 px one shows at a time beside the rail: the list, or the main pane once an item
 * is open (itemOpen, e.g. a customer's page).
 */
export function Pane({
  kind,
  label,
  itemOpen = false,
  children,
}: {
  kind: "list" | "main" | "panel" | "menu";
  label: string;
  itemOpen?: boolean;
  children: ReactNode;
}) {
  const widths =
    kind === "panel"
      ? "hidden xl:flex xl:w-75 xl:shrink-0"
      : kind === "list" || kind === "menu"
      ? `${itemOpen ? "hidden lg:flex" : "w-full"} lg:shrink-0 ${kind === "menu" ? "lg:w-65" : "lg:w-95"}`
      : itemOpen
        ? "min-w-0 flex-1 lg:min-w-115"
        : "hidden min-w-115 flex-1 lg:flex";
  return (
    <section
      aria-label={label}
      className={`flex min-h-0 flex-col overflow-hidden bg-surface md:rounded-2xl md:border md:border-line ${widths}`}
    >
      {children}
    </section>
  );
}

/**
 * An empty pane's message: a line in 16 px semibold, a second in 14 px muted, and at most one button, centred
 * (DESIGN "Empty states").
 */
export function EmptyState({
  icon = inboxIcon,
  title,
  action,
  children,
}: {
  icon?: string;
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-8 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-pill-new text-pill-new-text">
        <Icon path={icon} />
      </span>
      <p className="max-w-full text-base font-semibold text-ink [overflow-wrap:anywhere]">{title}</p>
      {children && <p className="max-w-70 text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * A list pane's footer (DESIGN "The list pane"): "1–50 of 64", with Previous and Next shown only when they go
 * somewhere. previous, next: where each goes, or null. children: a sentence in place of the count (Deleted tickets).
 */
export function ListFooter({
  from,
  to,
  total,
  previous,
  next,
  children,
}: {
  from: number;
  to: number;
  total: number;
  previous: string | null;
  next: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-2.5">
      <p className="text-[13px] text-muted">
        {children ?? (
          <>
            {from}–{to} of {total}
          </>
        )}
      </p>
      <div className="flex shrink-0 gap-2">
        {previous && (
          <Link href={previous} className={smallButtonClass("outline")}>
            Previous
          </Link>
        )}
        {next && (
          <Link href={next} className={smallButtonClass("outline")}>
            Next
          </Link>
        )}
      </div>
    </div>
  );
}
