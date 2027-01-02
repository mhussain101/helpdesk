// Moving a ticket on the project board (docs/agents/issue-tracker.md, "Project board").
import { repoName, runGh } from "./hook.mts";

// The board "Helpdesk", its field Status and that field's option "In progress" (`gh project field-list 1`).
const BOARD = { number: "1", id: "PVT_kwHOBOkblc4BwlJz", status: "PVTSSF_lAHOBOkblc4BwlJzzhug1Aw", inProgress: "9c73b742" };

/** Moves the ticket's card to In progress. `gh project` works only over GraphQL, which a cloud session's network refuses. */
export async function moveToInProgress(number: number): Promise<void> {
  const url = `https://github.com/${repoName()}/issues/${number}`;
  // Gives the card that is there already, if there is one. The board belongs to whoever `gh` is signed in as: the owner.
  const added = await runGh(["project", "item-add", BOARD.number, "--owner", "@me", "--url", url, "--format", "json"]);
  const { id } = JSON.parse(added) as { id: string };
  await runGh([
    "project", "item-edit", "--id", id, "--project-id", BOARD.id, "--field-id", BOARD.status,
    "--single-select-option-id", BOARD.inProgress,
  ]);
}
