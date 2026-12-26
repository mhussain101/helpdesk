import type { ReactNode } from "react";
import { Icon, inboxIcon } from "./icon";

/**
 * An empty pane's message: a line in 16 px semibold, a second in 14 px muted, and at most one button, centred
 * (DESIGN "Empty states").
 */
export function EmptyState({
  icon = inboxIcon,
  title,
  action,
  children,
}: {
  icon?: string;
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-8 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-pill-new text-pill-new-text">
        <Icon path={icon} />
      </span>
      <p className="max-w-full text-base font-semibold text-ink [overflow-wrap:anywhere]">{title}</p>
      {children && <p className="max-w-70 text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
