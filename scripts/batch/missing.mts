// The one comment on an issue that says which section, state label or type it lacks, for .github/workflows/issue-check.yml. It changes as the
// issue does, and is deleted once nothing is missing. It quotes nothing of the issue, as the repository is public.
import type { GitHub, Issue } from "./github.mts";
import { missingFrom } from "./issues.mts";

const MARK = "<!-- batch: missing -->";

export async function sayWhatIsMissing(
  github: Pick<GitHub, "comments" | "comment" | "editComment" | "deleteComment">, issue: Pick<Issue, "number" | "title" | "type" | "labels" | "body">,
): Promise<void> {
  const missing = missingFrom(issue);
  const body = [
    "**To put right in this issue:**", "", ...missing.map((fault) => `- It ${fault}.`), "",
    "`docs/agents/issue-tracker.md` says what each section holds and which type is for what, and `docs/agents/triage-labels.md` which labels are states. This comment goes away once nothing is missing.",
    "", MARK,
  ].join("\n");
  const [old, ...extra] = (await github.comments(issue.number)).filter((comment) => comment.body.includes(MARK));
  for (const comment of extra) await github.deleteComment(comment.id);
  if (missing.length === 0) {
    if (old) await github.deleteComment(old.id);
  } else if (!old) await github.comment(issue.number, body);
  else if (old.body !== body) await github.editComment(old.id, body);
}
