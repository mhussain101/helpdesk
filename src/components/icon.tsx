/** The areas of the app, in the rail, and in an empty pane. */
export const inboxIcon = "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z";
export const customersIcon =
  "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7";
export const settingsIcon =
  "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.88 1.2V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-2.91-1.21l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0-1.2-2.88H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.3 7.08l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 2.88 1.2l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0 1.2 2.88H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z";

/** The lock that marks an internal note, in the composer and in the thread (WS-03). */
export const lockIcon = "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11";

/** The marks of what became of a reply's email, and under the reply box (#142, #250, docs/DESIGN.md "Emailing a reply"). */
export const clockIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.5V12l3 2";
export const circledTickIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.5l2.8 2.8L16 9.5";
export const alertIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.5v5.5M12 16.5v.01";
const envelopeIcon = "M4 6h16v12H4zM4 7l8 6 8-6";
export const infoIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v5.5M12 7.5v.01";
export const crossedEnvelopeIcon = `${envelopeIcon}M3 3l18 18`;

/** Adding and removing a CC (#192). */
export const plusIcon = "M12 5v14M5 12h14";
export const crossIcon = "M7 7l10 10M17 7L7 17";

/** A tick: copied, the choice that is chosen in a menu, and Mark as solved (#525). */
export const tickIcon = "M5 12.5l4.5 4.5L19 7.5";

/** Files on a ticket (#195): Attach files, and a file that isn't a picture. */
export const paperclipIcon = "M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8";
export const fileIcon = "M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4";

/** Send files, on the page of an upload link (#506). */
export const upArrowIcon = "M12 19V5M6 11l6-6 6 6";

/** Back to a list, from what it opened. */
export const backIcon = "M15 6l-6 6 6 6";

/** A line icon drawn as on the app-layout canvas: one 24 px path, in the text colour, hidden from screen readers. */
export function Icon({ path, className = "size-5.5" }: { path: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={path} />
    </svg>
  );
}
