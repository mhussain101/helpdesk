"use client";
// The avatar menu (#80, docs/DESIGN.md "Rail and avatar menu"): who you are, your workspace, "Your details" (#81),
// "Your recent sign-ins" and "Sign out". On a phone the same menu opens from More in the bottom bar. A WAI-ARIA menu button: Enter, Space or
// the arrows open it on an item, the arrows, Home and End move, Escape and Tab close it, and focus returns to the
// button that opened it.
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { signOutAction } from "@/features/auth/actions";
import { Icon } from "./icon";
import { useOpenDetails } from "./your-details";

export type AccountMenuProps = {
  initials: string;
  name: string;
  email: string;
  workspaceName: string;
  /** The workspace's address, e.g. acme.chatnow.help. */
  address: string;
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

const items = (menu: HTMLUListElement | null) => Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

/** Focuses the menu's item at this place, counting round from either end (-1 is the last). */
function focusItem(menu: HTMLUListElement | null, which: number) {
  const all = items(menu);
  all.at(which % all.length)?.focus();
}

export function AccountMenu({ trigger, ...person }: AccountMenuProps & { trigger: "avatar" | "more" }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const openDetails = useOpenDetails();

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  // Opening by keyboard or click puts focus on the first item (or the last, with the up arrow).
  const [focusOnOpen, setFocusOnOpen] = useState(0);
  const openAt = (which: number) => {
    setFocusOnOpen(which);
    setOpen(true);
  };

  useEffect(() => {
    if (open) focusItem(menu.current, focusOnOpen);
  }, [open, focusOnOpen]);

  // A press outside the menu closes it.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const onButtonKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") openAt(0);
    else if (event.key === "ArrowUp") openAt(-1);
    else return;
    event.preventDefault();
  };

  const onMenuKey = (event: KeyboardEvent) => {
    const all = items(menu.current);
    const here = all.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") focusItem(menu.current, here + 1);
    else if (event.key === "ArrowUp") focusItem(menu.current, here - 1 + all.length);
    else if (event.key === "Home") focusItem(menu.current, 0);
    else if (event.key === "End") focusItem(menu.current, -1);
    // Tab closes it too, with focus back on the button (the items disappear with the menu).
    else if (event.key === "Escape" || event.key === "Tab") close(true);
    else return;
    event.preventDefault();
  };

  const itemClass = `flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${focusRing} max-md:h-11`;

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={trigger === "avatar" ? `Your account: ${person.name}` : undefined}
        onClick={() => (open ? close(false) : openAt(0))}
        onKeyDown={onButtonKey}
        className={
          trigger === "avatar"
            ? `inline-flex size-10 items-center justify-center rounded-full bg-pill-new text-sm leading-none font-bold text-pill-new-text ${focusRing}`
            : `flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium text-muted ${focusRing}`
        }
      >
        {trigger === "avatar" ? (
          <span aria-hidden="true">{person.initials}</span>
        ) : (
          <>
            <span className="inline-flex h-7 w-12 items-center justify-center rounded-full">
              <Icon path="M5 12h.01M12 12h.01M19 12h.01" />
            </span>
            More
          </>
        )}
      </button>
      {open && (
        <div
          className={`absolute z-20 flex w-72 flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-(--float-shadow) ${
            trigger === "avatar" ? "bottom-0 left-full ml-3" : "right-0 bottom-full mb-2"
          }`}
        >
          <div className="flex flex-col gap-0.5 px-3 pt-2 pb-3">
            <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{person.name}</p>
            <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{person.email}</p>
          </div>
          <div className="flex flex-col gap-0.5 border-t border-line px-3 pt-3 pb-3">
            <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{person.workspaceName}</p>
            <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{person.address}</p>
          </div>
          <ul
            ref={menu}
            id={menuId}
            role="menu"
            aria-label="Your account"
            onKeyDown={onMenuKey}
            className="flex flex-col gap-0.5 border-t border-line pt-2"
          >
            <MenuItem>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  openDetails(button.current);
                }}
              >
                Your details
              </button>
            </MenuItem>
            <MenuItem>
              <Link href="/recent-sign-ins" role="menuitem" tabIndex={-1} className={itemClass} onClick={() => setOpen(false)}>
                Your recent sign-ins
              </Link>
            </MenuItem>
            <MenuItem>
              <form action={signOutAction}>
                <button type="submit" role="menuitem" tabIndex={-1} className={itemClass}>
                  Sign out
                </button>
              </form>
            </MenuItem>
          </ul>
        </div>
      )}
    </div>
  );
}

function MenuItem({ children }: { children: ReactNode }) {
  return <li role="none">{children}</li>;
}
