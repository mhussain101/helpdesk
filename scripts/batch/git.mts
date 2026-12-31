// The branches the batch automation makes: undo a ticket, bring it back, and hold Claude's fix. Works in a full clone whose
// "origin" it may push to. Each says which commit it pushed; a branch that can't be made cleanly isn't pushed, and says null.
import { execFileSync, spawnSync } from "node:child_process";

export interface Git {
  /** A branch from `base` that undoes these commits, given oldest first. Null if they no longer undo cleanly. */
  revert(base: string, branch: string, commits: string[]): string | null;
  /** A branch from `base` with this commit made again. Null if it no longer applies, or is there already. */
  again(base: string, branch: string, commit: string): string | null;
  /** A branch from `base` with this patch. Null if it is empty or doesn't apply. */
  patch(base: string, branch: string, file: string, message: string): string | null;
}

export function gitIn(folder: string): Git {
  const run = (...args: string[]) => execFileSync("git", args, { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const works = (...args: string[]) => {
    const { status, stderr } = spawnSync("git", args, { cwd: folder, encoding: "utf8" });
    if (status !== 0) console.log(`git ${args[0]}: ${stderr.trim()}`);
    return status === 0;
  };

  /** Makes the branch with `change`, and pushes it if that worked and changed something. */
  function branchWith(base: string, branch: string, change: () => boolean): string | null {
    run("config", "user.name", "github-actions[bot]");
    run("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");
    run("fetch", "--quiet", "origin", base);
    const start = run("rev-parse", "FETCH_HEAD").trim();
    run("checkout", "--quiet", "--force", "--detach", start);
    if (!change()) {
      run("reset", "--quiet", "--hard", start); // also ends a half-done revert or cherry-pick
      return null;
    }
    if (works("diff", "--quiet", start, "HEAD")) return null;
    // --force: left by an earlier run that stopped before opening the PR. These branches are only ever this script's.
    const made = run("rev-parse", "HEAD").trim();
    return works("push", "--quiet", "--force", "origin", `${made}:refs/heads/${branch}`) ? made : null;
  }

  return {
    revert: (base, branch, commits) =>
      branchWith(base, branch, () => [...commits].reverse().every((commit) => works("revert", "--no-edit", commit))),
    again: (base, branch, commit) => branchWith(base, branch, () => works("cherry-pick", commit)),
    patch: (base, branch, file, message) =>
      branchWith(base, branch, () => works("apply", "--index", "--binary", file) && works("commit", "--quiet", "-m", message)),
  };
}
