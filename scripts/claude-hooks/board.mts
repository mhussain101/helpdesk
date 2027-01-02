// The project board (docs/agents/issue-tracker.md, "Project board"): moving a ticket on it, and reading which are started.
import { gh, graphql, repoName } from "./hook.mts";

// The board "Helpdesk", its field Status and that field's option "In progress" (`gh project field-list 1`).
const BOARD = { number: "1", id: "PVT_kwHOBOkblc4BwlJz", status: "PVTSSF_lAHOBOkblc4BwlJzzhug1Aw", inProgress: "9c73b742" };

/**
 * Moves the ticket's card to In progress. Only GraphQL can, which a cloud session's network refuses. Not with `gh project`: it always asks
 * for an organization's name too, which GitHub refuses a token with only the scope `project`, as the workflow's is.
 */
export async function moveToInProgress(number: number): Promise<void> {
  const { node_id: issue } = JSON.parse(await gh(`/repos/${repoName()}/issues/${number}`)) as { node_id: string };
  // Gives the card that is there already, if there is one.
  const added = (await graphql(
    "mutation ($board: ID!, $issue: ID!) { addProjectV2ItemById(input: { projectId: $board, contentId: $issue }) { item { id } } }",
    { board: BOARD.id, issue },
  )) as { addProjectV2ItemById: { item: { id: string } } };
  await graphql(
    "mutation ($board: ID!, $item: ID!, $field: ID!, $option: String!) { updateProjectV2ItemFieldValue(input: { projectId: $board, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option } }) { projectV2Item { id } } }",
    { board: BOARD.id, item: added.addProjectV2ItemById.item.id, field: BOARD.status, option: BOARD.inProgress },
  );
}

/** A ticket in one of these is being built, or is finished. */
const STARTED = ["In progress", "In review", "Done"];

/** What GitHub's GraphQL API answers to a query: its `data`. Only a token with the scope `project` can ask about the board. */
export type AskGraphql = (query: string, variables: Record<string, string>) => Promise<unknown>;
type Answer = {
  repository: { issues: {
    pageInfo: { hasNextPage: boolean; endCursor: string };
    nodes: { number: number; projectItems: { nodes: { project: { number: number }; fieldValueByName: { name?: string } | null }[] } }[];
  } };
};

/** The open `ready-for-agent` tickets that the board says are started. */
export async function startedOnBoard(repo: string, ask: AskGraphql): Promise<number[]> {
  const [owner, name] = repo.split("/");
  const started: number[] = [];
  for (let after = ""; ; ) {
    const answer = (await ask(
      `query ($owner: String!, $name: String!${after && ", $after: String!"}) { repository(owner: $owner, name: $name) {
        issues(first: 100, states: OPEN, labels: ["ready-for-agent"]${after && ", after: $after"}) {
          pageInfo { hasNextPage endCursor }
          nodes { number projectItems(first: 10) { nodes {
            project { number }
            fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
          } } }
        }
      } }`,
      { owner, name, ...(after && { after }) },
    )) as Answer;
    const { nodes, pageInfo } = answer.repository.issues;
    for (const { number, projectItems } of nodes) {
      const card = projectItems.nodes.find((item) => String(item.project.number) === BOARD.number);
      if (STARTED.includes(card?.fieldValueByName?.name ?? "")) started.push(number);
    }
    if (!pageInfo.hasNextPage) return started;
    after = pageInfo.endCursor;
  }
}
