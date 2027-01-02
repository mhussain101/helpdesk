// A history line's words (#310, TKT-02, owner 23 Dec 2026). ./ticket-change stores the lines, and getTicket (./open-ticket) gives them here
// with people's names looked up. A new kind doesn't compile until it has its words here. They are words only: the inbox screen makes
// the names and values bold and the ticket a link.
import { CCS_MAX } from "@/db/workspace-schema";
import { fileCount } from "@/features/upload-links/upload-link-words";
import { PRIORITY_LABELS, STATUS_LABELS, type CameBy } from "./labels";
import type { ThreadEntry } from "./open-ticket";

/** A history line as the ticket's thread has it: with what customers are called now, where ticket-change's HistoryLine has their IDs. */
export type HistoryEntry = Exclude<ThreadEntry, { kind: "message" }>;

/** Plain words, a name or value to show in bold, or a ticket to link to: its ID is null once it is gone for good, and it is then bold. */
export type HistoryPart = string | { strong: string } | { ticket: { number: number; id: string | null } };

/** names: an assignee's name, where none is "Unassigned". authors: who did something, where none is "ChatNow". came: how the ticket came, or null when a staff member made it. */
type Named = { names: (id: string | null) => string; authors: (id: string | null) => string; came: CameBy | null };

/**
 * "**Aisha Khan** created the ticket" (or deleted, or restored), "**Aisha Khan** marked the ticket as spam", "**Tom Baker** created the ticket from the web
 * form" (#144) or "… by email" (#148), "**Priya Shah** made the ticket from a held message" (#147), or "**Aisha Khan** changed status
 * from **New** to **Pending**", and the same for priority, assignee, subject and customer. A customer's emailed reply (#149):
 * "**Tom Baker** replied, so status changed from **Pending** to **Open**"; and on the new ticket of one that couldn't join the ticket it
 * answered, "**Sam Lee** sent this in reply to ticket #101".
 * With the old customer kept as a CC (#194): "**Priya Shah** changed customer from **Tom Baker** to **Ana Diaz** and kept **Tom Baker** as a CC".
 * A CC (#192): "**Priya Shah** added **Sam Lee** as a CC" or "… removed **Sam Lee** from the CCs". By email (#193): "**Tom Baker**
 * copied in **Sam Lee** and **Ana Diaz**", and "**Lee Wong** wasn't added as a CC: a ticket can have at most 10".
 * A reply with an upload link (#505): "**Aisha Khan** sent an upload link". Files that came by it (#506): "**Tom Baker** sent 2 files by the upload link".
 * A bounce (#151): "A reply couldn't be delivered, so status changed from **Pending** to **Open**".
 * "Mark as solved" in the portal (#525, decision 146): "Solved by customer".
 */
export function historyWords(entry: HistoryEntry, { names, authors, came }: Named): HistoryPart[] {
  switch (entry.kind) {
    case "created":
      return [bold(entry.customer ?? authors(entry.actorId)), ` created the ticket${entry.customer !== null && came?.how ? ` ${came.how}` : ""}`];
    case "let_through":
      return [bold(authors(entry.actorId)), " made the ticket from a held message"];
    case "deleted":
      return [bold(authors(entry.actorId)), " deleted the ticket"];
    case "restored":
      return [bold(authors(entry.actorId)), " restored the ticket"];
    case "marked_as_spam":
      return [bold(authors(entry.actorId)), " marked the ticket as spam"];
    case "changed": {
      const [from, to] = [entry.from, entry.to].map((value) => bold(valueWord(entry.field, value, names)));
      const who = entry.customer === null ? [bold(authors(entry.actorId)), ` changed ${entry.field} from `] : [bold(entry.customer), ` replied, so ${entry.field} changed from `];
      return [...who, from, " to ", to, ...(entry.keptAsCc ? [" and kept ", from, " as a CC"] : [])];
    }
    case "undelivered":
      return ["A reply couldn't be delivered, so status changed from ", bold(STATUS_LABELS[entry.from]), " to ", bold(STATUS_LABELS[entry.to])];
    case "solved_by_customer":
      return ["Solved by customer"];
    case "cc_added":
      return [bold(authors(entry.actorId)), " added ", bold(entry.cc), " as a CC"];
    case "cc_removed":
      return [bold(authors(entry.actorId)), " removed ", bold(entry.cc), " from the CCs"];
    case "copied_in":
      return [bold(entry.customer), " copied in ", ...new Intl.ListFormat("en-GB").formatToParts(entry.ccs).map(({ type, value }) => (type === "element" ? bold(value) : value))];
    case "upload_link_sent":
      return [bold(authors(entry.actorId)), " sent an upload link"];
    case "upload_link_used":
      return [bold(entry.customer), ` sent ${fileCount(entry.count)} by the upload link`];
    case "cc_left_out":
      return [bold(entry.name), ` wasn't added as a CC: a ticket can have at most ${CCS_MAX}`];
    case "in_reply_to":
      return [bold(entry.customer), " sent this in reply to ticket ", { ticket: entry.ticket }];
  }
}

const bold = (strong: string) => ({ strong });

/** What a field was changed from or to, as people read it. Only an assignee can be null. */
function valueWord(field: Extract<HistoryEntry, { kind: "changed" }>["field"], value: string | null, names: Named["names"]): string {
  switch (field) {
    case "status":
      return STATUS_LABELS[value as keyof typeof STATUS_LABELS];
    case "priority":
      return PRIORITY_LABELS[value as keyof typeof PRIORITY_LABELS];
    case "assignee":
      return names(value);
    case "subject":
    case "customer":
      return value!;
  }
}
