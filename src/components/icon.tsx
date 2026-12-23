// A line icon drawn as on the app-layout canvas: one 24 px path, in the text colour, hidden from screen readers.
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
