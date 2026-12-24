/** The lock that marks an internal note, in the composer and in the thread (WS-03). */
export const lockIcon = "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11";

/** The marks on a reply's delivery line and under the reply box (#142, docs/DESIGN.md "Emailing a reply"). */
export const clockIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.5V12l3 2";
export const circledTickIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.5l2.8 2.8L16 9.5";
export const alertIcon = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.5v5.5M12 16.5v.01";
export const envelopeIcon = "M4 6h16v12H4zM4 7l8 6 8-6";
export const crossedEnvelopeIcon = `${envelopeIcon}M3 3l18 18`;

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
