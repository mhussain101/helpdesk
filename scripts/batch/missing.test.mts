import { describe, expect, it } from "vitest";
import type { Comment, Issue } from "./github.mts";
import { sayWhatIsMissing } from "./missing.mts";

const body = (touches = "## Touches\n\ntickets\n\n") => `## Parent\n\n#39\n\n## What to build\n\nA page.\n\n## Acceptance criteria\n\n- [ ] It opens\n\n${touches}## Blocked by\n\n- #43\n`;
const ticket = (more: Partial<Issue> = {}): Issue => ({
  number: 7, title: "A page", type: "Feature", labels: ["ready-for-agent"], body: body(), url: "", parent: 39, blockers: 1, openBlockers: 0, children: 0, assigned: false, ours: true, ...more,
});

/** One issue's comments by the automation. */
function talkOf(...comments: Comment[]) {
  let id = 100;
  const changes: string[] = [];
  const at = (wanted: number) => comments.findIndex((c) => c.id === wanted);
  const github = {
    comments: async () => comments.map((c) => ({ ...c })),
    comment: async (_: number, text: string) => (changes.push("add"), comments.push({ id: ++id, body: text }), id),
    editComment: async (wanted: number, text: string) => void (changes.push("edit"), (comments[at(wanted)].body = text)),
    deleteComment: async (wanted: number) => void (changes.push("delete"), comments.splice(at(wanted), 1)),
  };
  return { comments, changes, say: (issue: Issue) => sayWhatIsMissing(github, issue) };
}

describe("the comment about what an issue lacks", () => {
  it("names the missing section, and is gone once it is written", async () => {
    const talk = talkOf();
    await talk.say(ticket({ body: body("") }));
    expect(talk.comments).toHaveLength(1);
    expect(talk.comments[0].body).toContain("- It has no Touches.\n");
    await talk.say(ticket());
    expect(talk.comments).toEqual([]);
  });

  it("is there while the issue has no state label, or two, and gone once it has one", async () => {
    const talk = talkOf();
    await talk.say(ticket({ labels: ["bug"] }));
    expect(talk.comments[0].body).toContain("- It has no state label.\n");
    await talk.say(ticket({ labels: ["bug", "needs-info", "ready-for-human"] }));
    expect(talk.comments).toHaveLength(1);
    expect(talk.comments[0].body).toContain("- It has 2 state labels: needs-info, ready-for-human.\n");
    await talk.say(ticket({ labels: ["bug", "ready-for-human"] }));
    expect(talk.comments).toEqual([]);
  });

  it("is there while the issue has no type, and gone once it has one", async () => {
    const talk = talkOf();
    await talk.say(ticket({ type: null }));
    expect(talk.comments).toHaveLength(1);
    expect(talk.comments[0].body).toContain("- It has no type.\n");
    await talk.say(ticket({ type: "Bug" }));
    expect(talk.comments).toEqual([]);
  });

  it("stays one, and is left alone when nothing about it changed", async () => {
    const talk = talkOf();
    for (const touches of ["", "", "## Touches\n\n"]) await talk.say(ticket({ body: body(touches) }));
    expect(talk.changes).toEqual(["add"]);
  });

  it("becomes one again, if two were ever made", async () => {
    const talk = talkOf();
    await talk.say(ticket({ body: body("") }));
    talk.comments.push({ ...talk.comments[0], id: 1 });
    await talk.say(ticket({ body: body("") }));
    expect(talk.comments).toHaveLength(1);
  });

  it("never speaks of a parent or blocker link, which another Action makes at the same moment", async () => {
    const talk = talkOf();
    await talk.say(ticket({ parent: null, blockers: 0 }));
    expect(talk.comments).toEqual([]);
    await talk.say(ticket({ parent: null, blockers: 0, body: body("") }));
    expect(talk.comments[0].body).not.toMatch(/GitHub links|#\d/);
  });

  it("leaves the automation's other comments alone", async () => {
    const talk = talkOf({ id: 1, body: "CI failed on `main` again." });
    await talk.say(ticket({ body: body("") }));
    await talk.say(ticket());
    expect(talk.comments).toEqual([{ id: 1, body: "CI failed on `main` again." }]);
  });

  it("quotes nothing of the issue, which could tag people or hold a link", async () => {
    const talk = talkOf();
    await talk.say(ticket({ title: "@everyone", labels: ["ready-for-agent", "@label"], body: "## What to build\n\n@someone https://bad.test" }));
    expect(talk.comments[0].body).not.toMatch(/@|https:/);
  });
});
