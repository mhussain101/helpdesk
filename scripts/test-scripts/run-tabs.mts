// What to write to the owner's test pack, the Google Sheet's "Run – <nn> …" tabs, so that every case of an area's file has
// its row and the row says what the file says. Pure: the caller reads and writes the sheet.
//
// Result, Comments, UI Comments and Bug are the owner's: nothing here writes to them. No row is ever deleted or moved: one
// that only the sheet has waits for a fix (docs/agents/test-pack-prompt.md, section 12).
import { parseScript, type Script, type SourceFile, type TestCase, type UserStory } from "./test-scripts.mts";

/** A Run tab's columns, A to O. */
export const runColumns = [
  "Test Case Number",
  "Linked Requirement",
  "Test Description",
  "Preconditions",
  "Test Steps",
  "Expected Result",
  "Automated E2E or manual",
  "Result (Pass/Fail)",
  "Comments",
  "UI Comments",
  "Release",
  "Where to test",
  "E2E test, or why it's manual",
  "Replaces",
  "Bug",
] as const;
type RunColumn = (typeof runColumns)[number];
const at = (column: RunColumn) => runColumns.indexOf(column);

const headerRow = 5;
/** The area whose cases a tab holds, "14" for "Run – 14 Emails out", or undefined for any other tab. */
export const areaOfTab = (title: string) => title.match(/^Run – (\d\d) /)?.[1];

/** A requirement's heading row is about this high, in pixels. Merged cells can't size themselves. */
const headingHeight = 34;

/** A tab as it is now: every row's shown values, from row 1. */
export type RunTab = { sheetId: number; title: string; rows: string[][] };

type GridRange = { sheetId: number; startRowIndex: number; endRowIndex: number; startColumnIndex: number; endColumnIndex: number };
type RowRange = { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number };
type Cell = { userEnteredValue?: { stringValue?: string; formulaValue?: string } };

/** One change for the Sheets API's spreadsheets.batchUpdate, which carries them out in order, all or none. */
export type RunRequest = {
  insertDimension?: { range: RowRange; inheritFromBefore: true };
  copyPaste?: { source: GridRange; destination: GridRange; pasteType: string };
  updateCells?: {
    start: { sheetId: number; rowIndex: number; columnIndex: number };
    rows: { values: Cell[] }[];
    fields: "userEnteredValue";
  };
  updateDimensionProperties?: { range: RowRange; properties: { pixelSize: number }; fields: "pixelSize" };
  autoResizeDimensions?: { dimensions: RowRange };
};

export type RunPlan = { requests: RunRequest[]; log: string[] };

export function planRunTabs(scriptFiles: SourceFile[], tabs: RunTab[]): RunPlan {
  const plan: RunPlan = { requests: [], log: [] };
  for (const script of scriptFiles.map(({ file, text }) => parseScript(file, text))) {
    const area = script.source.match(/^Area (\d+)$/)?.[1].padStart(2, "0");
    if (!area) continue;
    const tab = tabs.find(({ title }) => areaOfTab(title) === area);
    // An area's file is made from its tab, so the tab was there.
    if (!tab) throw new Error(`${script.file} has no tab: its name should start with "Run – ${area} ". Nothing was written.`);
    planTab(script, tab, plan);
  }
  return plan;
}

function planTab(script: Script, { sheetId, title, rows: tabRows }: RunTab, { requests, log }: RunPlan): void {
  if (runColumns.some((column, i) => tabRows[headerRow - 1]?.[i] !== column)) {
    throw new Error(
      `The header (row ${headerRow}) of "${title}" should be: ${runColumns.join(" | ")}. ` +
        "Put it back (or change runColumns) and run the sync again; nothing was written.",
    );
  }
  // The tab as it will be once the requests so far are carried out, so that each one can name rows by where they are then.
  const rows = [...tabRows];
  const indexOf = (id: string) => rows.findIndex((row) => row[0]?.trim() === id);
  const rowRange = (index: number): RowRange => ({ sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 });
  const wholeRow = (index: number): GridRange => ({
    sheetId,
    startRowIndex: index,
    endRowIndex: index + 1,
    startColumnIndex: 0,
    endColumnIndex: runColumns.length,
  });
  const write = (rowIndex: number, columnIndex: number, values: string[]) =>
    requests.push({
      updateCells: { start: { sheetId, rowIndex, columnIndex }, rows: [{ values: values.map((value, i) => cell(value, columnIndex + i)) }], fields: "userEnteredValue" },
    });
  /** Adds a row under `index - 1`, looking like the row at `like`, which is above it. */
  const insert = (index: number, like: number, values: string[]) => {
    requests.push({ insertDimension: { range: rowRange(index), inheritFromBefore: true } });
    for (const pasteType of ["PASTE_FORMAT", "PASTE_DATA_VALIDATION", "PASTE_CONDITIONAL_FORMATTING"]) {
      requests.push({ copyPaste: { source: wholeRow(like), destination: wholeRow(index), pasteType } });
    }
    write(index, 0, values);
    rows.splice(index, 0, values);
  };
  const lastBefore = (index: number, matches: (row: string[]) => boolean) => {
    const found = rows.slice(0, index).findLastIndex(matches);
    if (found === -1) throw new Error(`"${title}" has no row above row ${index + 1} to copy the look of.`);
    return found;
  };

  const added: string[] = [];
  for (const story of script.userStories) {
    for (const testCase of script.cases.filter(({ id }) => story.caseIds.includes(id)).sort(byNumber)) {
      const index = indexOf(testCase.id);
      if (index !== -1) {
        const changes = changesTo(rows[index], testCase);
        for (const [column, value] of changes.cells) write(index, at(column), [value]);
        if (changes.cells.length > 0) log.push(`${title}: ${testCase.id} changed (${changes.cells.map(([column]) => column).join(", ")})`);
        if (changes.keptWords) log.push(`${title}: ${testCase.id} passed, so it keeps the words that were tested`);
        continue;
      }

      let heading = rows.findIndex(isHeadingOf(story));
      if (heading === -1) {
        heading = rows.findIndex((row) => isHeading(row) && numberOf(row[0]) > numberOf(story.id));
        if (heading === -1) heading = rows.findLastIndex((row) => isHeading(row) || isCase(row)) + 1;
        insert(heading, lastBefore(heading, isHeading), [`Requirement ${story.id}: ${story.story}`]);
        requests.push({ updateDimensionProperties: { range: rowRange(heading), properties: { pixelSize: headingHeight }, fields: "pixelSize" } });
      }
      const above = rows.findLastIndex(
        (row) => isCase(row) && row[at("Linked Requirement")] === story.id && numberOf(row[0]) < numberOf(testCase.id),
      );
      const place = (above === -1 ? heading : above) + 1;
      const like = lastBefore(place, isCase);
      insert(place, like, newRow(testCase, story, script.release, rows[like], place + 1));
      requests.push({ autoResizeDimensions: { dimensions: rowRange(place) } });
      added.push(testCase.id);
    }
  }
  if (added.length > 0) log.push(`${title}: added ${added.join(", ")}`);
}

