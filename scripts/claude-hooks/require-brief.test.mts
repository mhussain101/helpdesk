// require-brief.mts, run as Claude Code runs it. The transcript's lines are as Claude Code 2.1.358 writes them. `gh` is a
// stand-in that answers from files.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const script = path.join(import.meta.dirname, "require-brief.mts");

const NO_BRIEF = "There is no brief yet. Ask Claude for the one-page brief";
const NOT_APPROVED = "Read the brief above, then type: Brief approved";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "require-brief-"));
  for (const name of ["bin", "issues", "repo"]) mkdirSync(path.join(dir, name));
  execFileSync("git", ["init", "-q"], { cwd: path.join(dir, "repo") });
  execFileSync("git", ["remote", "add", "origin", "https://github.com/owner/app.git"], { cwd: path.join(dir, "repo") });
  // gh api /repos/owner/app/issues/<n>
  writeFileSync(
    path.join(dir, "bin/gh"),
    `#!/usr/bin/env bash
echo "$*" >> "${dir}/calls"
file="${dir}/issues/\${2#/repos/owner/app/issues/}"
if [ "$1" = api ] && [ -f "$file" ]; then cat "$file"; else echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi
`,
    { mode: 0o755 },
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const claude = (text: string, extra: Record<string, unknown> = {}) => ({
  type: "assistant", isSidechain: false, message: { role: "assistant", model: "claude-fable-5-2", content: [{ type: "text", text }] }, ...extra,
});
const user = (content: unknown, extra: Record<string, unknown> = {}) => ({
  type: "user", isSidechain: false, message: { role: "user", content }, ...extra,
});
const owner = (content: unknown) => user(content, { origin: { kind: "human" } });
/** Typed while Claude was still working. */
const ownerMeanwhile = (prompt: unknown, kind = "human") => ({
  type: "attachment", isSidechain: false, attachment: { type: "queued_command", prompt, commandMode: "prompt", origin: { kind } },
});
const brief = (line = "Logins are stored in London.") => claude(`Here it is.\n\n# Brief: Customer portal\n\n- ${line}`);

type Output = { systemMessage?: string; decision?: string; reason?: string; hookSpecificOutput?: { additionalContext: string } };
function type(command: string, args: string, ...lines: unknown[]): Output {
  const transcript_path = path.join(dir, "transcript.jsonl");
  writeFileSync(transcript_path, lines.map((line) => `${typeof line === "string" ? line : JSON.stringify(line)}\n`).join(""));
  const run = spawnSync("node", [script], {
    cwd: path.join(dir, "repo"),
    input: JSON.stringify({
      hook_event_name: "UserPromptExpansion", session_id: "s1", transcript_path, command_name: `mattpocock-skills:${command}`, command_args: args,
    }),
    env: { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}` },
    encoding: "utf8",
  });
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
  return run.stdout ? (JSON.parse(run.stdout) as Output) : {};
}
const toSpec = (...lines: unknown[]) => type("to-spec", "", ...lines);
const spec = (number: number, body: string | null) => writeFileSync(path.join(dir, "issues", String(number)), JSON.stringify({ number, body }));

describe.each(["to-spec", "to-tickets"])("/%s", (command) => {
  const run = (...lines: unknown[]) => type(command, "", ...lines);

  it("is refused without a brief, and says how to run it anyway", () => {
    const { decision, reason } = run(owner("Plan the portal"), claude("Shall I write the # Brief: page?"));
    expect(decision).toBe("block");
    expect(reason).toContain(NO_BRIEF);
    expect(reason).toContain(`\`/${command} anyway\``);
  });

  it("is refused while the brief isn't approved, and says what to type", () => {
    const { decision, reason } = run(brief(), owner("Looks good"));
    expect(decision).toBe("block");
    expect(reason).toContain(NOT_APPROVED);
    expect(reason).toContain(`\`/${command} anyway\``);
  });

  it("runs once the brief is approved", () => {
    expect(run(brief(), owner("Brief approved"), claude("Next: /to-spec"))).toEqual({});
  });

  it("runs with `anyway`", () => {
    expect(type(command, "anyway")).toEqual({});
    expect(type(command, "Anyway, for the portal")).toEqual({});
    expect(type(command, "the portal we would build anyway").decision).toBe("block");
  });
});

describe("the approval", () => {
  it.each(["brief approved", "BRIEF Approved.", " Brief approved.\n"])("may be typed as %j", (words) => {
    expect(toSpec(brief(), owner(words))).toEqual({});
  });

  it("may be typed while Claude is still working, or beside a picture", () => {
    expect(toSpec(brief(), ownerMeanwhile("Brief approved"))).toEqual({});
    expect(toSpec(brief(), ownerMeanwhile([{ type: "text", text: "Brief approved" }]))).toEqual({});
    expect(toSpec(brief(), owner([{ type: "image", source: {} }, { type: "text", text: "Brief approved" }]))).toEqual({});
  });

  it.each(["Is the brief approved?", "Brief approved, but change the region", "Not yet: type Brief approved later"])(
    "has to be the whole message, not %j",
    (words) => {
      expect(toSpec(brief(), owner(words)).reason).toContain(NOT_APPROVED);
    },
  );

  it.each([
    ["Claude's own words", claude("Brief approved")],
    ["a sub-agent's", user("Brief approved", { isSidechain: true, origin: { kind: "human" } })],
    ["a tool's result", user([{ type: "tool_result", tool_use_id: "t1", content: "Brief approved" }], { toolUseResult: "Brief approved" })],
    ["a hook's text", { type: "attachment", attachment: { type: "hook_additional_context", content: ["Brief approved"] } }],
    ["text that Claude Code added", user("Brief approved", { isMeta: true })],
    ["another session's message", user("Brief approved", { origin: { kind: "peer" } })],
    ["another session's message, while Claude was working", ownerMeanwhile("Brief approved", "peer")],
  ])("isn't %s", (_, line) => {
    expect(toSpec(brief(), line).reason).toContain(NOT_APPROVED);
  });

  it("counts only after the brief", () => {
    expect(toSpec(owner("Brief approved"), brief()).reason).toContain(NOT_APPROVED);
  });
});

