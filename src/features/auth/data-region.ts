// The workspace's data region (#94, baseline §1d, ADR-0002): where its own database is made, chosen on sign-up and
// fixed after it. Shared by the sign-up form (the list) and the server (the check), so both go by the same rules.
import type { organization } from "@/db/schema";

export type DataRegion = (typeof organization.$inferSelect)["dataRegion"];

export const DATA_REGION_INVALID = "Choose a data region from the list";

/** What sign-up offers, in this order. */
export const DATA_REGIONS: { value: DataRegion; label: string }[] = [
  { value: "eu", label: "EU (Frankfurt)" },
  { value: "uk", label: "UK (London)" },
];

export const isDataRegion = (region: string): region is DataRegion => DATA_REGIONS.some(({ value }) => value === region);

/** What sign-up selects before the owner picks, by the browser's own timezone (null while not known). */
export const preselectDataRegion = (browserTimezone: string | null): DataRegion => (browserTimezone === "Europe/London" ? "uk" : "eu");
