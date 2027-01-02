import { describe, expect, it } from "vitest";
import { gate, nextTicket, type OpenPull, type Seen, type Ticket, touchesOf, whatsNext } from "./ticket-rules.mts";

const ticket = (number: number, touches?: string, more: Partial<Ticket> = {}): Ticket => ({
  number,
  title: `Ticket ${number}`,
  body: `## What to do\n\nThe workspace schema and tickets.\n${touches === undefined ? "" : `\n## Touches\n\n${touches}\n`}\n## Blocked by\n\n- #1\n`,
  blockers: [],
  started: false,
  ...more,
});
const spec = (number: number, more: Partial<Ticket> = {}) => ticket(number, undefined, { title: `Spec: release ${number}`, ...more });
const pull = (number: number, more: Partial<OpenPull> = {}): OpenPull => ({
  number, title: `PR title ${number}`, tickets: [], files: [], waitsForOwner: false, ...more,
});
const seen = (ready: Ticket[], pulls: OpenPull[] = []): Seen => ({ ready, pulls });
const twelve = Array.from({ length: 12 }, (_, i) => pull(500 + i, { waitsForOwner: true }));

describe("what a ticket touches", () => {
  it("reads the schemas and the areas, apart from other sections", () => {
    expect(touchesOf(ticket(1, "workspace schema; tickets; the inbox screen").body)).toEqual({
      schemas: ["workspace"], areas: ["tickets", "the inbox screen"],
    });
  });

  it("reads several schemas in one part or in many, on one line or a list", () => {
    expect(touchesOf(ticket(1, "main and region schemas; auth").body)?.schemas).toEqual(["main", "region"]);
    expect(touchesOf(ticket(1, "- main schema\r\n- Workspace schema\r\n- auth").body)).toEqual({ schemas: ["main", "workspace"], areas: ["auth"] });
  });

  it("knows no schema from none said", () => {
    expect(touchesOf(ticket(1, "no schema; settings").body)).toEqual({ schemas: [], areas: ["settings"] });
    expect(touchesOf(ticket(1).body)).toBeNull();
    expect(touchesOf(ticket(1, "").body)).toBeNull();
  });
});

describe("/implement #<n> is let through", () => {
  it("when nothing is in its way", () => {
    expect(gate(seen([ticket(10, "workspace schema; tickets")]), ticket(10, "workspace schema; tickets"), [])).toEqual({});
  });

  it("when every blocker is built", () => {
    expect(gate(seen([]), ticket(10, "no schema; tickets", { blockers: [{ number: 9, built: true }] }), [])).toEqual({});
  });

  it("when this session started the same ticket before, even after another", () => {
    expect(gate(seen([]), ticket(10, "no schema; tickets"), [10])).toEqual({});
    expect(gate(seen([]), ticket(10, "no schema; tickets"), [10, 11])).toEqual({});
  });

  it("when the only PR in its way is its own", () => {
    const own = pull(50, { tickets: [10], files: ["drizzle-workspace/0040_x.sql", "src/features/tickets/a.ts"] });
    expect(gate(seen([], [own]), ticket(10, "workspace schema; tickets"), [])).toEqual({});
  });

  it("when a PR has a migration for another schema", () => {
    const other = pull(50, { files: ["drizzle/0040_x.sql", "drizzle/meta/_journal.json"] });
    expect(gate(seen([], [other]), ticket(10, "main and workspace schemas; tickets"), [])).toEqual({});
  });

  it("when 11 PRs wait for the owner, and others don't", () => {
    expect(gate(seen([], [...twelve.slice(1), pull(50), pull(51)]), ticket(10, "no schema; tickets"), [])).toEqual({});
  });
});

