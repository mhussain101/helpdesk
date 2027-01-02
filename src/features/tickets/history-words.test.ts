// The words of each kind of history line (#310, TKT-02), exactly as the ticket shows them.
import { describe, expect, it } from "vitest";
import { historyWords, type HistoryEntry } from "./history-words";
import { CAME, type CameBy } from "./labels";

const people: Record<string, string> = { "u-aisha": "Aisha Khan", "u-priya": "Priya Shah" };
const names = (id: string | null) => (id === null ? "Unassigned" : people[id]);
const authors = (id: string | null) => (id === null ? "ChatNow" : people[id]);

/** Each kind on its own, without the ID and the time that every line has. */
type Bare = HistoryEntry extends infer E ? (E extends HistoryEntry ? Omit<E, "id" | "at"> : never) : never;

const parts = (entry: Bare, came: CameBy | null = null) => historyWords({ id: "line-1", at: new Date(), ...entry } as HistoryEntry, { names, authors, came });
/** The line as one sentence: bold as **Aisha Khan**, a link to a ticket as [#101](its ID). */
const words = (entry: Bare, came?: CameBy) =>
  parts(entry, came)
    .map((part) => (typeof part === "string" ? part : "strong" in part ? `**${part.strong}**` : `[#${part.ticket.number}](${part.ticket.id})`))
    .join("");

describe("a history line says", () => {
  const aisha = { actorId: "u-aisha", customer: null };
  const tom = { actorId: null, customer: "Tom Baker" };

  it("who made the ticket, and how it came", () => {
    expect(words({ kind: "created", ...aisha })).toBe("**Aisha Khan** created the ticket");
    expect(words({ kind: "created", ...tom }, CAME.web_form)).toBe("**Tom Baker** created the ticket from the web form");
    expect(words({ kind: "created", ...tom }, CAME.email)).toBe("**Tom Baker** created the ticket by email");
    expect(words({ kind: "created", ...tom }, CAME.portal)).toBe("**Tom Baker** created the ticket");
    expect(words({ kind: "created", actorId: null, customer: null })).toBe("**ChatNow** created the ticket");
    expect(words({ kind: "let_through", actorId: "u-priya" })).toBe("**Priya Shah** made the ticket from a held message");
  });

  it("nothing of how the ticket came when a staff member made it", () => {
    expect(words({ kind: "created", ...aisha }, CAME.email)).toBe("**Aisha Khan** created the ticket");
  });

  it("who deleted or restored it, or marked it as spam", () => {
    expect(words({ kind: "deleted", actorId: "u-aisha" })).toBe("**Aisha Khan** deleted the ticket");
    expect(words({ kind: "restored", actorId: "u-aisha" })).toBe("**Aisha Khan** restored the ticket");
    expect(words({ kind: "marked_as_spam", actorId: "u-aisha" })).toBe("**Aisha Khan** marked the ticket as spam");
  });

  const changes = [
    ["status", "new", "on_hold", "**New** to **On-hold**"],
    ["priority", "low", "urgent", "**Low** to **Urgent**"],
    ["assignee", null, "u-priya", "**Unassigned** to **Priya Shah**"],
    ["assignee", "u-priya", null, "**Priya Shah** to **Unassigned**"],
    ["subject", "Parcel", "Where is my parcel", "**Parcel** to **Where is my parcel**"],
    ["customer", "Tom Baker", "Ana Diaz", "**Tom Baker** to **Ana Diaz**"],
  ] as const;

  it.each(changes)("what a staff member changed: %s from %s to %s", (field, from, to, said) => {
    expect(words({ kind: "changed", field, from, to, keptAsCc: false, ...aisha })).toBe(`**Aisha Khan** changed ${field} from ${said}`);
  });

  it.each(changes)("what a customer's reply changed: %s from %s to %s", (field, from, to, said) => {
    expect(words({ kind: "changed", field, from, to, keptAsCc: false, ...tom })).toBe(`**Tom Baker** replied, so ${field} changed from ${said}`);
  });

  it("that the customer marked it as solved", () => {
    expect(words({ kind: "solved_by_customer" })).toBe("Solved by customer");
  });

  it("that the old customer was kept as a CC", () => {
    expect(words({ kind: "changed", field: "customer", from: "Tom Baker", to: "Ana Diaz", keptAsCc: true, ...aisha })).toBe("**Aisha Khan** changed customer from **Tom Baker** to **Ana Diaz** and kept **Tom Baker** as a CC");
  });

  it("which CC a staff member added or removed", () => {
    expect(words({ kind: "cc_added", actorId: "u-priya", cc: "Sam Lee" })).toBe("**Priya Shah** added **Sam Lee** as a CC");
    expect(words({ kind: "cc_removed", actorId: "u-priya", cc: "Sam Lee" })).toBe("**Priya Shah** removed **Sam Lee** from the CCs");
  });

  it.each([
    [["Sam Lee"], "**Sam Lee**"],
    [["Sam Lee", "Ana Diaz"], "**Sam Lee** and **Ana Diaz**"],
    [["Sam Lee", "Ana Diaz", "Lee Wong"], "**Sam Lee**, **Ana Diaz** and **Lee Wong**"],
  ])("whom the customer's email copied in: %j", (ccs, said) => {
    expect(words({ kind: "copied_in", customer: "Tom Baker", ccs })).toBe(`**Tom Baker** copied in ${said}`);
  });

  it("who sent an upload link", () => {
    expect(words({ kind: "upload_link_sent", actorId: "u-aisha" })).toBe("**Aisha Khan** sent an upload link");
  });

  it.each([
    [1, "1 file"],
    [2, "2 files"],
  ])("whose files came by an upload link: %i", (count, files) => {
    expect(words({ kind: "upload_link_used", customer: "Tom Baker", count })).toBe(`**Tom Baker** sent ${files} by the upload link`);
  });

  it("who wasn't added as a CC", () => {
    expect(words({ kind: "cc_left_out", name: "Lee Wong" })).toBe("**Lee Wong** wasn't added as a CC: a ticket can have at most 10");
  });

  it("that a reply couldn't be delivered", () => {
    expect(words({ kind: "undelivered", from: "pending", to: "open" })).toBe("A reply couldn't be delivered, so status changed from **Pending** to **Open**");
  });

  it("which ticket it was sent in reply to, whether that is there or gone", () => {
    expect(words({ kind: "in_reply_to", customer: "Sam Lee", ticket: { number: 101, id: "t-101" } })).toBe("**Sam Lee** sent this in reply to ticket [#101](t-101)");
    expect(parts({ kind: "in_reply_to", customer: "Sam Lee", ticket: { number: 101, id: null } })).toEqual([{ strong: "Sam Lee" }, " sent this in reply to ticket ", { ticket: { number: 101, id: null } }]);
  });
});
