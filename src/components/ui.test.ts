// The one button component (#224, docs/DESIGN.md "Buttons"): what each state tells a screen reader, and that a busy or
// unavailable button does nothing. Its looks are on /components.
import { createElement, type ComponentProps, type MouseEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button, ButtonLink, SubmitButton } from "./ui";

const looks = ["primary", "outline", "danger", "text"] as const;
type ButtonProps = ComponentProps<typeof Button>;

const html = (props: ButtonProps) => renderToStaticMarkup(createElement(Button, props));
const words = (page: string) => page.replace(/<[^>]*>/g, "");

/** Presses the button as the browser would, by mouse, or by Enter in one of its form's fields. */
function press(props: ButtonProps) {
  const event = { preventDefault: vi.fn() };
  Button(props).props.onClick(event as unknown as MouseEvent<HTMLButtonElement>);
  return event;
}

describe.each(looks)("a %s button", (look) => {
  const shared = { look, busyLabel: "Saving", children: "Save changes" };

  it("runs its action when pressed", () => {
    const onClick = vi.fn();
    const event = press({ ...shared, onClick });
    expect(onClick).toHaveBeenCalledOnce();
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(words(html(shared))).toBe("Save changes");
    expect(html(shared)).not.toMatch(/disabled=/);
  });

  it("while busy says its busy label politely, and a press does nothing", () => {
    const onClick = vi.fn();
    const event = press({ ...shared, busy: true, onClick });
    expect(onClick).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    const page = html({ ...shared, busy: true });
    expect(page).toContain('aria-disabled="true"');
    expect(page).toContain('<span aria-live="polite">Saving</span>');
  });

  it("is disabled while unavailable, its label unchanged", () => {
    const page = html({ ...shared, unavailable: true });
    expect(page).toMatch(/ disabled=""/);
    expect(words(page)).toBe("Save changes");
  });
});

it("a button submits its form only when told to", () => {
  expect(html({ look: "outline" })).toContain('type="button"');
  expect(html({ look: "outline", type: "submit" })).toContain('type="submit"');
});

it("SubmitButton submits, and says its busy label while pending", () => {
  const page = renderToStaticMarkup(SubmitButton({ pending: true, busyLabel: "Saving", children: "Save changes" }));
  expect(page).toContain('type="submit"');
  expect(page).toContain('aria-disabled="true"');
  expect(words(page)).toBe("Saving");
});

it("ButtonLink is a link with the button's look", () => {
  const link = renderToStaticMarkup(createElement(ButtonLink, { look: "outline", size: "small", href: "/inbox" }, "Next"));
  const button = html({ look: "outline", size: "small" });
  const classes = (page: string) => page.match(/ class="([^"]*)"/)![1].trim();
  expect(link).toMatch(/^<a /);
  expect(classes(link)).toBe(classes(button));
});
