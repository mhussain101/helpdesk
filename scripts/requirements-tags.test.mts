// A rule tagged [owner, …] is taken as settled and built without asking, so the tag must not cover a choice that the
// decision log records as Claude's (`docs/requirements/baseline.md`, "The owner's tag"; #517).
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(import.meta.dirname, "..");
const rules = "docs/requirements/";

// The log's rows by number: whose choice each was, and what its "Looked in" column says.
function decisions(log: string) {
  const rows = new Map<string, { byOwner: boolean; lookedIn: string }>();
  for (const line of log.split("\n")) {
    if (!/^\| \d+(\.\d+)? \|/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const byOwner = /^\*\*(The owner's choice|Confirmed by the owner|Chosen by the owner)/.test(cells[3]);
    rows.set(cells[0], { byOwner, lookedIn: cells.at(-1)! });
  }
  return rows;
}

// The rule or section called `name` in an area file: a "- **Name**" bullet, up to the next one or a heading, or a
// "## Name" section, up to the next heading of its level or above. A bullet can be called as a section is, so both count.
// A rule's name as both the log and the file may write it: with or without quote marks and a closing stop.
const plain = (name: string) => name.replace(/["“”]/g, "").replace(/[.:]$/, "");

function ruleNamed(file: string, name: string) {
  const lines = file.split("\n");
  const found: string[] = [];
  lines.forEach((line, start) => {
    const heading = line.match(/^(#{2,}) (.*)$/);
    const title = heading?.[2] ?? line.match(/^\s*- \*\*(.+?)\*\*/)?.[1];
    if (title === undefined || plain(title) !== plain(name)) return;
    const next = heading ? new RegExp(`^#{1,${heading[1].length}} `) : /^(\s*- \*\*|#)/;
    const end = lines.findIndex((other, i) => i > start && next.test(other));
    found.push(lines.slice(start, end === -1 ? undefined : end).join("\n"));
  });
  return found.join("\n");
}

// The decisions cited in the tags of `text`, and whether each tag is the owner's.
function citations(text: string) {
  return [...text.matchAll(/\[([^[\]]*)\]/g)].flatMap(([, tag]) => {
    const numbers = tag.match(/\bdecisions?\s+([\d.,\s]+)/)?.[1].match(/\d+(\.\d+)?/g) ?? [];
    return numbers.map((n) => ({ n, byOwner: /\bowner\b/.test(tag) }));
  });
}

function problems(log: string, files: Record<string, string>) {
  const rows = decisions(log);
  const found: string[] = [];
  for (const [name, text] of Object.entries(files)) {
    for (const { n, byOwner } of citations(text)) {
      if (!rows.has(n)) found.push(`${name} cites decision ${n}, which isn't in the decision log`);
      else if (byOwner && !rows.get(n)!.byOwner) found.push(`${name} tags decision ${n} as the owner's, and it was Claude's choice`);
    }
  }
  for (const [n, { byOwner, lookedIn }] of rows) {
    if (byOwner) continue;
    // Only the releases still to build, where planning writes its choices straight into the rules. Elsewhere "Looked in"
    // often names a rule that was only searched.
    for (const [, name, quoted = ""] of lookedIn.matchAll(/`(later\/[^`]+\.md)`(?: \(([^)]*)\))?/g)) {
      // The log quotes each rule's name, and a name can have quote marks of its own.
      const named = [...quoted.matchAll(/"("[^"]+"[^"]*|[^"]+)"/g)].map(([, rule]) => rule);
      if (named.length === 0) found.push(`decision ${n}: name the rule of ${name} that holds this choice`);
      for (const rule of named) {
        const text = ruleNamed(files[name] ?? "", rule);
        if (!text) found.push(`decision ${n}: ${name} has no rule called "${rule}"`);
        else if (!citations(text).some((cited) => cited.n === n)) {
          found.push(`${name} ("${rule}") doesn't cite decision ${n}: end Claude's sentences with [#<issue>, decision ${n}]`);
        }
      }
    }
  }
  return found;
}

describe("the check", () => {
  const log = [
    `| 1 | 1 Jan 2027 | #9 | A limit of 5 | 10 | \`later/portal.md\` ("Limits") |`,
    `| 2 | 1 Jan 2027 | #9 | **The owner's choice:** 60 days | 30 | \`later/portal.md\` ("Limits") |`,
  ].join("\n");
  const check = (text: string) => problems(log, { "later/portal.md": text });

  it("takes Claude's choice cited as such beside the owner's", () => {
    expect(check("- **Limits**: 5. [#9, decision 1] 60 days. [owner, 1 Jan 2027, #9, decision 2]")).toEqual([]);
  });

  it("refuses the owner's tag on Claude's choice", () => {
    expect(check("- **Limits**: 5. [owner, 1 Jan 2027, #9,\n  decisions 2, 1]")).toEqual([
      "later/portal.md tags decision 1 as the owner's, and it was Claude's choice",
    ]);
  });

  it("refuses a rule that the log names and that doesn't cite Claude's choice", () => {
    expect(check("- **Limits**: 5. [owner, 1 Jan 2027, #9]")).toEqual([
      'later/portal.md ("Limits") doesn\'t cite decision 1: end Claude\'s sentences with [#<issue>, decision 1]',
    ]);
  });

  it("reads a section with its rules and smaller headings, up to the next section", () => {
    expect(check("## Limits\n\n5. [owner, 1 Jan 2027, #9]")).toHaveLength(1);
    expect(check("## Limits\n\n### A day\n\n- **Most**: 5. [#9, decision 1]")).toEqual([]);
    expect(check("## Limits\n\nNone.\n\n## Other\n\n5. [#9, decision 1]")).toHaveLength(1);
  });

  it("refuses a log row whose rule isn't there, or that names none", () => {
    expect(check("- **Another rule**: nothing. [§1k]")).toEqual([
      'decision 1: later/portal.md has no rule called "Limits"',
    ]);
    const unnamed = "| 1 | 1 Jan 2027 | #9 | A limit of 5 | 10 | `later/portal.md` |";
    expect(problems(unnamed, { "later/portal.md": "" })).toEqual([
      "decision 1: name the rule of later/portal.md that holds this choice",
    ]);
  });

  it("finds a rule whatever quote marks or stop its name has, also one under another", () => {
    const rows = '| 1 | 1 Jan 2027 | #9 | A limit of 5 | 10 | `later/portal.md` (""Last update"", "Held") |';
    const text = '- **"Last update"**: new. [#9, decision 1]\n  - **Held.** Kept. [#9, decision 1]';
    expect(problems(rows, { "later/portal.md": text })).toEqual([]);
  });

  it("leaves the rules of what is built", () => {
    expect(problems(log.replaceAll("later/portal.md", "files.md"), { "files.md": "- **Limits**: 5. [§1k]" })).toEqual([]);
  });

  it("refuses a decision that isn't in the log", () => {
    expect(check("- **Limits**: 5. [#9, decision 1] [#9, decision 3]")).toEqual([
      "later/portal.md cites decision 3, which isn't in the decision log",
    ]);
  });

  it("knows a decision of a ticket's own file by its whole number", () => {
    const own = [log, `| 9.1 | 1 Jan 2027 | #9 | At most 5 | 10 | \`later/portal.md\` ("Limits") |`].join("\n");
    const text = (tag: string) => ({ "later/portal.md": `- **Limits**: 5. [#9, decisions 1${tag}]` });
    expect(problems(own, text(", 9.1"))).toEqual([]);
    expect(problems(own, text(", 9.2"))).toEqual([
      "later/portal.md cites decision 9.2, which isn't in the decision log",
      'later/portal.md ("Limits") doesn\'t cite decision 9.1: end Claude\'s sentences with [#<issue>, decision 9.1]',
    ]);
  });
});

it("the rules tag no choice of Claude's as the owner's", () => {
  const names = globSync("**/*.md", { cwd: path.join(root, rules) }).filter((name) => !name.startsWith("archive"));
  const files = Object.fromEntries(names.map((name) => [name, readFileSync(path.join(root, rules, name), "utf8")]));
  const log = globSync(["docs/decisions.md", "docs/decisions/*.md"], { cwd: root }).map((name) => readFileSync(path.join(root, name), "utf8"));
  expect(problems(log.join("\n"), files)).toEqual([]);
});
