// Fails when a ticket PR's description was written for another ticket: it names another one than the PR's title, or its "Test cases"
// aren't the ones that the PR adds or changes. Run it on the ticket's branch before opening the PR, once all is committed:
//   node scripts/batch/check-ticket.mts --base origin/<batch> --title "<title>" --body-file <file>
// .github/workflows/pr-changed.yml runs it without these, in a checkout of GitHub's own test merge of the PR: its first parent is the
// batch, so cases that only the batch has aren't the PR's. Needs no token: the description is in the event that started the workflow.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { changedFiles, git } from "./pull-files.mts";
import { isCaseFile, wrongCases, wrongTicket } from "./rules.mts";

const { values } = parseArgs({ options: { base: { type: "string" }, title: { type: "string" }, "body-file": { type: "string" } } });

/** The title and description, and the commit of the batch that the PR is compared with. */
function given(): { title: string; body: string; batch: string } {
  const { base, title, "body-file": file } = values;
  if (base && title && file) return { title, body: readFileSync(file, "utf8"), batch: git("merge-base", base, "HEAD").trim() };
  const event = process.env.GITHUB_EVENT_PATH;
  if (!event) {
    console.error('Say what the PR will be: --base origin/<batch> --title "<title>" --body-file <file>');
    process.exit(1);
  }
  const { pull_request: pull } = JSON.parse(readFileSync(event, "utf8")) as { pull_request: { title: string; body: string | null } };
  return { title: pull.title, body: pull.body ?? "", batch: "HEAD^1" };
}

const { title, body, batch } = given();
const cases = changedFiles(batch, "HEAD", ["docs/test-scripts", "e2e"], isCaseFile);
const ticket = wrongTicket({ title, body });
const testCases = wrongCases(body, cases.now, cases.before);
// Of the description they hold only numbers, so nothing in there can give GitHub a command.
if (ticket) console.log(`::error title=Ticket::${ticket}`);
if (testCases) console.log(`::error title=Test cases::${testCases}`);
if (ticket || testCases) process.exitCode = 1;
else console.log("The description names this PR's own ticket and test cases, and no others.");
