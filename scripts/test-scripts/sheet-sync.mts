// What to write to the Google Sheet so it matches docs/test-scripts/. Pure: the caller reads and writes the sheet.
import { sheetColumns } from "./test-scripts.mts";

export type SheetSyncInput = {
  /** The export: the Scripts tab's header, then one row per case (see toSheetRows). */
  scriptRows: string[][];
  /** When each PR merged into main, e.g. { "#36": "2026-12-21" }. */
  mergedOn: Record<string, string>;
  /** The Scripts tab's current values. */
  scripts: string[][];
  /** The Features tab's current values, header first. */
  features: string[][];
};

export type ValueRange = { range: string; values: string[][] };

export type SheetSyncPlan = { updates: ValueRange[]; clear: string[] };

/** The Features tab, in order. */
export const featureColumns = [
  "Issue",
  "Feature",
  "Release",
  "Requirement IDs",
  "PR",
  "Merged on",
  "Cases",
  "Status",
  "Last release passed",
  "Open bugs",
  "Notes",
] as const;

type FeatureColumn = (typeof featureColumns)[number];

export function planSheetSync({ scriptRows, mergedOn, scripts, features }: SheetSyncInput): SheetSyncPlan {
  const header = features[0] ?? [];
  if (featureColumns.some((column, i) => header[i] !== column)) {
    throw new Error(
      `The Features tab's header should be: ${featureColumns.join(" | ")}. It is: ${header.join(" | ")}. ` +
        "Put it back (or change featureColumns) and run the sync again; nothing was written.",
    );
  }
  const clear = scripts.length > scriptRows.length ? [`Scripts!A${scriptRows.length + 1}:M${scripts.length}`] : [];
  const updates: ValueRange[] = [{ range: `Scripts!A1:M${scriptRows.length}`, values: scriptRows }];

  const rowOf = new Map(features.map((row, i) => [row[0], i + 1]));
  let next = features.length + 1;
  for (const feature of featuresFrom(scriptRows.slice(1), mergedOn)) {
    const at = rowOf.get(feature.Issue);
    if (at === undefined) {
      const row = featureColumns.map((column) => feature[column as keyof DerivedFeature] ?? newRowDefaults[column] ?? "");
      updates.push({ range: `Features!A${next}:K${next}`, values: [row] });
      next++;
      continue;
    }
    const current = features[at - 1];
    featureColumns.forEach((column, i) => {
      if (!(column in feature)) return; // a person's column
      const value = feature[column as keyof DerivedFeature];
      const now = current[i] ?? "";
      if (now === value) return;
      if (keptOnceFilled.has(column) && (now !== "" || value === "")) return;
      updates.push({ range: `Features!${letter(i)}${at}`, values: [[value]] });
    });
  }
  return { updates, clear };
}

/** Filled in on a new row or a blank cell, then left as people keep them (old rows predate the pattern). */
const keptOnceFilled = new Set<FeatureColumn>(["PR", "Merged on"]);

const letter = (index: number) => String.fromCharCode(65 + index);

/** What a person fills in, started on a new issue's row. */
const newRowDefaults: Partial<Record<FeatureColumn, string>> = {
  Status: "Built — awaiting preview check",
  "Open bugs": "0",
};

type DerivedFeature = Pick<
  Record<FeatureColumn, string>,
  "Issue" | "Feature" | "Release" | "Requirement IDs" | "PR" | "Merged on" | "Cases"
>;

/** One Features row per issue, from its cases, in the export's order. */
function featuresFrom(cases: string[][], mergedOn: Record<string, string>): DerivedFeature[] {
  const at = (name: string) => sheetColumns.indexOf(name);
  const byIssue = Map.groupBy(cases, (row) => row[at("Issue")]);
  return [...byIssue].map(([issue, rows]) => {
    const [first] = rows;
    const prs = [...new Set(rows.map((row) => row[at("Added in PR")]).filter(Boolean))].sort(
      (a, b) => Number(a.slice(1)) - Number(b.slice(1)),
    );
    const playwright = rows.filter((row) => row[at("Type")] === "Playwright").length;
    const manual = rows.length - playwright;
    return {
      Issue: issue,
      Feature: first[at("Feature")],
      Release: first[at("Release")],
      "Requirement IDs": first[at("Requirement IDs")],
      PR: prs.join(", "),
      "Merged on": prs.length > 0 ? (mergedOn[prs[0]] ?? "") : "",
      Cases: [playwright && `${playwright} Playwright`, manual && `${manual} manual only`].filter(Boolean).join(", "),
    };
  });
}
