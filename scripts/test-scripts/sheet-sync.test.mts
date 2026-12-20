// Syncing the Google Sheet from the export: what to write to the Scripts and Features tabs.
import { describe, expect, it } from "vitest";
import { planSheetSync } from "./sheet-sync.mts";
import { sheetColumns } from "./test-scripts.mts";

const featureHeader = [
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
];

/** A Scripts-tab row as the export makes it; only the columns the Features tab reads matter here. */
function caseRow(id: string, issue: string, type: string, addedIn: string, feature = "Forgot password"): string[] {
  return [id, issue, feature, "R1", "Scenario", "IAM-01", type, "", "", "", "", "https://…", addedIn];
}

const forgotPassword = [
  caseRow("TC-10-01", "#10", "Playwright", "#26"),
  caseRow("TC-10-02", "#10", "Manual only", "#26"),
];

describe("planSheetSync: Scripts tab", () => {
  it("rewrites the whole tab from the export, header first", () => {
    const scriptRows = [sheetColumns, ...forgotPassword];
    const plan = planSheetSync({ scriptRows, mergedOn: {}, scripts: [], features: [featureHeader] });
    expect(plan.updates).toContainEqual({ range: "Scripts!A1:M3", values: scriptRows });
    expect(plan.clear).toEqual([]);
  });

  it("clears the rows left below the export when the tab had more", () => {
    const scriptRows = [sheetColumns, ...forgotPassword];
    const scripts = [sheetColumns, ...forgotPassword, caseRow("TC-10-03", "#10", "Playwright", "#26"), ["stray"]];
    const plan = planSheetSync({ scriptRows, mergedOn: {}, scripts, features: [featureHeader] });
    expect(plan.clear).toEqual(["Scripts!A4:M5"]);
  });
});

describe("planSheetSync: Features tab", () => {
  it("adds a row for a new issue, with its cases counted and the people's columns started", () => {
    const idleSignOut = [
      caseRow("TC-13-01", "#13", "Playwright", "#36", "Idle sign-out"),
      caseRow("TC-13-02", "#13", "Playwright", "#36", "Idle sign-out"),
      caseRow("TC-13-03", "#13", "Manual only", "#36", "Idle sign-out"),
    ];
    const plan = planSheetSync({
      scriptRows: [sheetColumns, ...idleSignOut],
      mergedOn: { "#36": "2026-12-21" },
      scripts: [],
      features: [featureHeader],
    });
    expect(plan.updates).toContainEqual({
      range: "Features!A2:K2",
      values: [
        [
          "#13",
          "Idle sign-out",
          "R1",
          "IAM-01",
          "#36",
          "2026-12-21",
          "2 Playwright, 1 manual only",
          "Built — awaiting preview check",
          "",
          "0",
          "",
        ],
      ],
    });
  });

  const featureUpdates = (plan: { updates: { range: string }[] }) =>
    plan.updates.filter((u) => u.range.startsWith("Features!"));

  it("on an issue's existing row, writes only the generated cells that changed, never the people's columns", () => {
    const existing = [
      "#10",
      "Forgot your password", // renamed in the script since
      "R1",
      "IAM-01",
      "#26",
      "2026-12-20",
      "1 Playwright", // a manual case was added since
      "Passed on preview",
      "R1",
      "1",
      "Checked on Safari too",
    ];
    const plan = planSheetSync({
      scriptRows: [sheetColumns, ...forgotPassword],
      mergedOn: { "#26": "2026-12-20" },
      scripts: [],
      features: [featureHeader, existing],
    });
    expect(featureUpdates(plan)).toEqual([
      { range: "Features!B2", values: [["Forgot password"]] },
      { range: "Features!G2", values: [["1 Playwright, 1 manual only"]] },
    ]);
  });

  it("keeps PR and Merged on as people left them, and fills them only when blank", () => {
    const releaseZero = [caseRow("TC-0-01", "#0", "Playwright", "#28", "Release 0")];
    const handTyped = ["#0", "Release 0", "R1", "IAM-01", "— (commit a750fc4, before PRs)", "2026-12-19"];
    const blank = ["#10", "Forgot password", "R1", "IAM-01", "", "", "1 Playwright, 1 manual only"];
    const plan = planSheetSync({
      scriptRows: [sheetColumns, ...releaseZero, ...forgotPassword],
      mergedOn: { "#26": "2026-12-20", "#28": "2026-12-20" },
      scripts: [],
      features: [featureHeader, [...handTyped, "1 Playwright"], blank],
    });
    expect(featureUpdates(plan)).toEqual([
      { range: "Features!E3", values: [["#26"]] },
      { range: "Features!F3", values: [["2026-12-20"]] },
    ]);
  });

  it("leaves rows for issues that no longer have a script alone", () => {
    const plan = planSheetSync({
      scriptRows: [sheetColumns, ...forgotPassword],
      mergedOn: { "#26": "2026-12-20" },
      scripts: [],
      features: [
        featureHeader,
        ["#3", "Dropped", "R1", "X", "#20", "2026-12-18", "1 Playwright", "Won't do"],
        ["#10", "Forgot password", "R1", "IAM-01", "#26", "2026-12-20", "1 Playwright, 1 manual only"],
      ],
    });
    expect(featureUpdates(plan)).toEqual([]);
  });

  it("refuses to write when the Features header isn't the expected columns, so no person's column is overwritten", () => {
    const moved = ["Issue", "Feature", "Status", ...featureHeader.slice(2).filter((c) => c !== "Status")];
    expect(() =>
      planSheetSync({ scriptRows: [sheetColumns, ...forgotPassword], mergedOn: {}, scripts: [], features: [moved] }),
    ).toThrow("The Features tab's header should be: Issue | Feature | Release |");
  });
});
