import { describe, expect, it } from "vitest";
import type { Issue } from "./github.mts";
import { canStart, faultsOf } from "./issues.mts";

const written = { Parent: "#39", "What to build": "A page.", "Acceptance criteria": "- [ ] It opens", Touches: "no schema; tickets", "Blocked by": "None (can start immediately)" };
const bodyOf = (sections: Partial<Record<keyof typeof written, string | null>> = {}) =>
  Object.entries({ ...written, ...sections }).filter(([, text]) => text !== null).map(([name, text]) => `## ${name}\n\n${text}\n`).join("\n");
const ticket = (number: number, more: Partial<Issue> = {}): Issue => ({
  number, title: `Ticket ${number}`, type: "Feature", labels: ["ready-for-agent"], body: bodyOf(), url: "", parent: 39, blockers: 0, openBlockers: 0, children: 0, assigned: false, ours: true, ...more,
});

describe("what is wrong with an issue", () => {
  it("is nothing when it has one state, every section and the links its text names", () => {
    expect(faultsOf(ticket(1))).toEqual([]);
    expect(faultsOf(ticket(1, { body: bodyOf({ "Blocked by": "- #43\n- #44, and #43 again" }).replaceAll("\n", "\r\n"), blockers: 2 }))).toEqual([]);
  });

  it("is having no state, or more than one", () => {
    expect(faultsOf(ticket(1, { labels: ["bug"] }))).toEqual(["has no state label"]);
    expect(faultsOf(ticket(1, { labels: ["admin", "ready-for-human", "merged-into-batch"] }))).toEqual(["has 2 state labels: ready-for-human, merged-into-batch"]);
  });

  it("isn't the label `blocked`, which stands beside the state and isn't one", () => {
    expect(faultsOf(ticket(1, { labels: ["ready-for-agent", "blocked"] }))).toEqual([]);
    expect(faultsOf(ticket(1, { labels: ["blocked"] }))).toEqual(["has no state label"]);
  });

  it("isn't having no state on a spec or a wayfinder's issue, which nobody builds", () => {
    expect(faultsOf(ticket(1, { title: "Spec: the portal", labels: [], body: "## Brief", parent: null }))).toEqual([]);
    expect(faultsOf(ticket(1, { labels: ["wayfinder:map"], body: "", parent: null }))).toEqual([]);
  });

  it("is having no type, on any issue: a ticket, one for the owner, a spec or a wayfinder's", () => {
    expect(faultsOf(ticket(1, { type: null }))).toEqual(["has no type"]);
    expect(faultsOf(ticket(1, { type: null, labels: ["ready-for-human"], body: "Decide this.", parent: null }))).toEqual(["has no type"]);
    expect(faultsOf(ticket(1, { type: null, title: "Spec: the portal", labels: [], body: "## Brief", parent: null }))).toEqual(["has no type"]);
    expect(faultsOf(ticket(1, { type: null, labels: ["wayfinder:map"], body: "", parent: null }))).toEqual(["has no type"]);
  });

  it("is a section that is missing or empty, on a ticket an agent may build", () => {
    expect(faultsOf(ticket(1, { body: bodyOf({ Touches: null, "Acceptance criteria": "" }) }))).toEqual(["has no Acceptance criteria", "has no Touches"]);
    expect(faultsOf(ticket(1, { body: bodyOf({ "What to build": "### The page\n\nA list." }) }))).toEqual([]);
    expect(faultsOf(ticket(1, { body: bodyOf({ Touches: null }) + "\n### Touches\n\ntickets" }))).toEqual(["has no Touches"]);
    expect(faultsOf(ticket(1, { labels: ["ready-for-human"], body: "Decide this.", parent: null }))).toEqual([]);
  });

  it("is a parent or blockers that differ from GitHub's links", () => {
    expect(faultsOf(ticket(1, { parent: null }))).toEqual(["names #39 as its parent, but GitHub links none"]);
    expect(faultsOf(ticket(1, { parent: 40 }))).toEqual(["names #39 as its parent, but GitHub links #40"]);
    expect(faultsOf(ticket(1, { labels: ["needs-triage"], body: "A fault." }))).toEqual(["names none as its parent, but GitHub links #39"]);
    expect(faultsOf(ticket(1, { body: bodyOf({ "Blocked by": "- #43\n- #44" }), blockers: 1 }))).toEqual(["names 2 blockers, but GitHub links 1"]);
    expect(faultsOf(ticket(1, { blockers: 1 }))).toEqual(["names 0 blockers, but GitHub links 1"]);
  });

  it("leaves out an issue named under a smaller heading, as that Action does", () => {
    expect(faultsOf(ticket(1, { body: bodyOf({ "Blocked by": "- #43\n\n### Why not #44\n\nSee #45." }), blockers: 1 }))).toEqual([]);
  });

  it("reads the one-line forms, as the Action that makes the links does", () => {
    const body = "Part of #39\nBlocked by: #43, other/repo#9\n";
    expect(faultsOf(ticket(1, { labels: ["needs-triage"], body, blockers: 1 }))).toEqual([]);
  });
});

describe("what can start now", () => {
  it("is each ready ticket whose blockers are closed or merged into the batch, without specs and tickets with an open PR", () => {
    const blockedBy = (...numbers: number[]) => ({ body: bodyOf({ "Blocked by": numbers.map((n) => `- #${n}`).join("\n") }), blockers: numbers.length });
    expect(
      canStart([
        ticket(1),
        ticket(2, { labels: ["merged-into-batch"] }),
        ticket(3, blockedBy(2, 99)),
        ticket(4, blockedBy(1, 2)),
        ticket(5, { title: "Spec: a release" }),
        ticket(6, { labels: ["ready-for-human"] }),
        ticket(7),
      ], [7]),
    ).toEqual([1, 3]);
  });

  it("leaves out a ticket with links its text doesn't name, as one may still block it", () => {
    expect(canStart([ticket(1, { blockers: 1 })], [])).toEqual([]);
  });
});
