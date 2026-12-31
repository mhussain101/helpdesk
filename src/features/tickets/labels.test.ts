import { expect, it } from "vitest";
import { goneIn } from "./labels";

it("says how long a deleted ticket has left, with one day on its last (#92)", () => {
  expect([30, 29, 2, 1].map(goneIn)).toEqual(["in 30 days", "in 29 days", "in 2 days", "in 1 day"]);
});
