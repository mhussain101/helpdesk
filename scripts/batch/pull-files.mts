// The files that a PR changes, for the checks of its description (check-decisions.mts, check-ticket.mts).
import { execFileSync } from "node:child_process";

export const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const linesOf = (text: string) => text.split("\n").filter(Boolean);

/** The wanted files that differ between two commits, as they are in each. One that isn't there is left out. */
export function changedFiles(before: string, now: string, folders: string[], wanted: (path: string) => boolean) {
  const changed = linesOf(git("diff", "--name-only", "--no-renames", before, now, "--", ...folders)).filter(wanted);
  const at = (commit: string) => {
    const there = linesOf(git("ls-tree", "-r", "--name-only", commit, "--", ...folders));
    return changed.filter((file) => there.includes(file)).map((file) => ({ file, text: git("show", `${commit}:${file}`) }));
  };
  return { now: at(now), before: at(before) };
}
