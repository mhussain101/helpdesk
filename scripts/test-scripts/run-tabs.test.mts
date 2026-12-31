// Syncing the owner's test pack: what to write to the sheet's "Run – …" tabs so that each area's cases are all there.
import { describe, expect, it } from "vitest";
import { planRunTabs, runColumns, type RunRequest, type RunTab } from "./run-tabs.mts";

type Case = { id: string; title?: string; test?: string; byHand?: string; before?: string; steps?: string; expected?: string };

/** Area 14's file, with a case for each id under the requirement it is listed at. */
function area(requirements: Record<string, Case[]>, release = "R3a to R3b") {
  const cases = Object.values(requirements).flat();
  const text = `# Area 14: Emails out
Release: ${release} · Requirements: REQ-1401 to REQ-1409

${Object.entries(requirements)
  .map(([id, its]) => `- ${id} (${its.map((c) => c.id).join(", ")}): As a user, I want ${id} so that it works.`)
  .join("\n")}

${cases
  .map(
    (c) => `## ${c.id} — ${c.title ?? `The check of ${c.id} works`}
${c.byHand ? `Type: Manual only\nBy hand because: ${c.byHand}` : `Type: Playwright\nPlaywright: ${c.test ?? "emails go out"}`}

Preconditions: ${c.before ?? "Setup done"}

Steps:
${c.steps ?? "1. Look"}

Expected: ${c.expected ?? "It works"}
`,
  )
  .join("\n")}`;
  return { file: "area-14-emails-out.md", text };
}

const heading = (id: string) => [`Requirement ${id}: As a user, I want ${id} so that it works.`];
/** A row of the tab, as the file's case gives it, with the cells a test names changed. */
function row(id: string, requirement: string, cells: Partial<Record<(typeof runColumns)[number], string>> = {}): string[] {
  const values: Record<string, string> = {
    "Test Case Number": id,
    "Linked Requirement": requirement,
    "Test Description": `Verify the check of ${id} works`,
    Preconditions: "Setup done",
    "Test Steps": "1. Look",
    "Expected Result": "It works",
    "Automated E2E or manual": "E2E",
    Release: "R3",
    "Where to test": "Live",
    "E2E test, or why it's manual": "E2E test: emails go out",
    Replaces: "New",
    ...cells,
  };
  return runColumns.map((column) => values[column] ?? "");
}
const note = ["Not tested by hand in this area, and why (nothing to mark here): …"];
const tab = (...rows: string[][]): RunTab => ({
  sheetId: 6401,
  title: "Run – 14 Emails out",
  rows: [["ChatNow: manual tests"], ["Version"], ["0 passed"], ["Result: …"], [...runColumns], ["Unique"], ["Setup"], ...rows],
});

/** The tab's rows once Google has carried out the requests, in order. A row's formula is left as it was written. */
function after(before: RunTab, requests: RunRequest[]): string[][] {
  const rows = before.rows.map((r) => [...r]);
  for (const request of requests) {
    if (request.insertDimension) rows.splice(request.insertDimension.range.startIndex, 0, []);
    if (request.updateCells) {
      const { start, rows: written } = request.updateCells;
      written.forEach(({ values }, down) =>
        values.forEach((cell, across) => {
          const value = cell.userEnteredValue;
          const target = rows[start.rowIndex + down];
          while (target.length < start.columnIndex + across) target.push("");
          target[start.columnIndex + across] = value?.stringValue ?? value?.formulaValue ?? "";
        }),
      );
    }
  }
  return rows;
}
const sync = (file: { file: string; text: string }, before: RunTab) => {
  const plan = planRunTabs([file], [before]);
  return { ...plan, rows: after(before, plan.requests) };
};
const ids = (rows: string[][]) => rows.slice(7).map((r) => r[0].split(/[:,]/)[0]);

