// Manual test scripts: a Markdown file per area of the app in docs/test-scripts/ (area-01-…, cases TC-101 on), and one per
// issue for the areas that haven't moved over yet (010-…, cases TC-10-01 on). One case per scenario.
// The layout is fixed (see CLAUDE.md, "Test scripts") so that this module can check the cases
// against the Playwright tests' @TC-… tags and export them as rows for the Google Sheet.
import ts from "typescript";

export type CaseType = "Playwright" | "Manual only";

export type TestCase = {
  id: string;
  title: string;
  type: CaseType;
  /** The exact title of the Playwright test() that carries this case's tag; empty for manual-only cases. */
  playwright: string;
  preconditions: string;
  steps: string;
  expected: string;
  /** Why no browser test can check it: every manual-only case of an area says so. */
  byHandBecause: string;
};

/** One of an area's requirements, with the cases that check it. */
export type UserStory = { id: string; story: string; caseIds: string[] };

export type Script = {
  file: string;
  /** What its cases are numbered after: "#10", an issue, or "Area 1". */
  source: string;
  feature: string;
  release: string;
  requirements: string;
  /** An area's requirements, in order: "- REQ-101 (TC-101, TC-102): As a …". An issue's file has none. */
  userStories: UserStory[];
  cases: TestCase[];
  /** Ways the file breaks the fixed layout. */
  problems: string[];
};

const fields = ["Type", "Playwright", "Preconditions", "Steps", "Expected", "By hand because"] as const;
type Field = (typeof fields)[number];
const fieldLine = new RegExp(`^(${fields.join("|")}):\\s*(.*)$`);

