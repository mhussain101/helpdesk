// What is wrong with the open issues, and which tickets nothing blocks, for the skill `tidy-issues`. It only reads, through `gh`, so it
// works on the owner's Mac and in a cloud session.
//   node scripts/batch/check-issues.mts
import { gh, repoName } from "../claude-hooks/hook.mts";
import { connect } from "./github.mts";
import { canStart, faultsOf } from "./issues.mts";
import { ticketsOf } from "./rules.mts";

const github = connect({ repo: repoName(), token: "", api: "", retryMs: 300, fetch: async (url) => new Response(await gh(String(url))) });
const [open, pulls] = await Promise.all([github.openIssues(), github.openPulls()]);
const faults = open.flatMap((issue) => faultsOf(issue).map((fault) => `#${issue.number} ${fault}`));
console.log(`${open.length} open issues.\n`);
console.log(faults.length > 0 ? `To put right:\n${faults.join("\n")}\n` : "Nothing to put right that a script can see.\n");
console.log(`Nothing blocks, and no PR is open for: ${canStart(open, pulls.filter(({ head }) => !head.startsWith("batch/")).flatMap(ticketsOf)).map((number) => `#${number}`).join(", ") || "none"}`);
