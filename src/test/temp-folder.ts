// Runs once before all the tests, ahead of database-snapshots.ts (vitest.config.mts). Tests make folders in the system's
// temporary folder for emails, files and databases, and none removes its own: on the owner's Mac they came to 46 GB in a week.
// So a run gets one folder there for itself, tmpdir() gives it to every test, and it is removed when the run ends: also when
// the run is told to stop part-way, which makes Vitest leave at once without tidying up.
//
// A run that is killed outright can't remove its folder. The next run does: a folder's name has the number of the process
// that made it, and it goes once no such process is left.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const RUN_FOLDER = "helpdesk-test-run-";

/** Whether this process is still there. One that may not be asked (another session's, inside Claude Code's sandbox) is. */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/** A folder that can't be removed now is left for the next run to try: it must not fail this one. */
function remove(folder: string) {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {}
}

export default function setup() {
  const system = tmpdir();
  for (const name of readdirSync(system)) {
    if (!name.startsWith(RUN_FOLDER)) continue;
    const pid = Number.parseInt(name.slice(RUN_FOLDER.length), 10);
    if (pid > 0 && !isRunning(pid)) remove(path.join(system, name));
  }

  const before = process.env.TMPDIR;
  const folder = mkdtempSync(path.join(system, `${RUN_FOLDER}${process.pid}-`));
  // The workers that run the tests start after this, with a copy of these variables.
  process.env.TMPDIR = folder;
  const removeFolder = () => remove(folder);
  process.once("exit", removeFolder);
  return () => {
    process.off("exit", removeFolder);
    if (before === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = before;
    removeFolder();
  };
}