describe("/implement #<n> is refused", () => {
  it("while a blocker isn't built, naming only that one, and another ticket", () => {
    const blockers = [{ number: 8, built: true }, { number: 9, built: false }];
    const { refusal } = gate(seen([ticket(10, "no schema; a", { blockers }), ticket(12, "no schema; b")]), ticket(10, "no schema; a", { blockers }), []);
    expect(refusal).toBe(
      "#10 can't start now: #9, which blocks it, isn't built yet.\n" +
        "Take this one instead: `/implement #12` (Ticket 12).\n" +
        "To start #10 all the same: `/implement #10 anyway`.",
    );
  });

  it.each([["main", "drizzle-main/0003_x.sql"], ["region", "drizzle/0012_x.sql"], ["workspace", "drizzle-workspace/0040_x.sql"]])(
    "while an open PR has a migration for its schema: %s",
    (schema, file) => {
      const { refusal } = gate(seen([], [pull(50, { files: [file] })]), ticket(10, `${schema} schema; tickets`), []);
      expect(refusal).toContain(`PR 50 has a migration for the ${schema} schema, which it changes too.`);
      expect(refusal).toContain("No other ticket can start now either. Wait for PR 50 to merge.");
    },
  );

  it("without naming a PR to wait for that only shares an area", () => {
    const blocked = ticket(10, "no schema; tickets", { blockers: [{ number: 9, built: false }] });
    const { refusal } = gate(seen([], [pull(50, { files: ["src/features/tickets/a.ts"] })]), blocked, []);
    expect(refusal).toContain("Wait for #9 to be built.");
  });

  it("when this session already started another, sending the owner to a new session with the same ticket", () => {
    const { refusal } = gate(seen([ticket(10, "no schema; a"), ticket(12, "no schema; b")]), ticket(12, "no schema; b"), [11]);
    expect(refusal).toContain("this session already started #11");
    expect(refusal).toContain("Start a new session, and paste `/implement #12` there.");
    expect(refusal).not.toContain("#10");
  });

  it("names another ticket for a new session when this session and the ticket are both in the way", () => {
    const blocked = ticket(12, "no schema; b", { blockers: [{ number: 9, built: false }] });
    const { refusal } = gate(seen([ticket(10, "no schema; a"), ticket(13, "no schema; c"), blocked]), blocked, [10]);
    expect(refusal).toContain("this session already started #10, and #9, which blocks it, isn't built yet");
    expect(refusal).toContain("Start a new session, and take this one instead there: `/implement #13`");
  });

  it("never naming a spec instead", () => {
    const blocked = ticket(10, "no schema; a", { blockers: [{ number: 9, built: false }] });
    expect(gate(seen([spec(8), blocked, ticket(12, "no schema; b")]), blocked, []).refusal).toContain("Take this one instead: `/implement #12`");
    expect(gate(seen([spec(8), blocked]), blocked, []).refusal).toContain("No other ticket can start now either. Wait for #9 to be built.");
  });

  it("while 12 PRs wait for the owner, naming no other ticket", () => {
    const { refusal } = gate(seen([ticket(12, "no schema; b")], twelve), ticket(10, "no schema; a"), []);
    expect(refusal).toContain("12 ticket PRs wait for you");
    expect(refusal).toContain("Merge some first: PR 500, PR 501, PR 502 and 9 more.");
    expect(refusal).not.toContain("#12`");
  });
});

describe("/implement #<n> is let through with a warning", () => {
  it("when the ticket doesn't say what it touches", () => {
    const { refusal, warning } = gate(seen([]), ticket(10), []);
    expect(refusal).toBeUndefined();
    expect(warning).toBe('#10 has no "Touches", so it wasn\'t compared with the open PRs.');
  });

  it.each([
    ["a feature's folder", "no schema; tickets; receiving", { files: ["src/features/tickets/place.ts"] }, "tickets"],
    ["a feature's folder with a hyphen", "no schema; the web form", { files: ["src/features/web-form/a.ts"] }, "web-form"],
    ["a feature's folder in the singular", "no schema; the ticket screen", { files: ["src/features/tickets/a.ts"] }, "tickets"],
    ["a page's folder", "no schema; the inbox screen", { files: ["src/app/inbox/inbox-screen.tsx"] }, "inbox"],
    ["a path", "no schema; the hooks (`scripts/claude-hooks/`)", { files: ["scripts/claude-hooks/a.mts"] }, "scripts/claude-hooks"],
  ])("when an open PR changes the same area: %s", (_, touches, changes, area) => {
    const { refusal, warning } = gate(seen([], [pull(50, changes)]), ticket(10, touches), []);
    expect(refusal).toBeUndefined();
    expect(warning).toBe(`#10 and PR 50 both change ${area}, so one may conflict with the other.`);
  });

  it("when the PR's own ticket names the same screen", () => {
    const screen = seen([ticket(11, "no schema; settings; The inbox screen")], [pull(50, { tickets: [11] })]);
    expect(gate(screen, ticket(10, "no schema; tickets; the inbox screen"), []).warning).toContain("both change the inbox screen");
  });

  it("not for a document, or an area whose name is only part of a word", () => {
    const files = ["docs/workflow.md", "src/features/auth/a.ts"];
    expect(gate(seen([], [pull(50, { files })]), ticket(10, "no schema; authors; `docs/workflow.md`"), [])).toEqual({});
  });
});