export function parseScript(file: string, markdown: string): Script {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const script: Script = { file, source: "", feature: "", release: "", requirements: "", userStories: [], cases: [], problems: [] };
  const problem = (message: string) => script.problems.push(`${file}: ${message}`);

  const heading = lines.findIndex((line) => line.startsWith("# "));
  const title = lines[heading]?.match(/^# (?:#(\d+) |Area (\d+): )(.+)$/);
  const isArea = title?.[2] !== undefined;
  if (title) {
    script.source = isArea ? `Area ${Number(title[2])}` : `#${Number(title[1])}`;
    script.feature = title[3].trim();
  } else {
    problem('start the file with "# #<issue> <feature>", e.g. "# #10 Forgot password", or "# Area <n>: <name>"');
  }
  const header = heading >= 0 ? lines[heading + 1]?.match(/^Release: (.+?) · Requirements: (.+)$/) : null;
  if (header) {
    script.release = header[1].trim();
    script.requirements = header[2].trim();
  } else {
    problem('follow the heading with "Release: R<n> · Requirements: <IDs>"');
  }

  const number = file.match(isArea ? /^area-(\d{2})-[a-z0-9-]+\.md$/ : /^(\d{3})-[a-z0-9-]+\.md$/)?.[1];
  if (!number) problem(isArea ? "name it area-<nn>-<slug>.md, e.g. area-01-landing-and-sign-up.md" : "name it <NNN>-<slug>.md, e.g. 010-forgot-password.md");
  else if (title && Number(number) !== Number(title[2] ?? title[1])) {
    problem(`the file is numbered ${number} but its heading is for ${script.source}`);
  }

  if (isArea) {
    script.userStories = lines.flatMap((line) => {
      const story = line.match(/^- (REQ-\d+) \(([^)]*)\): (.+)$/);
      return story ? [{ id: story[1], caseIds: story[2].split(",").map((id) => id.trim()), story: story[3].trim() }] : [];
    });
  }

  for (const section of caseSections(lines)) {
    const name = section[0].match(/^## (TC-\d+(?:-\d+)?) — (.+)$/);
    if (!name) {
      problem(`case headings read "## TC-<issue>-<nn> — <scenario>", or "## TC-101 — <scenario>" in Area 1, not "${section[0]}"`);
      continue;
    }
    const [, id, caseTitle] = name;
    if (title && sourceOf(id) !== script.source) problem(`${id} belongs to ${sourceOf(id)}, not ${script.source}`);

    const values = fieldValues(section.slice(1));
    if (values.Type !== "Playwright" && values.Type !== "Manual only") {
      problem(`${id}: Type must be "Playwright" or "Manual only"`);
    }
    if (values.Type === "Playwright" && !values.Playwright) {
      problem(`${id}: a Playwright case needs a Playwright: <exact test title> line`);
    }
    if (values.Type === "Manual only" && values.Playwright) problem(`${id}: a Manual only case has no Playwright: line`);
    if (isArea && values.Type === "Manual only" && !values["By hand because"]) {
      problem(`${id}: say why no browser test can check it, with a By hand because: line`);
    }
    if (isArea && script.userStories.filter((story) => story.caseIds.includes(id)).length !== 1) {
      problem(`${id}: list it at one requirement at the top, e.g. - REQ-101 (TC-101, TC-102): As a …, I want … so that …`);
    }
    for (const field of ["Preconditions", "Steps", "Expected"] as const) {
      if (!values[field]) problem(`${id}: ${field} is missing`);
    }

    script.cases.push({
      id,
      title: caseTitle.trim(),
      type: values.Type as CaseType,
      playwright: values.Playwright,
      preconditions: values.Preconditions,
      steps: values.Steps,
      expected: values.Expected,
      byHandBecause: values["By hand because"],
    });
  }
  return script;
}

/** What a case's number says it belongs to: TC-10-01 to issue 10, TC-101 to TC-199 to area 1, TC-2401 to area 24. */
function sourceOf(id: string): string {
  const [first, second] = id.split("-").slice(1).map(Number);
  return second === undefined ? `Area ${Math.floor(first / 100)}` : `#${first}`;
}

/** The lines of each "## " section, heading first. */
function caseSections(lines: string[]): string[][] {
  const sections: string[][] = [];
  for (const line of lines) {
    if (line.startsWith("## ")) sections.push([line]);
    else sections.at(-1)?.push(line);
  }
  return sections;
}

/** Each field's text: the rest of its line plus every line up to the next field, trimmed. */
function fieldValues(lines: string[]): Record<Field, string> {
  const values = Object.fromEntries(fields.map((f) => [f, ""])) as Record<Field, string>;
  let current: Field | undefined;
  const collected: Partial<Record<Field, string[]>> = {};
  for (const line of lines) {
    const match = line.match(fieldLine);
    if (match) {
      current = match[1] as Field;
      collected[current] = [match[2]];
    } else if (current) {
      collected[current]!.push(line);
    }
  }
  for (const field of fields) values[field] = (collected[field] ?? []).join("\n").trim();
  return values;
}

export type SourceFile = { file: string; text: string };

type PlaywrightTest = { where: string; firstLine: number; lastLine: number; title: string; caseIds: string[] };

/**
 * What is wrong between the scripts and the Playwright specs, as one line per problem; empty when they agree.
 * Each Playwright test carries a @TC-… tag, each tag names a Playwright case, each Playwright case
 * matches exactly one test with the title it gives, and no two cases share an ID.
 */
export function checkTestScripts(scriptFiles: SourceFile[], specFiles: SourceFile[]): string[] {
  const scripts = scriptFiles.map(({ file, text }) => parseScript(file, text));
  const tests = specFiles.flatMap(findPlaywrightTests);
  const problems = scripts.flatMap((s) => s.problems);

  const cases = new Map<string, { script: Script; testCase: TestCase }[]>();
  for (const script of scripts) {
    for (const testCase of script.cases) cases.set(testCase.id, [...(cases.get(testCase.id) ?? []), { script, testCase }]);
  }
  for (const [id, uses] of cases) {
    if (uses.length > 1) problems.push(`${id} is used by more than one case (${uses.map((u) => u.script.file).join(", ")})`);
  }

  for (const test of tests) {
    if (test.caseIds.length === 0) problems.push(`${test.where}: "${test.title}" has no @TC-… tag`);
    for (const id of test.caseIds) {
      const found = cases.get(id)?.[0];
      if (!found) {
        problems.push(`${test.where}: "${test.title}" is tagged @${id}, which no script in docs/test-scripts/ has`);
      } else if (found.testCase.type !== "Playwright") {
        problems.push(
          `${test.where}: "${test.title}" is tagged @${id}, but ${found.script.file} has ${id} as ${found.testCase.type}`,
        );
      }
    }
  }

  for (const { script, testCase } of [...cases.values()].map((uses) => uses[0])) {
    if (testCase.type !== "Playwright") continue;
    const matches = tests.filter((t) => t.caseIds.includes(testCase.id));
    const where = `${script.file}: ${testCase.id}`;
    if (matches.length === 0) {
      problems.push(`${where} is a Playwright case, but no test is tagged @${testCase.id}`);
    } else if (matches.length > 1) {
      problems.push(
        `${where} must match exactly one test, but ${matches.length} are tagged @${testCase.id} (${matches.map((t) => t.where).join(", ")})`,
      );
    } else if (matches[0].title !== testCase.playwright) {
      problems.push(
        `${where} names the test "${testCase.playwright}", but the test tagged @${testCase.id} is "${matches[0].title}"`,
      );
    }
  }
  return problems;
}

/**
 * The cases whose Playwright test a diff changes anywhere, from its tag line to its last step. `diff` is the spec's
 * own `git diff --unified=0`. A change outside every test, such as to a shared helper, names no case.
 */
export function changedCaseIds(spec: SourceFile, diff: string): string[] {
  const hunks = [...diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)].map(([, start, count = "1"]) => {
    const first = Number(start);
    // Lines only removed: git gives the line before them, so a test holds the gap if it has the lines on both sides.
    return count === "0" ? { from: first + 1, to: first } : { from: first, to: first + Number(count) - 1 };
  });
  const changed = findPlaywrightTests(spec).filter((test) =>
    hunks.some(({ from, to }) => test.firstLine <= to && from <= test.lastLine),
  );
  return [...new Set(changed.flatMap((test) => test.caseIds))].sort();
}

