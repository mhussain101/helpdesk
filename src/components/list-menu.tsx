"use client";
// A list's menu (#89, docs/DESIGN.md "The list pane"): the inbox's Status and Sort, and the status of a customer's My requests (#520). The
// button reads "Status: All" and is 36 px (44 px on a phone), or as high as a page's fields; each choice is a link, so the choice is in the URL, and the one
// chosen has a tick. A WAI-ARIA menu button like the avatar menu (./menu.ts); after a choice the focus is back on it.
import Link from "next/link";
import { Fragment } from "react";
import { heights, type FieldSize } from "./fields";
import { Icon } from "./icon";
import { useMenu } from "./menu";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

/** apart: a line above it sets it apart from the choices before it. */
export type ListMenuItem = { label: string; href: string; chosen: boolean; apart?: boolean };

/**
 * label: "Status". current: the chosen one's short name, "All". align: the edge of the button the menu hangs from.
 * size: "page" outside the app, where the menu is as wide as its button. onChoose: goes to the item at this place in the link's stead, but for
 * a new tab.
 */
export function ListMenu({
  label,
  current,
  items,
  align = "left",
  size = "menu",
  onChoose,
}: {
  label: string;
  current: string;
  items: ListMenuItem[];
  align?: "left" | "right";
  size?: Exclude<FieldSize, "app">;
  onChoose?: (index: number) => void;
}) {
  const page = size === "page";
  const { open, close, box, buttonProps, menuProps } = useMenu();
  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <button
        {...buttonProps}
        className={`flex ${heights[size]} w-full items-center justify-between gap-2 rounded-field border-[1.5px] border-field-border bg-surface font-semibold text-ink ${
          page ? "px-4 text-base" : "px-3 text-sm"
        } ${focusRing}`}
      >
        <span className="truncate">
          {label}: {current}
        </span>
        <Icon path="M6 9l6 6 6-6" className="size-4 shrink-0" />
      </button>
      {open && (
        <ul
          {...menuProps}
          aria-label={label}
          className={`absolute top-full z-20 mt-1 flex ${page ? "w-full" : "w-60"} flex-col gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-(--float-shadow) ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {items.map((item, index) => (
            <Fragment key={item.href}>
              {item.apart && <li role="separator" className="mx-1 my-1 border-t border-line" />}
              <li role="none">
                <Link
                  href={item.href}
                  role="menuitemradio"
                  aria-checked={item.chosen}
                  tabIndex={-1}
                  onClick={() => close(true)}
                  onNavigate={(event) => {
                    if (!onChoose) return;
                    event.preventDefault();
                    onChoose(index);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${
                    page ? "h-11 text-base" : "h-10 text-sm max-md:h-11"
                  } ${focusRing}`}
                >
                  {item.label}
                  {item.chosen && <Icon path="M5 12.5l4.5 4.5L19 7.5" className="size-4 shrink-0 text-accent-text" />}
                </Link>
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}
