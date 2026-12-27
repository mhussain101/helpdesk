"use client";
// Suspending a customer (#185, docs/DESIGN.md "Mark as spam and suspending"): the "Suspended" pill beside their name,
// and the top of their page, with Suspend customer, or the box with Lift suspension. Neither has a dialog.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { liftSuspensionAction, suspendCustomerAction } from "@/features/customers/actions";
import { suspensionLifted } from "@/features/customers/suspension-lifted";
import { Button, pageTitleClass, Pill, Strong } from "./ui";
import { useOnce } from "./use-once";

export const SuspendedPill = () => <Pill tone="suspended">Suspended</Pill>;

/**
 * The top of a customer's page: `since` with Suspend customer at its right, their name with the pill, `children` (the
 * email's menu), then the box that says they are suspended or, once that is lifted, that it was. maySuspend: whether
 * this staff member may suspend this customer, and lift it. Give each customer their own (key).
 */
export function CustomerHeading({
  id,
  name,
  suspended,
  maySuspend,
  since,
  children,
}: {
  id: string;
  name: string;
  suspended: boolean;
  maySuspend: boolean;
  since: ReactNode;
  children: ReactNode;
}) {
  /** What the box says once the suspension is lifted here. */
  const [lifted, setLifted] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** One of the two buttons was pressed here, not in another tab. */
  const pressed = useRef(false);
  const suspend = useOnce(async () => {
    setLifted(null);
    pressed.current = true;
    await suspendCustomerAction(id);
  });
  const lift = useOnce(async () => {
    pressed.current = true;
    setLifted(suspensionLifted(name, await liftSuspensionAction(id)));
  });

  // Next keeps a page you leave, hidden, with its state: coming back doesn't say it again.
  useLayoutEffect(() => () => setLifted(null), []);

  // The button just pressed is gone: the cursor goes to the box, so Tab reaches Lift suspension.
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    box.current?.focus();
  }, [suspended]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[13px] text-muted">{since}</p>
        {maySuspend && !suspended && (
          <Button {...suspend.button} look="danger" size="row" busy={suspend.busy} busyLabel="Suspending">
            Suspend customer
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className={`${pageTitleClass} min-w-0 [overflow-wrap:anywhere]`}>{name}</h1>
        {suspended && <SuspendedPill />}
      </div>
      {children}
      {/* Always on the page, empty when there is nothing to say, so a screen reader announces the words as they appear. */}
      <div
        ref={box}
        role="status"
        tabIndex={-1}
        className={
          suspended
            ? "mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-field border border-field-border px-4 py-2.5 text-sm text-ink outline-none"
            : lifted
              ? "mt-2.5 rounded-field border border-success px-4 py-3 text-sm text-success outline-none [overflow-wrap:anywhere]"
              : "outline-none"
        }
      >
        {suspended ? (
          <>
            <p className="min-w-0 [overflow-wrap:anywhere]">
              <Strong>{name} is suspended.</Strong> Anything new they send is held, and they are emailed nothing.
            </p>
            {maySuspend && (
              <Button {...lift.button} look="outline" size="small" busy={lift.busy} busyLabel="Lifting suspension">
                Lift suspension
              </Button>
            )}
          </>
        ) : (
          lifted
        )}
      </div>
    </div>
  );
}