const isCase = (row: string[]) => /^TC-\d+\s*$/.test(row[0] ?? "");
const isHeading = (row: string[]) => /^Requirement REQ-\d+:/.test(row[0] ?? "");
const isHeadingOf = (story: UserStory) => (row: string[]) => (row[0] ?? "").startsWith(`Requirement ${story.id}:`);
/** The number in "TC-1482" or "Requirement REQ-1409: …". */
const numberOf = (text: string) => Number(text.match(/(?:TC|REQ)-(\d+)/)?.[1]);
const byNumber = (a: TestCase, b: TestCase) => numberOf(a.id) - numberOf(b.id);
/** Left out where there is no text: the tab counts a Result of "" as a result. */
function cell(value: string, column: number): Cell {
  if (value === "") return {};
  return { userEnteredValue: column === at("Automated E2E or manual") ? { formulaValue: value } : { stringValue: value } };
}

/** A new case's row. The file doesn't say where to test it: like the row above it, on the live site or on a preview. */
function newRow(testCase: TestCase, story: UserStory, release: string, above: string[], row: number): string[] {
  const values: Partial<Record<RunColumn, string>> = {
    "Test Case Number": testCase.id,
    "Linked Requirement": story.id,
    ...wordsOf(testCase),
    "Automated E2E or manual": `=IF(M${row}="","",IF(LEFT(M${row},9)="E2E test:","E2E",IF(LEFT(M${row},12)="Manual only:","Manual only","E2E to write")))`,
    // "R0 to R3b": a new case is of the newest.
    Release: release.split(" ").at(-1),
    "Where to test": above[at("Where to test")]?.startsWith("Preview") ? "Preview" : "Live",
    "E2E test, or why it's manual": checkedBy(testCase),
    Replaces: "New",
  };
  return runColumns.map((column) => values[column] ?? "");
}

const wordsOf = ({ title, preconditions, steps, expected }: TestCase) => ({
  "Test Description": `Verify ${isName(title.split(" ")[0]) ? title : withSmallLetter(title)}`,
  Preconditions: preconditions,
  "Test Steps": steps,
  "Expected Result": expected,
});

const withSmallLetter = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** A word that keeps its capital inside a sentence: "CCs", "ChatNow", "Amazon's". */
const isName = (word: string) => /^.+[A-Z]/.test(word) || /^(Amazon|Cloudflare|Google|Safari)\b/.test(word);

const skip = "Skip this row and leave Result empty: ";
const manual = "Manual only: ";
const checkedBy = ({ type, playwright, byHandBecause }: TestCase) =>
  type === "Playwright" ? `E2E test: ${playwright}` : manual + byHandBecause;

/** What the row says otherwise than its case. The words of a row that passed stay those that the owner tested. */
function changesTo(row: string[], testCase: TestCase): { cells: [RunColumn, string][]; keptWords: boolean } {
  const shown = (column: RunColumn) => row[at(column)] ?? "";
  const wanted = wordsOf(testCase);
  if (shown("Preconditions").startsWith(skip)) wanted.Preconditions = skip + withSmallLetter(wanted.Preconditions);
  const words = (Object.entries(wanted) as [RunColumn, string][]).filter(
    ([column, value]) => sameWords(column, shown(column)) !== sameWords(column, value),
  );
  const passed = shown("Result (Pass/Fail)") === "Pass";
  const check = "E2E test, or why it's manual";
  // The sheet gives the owner some reasons in plainer words than the file.
  const sameCheck = shown(check) === checkedBy(testCase) || (testCase.type === "Manual only" && shown(check).startsWith(manual));
  return {
    cells: [...(passed ? [] : words), ...(sameCheck ? [] : [[check, checkedBy(testCase)] as [RunColumn, string]])],
    keptWords: passed && words.length > 0,
  };
}

/** A cell's text without what the sheet may say its own way: "Verify that …", and a small or capital letter. */
function sameWords(column: RunColumn, text: string): string {
  if (column === "Test Description") return text.replace(/^Verify (that )?/, "").toLowerCase();
  if (column === "Preconditions") return text.toLowerCase();
  return text;
}
