// Which ticket can start now, and why another can't: the rules in docs/workflow.md, "Build", as functions of what
// next-ticket.mts read from GitHub. It uses them for both of its hooks.

/** `built`: closed, or merged into the open batch, which leaves an issue open until the batch reaches main. */
export type Blocker = { number: number; built: boolean };
export type Issue = { number: number; title: string };
/** `started`: assigned, or its card on the board is In progress, In review or Done. */
export type Ticket = Issue & { body: string; blockers: Blocker[]; started: boolean };
/** An open PR other than the batch's own. `tickets` are the issues it closes. */
export type OpenPull = Issue & { tickets: number[]; files: string[]; waitsForOwner: boolean };
/** `ready`: the open issues labelled ready-for-agent. */
export type Seen = { ready: Ticket[]; pulls: OpenPull[] };

/** A ticket to be built, or a PR to merge. */
export type Wait = { what: "ticket" | "PR"; number: number };
/**
 * The ticket that can start now, or why none can. `full`: the PRs that wait for the owner. `busy`: the tickets being built. `wait`:
 * everything that holds a ticket up, and what holds up the one that needs the least.
 */
export type Next =
  | { kind: "ticket"; ticket: Ticket }
  | { kind: "nothing left" }
  | { kind: "full"; waiting: number[] }
  | { kind: "busy"; building: number[] }
  | { kind: "wait"; soonest: Wait[]; all: Wait[] };

/** docs/HOW-WE-WORK.md, "Rules of thumb". */
const MOST_WAITING = 12;
/** docs/workflow.md, "Build". */
const MOST_BUILDING = 3;

const SCHEMAS = { main: "drizzle-main/", region: "drizzle/", workspace: "drizzle-workspace/" };
type Schema = keyof typeof SCHEMAS;

/** A ticket's "Touches" (docs/agents/issue-tracker.md), or null when it has none. */
export function touchesOf(body: string): { schemas: Schema[]; areas: string[] } | null {
  const section = body.replace(/\r\n/g, "\n").match(/^## Touches[^\n]*\n([\s\S]*?)(?=^## |^---$|(?![\s\S]))/m)?.[1] ?? "";
  const parts = section.split(/[;\n]/).map((part) => part.replace(/^\s*[-*] /, "").trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const isSchema = (part: string) => /\bschemas?\b/i.test(part);
  const named = parts.filter((part) => isSchema(part) && !/^no\b/i.test(part)).join(" ");
  return {
    schemas: (Object.keys(SCHEMAS) as Schema[]).filter((schema) => new RegExp(`\\b${schema}\\b`, "i").test(named)),
    areas: parts.filter((part) => !isSchema(part)),
  };
}

const unique = <T,>(items: T[]) => [...new Set(items)];
const uniqueWaits = (waits: Wait[]) => waits.filter((a, i) => waits.findIndex((b) => a.what === b.what && a.number === b.number) === i);
const waitText = ({ what, number }: Wait) => (what === "PR" ? `PR ${number} to merge` : `#${number} to be built`);
const migratedBy = (pull: OpenPull, schema: Schema) => pull.files.some((file) => file.startsWith(SCHEMAS[schema]) && file.endsWith(".sql"));

/** An area's words, without the paths some tickets add in brackets. */
const wordsOf = (area: string) => area.replace(/\([^)]*\)|`[^`]*`/g, "").trim().toLowerCase();

/** What both a ticket and an open PR change. Documents don't count: two changes to one rarely conflict. */
function shared(areas: string[], pull: OpenPull, ready: Ticket[]): string[] {
  const paths = areas
    .flatMap((area) => [...area.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/\/$/, "")))
    .filter((path) => !path.endsWith(".md") && pull.files.some((file) => file === path || file.startsWith(`${path}/`)));
  const names = areas.map(wordsOf).filter(Boolean);
  // A feature's folder, or a page's: "tickets", "the ticket screen", "the inbox screen".
  const folders = unique(pull.files.flatMap((file) => file.match(/^src\/(?:features|app)\/([\w-]+)\//)?.[1] ?? []))
    .filter((folder) => names.some((name) => new RegExp(`\\b${folder.replace(/s$/, "").replaceAll("-", "[- ]")}s?\\b`).test(name)));
  const its = ready.filter(({ number }) => pull.tickets.includes(number)).flatMap(({ body }) => touchesOf(body)?.areas ?? []).map(wordsOf);
  return unique([...paths, ...folders, ...names.filter((name) => its.includes(name))]);
}

/** What stands in a ticket's way. `waitFor` ends its refusals, and with `alsoWaitFor` it can run beside everything open. */
function inTheWay(ticket: Ticket, { ready, pulls }: Seen) {
  const refusals: string[] = [];
  const warnings: string[] = [];
  const waitFor: Wait[] = [];
  const alsoWaitFor: Wait[] = [];
  for (const { number } of ticket.blockers.filter(({ built }) => !built)) {
    refusals.push(`#${number}, which blocks it, isn't built yet`);
    waitFor.push({ what: "ticket", number });
  }
  const touches = touchesOf(ticket.body);
  if (!touches) warnings.push(`#${ticket.number} has no "Touches", so it wasn't compared with the open PRs.`);
  for (const pull of pulls.filter(({ tickets }) => !tickets.includes(ticket.number))) {
    const schemas = touches?.schemas.filter((schema) => migratedBy(pull, schema)) ?? [];
    const areas = shared(touches?.areas ?? [], pull, ready);
    for (const schema of schemas) refusals.push(`PR ${pull.number} has a migration for the ${schema} schema, which it changes too`);
    if (areas.length > 0) warnings.push(`#${ticket.number} and PR ${pull.number} both change ${areas.join(" and ")}, so one may conflict with the other.`);
    if (schemas.length > 0) waitFor.push({ what: "PR", number: pull.number });
    else if (areas.length > 0) alsoWaitFor.push({ what: "PR", number: pull.number });
  }
  return { refusals, warnings, waitFor, alsoWaitFor };
}