describe("what's next, when a session starts", () => {
  const start = (more: Partial<Parameters<typeof whatsNext>[0]> = {}) => whatsNext({ ready: [], pulls: [], batchToMerge: null, forOwner: [], ...more });

  it("lists what waits for the owner, then one command", () => {
    const text = start({
      ready: [ticket(12, "no schema; b"), ticket(10, "no schema; a")],
      pulls: [pull(50, { waitsForOwner: true }), pull(51)],
      batchToMerge: "Batch 2026-12-31 #4",
      forOwner: [20, 21, 22, 23, 24].map((number) => ({ number, title: `Decide ${number}` })),
    });
    expect(text).toBe(
      [
        "High risk and green, for you to test and merge: PR 50 (PR title 50).",
        'Batch 2026-12-31 #4 is closed and its suite passed. Look at what its PR lists first, then merge it.',
        "For you to decide or do: #20 (Decide 20), #21 (Decide 21), #22 (Decide 22) and 2 more.",
        "Next: `/implement #10` (Ticket 10).",
      ].join("\n"),
    );
  });

  it("only gives the command when nothing waits", () => {
    expect(start({ ready: [ticket(10)] })).toBe("Next: `/implement #10` (Ticket 10).");
  });

  it("passes over a ticket that is blocked, has a PR, or shares a schema or an area with one", () => {
    const ready = [
      ticket(10, "no schema; a", { blockers: [{ number: 9, built: false }] }),
      ticket(11, "no schema; b"),
      ticket(12, "workspace schema; c"),
      ticket(13, "no schema; tickets"),
      ticket(14, "no schema; settings"),
    ];
    const pulls = [pull(50, { tickets: [11], files: ["drizzle-workspace/0040_x.sql", "src/features/tickets/a.ts"] })];
    expect(start({ ready, pulls })).toContain("`/implement #14`");
  });

  it("takes a ticket without \"Touches\" beside an open PR only when no other fits, and says so", () => {
    const pulls = [pull(50)];
    expect(start({ ready: [ticket(10), ticket(11, "no schema; a")], pulls })).toContain("`/implement #11`");
    expect(start({ ready: [ticket(10)], pulls })).toBe(
      "Next: `/implement #10` (Ticket 10). It doesn't say what it touches, so Claude compares it with the open PRs first.",
    );
  });

  it("says what to wait for when no ticket fits", () => {
    const ready = [
      ticket(10, "no schema; a", { blockers: [{ number: 9, built: false }] }),
      ticket(11, "no schema; tickets"),
      ticket(12, "no schema; tickets"),
    ];
    expect(start({ ready, pulls: [pull(50, { files: ["src/features/tickets/a.ts"] })] })).toBe(
      "No ticket can start now. Wait for #9 to be built or PR 50 to merge.",
    );
  });

  it("asks for merges first while 12 PRs wait", () => {
    expect(start({ ready: [ticket(10, "no schema; a")], pulls: twelve })).toContain("12 ticket PRs wait for you, so no ticket starts now. Merge some first: PR 500");
  });

  it("gives the next Plan command when nothing is left to build", () => {
    const plan = { number: 168, title: "Plan Release 3c, customer portal" };
    const ready = [ticket(11, "no schema; b")];
    const pulls = [pull(50, { tickets: [11] })];
    expect(start({ ready, pulls, forOwner: [{ number: 65, title: "Move the repo" }, plan] })).toContain(
      "Nothing is left to build. Next, on Fable: `/grill-with-docs #168` (Plan Release 3c, customer portal).",
    );
    expect(start()).toBe("Nothing is left to build. Next, on Fable: `/grill-with-docs`, for the next release in docs/ROADMAP.md.");
  });

  it("names a ticket, never an older spec", () => {
    expect(start({ ready: [spec(9), ticket(10, "no schema; a")] })).toBe("Next: `/implement #10` (Ticket 10).");
  });

  it("doesn't count a spec as work left to build, or wait for what blocks it", () => {
    expect(start({ ready: [spec(9)] })).toBe("Nothing is left to build. Next, on Fable: `/grill-with-docs`, for the next release in docs/ROADMAP.md.");
    const ready = [spec(7, { blockers: [{ number: 6, built: false }] }), ticket(10, "no schema; a", { blockers: [{ number: 9, built: false }] })];
    expect(start({ ready })).toBe("No ticket can start now. Wait for #9 to be built.");
  });

  it("still names a ticket with \"spec\" elsewhere in its title", () => {
    const title = "A new session passes over a Spec: it names a ticket";
    expect(start({ ready: [ticket(10, "no schema; a", { title })] })).toContain(`\`/implement #10\` (${title})`);
  });
});

