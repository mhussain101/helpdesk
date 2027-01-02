// Fails when "Decisions logged" in a ticket PR's description doesn't match the rows the PR adds to docs/decisions.md. For
// .github/workflows/pr-changed.yml, in a checkout of GitHub's own test merge of the PR: its first parent is the batch, so rows
// that only the batch has aren't the PR's. Needs no token: the description is in the event that started the workflow.
//   node scripts/batch/check-decisions.mts
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { wrongDecisions } from "./rules.mts";

const { pull_request: pull } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8")) as { pull_request: { body: string | null } };
const decisionsAt = (commit: string) => execFileSync("git", ["show", `${commit}:docs/decisions.md`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const wrong = wrongDecisions(pull.body ?? "", decisionsAt("HEAD"), decisionsAt("HEAD^1"));
// Of the description it holds only numbers, so nothing in there can give GitHub a command.
console.log(wrong ? `::error title=Decisions logged::${wrong}` : "The description names the decisions that this PR adds, and no others.");
if (wrong) process.exitCode = 1;