const allWaits = (ticket: Ticket, seen: Seen) => {
  const { waitFor, alsoWaitFor } = inTheWay(ticket, seen);
  return [...waitFor, ...alsoWaitFor];
};
/** A spec's work is in its tickets, so it is never built itself, whatever its label. */
export const isSpec = ({ title }: Pick<Issue, "title">) => title.startsWith("Spec:");
/** The tickets with no PR yet, and no spec. */
const withoutPull = ({ ready, pulls }: Seen) =>
  ready.filter((issue) => !isSpec(issue) && !pulls.some(({ tickets }) => tickets.includes(issue.number)));
/** Those nobody has started. */
const leftToBuild = (seen: Seen) => withoutPull(seen).filter(({ started }) => !started);

/** The oldest ticket that can run beside every open PR. One that doesn't say what it touches comes last, if any is open. */
function pick(seen: Seen, except: number[] = []): Ticket | undefined {
  const fits = leftToBuild(seen)
    .filter((ticket) => !except.includes(ticket.number) && allWaits(ticket, seen).length === 0)
    .sort((a, b) => a.number - b.number);
  return fits.find(({ body }) => seen.pulls.length === 0 || touchesOf(body)) ?? fits[0];
}

/** The one answer to "what's next?", for a new session, for what `/implement` suggests instead, and for Slack (scripts/batch/messages.mts). */
export function nextTicket(seen: Seen, except: number[] = []): Next {
  const left = leftToBuild(seen).filter(({ number }) => !except.includes(number));
  if (left.length === 0) return { kind: "nothing left" };
  const waiting = waitingFor(seen);
  if (waiting.length >= MOST_WAITING) return { kind: "full", waiting: waiting.map(({ number }) => number) };
  const building = withoutPull(seen).filter(({ started, number }) => started && !except.includes(number));
  if (building.length >= MOST_BUILDING) return { kind: "busy", building: building.map(({ number }) => number) };
  const ticket = pick(seen, except);
  if (ticket) return { kind: "ticket", ticket };
  const waits = left.map((one) => allWaits(one, seen));
  return { kind: "wait", soonest: waits.reduce((least, one) => (one.length < least.length ? one : least)), all: uniqueWaits(waits.flat()) };
}

const command = ({ number, title }: Issue) => `\`/implement #${number}\` (${title})`;

/** The first three, and how many more there are. */
function some(items: string[]): string {
  return items.length > 3 ? `${items.slice(0, 3).join(", ")} and ${items.length - 3} more` : items.join(", ");
}

const waitingFor = ({ pulls }: Seen) => pulls.filter(({ waitsForOwner }) => waitsForOwner);

