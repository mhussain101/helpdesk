"use client";
// A WAI-ARIA menu button (#80), shared by the avatar menu, a customer's email menu (#83) and the inbox's Status and
// Sort menus (#89): Enter, Space or the
// arrows open it on an item, the arrows, Home and End move, Escape and Tab close it with focus back on the button, and
// a press outside closes it.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

const items = (menu: HTMLUListElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]') ?? []);

/** Focuses the menu's item at this place, counting round from either end (-1 is the last). */
function focusItem(menu: HTMLUListElement | null, which: number) {
  const all = items(menu);
  all.at(which % all.length)?.focus();
}

export function useMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();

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

  return {
    open,
    close,
    box,
    buttonProps: {
      ref: button,
      type: "button" as const,
      "aria-haspopup": "menu" as const,
      "aria-expanded": open,
      "aria-controls": open ? menuId : undefined,
      onClick: () => (open ? close(false) : openAt(0)),
      onKeyDown: onButtonKey,
    },
    menuProps: { ref: menu, id: menuId, role: "menu", onKeyDown: onMenuKey },
  };
}
