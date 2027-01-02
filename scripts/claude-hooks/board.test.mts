import { expect, it } from "vitest";
import { startedOnBoard } from "./board.mts";

it("reads every page of the tickets, and of their cards only the one on our board", async () => {
  const card = (project: number, name?: string) => ({ project: { number: project }, fieldValueByName: name ? { name } : null });
  const ticket = (number: number, ...nodes: object[]) => ({ number, projectItems: { nodes } });
  const pages = [
    [ticket(1, card(1, "In progress")), ticket(2, card(1, "Backlog")), ticket(3, card(7, "Done"), card(1, "Ready")), ticket(4), ticket(5, card(1))],
    [ticket(6, card(1, "In review")), ticket(7, card(1, "Done"))],
  ];
  const asked: Record<string, string>[] = [];
  const started = await startedOnBoard("owner/app", async (_, variables) => {
    asked.push(variables);
    return { repository: { issues: { nodes: pages[asked.length - 1], pageInfo: { hasNextPage: asked.length < 2, endCursor: "next" } } } };
  });
  expect(started).toEqual([1, 6, 7]);
  expect(asked).toEqual([{ owner: "owner", name: "app" }, { owner: "owner", name: "app", after: "next" }]);
});