/** That too many PRs wait for the owner, or null. */
function tooMany(seen: Seen): { why: string; first: string } | null {
  const waiting = waitingFor(seen);
  if (waiting.length < MOST_WAITING) return null;
  return { why: `${waiting.length} ticket PRs wait for you`, first: `Merge some first: ${some(waiting.map(({ number }) => `PR ${number}`))}.` };
}

/** Whether `/implement #<n>` may run. `started`: the tickets this session has started. */
export function gate(seen: Seen, ticket: Ticket, started: number[]): { refusal?: string; warning?: string } {
  const { refusals, warnings, waitFor } = inTheWay(ticket, seen);
  const full = tooMany(seen);
  const another = started.includes(ticket.number) ? undefined : started.at(-1);
  const why = [
    ...(another === undefined ? [] : [`this session already started #${another}`]),
    ...refusals,
    ...(full ? [full.why] : []),
  ];
  if (why.length === 0) return warnings.length > 0 ? { warning: warnings.join(" ") } : {};

  const other = nextTicket(seen, [ticket.number, ...started]);
  let instead: string;
  if (full) instead = full.first;
  else if (refusals.length === 0) instead = `One ticket a session. Start a new session, and paste \`/implement #${ticket.number}\` there.`;
  else if (other.kind === "ticket") instead = `${another === undefined ? "Take this one instead" : "Start a new session, and take this one instead there"}: ${command(other.ticket)}.`;
  else if (other.kind === "busy") instead = `No other ticket can start now either: ${howMany(other.building.length).toLowerCase()} are being built, which is the most at once.`;
  else instead = `No other ticket can start now either. Wait for ${waitFor.map(waitText).join(" and ")}.`;
  return {
    refusal: [
      `#${ticket.number} can't start now: ${why.join(", and ")}.`,
      instead,
      `To start #${ticket.number} all the same: \`/implement #${ticket.number} anyway\`.`,
    ].join("\n"),
  };
}

/** What a new session shows the owner. `batchToMerge`: the title of a closed batch whose suite passed. */
export function whatsNext(seen: Seen & { batchToMerge: string | null; forOwner: Issue[] }): string {
  const lines: string[] = [];
  const waiting = waitingFor(seen);
  if (waiting.length > 0) lines.push(`High risk and green, for you to test and merge: ${some(waiting.map(({ number, title }) => `PR ${number} (${title})`))}.`);
  if (seen.batchToMerge) lines.push(`${seen.batchToMerge} is closed and its suite passed. Look at what its PR lists first, then merge it.`);
  if (seen.forOwner.length > 0) lines.push(`For you to decide or do: ${some(seen.forOwner.map(({ number, title }) => `#${number} (${title})`))}.`);
  lines.push(nextStep(seen));
  return lines.join("\n");
}

/** "Three", or "4" when one more was started all the same. */
const howMany = (number: number) => (number === MOST_BUILDING ? "Three" : String(number));
/** What new sessions and Slack say of a `busy` Next. */
export const tooManyBuilt = (building: number[]) =>
  `${howMany(building.length)} tickets are being built, ${building.length > MOST_BUILDING ? "and the most at once is three" : "which is the most at once"}`;

function nextStep(seen: Seen & { forOwner: Issue[] }): string {
  const next = nextTicket(seen);
  if (next.kind === "nothing left") {
    const plan = seen.forOwner.find(({ title }) => /^Plan\b/.test(title));
    const what = plan ? `\`/grill-with-docs #${plan.number}\` (${plan.title}).` : "`/grill-with-docs`, for the next release in docs/ROADMAP.md.";
    return `Nothing is left to build. Next, on Fable: ${what}`;
  }
  if (next.kind === "full") {
    const { why, first } = tooMany(seen)!;
    return `${why}, so no ticket starts now. ${first}`;
  }
  if (next.kind === "busy") return `${tooManyBuilt(next.building)}: ${next.building.map((number) => `#${number}`).join(", ")}. Wait for the PR of one of them.`;
  if (next.kind === "wait") return `No ticket can start now. Wait for ${next.all.map(waitText).join(" or ")}.`;
  const unsure = seen.pulls.length > 0 && !touchesOf(next.ticket.body) ? " It doesn't say what it touches, so Claude compares it with the open PRs first." : "";
  return `Next: ${command(next.ticket)}.${unsure}`;
}