describe("planRunTabs: a case with no row", () => {
  it("gets one at the end of its requirement's rows, filled in from its file, with nothing in the owner's columns", () => {
    const file = area({
      "REQ-1401": [{ id: "TC-1401" }, { id: "TC-1403", title: "Signing in again opens the ticket", test: "signing in opens it", steps: "1. Sign out\n2. Sign in", before: "Window 1", expected: "The ticket" }],
      "REQ-1402": [{ id: "TC-1402" }],
    });
    const before = tab(
      heading("REQ-1401"),
      row("TC-1401", "REQ-1401", { "Result (Pass/Fail)": "Fail", Comments: "Nothing came", "UI Comments": "Too small", Bug: "#9", "Where to test": "Preview, on a phone" }),
      heading("REQ-1402"),
      row("TC-1402", "REQ-1402"),
      note,
    );
    const { rows, log, requests } = sync(file, before);
    expect(ids(rows)).toEqual(["Requirement REQ-1401", "TC-1401", "TC-1403", "Requirement REQ-1402", "TC-1402", "Not tested by hand in this area"]);
    expect(rows[9]).toEqual([
      "TC-1403",
      "REQ-1401",
      "Verify signing in again opens the ticket",
      "Window 1",
      "1. Sign out\n2. Sign in",
      "The ticket",
      '=IF(M10="","",IF(LEFT(M10,9)="E2E test:","E2E",IF(LEFT(M10,12)="Manual only:","Manual only","E2E to write")))',
      "",
      "",
      "",
      "R3b",
      "Preview",
      "E2E test: signing in opens it",
      "New",
      "",
    ]);
    expect(rows[8]).toEqual(before.rows[8]);
    // Empty, not "": the tab counts a Result of "" as a test that was run.
    const added = requests.flatMap((r) => r.updateCells?.rows[0].values ?? []);
    for (const column of ["Result (Pass/Fail)", "Comments", "UI Comments", "Bug"] as const) {
      expect(added[runColumns.indexOf(column)]).toEqual({});
    }
    expect(log).toEqual(["Run – 14 Emails out: added TC-1403"]);
  });

  it("goes in number order, also before the rows after it, and says why it is by hand", () => {
    const file = area({ "REQ-1401": [{ id: "TC-1401" }, { id: "TC-1402", byHand: "A real inbox." }, { id: "TC-1403" }] });
    const { rows } = sync(file, tab(heading("REQ-1401"), row("TC-1401", "REQ-1401"), row("TC-1403", "REQ-1401"), note));
    expect(ids(rows)).toEqual(["Requirement REQ-1401", "TC-1401", "TC-1402", "TC-1403", "Not tested by hand in this area"]);
    expect(rows[9][12]).toBe("Manual only: A real inbox.");
  });

  it.each([
    ["CCs are saved", "Verify CCs are saved"],
    ["ChatNow opens", "Verify ChatNow opens"],
    ["Amazon's own news arrives", "Verify Amazon's own news arrives"],
    ["A reply arrives", "Verify a reply arrives"],
    ['"Undo" works', 'Verify "Undo" works'],
  ])("says %j as %j", (title, description) => {
    const file = area({ "REQ-1401": [{ id: "TC-1401" }, { id: "TC-1402", title }] });
    expect(sync(file, tab(heading("REQ-1401"), row("TC-1401", "REQ-1401"))).rows[9][2]).toBe(description);
  });

  it("looks like the row above it: its format, drop-down and colours are copied, never its cells", () => {
    const file = area({ "REQ-1401": [{ id: "TC-1401" }, { id: "TC-1402" }] });
    const { requests } = sync(file, tab(heading("REQ-1401"), row("TC-1401", "REQ-1401")));
    const copies = requests.flatMap((r) => (r.copyPaste ? [r.copyPaste] : []));
    expect(copies.map((c) => c.pasteType)).toEqual(["PASTE_FORMAT", "PASTE_DATA_VALIDATION", "PASTE_CONDITIONAL_FORMATTING"]);
    for (const copy of copies) {
      expect(copy.source).toMatchObject({ sheetId: 6401, startRowIndex: 8, endRowIndex: 9 });
      expect(copy.destination).toMatchObject({ sheetId: 6401, startRowIndex: 9, endRowIndex: 10 });
    }
  });

  it("brings its requirement's heading when that is new too, between the requirements around it", () => {
    const file = area({ "REQ-1401": [{ id: "TC-1401" }], "REQ-1402": [{ id: "TC-1404" }, { id: "TC-1405" }], "REQ-1403": [{ id: "TC-1403" }], "REQ-1404": [{ id: "TC-1406" }] });
    const { rows } = sync(file, tab(heading("REQ-1401"), row("TC-1401", "REQ-1401"), heading("REQ-1403"), row("TC-1403", "REQ-1403"), note));
    expect(ids(rows)).toEqual([
      "Requirement REQ-1401",
      "TC-1401",
      "Requirement REQ-1402",
      "TC-1404",
      "TC-1405",
      "Requirement REQ-1403",
      "TC-1403",
      "Requirement REQ-1404",
      "TC-1406",
      "Not tested by hand in this area",
    ]);
    expect(rows[9]).toEqual(heading("REQ-1402"));
  });
});

