// Fails when "Decisions logged" in a ticket PR's description doesn't match the rows the PR adds to the decision log. For
// .github/workflows/pr-changed.yml, in a checkout of GitHub's own test merge of the PR: its first parent is the batch, so rows
// that only the batch has aren't the PR's. Needs no token: the description is in the event that started the workflow.
//   node scripts/batch/check-decisions.mts
import { readFileSync } from "node:fs";
import { changedFiles } from "./pull-files.mts";
import { isDecisionLog, wrongDecisions } from "./rules.mts";

const { pull_request: pull } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8")) as { pull_request: { body: string | null } };
const log = changedFiles("HEAD^1", "HEAD", ["docs"], isDecisionLog);
const textOf = (files: { text: string }[]) => files.map(({ text }) => text).join("\n");

const wrong = wrongDecisions(pull.body ?? "", textOf(log.now), textOf(log.before));
// Of the description it holds only numbers, so nothing in there can give GitHub a command.
console.log(wrong ? `::error title=Decisions logged::${wrong}` : "The description names the decisions that this PR adds, and no others.");
if (wrong) process.exitCode = 1;