describe("a ticket that is being built", () => {
  const built = (number: number, touches = `no schema; area ${number}`) => ticket(number, touches, { started: true });
  const start = (ready: Ticket[], pulls: OpenPull[] = []) => whatsNext({ ready, pulls, batchToMerge: null, forOwner: [] });

  it("is never named as the next one, in a new session or by /implement", () => {
    const ready = [built(10), ticket(12, "no schema; b")];
    expect(start(ready)).toBe("Next: `/implement #12` (Ticket 12).");
    const blocked = ticket(9, "no schema; c", { blockers: [{ number: 8, built: false }] });
    expect(gate(seen([...ready, blocked]), blocked, []).refusal).toContain("Take this one instead: `/implement #12`");
  });

  it("can still be started again, as its session may have ended", () => {
    expect(gate(seen([built(10)]), built(10), [])).toEqual({});
  });

  it("leaves no room for another when there are three, which are named", () => {
    const ready = [built(10), built(11), built(12), ticket(13, "no schema; b")];
    expect(nextTicket(seen(ready))).toEqual({ kind: "busy", building: [10, 11, 12] });
    expect(start(ready)).toBe("Three tickets are being built, which is the most at once: #10, #11, #12. Wait for the PR of one of them.");
    const blocked = ticket(9, "no schema; c", { blockers: [{ number: 8, built: false }] });
    expect(gate(seen([...ready, blocked]), blocked, []).refusal).toContain("No other ticket can start now either. Three tickets are being built, which is the most at once.");
  });

  it("is counted when no other ticket is left, and when a fourth was started all the same", () => {
    expect(start([built(10), built(11), built(12)])).toContain("Three tickets are being built");
    expect(start([built(10), built(11), built(12), built(13)])).toContain("4 tickets are being built, and the most at once is three: #10, #11, #12, #13.");
  });

  it("no longer counts as being built once its PR is open", () => {
    const ready = [built(10), built(11), built(12), ticket(13, "no schema; b")];
    expect(nextTicket(seen(ready, [pull(50, { tickets: [11] })]))).toMatchObject({ kind: "ticket", ticket: { number: 13 } });
  });
});

describe("what to wait for when no ticket can start", () => {
  it("is named for the ticket that can start soonest, and for all of them", () => {
    const ready = [
      ticket(10, "no schema; a", { blockers: [{ number: 8, built: false }, { number: 9, built: false }] }),
      ticket(11, "workspace schema; b"),
    ];
    expect(nextTicket(seen(ready, [pull(50, { files: ["drizzle-workspace/0040_x.sql"] })]))).toEqual({
      kind: "wait",
      soonest: [{ what: "PR", number: 50 }],
      all: [{ what: "ticket", number: 8 }, { what: "ticket", number: 9 }, { what: "PR", number: 50 }],
    });
  });
});