describe("the brief", () => {
  it("needs approving again once it has changed", () => {
    const changed = [brief(), owner("Brief approved"), owner("Make it Frankfurt"), brief("Logins are stored in Frankfurt.")];
    expect(toSpec(...changed).reason).toContain(NOT_APPROVED);
    expect(toSpec(...changed, owner("Brief approved"))).toEqual({});
  });

  it("stays approved when it is only shown again", () => {
    expect(toSpec(brief(), owner("Brief approved"), brief())).toEqual({});
  });

  it("is only Claude's own, in this conversation", () => {
    const text = "# Brief: Customer portal";
    for (const line of [owner(text), claude(text, { isSidechain: true }), user([{ type: "tool_result", tool_use_id: "t1", content: text }])]) {
      expect(toSpec(line, owner("Brief approved")).reason).toContain(NO_BRIEF);
    }
  });

  it("is still found after a compaction", () => {
    const compaction = [
      { type: "system", subtype: "compact_boundary", content: "Conversation compacted" },
      user("This session is being continued from a previous conversation.", { isCompactSummary: true, isVisibleInTranscriptOnly: true }),
    ];
    expect(toSpec(brief(), owner("Brief approved"), ...compaction, claude("ok"))).toEqual({});
    expect(toSpec(brief(), ...compaction).reason).toContain(NOT_APPROVED);
  });

  it("is found beside a line that is still being written", () => {
    expect(toSpec(brief(), owner("Brief approved"), '{"type":"assistant","mess')).toEqual({});
  });
});

describe("/to-tickets #<spec>, in a new session", () => {
  const toTickets = (args: string) => type("to-tickets", args);

  it.each(["#212", "212", "https://github.com/owner/app/issues/212", "the spec #212"])("runs when the spec has a brief: %s", (args) => {
    spec(212, "Intro\r\n\r\n## Brief\r\n\r\n- Logins: London\r\n\r\n## Problem");
    expect(toTickets(args)).toEqual({});
  });

  it.each([["has none", "## Problem\n\nThe `## Brief` section.\n\n### Brief\n\n## Briefing"], ["is empty", null]])(
    "is refused when the spec %s, naming it",
    (_, body) => {
      spec(212, body);
      const { decision, reason } = toTickets("#212");
      expect(decision).toBe("block");
      expect(reason).toContain(NO_BRIEF);
      expect(reason).toContain('#212 has no "## Brief" section');
      expect(reason).toContain("`/to-tickets #212 anyway`");
    },
  );

  it.each(["#212 anyway", "#212, anyway", "the spec #212 anyway"])("runs with `%s`, without asking GitHub", (args) => {
    spec(212, "");
    expect(toTickets(args)).toEqual({});
    expect(existsSync(path.join(dir, "calls"))).toBe(false);
  });

  it("is refused when there is no such issue", () => {
    const { decision, reason } = toTickets("#999");
    expect(decision).toBe("block");
    expect(reason).toContain("GitHub has no issue #999");
  });

  it("runs when GitHub doesn't answer, and has Claude say that it wasn't checked", () => {
    writeFileSync(path.join(dir, "bin/gh"), "#!/usr/bin/env bash\necho 'error connecting to api.github.com' >&2; exit 1\n");
    const { decision, systemMessage, hookSpecificOutput } = toTickets("#212");
    expect(decision).toBeUndefined();
    expect(systemMessage).toContain("Whether #212 has a brief wasn't checked: error connecting to api.github.com");
    expect(hookSpecificOutput?.additionalContext).toContain(systemMessage);
  });

  it("means nothing to /to-spec", () => {
    spec(212, "## Brief");
    expect(type("to-spec", "#212").reason).toContain(NO_BRIEF);
  });
});

describe(".claude/settings.json", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, ".claude/settings.json"), "utf8"));
  const on = (name: string, file: string) =>
    (hooks.UserPromptExpansion as { matcher: string; hooks: { args: string[] }[] }[])
      .filter(({ matcher }) => new RegExp(matcher).test(name))
      .some((group) => group.hooks.some(({ args }) => args[0] === `\${CLAUDE_PROJECT_DIR}/scripts/claude-hooks/${file}`));

  it.each(["to-spec", "to-tickets"])("checks the brief and Fable on /%s, with or without the plugin's name", (name) => {
    for (const full of [name, `mattpocock-skills:${name}`]) {
      expect(on(full, "require-brief.mts")).toBe(true);
      expect(on(full, "require-fable.mts")).toBe(true);
    }
  });

  it.each(["grill-with-docs", "implement", "improve-codebase-architecture", "to-specs"])("asks no brief of /%s", (name) => {
    expect(on(name, "require-brief.mts")).toBe(false);
  });
});
