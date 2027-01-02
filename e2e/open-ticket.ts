// The driver for an open ticket (#469): its conversation and history lines, its reply box, and the customer panel beside it.
// Where a helper goes: docs/test-scripts/README.md.
import { expect, type Locator, type Page } from "@playwright/test";
import { openHere, title } from "./helpers";
import { inbox, rowOf } from "./inbox-list";

/** A date and time as the app writes them: "5 Jan 2027, 09:05". Every month has three letters but one: "5 Sept 2027, 09:05". */
export const time = String.raw`\d{1,2} [A-Z][a-z]{2,3} \d{4}, \d{2}:\d{2}`;

/** A history line, all of it: exactly these words, then its date and time. */
export const line = (words: string) => new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} · ${time}$`);

/** The customer panel beside the ticket, in a window of 1280 px or more. */
export const customerPanel = (page: Page) => page.getByRole("region", { name: "Customer", exact: true });

/** What is on an open ticket. on: where to look for it, the ticket's own region or the whole page. */
function partsOf(page: Page, on: Page | Locator) {
  const conversation = on.getByRole("list", { name: "Conversation" });
  const entries = conversation.getByRole("listitem");
  const composer = on.getByRole("form", { name: "Add to this ticket" });
  const reply = composer.getByLabel("Your reply");
  const send = composer.getByRole("button", { name: "Send reply" });
  const setTo = composer.getByLabel("Then set status to");
  const pane = customerPanel(page);
  return {
    title: on.getByRole("heading", { level: 1 }),
    status: on.getByLabel("Status", { exact: true }),
    priority: on.getByLabel("Priority"),
    assignee: on.getByLabel("Assignee"),
    edit: on.getByRole("button", { name: "Edit", exact: true }),
    subject: on.getByLabel("Subject"),
    saveSubject: on.getByRole("button", { name: "Save subject" }),

    conversation,
    /** What is in the conversation: messages and history lines, oldest first. */
    entries,
    /** The history line with exactly these words, before its date and time. */
    line: (words: string) => entries.filter({ hasText: line(words) }),
    /** The mark by a reply's time, whose name is what became of its email, person by person. */
    mark: (...words: string[]) => conversation.getByRole("button", { name: words.join(", "), exact: true }),
    /** The mark's details, which repeat its words, for the eyes only. */
    details: (words: string) => on.locator('[aria-hidden="true"]').getByText(words, { exact: true }),
    sendAgain: on.getByRole("button", { name: "Send again" }),

    /** The reply box. */
    composer,
    asReply: composer.getByRole("radio", { name: "Reply" }),
    asNote: composer.getByRole("radio", { name: "Internal note" }),
    /** The half of the switch with this word, which has the colour: the radio button in it is invisible. */
    half: (word: "Reply" | "Internal note") => composer.locator("label").filter({ has: page.getByRole("radio", { name: word }) }),
    reply,
    note: composer.getByLabel("Your internal note"),
    /** The files chosen for the message, not those of messages in the conversation. */
    files: composer.getByRole("list", { name: "Files" }).getByRole("listitem"),
    setTo,
    send,
    addNote: composer.getByRole("button", { name: "Add note" }),
    /** Sends a reply. then: the status it sets, if not the one chosen already. */
    sendReply: async (text: string, then?: string) => {
      await reply.fill(text);
      if (then) await setTo.selectOption(then);
      await send.click();
      await expect(reply).toHaveValue("");
    },

    /** The CCs in the reply box: who they are, and the field that adds one. */
    chips: composer.getByRole("list", { name: "CCs" }).getByRole("listitem"),
    field: composer.getByLabel("CC's email"),
    addCc: composer.getByRole("button", { name: "Add CC", exact: true }),
    cancel: composer.getByRole("button", { name: "Cancel", exact: true }),
    remove: (name: string) => composer.getByRole("button", { name: `Remove ${name} from the CCs`, exact: true }),

    /** The customer panel, and Change customer in it. */
    pane,
    change: pane.getByRole("button", { name: "Change customer", exact: true }),
    customerEmail: pane.getByLabel("Customer email"),
    customerName: pane.getByLabel("Customer name"),
    keep: (name: string) => pane.getByRole("checkbox", { name: `Keep ${name} copied in as a CC`, exact: true }),
  };
}

/** The open ticket with this subject, and what is on it. A ticket that Next keeps hidden is no region, so it isn't found. */
export function ticketOn(page: Page, subject: string) {
  const ticket = page.getByRole("region", { name: subject, exact: true });
  return { ticket, ...partsOf(page, ticket) };
}
export type OpenTicket = ReturnType<typeof ticketOn>;

/** What is on the ticket that is open, whichever it is: for a test that goes from one to another, and checks itself which it is on. */
export const theTicket = (page: Page) => partsOf(page, page);

/** The conversation of the ticket that is open, whichever it is. */
export const thread = (page: Page) => theTicket(page).entries;

/** Opens the ticket, or the held message, whose row has this subject, from the list as it is on the page. */
export async function openFromList(page: Page, subject: string) {
  await rowOf(page, subject).getByRole("link").click();
  await expect(title(page)).toHaveText(subject);
}

/** Opens the inbox anew, and then the ticket with this subject, and gives what is on it. */
export async function openFromInbox(page: Page, subject: string) {
  await openHere(page, "/inbox");
  await inbox(page).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
  const open = ticketOn(page, subject);
  await expect(open.ticket).toBeVisible();
  return open;
}

/** Opens the inbox anew, and then the ticket with this number, from this customer: for tickets that may share a subject. */
export async function openByNumber(page: Page, number: number, from: string) {
  await openHere(page, "/inbox");
  await rowOf(page, `#${number} · ${from}`).getByRole("link").click();
  await expect(page.getByText(new RegExp(`^#${number} · created `))).toBeVisible();
}

/** Presses "Suspend customer". on: the page, or the customer's own region on it. shows: what says that it is done, which it waits for. */
export async function suspend(on: Page | Locator, shows: Locator) {
  await on.getByRole("button", { name: "Suspend customer" }).click();
  await expect(shows).toBeVisible();
}
