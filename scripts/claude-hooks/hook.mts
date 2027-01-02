// What the Claude Code hooks beside this file share: reading a file, asking GitHub, in time, and answering Claude Code.
import { execFile, execFileSync } from "node:child_process";
import { readFileSync, writeSync } from "node:fs";
import { promisify } from "node:util";

const SECONDS = 10;

/** A file's text, or nothing when it can't be read. */
export function read(file: string | undefined): string {
  try {
    return file ? readFileSync(file, "utf8") : "";
  } catch {
    return "";
  }
}

/** `gh api`, as a cloud session's network lets nothing else through, and refuses GraphQL. */
export const gh = (url: string): Promise<string> => runGh(["api", url]);

/** Any `gh` command: its output, or the first line of why it failed. */
export async function runGh(args: string[]): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)("gh", args, { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: string };
    throw new Error((stderr || message).trim().split("\n")[0]);
  }
}

/** Asks GitHub's GraphQL API through `gh`: the answer's `data`. A cloud session's network refuses it. */
export async function graphql(query: string, variables: Record<string, string>): Promise<unknown> {
  const fields = Object.entries({ query, ...variables }).flatMap(([key, value]) => ["-f", `${key}=${value}`]);
  return (JSON.parse(await runGh(["api", "graphql", ...fields])) as { data: unknown }).data;
}

/** This checkout's repository on GitHub: `owner/name`. */
export function repoName(): string {
  const origin = execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const repo = origin.trim().match(/([^/:]+\/[^/]+?)(\.git)?$/)?.[1];
  if (!repo) throw new Error(`no GitHub repository in ${origin.trim()}`);
  return repo;
}

/** What `read` gives, or in one line why it couldn't. */
export async function inTime<T>(read: () => Promise<T>, seconds = SECONDS): Promise<{ value: T } | { problem: string }> {
  const late = new Promise<never>((_, fail) => setTimeout(() => fail(new Error(`GitHub didn't answer within ${seconds} seconds`)), seconds * 1000));
  try {
    return { value: await Promise.race([read(), late]) };
  } catch (error) {
    return { problem: (error as Error).message.split("\n")[0] };
  }
}

/** Ends the hook. It doesn't wait for a `gh` that is still asking. */
export function answer(output?: Record<string, unknown>): never {
  if (output) writeSync(1, JSON.stringify(output));
  process.exit(0);
}

/** Lines for the owner. `toClaude` goes to Claude, with the same lines. */
export function tell(event: string, lines: string, toClaude?: string): never {
  answer({
    systemMessage: lines,
    ...(toClaude ? { hookSpecificOutput: { hookEventName: event, additionalContext: `${toClaude}\n\n${lines}` } } : {}),
  });
}
