"use client";
// Which time zone a page goes by when only the browser can say: sign-up's menu (D74), and every time the portal shows a customer (#528).
import { useSyncExternalStore } from "react";
import { preselectTimezone } from "@/features/auth/timezone";
import type { CustomerTimezones } from "@/features/portal/require-customer";

/** The browser's own timezone, or null when it gives none, on the server, and while the page's script loads. */
export const useBrowserTimezone = () => useSyncExternalStore(noSubscription, readBrowserTimezone, () => null);

// It never changes while the page is open, so there is nothing to subscribe to.
const noSubscription = () => () => {};
const readBrowserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || null;

/** The one a customer's times are shown in (decision 167): the one they chose, else their browser's, else the workspace's. A browser that says only UTC gives none, as at sign-up. */
export function useCustomerTimezone({ chosen, workspace }: CustomerTimezones): string {
  const browser = useBrowserTimezone();
  return chosen ?? preselectTimezone(browser, null) ?? workspace;
}