describe("planRunTabs: a case with a row", () => {
  const changed = { id: "TC-1401", title: "The new check works", test: "another test", before: "New setup", steps: "1. New step", expected: "New result" };

  it("follows its file's words and test, and keeps what the file doesn't say", () => {
    const before = tab(heading("REQ-1401"), row("TC-1401", "REQ-1401", { Release: "R1", "Where to test": "Live, in Safari", Replaces: "TC-10-01", Bug: "#9" }));
    const { rows, log } = sync(area({ "REQ-1401": [changed] }), before);
    expect(rows[8]).toEqual(
      row("TC-1401", "REQ-1401", {
        "Test Description": "Verify the new check works",
        Preconditions: "New setup",
        "Test Steps": "1. New step",
        "Expected Result": "New result",
        "E2E test, or why it's manual": "E2E test: another test",
        Release: "R1",
        "Where to test": "Live, in Safari",
        Replaces: "TC-10-01",
        Bug: "#9",
      }),
    );
    expect(log).toEqual([
      "Run – 14 Emails out: TC-1401 changed (Test Description, Preconditions, Test Steps, Expected Result, E2E test, or why it's manual)",
    ]);
  });

  it.each(["Fail", "Blocked"])("follows its file after a %s too, as the owner will run it again, and leaves the result", (result) => {
    const before = tab(heading("REQ-1401"), row("TC-1401", "REQ-1401", { "Result (Pass/Fail)": result, Comments: "Nothing came" }));
    const { rows } = sync(area({ "REQ-1401": [changed] }), before);
    expect(rows[8].slice(2, 10)).toEqual(["Verify the new check works", "New setup", "1. New step", "New result", "E2E", result, "Nothing came", ""]);
  });

  it("still says to skip a row that only a browser test can do", () => {
    const skipped = { Preconditions: "Skip this row and leave Result empty: it needs 100 replies" };
    const file = area({ "REQ-1401": [{ id: "TC-1401", before: "It needs 200 replies" }] });
    const { rows } = sync(file, tab(heading("REQ-1401"), row("TC-1401", "REQ-1401", skipped)));
    expect(rows[8][3]).toBe("Skip this row and leave Result empty: it needs 200 replies");
  });

  it("is found with a space after its number", () => {
    const before = tab(heading("REQ-1401"), ["TC-1401 ", ...row("TC-1401", "REQ-1401").slice(1)]);
    expect(planRunTabs([area({ "REQ-1401": [{ id: "TC-1401" }] })], [before])).toEqual({ requests: [], log: [] });
  });

  it("keeps the words that passed, and only follows its test", () => {
    const marked = { "Result (Pass/Fail)": "Pass", Comments: "Fine", "UI Comments": "Nice" };
    const { rows, log } = sync(area({ "REQ-1401": [changed] }), tab(heading("REQ-1401"), row("TC-1401", "REQ-1401", marked)));
    expect(rows[8]).toEqual(row("TC-1401", "REQ-1401", { ...marked, "E2E test, or why it's manual": "E2E test: another test" }));
    expect(log).toContain("Run – 14 Emails out: TC-1401 passed, so it keeps the words that were tested");
  });

  it("says that a browser test checks it once one does, and that it is by hand once none can", () => {
    const file = area({ "REQ-1401": [{ id: "TC-1401" }, { id: "TC-1402", byHand: "A phone." }] });
    const { rows } = sync(
      file,
      tab(
        heading("REQ-1401"),
        row("TC-1401", "REQ-1401", { "E2E test, or why it's manual": "Not covered yet: it waits for #412." }),
        row("TC-1402", "REQ-1401"),
      ),
    );
    expect(rows[8][12]).toBe("E2E test: emails go out");
    expect(rows[9][12]).toBe("Manual only: A phone.");
  });

  it("writes nothing when only the sheet's own way of saying it differs, or when it ran before", () => {
    const file = area({
      "REQ-1401": [
        { id: "TC-1401", title: "Safari works" },
        { id: "TC-1402", title: "The Held list opens" },
        { id: "TC-1403", before: "It needs 100 replies" },
        { id: "TC-1404", byHand: "Only Vercel knows." },
        { id: "TC-1405" },
      ],
    });
    const before = tab(
      heading("REQ-1401"),
      row("TC-1401", "REQ-1401", { "Test Description": "Verify Safari works" }),
      row("TC-1402", "REQ-1401", { "Test Description": "Verify that the Held list opens" }),
      row("TC-1403", "REQ-1401", { Preconditions: "Skip this row and leave Result empty: it needs 100 replies" }),
      row("TC-1404", "REQ-1401", { "E2E test, or why it's manual": "Manual only: only the site knows." }),
      note,
    );
    const first = sync(file, before);
    expect(first.log).toEqual(["Run – 14 Emails out: added TC-1405"]);
    expect(planRunTabs([file], [{ ...before, rows: first.rows }])).toEqual({ requests: [], log: [] });
  });
});

describe("planRunTabs: what it leaves alone", () => {
  const file = area({ "REQ-1401": [{ id: "TC-1401" }] });

  it("rows that only the sheet has, issues' files and other tabs", () => {
    const issue = { file: "010-forgot-password.md", text: "# #10 Forgot password\nRelease: R1 · Requirements: IAM-01\n" };
    const start = { sheetId: 1, title: "Run – Start here", rows: [["Area"]] };
    const before = tab(heading("REQ-1401"), row("TC-1401", "REQ-1401"), row("TC-1450", "REQ-1401"), note);
    expect(planRunTabs([issue, file], [start, before])).toEqual({ requests: [], log: [] });
  });

  it("a sheet where an area's tab is gone or renamed: it stops, so that its cases aren't missed without anyone noticing", () => {
    expect(() => planRunTabs([file], [{ ...tab(), title: "Run - 14 Emails out" }])).toThrow('area-14-emails-out.md has no tab: its name should start with "Run – 14 "');
  });

  it("a tab whose columns were moved: it stops, so that nothing is written over the owner's results", () => {
    const moved = tab(heading("REQ-1401"));
    moved.rows[4] = [...runColumns].reverse();
    expect(() => planRunTabs([file], [moved])).toThrow('The header (row 5) of "Run – 14 Emails out" should be: Test Case Number | Linked Requirement |');
  });
});
