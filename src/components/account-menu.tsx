"use client";
// The avatar menu (#80, docs/DESIGN.md "Rail and avatar menu"): who you are, your workspace, "Your details" (#81),
// "Your recent sign-ins" and "Sign out". On a phone the same menu opens from More in the bottom bar, with Settings
// (#140) first for the owner, as there is no rail to hold its cog. A WAI-ARIA menu button: Enter, Space or
// the arrows open it on an item, the arrows, Home and End move, Escape and Tab close it, and focus returns to the
// button that opened it (./menu.ts).
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/features/auth/actions";
import { Form } from "./form";
import { Icon } from "./icon";
import { useMenu } from "./menu";
import { useOpenDetails } from "./your-details";

export type AccountMenuProps = {
  initials: string;
  name: string;
  email: string;
  workspaceName: string;
  /** The workspace's address, e.g. acme.chatnow.help. */
  address: string;
  /** Whether they have Settings (#140). */
  hasSettings: boolean;
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

/** inSettings: a Settings page is open; only More, which holds Settings, needs it. */
export function AccountMenu({ trigger, inSettings = false, ...person }: AccountMenuProps & { trigger: "avatar" | "more"; inSettings?: boolean }) {
  const { open, close, box, buttonProps, menuProps } = useMenu();
  const openDetails = useOpenDetails();

  const itemClass = `flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${focusRing} max-md:h-11`;

  return (
    <div ref={box} className="relative">
      <button
        {...buttonProps}
        aria-label={trigger === "avatar" ? `Your account: ${person.name}` : undefined}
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
            {...menuProps}
            aria-label="Your account"
            className="flex flex-col gap-0.5 border-t border-line pt-2"
          >
            {trigger === "more" && person.hasSettings && (
              <MenuItem>
                <Link
                  href="/settings"
                  role="menuitem"
                  tabIndex={-1}
                  aria-current={inSettings ? "page" : undefined}
                  className={`${itemClass} ${inSettings ? "bg-selected-row shadow-[inset_3px_0_0_var(--color-accent-text)]" : ""}`}
                  onClick={() => close(false)}
                >
                  Settings
                </Link>
              </MenuItem>
            )}
            <MenuItem>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={itemClass}
                onClick={() => {
                  close(false);
                  openDetails(buttonProps.ref.current);
                }}
              >
                Your details
              </button>
            </MenuItem>
            <MenuItem>
              <Link href="/recent-sign-ins" role="menuitem" tabIndex={-1} className={itemClass} onClick={() => close(false)}>
                Your recent sign-ins
              </Link>
            </MenuItem>
            <MenuItem>
              <Form action={signOutAction} answer="no-refusals">
                <button type="submit" role="menuitem" tabIndex={-1} className={itemClass}>
                  Sign out
                </button>
              </Form>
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
