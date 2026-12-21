/** The ChatNow logo: a speech bubble in a violet circle, then the name, as drawn on the sign-up canvas. */
export function Logo() {
  return (
    <div role="img" aria-label="ChatNow" className="flex items-center gap-2.5">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8">
        <circle cx="16" cy="16" r="16" className="fill-accent-text" />
        <path
          d="M10 13.5c0-2 1.6-3.5 3.6-3.5h4.8c2 0 3.6 1.5 3.6 3.5v3c0 2-1.6 3.5-3.6 3.5H15l-3.5 2.5V19.6c-.9-.6-1.5-1.7-1.5-3.1z"
          className="fill-surface"
        />
      </svg>
      <span aria-hidden="true" className="font-display text-xl font-bold tracking-[-0.01em] text-ink">
        ChatNow
      </span>
    </div>
  );
}
