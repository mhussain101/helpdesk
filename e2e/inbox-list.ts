// The driver for the inbox list (#468): its rows, its Status and Sort menus and its search box, and the pane beside it when no ticket is open.
// Where a helper goes: docs/test-scripts/README.md.
import { expect, type Page } from "@playwright/test";
import { sampleSubject } from "./helpers";

/** The list pane. By role, which leaves out a page that Next keeps hidden. */
export const inbox = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });

/** An empty inbox has it twice: in its header, and under "No tickets yet". */
export const newTicketButton = (page: Page) => inbox(page).getByRole("button", { name: "New ticket" });

/** What the list shows, from top to bottom: tickets, held messages, or what a search found. */
export const rows = (page: Page) => inbox(page).getByRole("listitem");

/** The rows with these words: a subject, or the line under it, such as "#2 · Tom Baker". */
export const rowOf = (page: Page, words: string) => rows(page).filter({ hasText: words });

/** What the sample ticket's row starts with, for a check of every row's words. */
export const sampleRowStart = new RegExp(`^${sampleSubject}`);

/** The sample ticket in the list: the link that opens it. */
export const sampleRow = (page: Page) => inbox(page).getByRole("link", { name: sampleRowStart });

/** On the whole page, not in the list only: Customers has the same box. */
export const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Search tickets and customers" });

/** It reads "Status: All". */
export const statusButton = (page: Page) => inbox(page).getByRole("button", { name: /^Status: / });

/** It reads "Sort: Updated". Deleted tickets and Held have none. */
export const sortButton = (page: Page) => inbox(page).getByRole("button", { name: /^Sort: / });

/** The menu that the Status or the Sort button opens. */
export const listMenu = (page: Page, name: "Status" | "Sort") => page.getByRole("menu", { name });

/** The two choices in Status that its button then says in fewer words. */
const shorter: Record<string, string> = { "All statuses": "All", "Deleted tickets": "Deleted" };

/** Chooses a list in the Status menu, by its words there, and waits until the button says so. */
export async function chooseStatus(page: Page, item: string) {
  await statusButton(page).click();
  await listMenu(page, "Status").getByRole("menuitemradio", { name: item, exact: true }).click();
  await expect(statusButton(page)).toHaveText(`Status: ${shorter[item] ?? item}`);
}

/** The pane beside the list when no ticket is open. */
export const nothingOpen = (page: Page) => page.getByRole("region", { name: "No ticket open" });

/** The message over "No ticket open.", where the ticket was: that it was deleted, or marked as spam. */
export const bar = (page: Page) => nothingOpen(page).getByRole("status");

/** The message's button, which brings the ticket back. */
export const undo = (page: Page) => bar(page).getByRole("button", { name: "Undo" });
