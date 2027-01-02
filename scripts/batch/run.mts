// The batch automation's way in, for .github/workflows/batch.yml, claude-code-review.yml, batch-fix.yml,
// repeated-mistakes.yml and issue-check.yml. Needs no npm install.
//   node scripts/batch/run.mts tick                              look at the open batch and do what is due
//   node scripts/batch/run.mts verdict <pr> <commit>             record what the review said, given in REVIEW
//   node scripts/batch/run.mts logs <run>                        print the failed jobs' logs, for Claude to read
//   node scripts/batch/run.mts open-fix <batch> <patch file>     open the PR with Claude's fix; FIX_SUMMARY says what it does
//   node scripts/batch/run.mts file-repeated <batch>             file the mistakes made more than once, given in ANSWER
//   node scripts/batch/run.mts check-issue <issue>             say on the issue which section, state label or type it lacks
//   node scripts/batch/run.mts slack-test                        send the owner two messages in Slack, one that tags them
import { appendFileSync } from "node:fs";
import { startedOnBoard } from "../claude-hooks/board.mts";
import { gitIn } from "./git.mts";
import { connect, graphqlWith } from "./github.mts";
import { sayWhatIsMissing } from "./missing.mts";
import { readVerdict } from "./rules.mts";
import { connectSlack } from "./slack.mts";
import { fileRepeated, openFix, tick, type Context } from "./tick.mts";

const { GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_OWNER: owner, GITHUB_STEP_SUMMARY: summary } = process.env;
if (!token || !repo || !owner) throw new Error("GH_TOKEN, GITHUB_REPOSITORY and GITHUB_REPOSITORY_OWNER must be set.");

const { SLACK_WEBHOOK_URL: webhook, SLACK_OWNER_ID: slackOwner, BOARD_TOKEN: boardToken } = process.env;
const github = connect({ repo, token });
const context: Context = {
  github,
  git: gitIn(process.cwd()),
  now: new Date(),
  autoMerge: process.env.AUTO_MERGE === "on",
  owner,
  repo,
  log(line) {
    console.log(line);
    if (summary) appendFileSync(summary, `${line}\n\n`);
  },
  ...(webhook && { slack: connectSlack({ webhook, owner: slackOwner }) }),
  ...(boardToken && { onBoard: () => startedOnBoard(repo, graphqlWith(boardToken)) }),
};

const [command, ...args] = process.argv.slice(2);
if (command === "tick") await tick(context);
else if (command === "verdict" && args[1]) {
  const { passed, findings, says } = readVerdict(process.env.REVIEW ?? "");
  // The verdict first: findings that can't be posted still block the merge.
  await github.setVerdict(args[1], passed, says, `https://github.com/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`);
  if (findings.length > 0) await github.postFindings(Number(args[0]), args[1], findings);
  context.log(says);
  if (!passed) process.exitCode = 1;
} else if (command === "logs" && args[0]) console.log((await github.failedLogs(Number(args[0]))).join("\n\n"));
else if (command === "open-fix" && args[1]) await openFix(context, args[0], args[1], process.env.FIX_SUMMARY ?? "");
else if (command === "file-repeated" && args[0]) await fileRepeated(context, args[0], process.env.ANSWER ?? "");
else if (command === "check-issue" && args[0]) await sayWhatIsMissing(github, await github.issue(Number(args[0])));
else if (command === "slack-test") {
  if (!context.slack) throw new Error("The secret SLACK_WEBHOOK_URL isn't set: docs/agents/batches.md, \"Slack\".");
  if (!slackOwner) throw new Error("The variable SLACK_OWNER_ID isn't set: docs/agents/batches.md, \"Slack\".");
  for (const message of ["⚪ A test. This one doesn't tag you.\nYou: nothing.", "🔴 A test. This one tags you.\nYou: nothing more, Slack is set up."]) {
    const refused = await context.slack(message);
    if (refused) throw new Error(`Slack didn't take the message: ${refused.problem}.`);
  }
  context.log("Slack took both messages.");
} else {
  console.error("Say tick, verdict <pr> <commit>, logs <run>, open-fix <batch> <patch file>, file-repeated <batch>, check-issue <issue> or slack-test.");
  process.exit(1);
}
