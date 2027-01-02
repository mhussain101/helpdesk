"use client";
// The search box in the list header of Inbox and Customers (#91, docs/DESIGN.md "Search"), and of a customer's My requests (#520). Results show as you type:
// after a short pause the search goes in the URL (?q=), beside whatever else is there, and the page draws the results
// in place of the list. Enter searches at once. "Clear search", or emptying the box, takes it out of the URL again, so
// the list comes back as it was. For staff, Ctrl K, or ⌘K on Apple's devices, goes to the box.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LONGEST_SEARCH, searchText } from "@/features/search/search-text";
import { heights } from "./fields";
import { Form } from "./form";
import { Icon } from "./icon";

const PAUSE_MS = 250;

const never = () => () => {};
/** "⌘K" on a Mac, iPhone or iPad, else "Ctrl K", which is also what the server draws. */
const useShortcut = () =>
  useSyncExternalStore(
    never,
    () => (/mac|iphone|ipad/i.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  );

const BOXES = {
  staff: { label: "Search tickets and customers", hasShortcut: true, look: `${heights.app} pl-3 text-sm max-md:text-base` },
  customer: { label: "Search your requests", hasShortcut: false, look: `${heights.page} pl-4 text-base` },
};

/**
 * value: the search in the URL, "" for none. by: whose page it is on; only staff have the shortcut.
 * onSearch: puts a search in the URL, for a page that has something else to keep with it.
 */
export function SearchBox({ value, by = "staff", onSearch }: { value: string; by?: keyof typeof BOXES; onSearch?: (q: string, how: "push" | "replace") => void }) {
  const { label, hasShortcut, look } = BOXES[by];
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shortcut = useShortcut();
  const [text, setText] = useState(value);
  // The searches this box has asked for that the URL doesn't show yet. As they arrive, what has been typed since
  // stays; a search that comes from anywhere else (Back, a link) is put in the box.
  const [sent, setSent] = useState<string[]>([]);
  const [inUrl, setInUrl] = useState(value);
  if (value !== inUrl) {
    setInUrl(value);
    setSent(sent.slice(sent.indexOf(value) + 1));
    if (!sent.includes(value)) {
      setSent([]);
      setText(value);
    }
  } else if (sent.length && sent.at(-1) === value) setSent([]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!hasShortcut) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      // Not on screen: an open ticket fills a narrow window.
      if (!input.current?.checkVisibility()) return;
      event.preventDefault();
      input.current.focus();
      input.current.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hasShortcut]);

  /** Puts the search in the URL. The first one is a step Back returns from; changing it isn't another. */
  const run = (typed: string) => {
    clearTimeout(timer.current);
    const q = searchText(typed);
    if (q === (sent.at(-1) ?? value)) return;
    setSent([...sent, q]);
    const url = new URL(window.location.href);
    const how = url.searchParams.has("q") && q ? "replace" : "push";
    if (onSearch) return onSearch(q, how);
    if (q) url.searchParams.set("q", q);
    else url.searchParams.delete("q");
    router[how](`${url.pathname}${url.search}`, { scroll: false });
  };

  const change = (typed: string) => {
    setText(typed);
    clearTimeout(timer.current);
    if (searchText(typed)) timer.current = setTimeout(() => run(typed), PAUSE_MS);
    else run("");
  };

  return (
    <Form
      role="search"
      onSubmit={() => run(text)}
      answer="no-refusals"
      className={`flex items-center gap-2 rounded-field border-[1.5px] border-field-border bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text ${look}`}
    >
      <Icon path="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4" className="size-4.5 shrink-0 text-muted" />
      <input
        ref={input}
        type="search"
        name="q"
        aria-label={label}
        aria-keyshortcuts={hasShortcut ? "Control+K Meta+K" : undefined}
        placeholder={label}
        autoComplete="off"
        enterKeyHint="search"
        maxLength={LONGEST_SEARCH}
        value={text}
        onChange={(event) => change(event.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
        <button
          type="button"
          onClick={() => {
            change("");
            input.current?.focus();
          }}
          className="h-full shrink-0 rounded-field px-3 text-sm font-semibold text-accent-text hover:text-accent-text-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
        >
          Clear search
        </button>
      ) : (
        hasShortcut && (
          // A phone has no such keys.
          <kbd aria-hidden="true" className="shrink-0 pr-3 font-sans text-[13px] text-muted max-md:hidden">
            {shortcut}
          </kbd>
        )
      )}
    </Form>
  );
}
