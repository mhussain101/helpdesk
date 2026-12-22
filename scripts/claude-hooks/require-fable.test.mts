import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const script = path.join(import.meta.dirname, "require-fable.mts");

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "require-fable-"));
});

function hook(input: Record<string, unknown>) {
  const run = spawnSync("node", [script], {
    input: JSON.stringify({ session_id: "s1", ...input }),
    env: { ...process.env, TMPDIR: dir },
    encoding: "utf8",
  });
  expect(run.status).toBe(0);
  return run.stdout ? (JSON.parse(run.stdout) as Record<string, string | boolean>) : null;
}

const switchTo = (to_model: string) => hook({ hook_event_name: "PostModelSwitch", to_model });
const callTool = (model: string, extra: Record<string, unknown> = {}) =>
  hook({ hook_event_name: "PreToolUse", tool_name: "Bash", model, ...extra });
const type = (extra: Record<string, unknown> = {}) =>
  hook({ hook_event_name: "UserPromptExpansion", command_name: "mattpocock-skills:to-spec", ...extra });

function transcript(...lines: unknown[]) {
  const file = path.join(dir, "transcript.jsonl");
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return file;
}

describe("planning commands need Fable", () => {
  it("follows model switches, naming the command and the model when it blocks", () => {
    switchTo("claude-fable-5-2");
    expect(type()).toBeNull();
    switchTo("claude-opus-5-5");
    const result = type();
    expect(result?.decision).toBe("block");
    expect(result?.reason).toContain("/to-spec");
    expect(result?.reason).toContain("claude-opus-5-5");
  });

  it("falls back to the last model that answered, ignoring sub-agents and synthetic lines", () => {
    const transcript_path = transcript(
      { type: "assistant", message: { model: "claude-fable-5-2" } },
      { type: "assistant", isSidechain: true, message: { model: "claude-haiku-5-5" } },
      { type: "assistant", message: { model: "<synthetic>" } },
      { type: "user", message: { content: "hi" } },
    );
    expect(type({ transcript_path })).toBeNull();
  });

  it("blocks on the last model that answered when it isn't Fable", () => {
    const transcript_path = transcript({ type: "assistant", message: { model: "claude-sonnet-5-5" } });
    expect(type({ transcript_path })?.decision).toBe("block");
  });

  describe("as a new session's first message, before the model is known", () => {
    it("stops at the first tool call on another model, and at every one after until the session is on Fable", () => {
      expect(type()).toBeNull();
      for (let call = 0; call < 2; call++) {
        const result = callTool("claude-opus-5-5");
        expect(result?.continue).toBe(false);
        expect(result?.stopReason).toContain("/to-spec only runs on Fable");
      }
      expect(callTool("claude-fable-5-2")).toBeNull();
    });

    it("carries on when the session is on Fable, and doesn't check again", () => {
      type();
      expect(callTool("claude-fable-5-2")).toBeNull();
      expect(callTool("claude-opus-5-5")).toBeNull();
    });

    it("leaves sub-agents and other sessions alone", () => {
      type();
      expect(callTool("claude-haiku-5-5", { agent_id: "a1" })).toBeNull();
      expect(callTool("claude-opus-5-5", { session_id: "s2" })).toBeNull();
    });
  });

  it("never touches tool calls in a session that ran no planning command", () => {
    expect(callTool("claude-opus-5-5")).toBeNull();
  });
});

describe(".claude/settings.json", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, ".claude/settings.json"), "utf8"));

  it("covers the four planning commands, with or without the plugin's name, and nothing else", () => {
    const matcher = new RegExp(hooks.UserPromptExpansion[0].matcher);
    for (const name of ["grill-with-docs", "to-spec", "to-tickets", "improve-codebase-architecture"]) {
      expect(matcher.test(name)).toBe(true);
      expect(matcher.test(`mattpocock-skills:${name}`)).toBe(true);
    }
    for (const name of ["implement", "mattpocock-skills:tdd", "triage", "to-specs"]) {
      expect(matcher.test(name)).toBe(false);
    }
  });

  it("runs the script on every event it needs", () => {
    for (const event of ["PreToolUse", "PostModelSwitch", "UserPromptExpansion"]) {
      expect(hooks[event][0].hooks[0].args[0]).toBe("${CLAUDE_PROJECT_DIR}/scripts/claude-hooks/require-fable.mts");
    }
  });
});
