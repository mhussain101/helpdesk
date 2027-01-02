"use client";
// A signed-in customer's menu (#479, docs/DESIGN.md "The portal"), at the top right of every customer page: who they are, "My requests"
// (#518), "Profile" (#528) and "Sign out". The keys work as in the avatar menu (./menu.ts).
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { Form } from "./form";
import { useMenu } from "./menu";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";
const rowClass = `flex h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${focusRing}`;

const pages = [
  { href: "/portal", label: "My requests" },
  { href: "/portal/profile", label: "Profile" },
];

export function CustomerMenu({ name, initials, email, signOut }: Pick<SignedInCustomer, "name" | "initials" | "email"> & { signOut: () => Promise<void> }) {
  const { open, close, box, buttonProps, menuProps } = useMenu();
  const path = usePathname();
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
          <ul {...menuProps} aria-label="Your menu" className="flex flex-col gap-0.5 border-t border-line pt-2">
            {pages.map(({ href, label }) => (
              <li key={href} role="none">
                <Link
                  href={href}
                  role="menuitem"
                  tabIndex={-1}
                  aria-current={path === href ? "page" : undefined}
                  className={`${rowClass} ${path === href ? "bg-selected-row" : ""}`}
                  onClick={() => close(false)}
                >
                  {label}
                </Link>
              </li>
            ))}
            <li role="none">
              <Form action={signOut} answer="no-refusals">
                <button type="submit" role="menuitem" tabIndex={-1} className={rowClass}>
                  Sign out
                </button>
              </Form>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
