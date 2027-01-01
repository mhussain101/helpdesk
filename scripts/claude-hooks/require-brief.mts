// Claude Code hook (.claude/settings.json): /to-spec and /to-tickets wait until the owner has approved the one-page
// brief, which they read instead of the spec. See "Plan" in docs/workflow.md.
// - A brief is a message from Claude with the heading `# Brief: <name>`. The owner approves it by typing "Brief approved".
//   A changed brief needs approving again.
// - /to-tickets also runs when the spec it is given has the section `## Brief`.
// - `anyway` always runs. So does /to-tickets when GitHub doesn't answer, and then it says so.
// It can't tell whether a brief is any good, only that the owner has approved one.
import { readFileSync } from "node:fs";
import { answer, gh, inTime, repoName, tell } from "./hook.mts";

type HookInput = { hook_event_name: string; transcript_path?: string; command_name: string; command_args?: string };
type Entry = {
  type?: string; isSidechain?: boolean; message?: { content?: unknown }; origin?: { kind?: string };
  attachment?: { type?: string; prompt?: unknown; origin?: { kind?: string } };
};

/** A message's text, without its pictures and tool results. */
function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.filter((block) => block?.type === "text").map((block) => block.text).join("\n");
}

/** What the owner typed. Claude Code marks it "human", which other sessions, tools, hooks and schedules don't get. */
function typedByOwner({ type, message, origin, attachment }: Entry): string {
  if (type === "user" && origin?.kind === "human") return textOf(message?.content);
  // Typed while Claude was still working.
  if (type === "attachment" && attachment?.type === "queued_command" && attachment.origin?.kind === "human") return textOf(attachment.prompt);
  return "";
}

/** Whether the conversation's last brief is approved. A compaction leaves the earlier lines in the transcript. */
function briefIn(transcript: string): "none" | "waiting" | "approved" {
  let brief = "";
  let approved = false;
  for (const line of transcript.split("\n")) {
    let entry: Entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // The last line may still be being written.
    }
    if (entry.isSidechain) continue;
    if (entry.type === "assistant") {
      const shown = textOf(entry.message?.content).match(/^# Brief:[ \t]*\S[\s\S]*/m)?.[0].trim();
      if (shown && shown !== brief) {
        brief = shown;
        approved = false;
      }
    } else if (brief && /^\s*brief\s+approved\.?\s*$/i.test(typedByOwner(entry))) approved = true;
  }
  if (!brief) return "none";
  return approved ? "approved" : "waiting";
}

function read(file: string | undefined): string {
  try {
    return file ? readFileSync(file, "utf8") : "";
  } catch {
    return "";
  }
}

const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
const { command_args: args = "" } = input;
const command = input.command_name.split(":").pop();

if (/^\s*(\S*\d+\s+)?anyway\b/i.test(args)) answer();
const brief = briefIn(read(input.transcript_path));
if (brief === "approved") answer();

const spec = command === "to-tickets" ? args.match(/(?:^\s*|#|\/issues\/)(\d+)\b/)?.[1] : undefined;
if (spec) {
  const issue = await inTime(async () => JSON.parse(await gh(`/repos/${repoName()}/issues/${spec}`)) as { body: string | null });
  if ("problem" in issue) {
    tell(input.hook_event_name, `Whether #${spec} has an approved brief wasn't checked: ${issue.problem}`, "Tell the owner this first:");
  }
  if (/^## Brief[ \t]*$/m.test(issue.value.body ?? "")) answer();
}

answer({
  decision: "block",
  reason: [
    brief === "none" ? "There is no brief yet. Ask Claude for the one-page brief." : "Read the brief above, then type: Brief approved",
    ...(spec ? [`#${spec} has no "## Brief" section.`] : []),
    `\`/${command} ${spec ? `#${spec} ` : ""}anyway\` always runs.`,
  ].join("\n"),
});
