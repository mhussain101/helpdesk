"use client";
// A signed-in customer's menu (#479, docs/DESIGN.md "The portal"), at the top right of every customer page: who they are, and "Sign out".
// The keys work as in the avatar menu (./menu.ts).
import { signOutCustomerAction } from "@/features/customer-logins/actions";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { useMenu } from "./menu";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

export function CustomerMenu({ name, initials, email }: Pick<SignedInCustomer, "name" | "initials" | "email">) {
  const { open, box, buttonProps, menuProps } = useMenu();
  return (
    <div ref={box} className="relative ml-auto shrink-0">
      <button
        {...buttonProps}
        aria-label={`Your menu: ${name}`}
        className={`inline-flex size-11 items-center justify-center rounded-full border-[1.5px] border-accent-text bg-pill-new text-sm leading-none font-bold text-pill-new-text ${focusRing}`}
      >
        <span aria-hidden="true">{initials}</span>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-20 mt-2 flex w-55 flex-col rounded-xl border border-line bg-surface p-2 shadow-(--float-shadow)">
          <div className="flex flex-col gap-0.5 px-3 pt-2 pb-3">
            <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{name}</p>
            <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{email}</p>
          </div>
          <ul {...menuProps} aria-label="Your menu" className="border-t border-line pt-2">
            <li role="none">
              <form action={signOutCustomerAction}>
                <button
                  type="submit"
                  role="menuitem"
                  tabIndex={-1}
                  className={`flex h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${focusRing}`}
                >
                  Sign out
                </button>
              </form>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
