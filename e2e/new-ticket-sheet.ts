// The driver for the New ticket sheet (#467): what a helper that types into it needs. Where a helper goes: docs/test-scripts/README.md.
import { expect, type Page } from "@playwright/test";
import { openTicketOn } from "./helpers";

/** What a test types into the sheet. priority and assignee: as the menus say them, left as they are when not given. */
export type NewTicket = { email: string; subject: string; message: string; priority?: string; assignee?: string } & (
  | {
      /** The customer's name, typed in without waiting for the sheet to say who they are. Left out for a known customer, whose name isn't asked for. */
      name?: string;
      nameIfNew?: never;
    }
  | {
      /** Waits for the sheet to say "New customer" or "Known customer", and then gives this name to a new one. */
      nameIfNew: string;
      name?: never;
    }
);

/** The New ticket sheet, and what is on it. */
export function newTicketSheet(page: Page) {
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  return {
    sheet,
    email: sheet.getByLabel("Customer email"),
    name: sheet.getByLabel("Customer name"),
    subject: sheet.getByLabel("Subject"),
    message: sheet.getByLabel("Customer's message"),
    priority: sheet.getByLabel("Priority"),
    assignee: sheet.getByLabel("Assignee"),
    create: sheet.getByRole("button", { name: "Create ticket" }),
  };
}

// An empty inbox has the button twice: in its header, and under "No tickets yet".
const pressNewTicket = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();

/** Opens the sheet from the inbox, with the cursor in Customer email, and gives what is on it. */
export async function openNewTicket(page: Page) {
  await pressNewTicket(page);
  const form = newTicketSheet(page);
  await expect(form.email).toBeFocused();
  return form;
}

/** Opens the sheet from the inbox and types this in, without creating the ticket. */
export async function fillInNewTicket(page: Page, ticket: NewTicket) {
  await pressNewTicket(page);
  const form = newTicketSheet(page);
  await form.email.fill(ticket.email);
  if (ticket.nameIfNew !== undefined) {
    await expect(form.sheet.getByText(/^(New|Known) customer: /)).toBeVisible();
    if (await form.name.count()) await form.name.fill(ticket.nameIfNew);
  } else if (ticket.name !== undefined) await form.name.fill(ticket.name);
  await form.subject.fill(ticket.subject);
  await form.message.fill(ticket.message);
  if (ticket.priority) await form.priority.selectOption(ticket.priority);
  if (ticket.assignee) await form.assignee.selectOption(ticket.assignee);
  return form;
}

/** Types in a ticket from New ticket, in the inbox, and gives it, open. */
export async function typeInTicket(page: Page, ticket: NewTicket) {
  const { sheet, create } = await fillInNewTicket(page, ticket);
  await create.click();
  await expect(sheet).toHaveCount(0);
  const made = openTicketOn(page, ticket.subject);
  await expect(made.ticket.getByRole("heading", { level: 1 })).toHaveText(ticket.subject);
  return made;
}
