"use client";
import type { CustomerTimezones } from "@/features/portal/require-customer";
import { shownTime } from "@/lib/shown-time";
import { useCustomerTimezone } from "./use-timezone";

/** A time on a page of the portal (#528), in its customer's time zone. Every one is drawn here. Until the page's script has loaded, a customer who has chosen none sees the workspace's. */
export function CustomerTime({ at, timezones, className }: { at: Date; timezones: CustomerTimezones; className?: string }) {
  const timezone = useCustomerTimezone(timezones);
  return (
    <time dateTime={at.toISOString()} className={className}>
      {shownTime(at, timezone)}
    </time>
  );
}