/** The tests with these cases' tags, for Playwright's --grep: TC-101 alone, not also TC-101-01 or TC-1010. */
export const tagPattern = (ids: string[]) => ids.map((id) => `@${id}(?![-\\d])`).join("|");

const testCalls = new Set(["test", "test.only", "test.skip", "test.fixme", "test.fail"]);

/** Every test("title", { tag }, …) call in a spec, with the TC IDs among its tags. */
function findPlaywrightTests({ file, text }: SourceFile): PlaywrightTest[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const tests: PlaywrightTest[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && testCalls.has(node.expression.getText(source))) {
      const [title, details] = node.arguments;
      if (title && ts.isStringLiteralLike(title)) {
        const firstLine = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const lastLine = source.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
        const caseIds = tagsOf(details).flatMap(caseIdOf);
        tests.push({ where: `${file}:${firstLine}`, firstLine, lastLine, title: title.text, caseIds });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return tests;
}

function tagsOf(details: ts.Expression | undefined): string[] {
  if (!details || !ts.isObjectLiteralExpression(details)) return [];
  const tag = details.properties.find(
    (p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === "tag",
  )?.initializer;
  if (!tag) return [];
  const values = ts.isArrayLiteralExpression(tag) ? [...tag.elements] : [tag];
  return values.filter(ts.isStringLiteralLike).map((v) => v.text);
}

function caseIdOf(tag: string): string[] {
  const match = tag.match(/^@(TC-\d+(?:-\d+)?)$/);
  return match ? [match[1]] : [];
}

/** Where the sheet's "Script file (link)" column points. */
export const scriptsUrl = "https://github.com/mhussain101/helpdesk/blob/main/docs/test-scripts/";

/** The Google Sheet's Scripts tab, in order. */
export const sheetColumns = [
  "TC ID",
  "Issue",
  "Feature",
  "Release",
  "Scenario",
  "Requirement IDs",
  "Type",
  "Preconditions & test data",
  "Steps",
  "Expected result",
  "Playwright test",
  "Script file (link)",
  "Added in PR",
];

/**
 * The Scripts tab as rows: the header, then one row per case: the issues' by issue and case number, then the areas'.
 * `addedIn` maps a TC ID to the PR that added it, e.g. "#31". Throws if any script breaks the layout.
 */
export function toSheetRows(scriptFiles: SourceFile[], addedIn: Record<string, string>): string[][] {
  const scripts = scriptFiles.map(({ file, text }) => parseScript(file, text));
  const problems = scripts.flatMap((s) => s.problems);
  if (problems.length > 0) throw new Error(`Fix the test scripts first:\n${problems.join("\n")}`);

  const rows = scripts.flatMap((script) =>
    script.cases.map((c) => [
      c.id,
      script.source,
      script.feature,
      script.release,
      c.title,
      script.requirements,
      c.type,
      c.preconditions,
      c.steps,
      c.expected,
      c.playwright,
      scriptsUrl + script.file,
      addedIn[c.id] ?? "",
    ]),
  );
  const order = (id: string) => {
    const [first, second] = id.split("-").slice(1).map(Number);
    return second === undefined ? [1, first, 0] : [0, first, second];
  };
  rows.sort((a, b) => {
    const [x, y] = [order(a[0]), order(b[0])];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  return [sheetColumns, ...rows];
}

/**
 * A PR description's "Test cases" list: a checkbox per case with its steps written out, so whoever checks the
 * preview can follow them there. `wanted` holds case IDs ("TC-10-01", "TC-101") or whole issues ("TC-10"); `ref` is the
 * branch the links point at. Throws if a wanted case doesn't exist or a script breaks the layout.
 */
export function toPrChecklist(scriptFiles: SourceFile[], wanted: string[], ref: string): string {
  const scripts = scriptFiles.map(({ file, text }) => parseScript(file, text));
  const problems = scripts.flatMap((s) => s.problems);
  if (problems.length > 0) throw new Error(`Fix the test scripts first:\n${problems.join("\n")}`);

  const cases = scripts.flatMap((script) => script.cases.map((testCase) => ({ file: script.file, ...testCase })));
  // TC-101 is a case of area 1, not all of issue 101's.
  const matches = (id: string, want: string) => id === want || (id.startsWith(`${want}-`) && !cases.some((c) => c.id === want));
  const missing = wanted.filter((want) => !cases.some((c) => matches(c.id, want)));
  if (missing.length > 0) throw new Error(`No case ${missing.join(", ")} in docs/test-scripts/`);

  return cases
    .filter((c) => wanted.some((want) => matches(c.id, want)))
    .map((c) => {
      const link = `https://github.com/mhussain101/helpdesk/blob/${ref}/docs/test-scripts/${c.file}`;
      const blocks = [
        `**[${c.id}](${link}) ${forGitHub(c.title)}**`,
        `**Before you start:** ${forGitHub(c.preconditions)}`,
        "**Steps:**",
        forGitHub(c.steps),
        `**Expected:** ${forGitHub(c.expected)}`,
      ];
      // Indented under the checkbox, so GitHub shows each case as one list item.
      return `- [ ] ${blocks.join("\n\n").replace(/\n(?=[^\n])/g, "\n  ")}\n`;
    })
    .join("\n");
}

/**
 * GitHub shows every line break in a description and hides <words> as HTML: join wrapped lines (a list item still
 * starts its own) and escape "<" outside `code`.
 */
function forGitHub(text: string): string {
  return text
    .replace(/\n+\s*(?!\s|\d+\. |- )/g, " ")
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/</g, "\\<")))
    .join("");
}
