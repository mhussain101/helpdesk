// Claude Code hook (.claude/settings.json): the planning commands only run on Fable, because a mistake in a spec or a
// ticket spreads to everything built from it. See "Which model for what" in docs/HOW-WE-WORK.md.
//
// Claude Code doesn't tell UserPromptExpansion (you typed a command) which model the session is on. So:
// - PostModelSwitch notes each switch in a temp file per session. Without a note, the last model that answered in the
//   transcript counts. Either way a wrong model is refused before anything runs.
// - In a new session's first message neither exists yet. The command starts, marked "unchecked", and PreToolUse, which
//   is told the model, stops the session at its first tool call unless it is Fable.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

type HookInput = {
  hook_event_name: string;
  session_id: string;
  transcript_path?: string;
  model?: string;
  to_model?: string;
  command_name?: string;
  agent_id?: string;
};

const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
const notes = path.join(tmpdir(), "helpdesk-session-models");
const note = path.join(notes, path.basename(input.session_id));
const unchecked = `${note}.unchecked`;

const isFable = (model: string) => /fable/i.test(model);

function save(file: string, text: string) {
  mkdirSync(notes, { recursive: true });
  writeFileSync(file, text);
}

function read(file: string | undefined) {
  try {
    return file ? readFileSync(file, "utf8") : "";
  } catch {
    return "";
  }
}

function lastModelInTranscript() {
  for (const line of read(input.transcript_path).split("\n").reverse()) {
    if (!line.includes('"assistant"')) continue;
    try {
      const entry = JSON.parse(line);
      const model = entry.message?.model;
      if (entry.type === "assistant" && !entry.isSidechain && model && model !== "<synthetic>") return model as string;
    } catch {
      // A line still being written.
    }
  }
  return "";
}

const refusal = (command: string, model: string) =>
  `${command} only runs on Fable, and this session is on ${model}. Pick Fable in the model picker, then run it again.`;

switch (input.hook_event_name) {
  case "PostModelSwitch":
    if (input.to_model) save(note, input.to_model);
    break;

  case "UserPromptExpansion": {
    const command = `/${input.command_name?.split(":").pop()}`;
    const model = read(note) || lastModelInTranscript();
    if (!model) save(unchecked, command);
    else if (!isFable(model)) console.log(JSON.stringify({ decision: "block", reason: refusal(command, model) }));
    break;
  }

  case "PreToolUse": {
    // A sub-agent may rightly be on another model: only the session itself is checked.
    if (input.agent_id || !input.model || !existsSync(unchecked)) break;
    if (isFable(input.model)) {
      rmSync(unchecked, { force: true });
      break;
    }
    const reason = refusal(read(unchecked), input.model);
    console.log(
      JSON.stringify({
        continue: false,
        stopReason: reason,
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: reason,
        },
      }),
    );
    break;
  }
}
