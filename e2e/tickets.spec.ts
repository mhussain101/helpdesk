// Tickets: creating, changing, answering, moving to another customer, CCs, deleting and spam.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  addCustomer, colours, customersList, darkColours, expectBusy, expectFieldMessage, expectFieldRefused, expectFits, expectOneFocusOutline, linkFor, longCustomerName, openHere, sampleSubject, signIn, signOutFromInbox,
  signUp, toastsOn, verify,
} from "./helpers";

const inboxList = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });
const newTicketSheet = (page: Page) => page.getByRole("dialog", { name: "New ticket" });

/** Opens New ticket from the inbox, and gives its fields. */
async function openNewTicket(page: Page) {
  await inboxList(page).getByRole("button", { name: "New ticket" }).first().click();
  const sheet = newTicketSheet(page);
  await expect(sheet.getByLabel("Customer email")).toBeFocused();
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

/** The open ticket with this subject, and what is on it. A ticket that Next keeps hidden is no region, so it isn't found. */
function ticketOn(page: Page, subject: string) {
  const ticket = page.getByRole("region", { name: subject, exact: true });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  return {
    ticket,
    title: ticket.getByRole("heading", { level: 1 }),
    status: ticket.getByLabel("Status", { exact: true }),
    priority: ticket.getByLabel("Priority"),
    assignee: ticket.getByLabel("Assignee"),
    edit: ticket.getByRole("button", { name: "Edit", exact: true }),
    subject: ticket.getByLabel("Subject"),
    saveSubject: ticket.getByRole("button", { name: "Save subject" }),
    /** The conversation: messages and history lines, oldest first. */
    entries: ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem"),
    composer,
    /** The half of the switch with this word, which has the colour: the radio button in it is invisible. */
    half: (word: "Reply" | "Internal note") => composer.locator("label").filter({ has: page.getByRole("radio", { name: word }) }),
    asReply: composer.getByRole("radio", { name: "Reply" }),
    asNote: composer.getByRole("radio", { name: "Internal note" }),
    reply: composer.getByLabel("Your reply"),
    note: composer.getByLabel("Your internal note"),
    setTo: composer.getByLabel("Then set status to"),
    send: composer.getByRole("button", { name: "Send reply" }),
    addNote: composer.getByRole("button", { name: "Add note" }),
  };
}

type NewTicket = { subject: string; message?: string; email?: string; name?: string; priority?: string; assignee?: string };

/** Makes a ticket from New ticket, for Sam Lee unless told otherwise, and gives it, open. */
async function createTicket(page: Page, { subject, message = "Please help.", email = "sam@example.com", name = "Sam Lee", priority, assignee }: NewTicket) {
  const form = await openNewTicket(page);
  await form.email.fill(email);
  await expect(form.sheet.getByText(/^(New|Known) customer: /)).toBeVisible();
  if (await form.name.count()) await form.name.fill(name);
  await form.subject.fill(subject);
  await form.message.fill(message);
  if (priority) await form.priority.selectOption(priority);
  if (assignee) await form.assignee.selectOption(assignee);
  await form.create.click();
  await expect(form.sheet).toHaveCount(0);
  const made = ticketOn(page, subject);
  await expect(made.title).toHaveText(subject);
  return made;
}

/** A new owner, Priya Shah, in the inbox of their helpdesk, with only the sample ticket, #1. */
async function startHelpdesk(page: Page) {
  const email = `tickets-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, subdomain };
}

/** How a time is written on a ticket and in the list. */
const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;
/** A history line, all of it. */
const line = (words: string) => new RegExp(`^${words.replace(/[.?]/g, "\\$&")} · ${time}$`);
/** The time on an entry of the conversation. */
const timeOf = async (entry: Locator) => (await entry.locator("time").textContent())!;
const row = (page: Page, subject: string) => inboxList(page).getByRole("link", { name: new RegExp(`^${subject}`) });
const firstRow = (page: Page) => inboxList(page).getByRole("listitem").first();
/** The answer to the next change that the page sends. */
const changeAnswered = (page: Page) => page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/inbox"));

/** What a status badge looks like in light mode (docs/DESIGN.md "Pills and status badges"). */
const badges = {
  New: { color: "rgb(91, 33, 182)", fill: "rgb(237, 233, 254)" },
  Open: { color: "rgb(6, 95, 70)", fill: "rgb(236, 253, 245)" },
  Pending: { color: "rgb(30, 64, 175)", fill: "rgb(219, 234, 254)" },
  "On-hold": { color: "rgb(21, 94, 117)", fill: "rgb(207, 250, 254)" },
  Solved: { color: "rgb(71, 85, 105)", fill: "rgb(241, 245, 249)" },
};
async function expectBadge(on: Locator, status: keyof typeof badges) {
  const badge = on.getByText(status, { exact: true });
  await expect(badge).toHaveCSS("color", badges[status].color);
  await expect(badge).toHaveCSS("background-color", badges[status].fill);
  await expect(badge.locator("span")).toHaveCSS("width", "8px"); // its dot
}

test("New ticket opens a sheet from the right, and leaving it saves nothing", { tag: ["@TC-901", "@TC-902"] }, async ({ page }) => {
  await startHelpdesk(page);
  const { sheet, email, name, subject, message, priority, assignee, create } = await openNewTicket(page);
  const cancel = sheet.getByRole("button", { name: "Cancel" });
  const close = sheet.getByRole("button", { name: "Close" });

  // 480 px at the right edge, over a dimmed page.
  expect(await sheet.boundingBox()).toEqual({ x: 1440 - 480, y: 0, width: 480, height: 900 });
  expect(await sheet.evaluate((e) => getComputedStyle(e, "::backdrop").backgroundColor)).toBe("rgba(28, 21, 48, 0.32)");
  await expect(sheet.getByRole("heading", { name: "New ticket" })).toBeVisible();
  await expect(close).toBeVisible();
  for (const field of [email, subject, message]) await expect(field).toHaveValue("");
  await expect(name).toHaveCount(0);
  await expectOneFocusOutline(page);
  const help = sheet.getByText('In their words. It shows as their message, marked "Added by Priya Shah".', { exact: true });
  await expect(help).toHaveCSS("color", colours.grey);
  const attach = sheet.getByRole("button", { name: "Attach files" });
  await expect(attach).toHaveCSS("color", colours.violet);
  await expect(attach.locator("svg")).toBeVisible();
  await expect(sheet).toHaveCSS("background-color", colours.card);
  await expect(priority.locator("option:checked")).toHaveText("Normal");
  await expect(assignee.locator("option:checked")).toHaveText("Priya Shah");
  await expect(create).toHaveCSS("background-color", colours.violet);
  await expect(cancel).toHaveCSS("border-top-color", colours.violet);
  await expect(cancel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // From top to bottom, with the two menus and the two buttons side by side.
  const tops = await Promise.all([email, subject, message, help, attach, priority, assignee, cancel, create].map(async (e) => Math.round((await e.boundingBox())!.y)));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(tops[5]).toBe(tops[6]);
  expect(tops[7]).toBe(tops[8]);
  const lefts = await Promise.all([priority, assignee, cancel, create].map(async (e) => (await e.boundingBox())!.x));
  expect(lefts[0]).toBeLessThan(lefts[1]);
  expect(lefts[2]).toBeLessThan(lefts[3]);

  // Cancel, Escape and the X each shut it, and nothing typed is kept.
  await subject.fill("Nothing saved");
  await cancel.click();
  await expect(sheet).toHaveCount(0);
  await openNewTicket(page);
  await expect(subject).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await openNewTicket(page);
  await close.click();
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await expect(inboxList(page).getByRole("listitem")).toHaveText([new RegExp(`^${sampleSubject}`)]);
  await expect(page.getByRole("region", { name: "No ticket open" }).getByText("No ticket open.")).toBeVisible();
});

test("New ticket refuses what is missing or too long, and keeps what was typed", { tag: ["@TC-903", "@TC-904", "@TC-905", "@TC-906", "@TC-907", "@TC-908", "@TC-909", "@TC-910"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { sheet, email, name, subject, message, create } = await openNewTicket(page);

  // Nothing filled in: a message under each field, and the cursor in the first.
  await create.click();
  await expectFieldRefused(email, "Enter a valid email address");
  await expectFieldMessage(subject, "Enter a subject");
  await expectFieldMessage(message, "Enter the customer's message");
  await expect(sheet.getByText(/^In their words/)).toHaveCount(0);
  await page.keyboard.type("x");
  await expect(email).toHaveValue("x");

  // Not an email address.
  await email.fill("sam");
  await subject.fill("Printer");
  await message.fill("Hello");
  await create.click();
  await expect(sheet.getByText("Enter a subject")).toHaveCount(0);
  await expectFieldRefused(email, "Enter a valid email address");
  await expect(email).toHaveValue("sam");
  await expect(subject).toHaveValue("Printer");
  await expect(message).toHaveValue("Hello");

  // A new customer without a name, then with one that is too long.
  await email.fill("sam@example.com");
  await expect(name).toBeVisible();
  await create.click();
  await expectFieldRefused(name, "Enter the customer's name");
  await expect(email).toHaveValue("sam@example.com");
  await expect(subject).toHaveValue("Printer");
  await expect(message).toHaveValue("Hello");
  await name.fill("n".repeat(102));
  await create.click();
  await expectFieldRefused(name, "Use 100 characters or fewer");
  await expect(name).toHaveValue("n".repeat(102));
  await expect(message).toHaveValue("Hello");

  // A subject, then a message, that is too long.
  await name.fill("Sam Lee");
  await subject.fill("s".repeat(251));
  await create.click();
  await expectFieldRefused(subject, "Use 250 characters or fewer");
  await expect(subject).toHaveValue("s".repeat(251));
  await expect(message).toHaveValue("Hello");
  await expect(sheet.getByText("Use 100 characters or fewer")).toHaveCount(0);
  await subject.fill("Printer");
  await message.fill("m".repeat(20_001));
  await create.click();
  await expectFieldRefused(message, "Keep it under 20,000 characters");
  await expect(message).toHaveValue("m".repeat(20_001));
  await expect(email).toHaveValue("sam@example.com");
  await expect(name).toHaveValue("Sam Lee");
  await expect(subject).toHaveValue("Printer");

  // Only spaces is empty.
  await subject.fill("   ");
  await message.fill("   ");
  await create.click();
  await expectFieldRefused(subject, "Enter a subject");
  await expectFieldMessage(message, "Enter the customer's message");
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expect(inboxList(page).getByRole("listitem")).toHaveCount(1);
});

test("pressing Create ticket twice makes one ticket, which opens with the customer's words exactly as typed", { tag: ["@TC-912", "@TC-913", "@TC-914", "@TC-915", "@TC-916"] }, async ({ page }) => {
  await startHelpdesk(page);
  const { sheet, email, name, subject, message, create } = await openNewTicket(page);
  await email.fill("sam@example.com");
  await expect(sheet.getByText("New customer: they're added when you create the ticket.", { exact: true })).toHaveCSS("color", colours.grey);
  await expect(name).toHaveValue("");
  const [above, asked, below] = await Promise.all([email, name, subject].map(async (e) => (await e.boundingBox())!.y));
  expect(asked).toBeGreaterThan(above);
  expect(asked).toBeLessThan(below);
  await name.fill("Sam Lee");
  await subject.fill("   Cannot print an invoice   ");
  await message.fill("Hello,\n<b>Page 2</b> of https://example.com/help. says: see www.example.com.");
  await expectBusy(page, "/inbox", () => create.dblclick(), "Creating ticket");
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);

  // One ticket, first in the list and marked as the open one. After a reload too, so a second one had its time.
  const made = ticketOn(page, "Cannot print an invoice");
  await expect(made.title).toHaveText("Cannot print an invoice");
  await page.reload();
  await expect(inboxList(page).getByRole("listitem")).toHaveText([
    new RegExp(`^Cannot print an invoice\\s*${time}\\s*#2 · Sam Lee · Priya Shah\\s*New$`),
    new RegExp(`^${sampleSubject}`),
  ]);
  const inList = row(page, "Cannot print an invoice");
  await expect(inList).toHaveAttribute("aria-current", "page");
  await expect(inList).toHaveCSS("background-color", colours.selected);
  await expect(inList).toHaveCSS("box-shadow", /rgb\(109, 40, 217\) 3px 0px 0px 0px inset/);
  await expectBadge(inList, "New");

  // The ticket, from top to bottom.
  await expect(made.ticket.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toHaveCSS("color", colours.grey);
  await expect(made.edit).toHaveCSS("color", colours.violet);
  for (const label of ["Mark as spam", "Delete"]) await expect(made.ticket.getByRole("button", { name: label })).toHaveCSS("color", colours.red);
  await expect(made.status.locator("option:checked")).toHaveText("New");
  await expect(made.priority.locator("option:checked")).toHaveText("Normal");
  await expect(made.assignee.locator("option:checked")).toHaveText("Priya Shah");
  await expect(made.entries).toHaveCount(2);
  const words = made.entries.nth(0);
  await expect(words).toHaveCSS("background-color", colours.message);
  await expect(words.getByText("Sam Lee", { exact: true })).toHaveCSS("font-weight", "600");
  await expect(words.getByText("Added by Priya Shah", { exact: true })).toHaveCSS("color", colours.grey);
  await expect(made.entries.nth(1)).toHaveText(line("Priya Shah created the ticket"));
  await expect(made.entries.nth(1)).toHaveCSS("text-align", "center");
  await expect(made.entries.nth(1).getByText("Priya Shah", { exact: true })).toHaveCSS("font-weight", "600");
  await expect(made.composer).toBeVisible();
  await expect(made.title).toHaveCSS("font-weight", /^[67]00$/);
  const parts = [made.edit, made.title, made.status, words, made.entries.nth(1), made.composer];
  const tops = await Promise.all(parts.map(async (e) => (await e.boundingBox())!.y));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  // The three menus are 36 px high. They wrap where the ticket is too narrow for a row.
  const menus = await Promise.all([made.status, made.priority, made.assignee].map(async (e) => (await e.boundingBox())!));
  expect(menus.map((menu) => menu.height)).toEqual([36, 36, 36]);

  // The message, exactly as typed: its lines are kept and its markup is only text.
  const body = words.getByText(/^Hello,/);
  expect(await body.innerText()).toBe("Hello,\n<b>Page 2</b> of https://example.com/help. says: see www.example.com.");
  await expect(body.locator("b")).toHaveCount(0);

  // Its addresses are links, without the full stop, each to a new tab.
  await page.context().route(/^https:\/\/(www\.)?example\.com\//, (route) => route.fulfill({ contentType: "text/html", body: "Example" }));
  const ticketUrl = page.url();
  for (const [text, address] of [["https://example.com/help", "https://example.com/help"], ["www.example.com", "https://www.example.com/"]]) {
    const link = body.getByRole("link", { name: text, exact: true });
    await expect(link).toHaveCSS("color", colours.violet);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect(link).toHaveAttribute("rel", /noopener/);
    const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
    await expect(tab).toHaveURL(address);
    await tab.close();
  }
  await expect(page).toHaveURL(ticketUrl);
});

test("a known customer is recognised in New ticket, and the priority and assignee chosen show in the list", { tag: ["@TC-917", "@TC-918", "@TC-919", "@TC-920"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  await createTicket(page, { subject: "Cannot print an invoice" });

  // The longest subject wraps inside the ticket, and is cut off in the list. Its markup is only text.
  const longest = `<b>Hi</b> ${"s".repeat(240)}`;
  const long = await createTicket(page, { subject: longest, email: "alex@example.com", name: "Alex Kim" });
  await expect(long.ticket.getByText(/^#3 · created/)).toBeVisible();
  const [title, pane] = await Promise.all([long.title, long.ticket].map(async (e) => (await e.boundingBox())!));
  expect(title.x + title.width).toBeLessThanOrEqual(pane.x + pane.width);
  expect(title.height).toBeGreaterThan(60);
  await expect(long.title.locator("b")).toHaveCount(0);
  expect(await long.title.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  const inList = row(page, longest).getByText(longest, { exact: true });
  await expect(inList).toHaveCSS("text-overflow", "ellipsis");
  expect(await inList.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  expect((await inList.boundingBox())!.height).toBeLessThan(30);

  // Sam is known, in capitals too: no name to give.
  const { sheet, email, name, subject, message, priority, assignee, create } = await openNewTicket(page);
  await email.fill("SAM@EXAMPLE.COM");
  const known = sheet.getByText("Known customer: Sam Lee", { exact: true });
  await expect(known).toHaveCSS("color", colours.green);
  await expect(known.getByText("Sam Lee", { exact: true })).toHaveCSS("font-weight", "600");
  await expect(name).toHaveCount(0);
  await subject.fill("Refund for order 1042");
  await message.fill("Please refund my order.");
  await priority.selectOption("High");
  await assignee.selectOption("Unassigned");
  await create.click();
  const refund = ticketOn(page, "Refund for order 1042");
  await expect(refund.ticket.getByText(/^#4 · created/)).toBeVisible();
  await expect(refund.priority.locator("option:checked")).toHaveText("High");
  await expect(refund.assignee.locator("option:checked")).toHaveText("Unassigned");
  await expect(firstRow(page)).toHaveText(new RegExp(`^Refund for order 1042\\s*${time}\\s*#4 · Sam Lee · Unassigned\\s*High\\s*New$`));

  // Each customer is there once.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  const customers = page.getByRole("region", { name: "Customers", exact: true });
  await expect(customers.getByText("1–3 of 3")).toBeVisible();
  for (const who of ["Alex Kim", "Sam Lee", "Sample customer"]) await expect(customers.getByRole("listitem").filter({ hasText: who })).toHaveCount(1);
});

test("a ticket has its own address, which opens only for its own helpdesk, signed in", { tag: ["@TC-921", "@TC-922", "@TC-923", "@TC-924", "@TC-925"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { email } = await startHelpdesk(page);
  const refund = await createTicket(page, { subject: "Refund for order 1042" });
  const refundUrl = page.url();
  const invoice = await createTicket(page, { subject: "Cannot print an invoice" });
  const invoiceUrl = page.url();
  expect(invoiceUrl).not.toBe(refundUrl);

  // A reload keeps it, with the list beside it, and Back goes to the one before.
  await row(page, "Refund for order 1042").click();
  await expect(refund.title).toBeVisible();
  await expect(page).toHaveURL(refundUrl);
  await row(page, "Cannot print an invoice").click();
  await expect(invoice.title).toBeVisible();
  await page.reload();
  await expect(invoice.title).toBeVisible();
  await expect(inboxList(page).getByRole("listitem")).toHaveCount(3);
  await page.goBack();
  await expect(refund.title).toBeVisible();
  await expect(page).toHaveURL(refundUrl);

  await openHere(page, "/inbox/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  // Another helpdesk finds neither the ticket nor its customer.
  const context = await browser.newContext();
  const other = await context.newPage();
  await startHelpdesk(other);
  await openHere(other, new URL(invoiceUrl).pathname);
  await expect(other.getByText("This page could not be found.")).toBeVisible();
  await expect(other.locator("body")).not.toContainText(/Cannot print|Sam Lee/);
  await openHere(other, "/inbox");
  const elsewhere = await openNewTicket(other);
  await elsewhere.email.fill("sam@example.com");
  await expect(elsewhere.sheet.getByText("New customer: they're added when you create the ticket.")).toBeVisible();
  await expect(elsewhere.sheet.getByText(/Known customer|Sam Lee/)).toHaveCount(0);
  await context.close();

  // Signed out, it asks who you are first, and says nothing of the ticket.
  await page.goto(refundUrl);
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto(invoiceUrl);
  await expect(page).toHaveURL(/\/sign-in\?ticket=/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Cannot print|Sam Lee/);
  await signIn(page, email);
  await expect(page).toHaveURL(invoiceUrl);
  await expect(invoice.title).toBeVisible();
});

test("status, priority and assignee save at once, each with a line in the history and a change in the list", { tag: ["@TC-926", "@TC-927", "@TC-928", "@TC-929", "@TC-930", "@TC-931", "@TC-932", "@TC-933"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  await createTicket(page, { subject: "Cannot print an invoice" });
  const { ticket, status, priority, assignee, setTo, entries } = await createTicket(page, { subject: "Refund for order 1042", priority: "High", assignee: "Unassigned" });
  const inList = row(page, "Refund for order 1042");

  await expect(status.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(priority.locator("option")).toHaveText(["Low", "Normal", "High", "Urgent"]);
  await expect(assignee.locator("option")).toHaveText(["Unassigned", "Priya Shah"]);
  await expect(ticket.getByRole("button", { name: /save/i })).toHaveCount(0);

  // Each change adds one line, with who, before and after in bold, and shows in the list.
  await status.selectOption("Pending");
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(2)).toHaveText(line("Priya Shah changed status from New to Pending"));
  for (const word of ["Priya Shah", "New", "Pending"]) await expect(entries.nth(2).getByText(word, { exact: true })).toHaveCSS("font-weight", "600");
  await expectBadge(inList, "Pending");
  for (const menu of [status, setTo]) await expect(menu.locator("option")).toHaveText(["Open", "Pending", "On-hold", "Solved"]);
  await priority.selectOption("Urgent");
  await expect(entries).toHaveCount(4);
  await expect(entries.nth(3)).toHaveText(line("Priya Shah changed priority from High to Urgent"));
  await expect(inList).toContainText("Urgent");
  await expect(inList).not.toContainText("High");
  await expect(inList).toContainText("#3 · Sam Lee · Unassigned");
  await assignee.selectOption("Priya Shah");
  await expect(entries).toHaveCount(5);
  await expect(entries.nth(4)).toHaveText(line("Priya Shah changed assignee from Unassigned to Priya Shah"));
  await expect(inList).toContainText("#3 · Sam Lee · Priya Shah");

  // Choosing what it already is adds nothing, and a reload shows it all as it was.
  await Promise.all([changeAnswered(page), priority.selectOption("Urgent")]);
  await page.reload();
  await expect(entries).toHaveText([
    /Added by Priya Shah$/,
    line("Priya Shah created the ticket"),
    line("Priya Shah changed status from New to Pending"),
    line("Priya Shah changed priority from High to Urgent"),
    line("Priya Shah changed assignee from Unassigned to Priya Shah"),
  ]);
  await expect(status.locator("option:checked")).toHaveText("Pending");
  await expect(priority.locator("option:checked")).toHaveText("Urgent");
  await expect(assignee.locator("option:checked")).toHaveText("Priya Shah");

  // Opening a ticket leaves it where it is in the list; a change takes it to the top.
  await row(page, "Cannot print an invoice").click();
  const invoice = ticketOn(page, "Cannot print an invoice");
  await expect(invoice.title).toBeVisible();
  await expect(firstRow(page)).toContainText("Refund for order 1042");
  await invoice.priority.selectOption("Low");
  await expect(firstRow(page)).toContainText("Cannot print an invoice");
  await expect(firstRow(page)).toContainText(await timeOf(invoice.entries.last()));
});

test("each status and priority has its own look in the list, and a solved ticket leaves it until it is opened again", { tag: ["@TC-934", "@TC-935", "@TC-936", "@TC-937"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { title, status, priority, entries } = await createTicket(page, { subject: "Refund for order 1042" });
  const list = inboxList(page);
  const inList = row(page, "Refund for order 1042");
  const show = async (now: string, then: string) => {
    await list.getByRole("button", { name: `Status: ${now}`, exact: true }).click();
    await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: then, exact: true }).click();
  };

  await expectBadge(row(page, sampleSubject), "New");
  for (const choice of ["Open", "On-hold", "Pending"] as const) {
    await status.selectOption(choice);
    await expectBadge(inList, choice);
  }

  // High has one arrow head, Urgent two and is red; Low and Normal say nothing.
  await priority.selectOption("High");
  const high = inList.getByText("High", { exact: true });
  await expect(high).toHaveCSS("color", colours.ink);
  await expect(high.locator("path")).toHaveAttribute("d", /^M[^M]+$/);
  await priority.selectOption("Urgent");
  const urgent = inList.getByText("Urgent", { exact: true });
  await expect(urgent).toHaveCSS("color", colours.red);
  await expect(urgent).toHaveCSS("font-weight", "700");
  await expect(urgent.locator("path")).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
  for (const choice of ["Normal", "Low"]) {
    await priority.selectOption(choice);
    await expect(entries.last()).toContainText(`to ${choice}`);
    await expect(inList).toHaveText(new RegExp(`#2 · Sam Lee · Priya Shah\\s*Pending$`));
  }

  // Solved: gone from "All statuses", still open beside it, and found under Solved.
  await status.selectOption("Solved");
  await expect(inList).toHaveCount(0);
  await expect(title).toBeVisible();
  await expect(status.locator("option:checked")).toHaveText("Solved");
  await show("All", "Solved");
  await expect(list.getByRole("listitem")).toHaveText([/^Refund for order 1042/]);
  await expectBadge(inList, "Solved");
  await status.selectOption("Open");
  await expect(entries.last()).toHaveText(line("Priya Shah changed status from Solved to Open"));
  await expect(list.getByText("No Solved tickets.")).toBeVisible();
  await show("Solved", "All statuses");
  await expect(firstRow(page)).toContainText("Refund for order 1042");
  await expectBadge(inList, "Open");
});

test("the subject is edited in place, and refused when it is empty or too long", { tag: ["@TC-938", "@TC-939", "@TC-940", "@TC-942", "@TC-943", "@TC-944", "@TC-945"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { ticket, title, edit, subject, saveSubject, entries } = await createTicket(page, { subject: "Refund for order 1042" });

  // The field takes the title's place, with everything in it selected.
  await edit.click();
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue("Refund for order 1042");
  expect(await subject.evaluate((e: HTMLInputElement) => e.value.slice(e.selectionStart!, e.selectionEnd!))).toBe("Refund for order 1042");
  await expectOneFocusOutline(page);
  await expect(saveSubject).toHaveCSS("background-color", colours.violet);
  await expect(ticket.getByRole("button", { name: /^(Edit|Mark as spam|Delete)$/ })).toHaveCount(0);

  // Empty, only spaces, and one letter too many.
  await subject.fill("");
  await saveSubject.click();
  await expectFieldRefused(subject, "Enter a subject");
  await subject.fill("   ");
  await Promise.all([changeAnswered(page), subject.press("Enter")]);
  await expectFieldRefused(subject, "Enter a subject");
  await subject.fill("s".repeat(251));
  await subject.press("Enter");
  await expectFieldRefused(subject, "Use 250 characters or fewer");
  await expect(subject).toHaveValue("s".repeat(251));

  // Escape and Cancel leave it as it was. After Escape the cursor is on Edit, so Enter opens it again.
  await subject.fill("Something else");
  await subject.press("Escape");
  await expect(subject).toHaveCount(0);
  await expect(title).toHaveText("Refund for order 1042");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(subject).toHaveValue("Refund for order 1042");
  await subject.fill("Something else");
  await ticket.getByRole("button", { name: "Cancel" }).click();
  await expect(title).toHaveText("Refund for order 1042");
  await page.reload();
  await expect(entries).toHaveCount(2);

  // Enter saves it, without the spaces around it.
  await edit.click();
  await subject.fill("  Refund for order 1043  ");
  await subject.press("Enter");
  const renamed = ticketOn(page, "Refund for order 1043");
  const changed = line("Priya Shah changed subject from Refund for order 1042 to Refund for order 1043");
  await expect(renamed.title).toHaveText("Refund for order 1043");
  await expect(renamed.entries.nth(2)).toHaveText(changed);
  for (const word of ["Priya Shah", "Refund for order 1042", "Refund for order 1043"]) await expect(renamed.entries.nth(2).getByText(word, { exact: true })).toHaveCSS("font-weight", "600");
  await expect(row(page, "Refund for order 1043")).toBeVisible();

  // The same subject adds no line; a double click adds one.
  await renamed.edit.click();
  await renamed.saveSubject.click();
  await expect(renamed.subject).toHaveCount(0);
  await renamed.edit.click();
  await renamed.subject.fill("Refund for order 1044");
  await expectBusy(page, "/inbox/", () => renamed.saveSubject.dblclick(), "Saving subject");
  const last = ticketOn(page, "Refund for order 1044");
  await expect(last.title).toHaveText("Refund for order 1044");
  await page.reload();
  await expect(last.entries).toHaveText([/Added by Priya Shah$/, line("Priya Shah created the ticket"), changed, line("Priya Shah changed subject from Refund for order 1043 to Refund for order 1044")]);
});

test("an owner replies to a ticket, and pressing Send reply twice adds one reply", { tag: ["@TC-946", "@TC-947", "@TC-949", "@TC-950", "@TC-951", "@TC-952", "@TC-953", "@TC-954"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const sam = `sam-${Date.now()}@example.com`;
  await startHelpdesk(page);
  const { status, entries, composer, half, asReply, asNote, reply, note, setTo, send, addNote } = await createTicket(page, { subject: "Cannot print an invoice", email: sam });

  // The box starts as a reply to Sam, with Pending chosen.
  await expect(asReply).toBeChecked();
  await expect(half("Reply")).toHaveCSS("background-color", colours.selected);
  await expect(half("Reply")).toHaveCSS("color", colours.violet);
  await expect(half("Internal note")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  for (const word of ["Reply", "Internal note"] as const) await expect(half(word).locator("svg")).toBeVisible();
  await expect(composer.getByText("To", { exact: true })).toBeVisible();
  await expect(composer.getByText("Sam Lee", { exact: true })).toHaveCSS("font-weight", "600");
  await expect(composer.getByRole("button", { name: "Add CC" })).toHaveCSS("color", colours.violet);
  await expect(reply).toHaveValue("");
  await expect(reply).toHaveCSS("background-color", colours.card);
  await expect(composer.getByRole("button", { name: "Attach files" })).toBeVisible();
  await expect(setTo.locator("option:checked")).toHaveText("Pending");
  await expect(setTo.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(send).toHaveCSS("background-color", colours.violet);
  await expect(composer.getByText(/emailed/)).toHaveCount(0);

  // Empty, or one letter too many: refused, and nothing is added.
  await send.click();
  await expectFieldRefused(reply, "Enter a reply");
  await reply.fill("m".repeat(20_001));
  await send.click();
  await expectFieldRefused(reply, "Keep it under 20,000 characters");
  await expect(reply).toHaveValue("m".repeat(20_001));
  await expect(entries).toHaveCount(2);

  // Enter is only a new line, and the text stays when the box becomes a note and back.
  const typed = "Try the newest link.\n<b>It lasts an hour:</b> www.example.com/new.";
  await reply.fill("Try the newest link.");
  await reply.press("End");
  await reply.press("Enter");
  await reply.pressSequentially("<b>It lasts an hour:</b> www.example.com/new.");
  await expect(reply).toHaveValue(typed);
  await expect(entries).toHaveCount(2);
  await asNote.check();
  await expect(note).toHaveValue(typed);
  await expect(addNote).toBeVisible();
  await asReply.check();
  await expect(reply).toHaveValue(typed);
  await expect(reply).toHaveCSS("background-color", colours.card);

  // Pressed twice, one reply on a plain card, then its status line.
  await expectBusy(page, "/inbox/", () => send.dblclick(), "Sending reply");
  await expect(entries).toHaveCount(4);
  const sent = entries.nth(2);
  await expect(sent).toHaveText(new RegExp(`^Priya Shah\\s*${time}`));
  await expect(sent).toHaveCSS("background-color", colours.card);
  await expect(sent).toHaveCSS("border-top-color", colours.line);
  await expect(sent).toHaveCSS("border-top-width", "1px");
  await expect(sent.locator("svg").first()).toBeVisible();
  await expect(entries.nth(3)).toHaveText(line("Priya Shah changed status from New to Pending"));
  await expect(reply).toHaveValue("");
  await expect(status.locator("option:checked")).toHaveText("Pending");
  await expectBadge(row(page, "Cannot print an invoice"), "Pending");
  const toSam = async () => (await readCapturedEmails()).filter((m) => m.to === sam && m.text.includes("Try the newest link.")).length;
  await expect.poll(toSam).toBe(1);

  // It shows exactly as typed, with its address a link, and nothing on it edits or deletes a message.
  const body = sent.getByText(/^Try the newest link\./);
  expect(await body.innerText()).toBe(typed);
  await expect(body.locator("b")).toHaveCount(0);
  const link = body.getByRole("link", { name: "www.example.com/new", exact: true });
  await expect(link).toHaveAttribute("href", "https://www.example.com/new");
  await expect(link).toHaveCSS("color", colours.violet);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  for (const message of [entries.nth(0), sent]) {
    await message.hover();
    await expect(message.getByRole("button", { name: /edit|delete|change|remove/i })).toHaveCount(0);
  }
  await expect(entries.nth(0).getByRole("button")).toHaveCount(0);
  await page.reload();
  await expect(entries).toHaveCount(4);
  expect(await body.innerText()).toBe(typed);
  expect(await toSam()).toBe(1);
});

test("a reply sets the status chosen, and adds no line when the status stays the same", { tag: ["@TC-955", "@TC-956", "@TC-957"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { status, entries, reply, setTo, send } = await createTicket(page, { subject: "Cannot print an invoice" });
  await status.selectOption("Pending");
  await expect(entries).toHaveCount(3);

  await reply.fill("We are looking into it.");
  await setTo.selectOption("On-hold");
  await send.click();
  await expect(entries).toHaveCount(5);
  await expect(entries.nth(3)).toContainText("We are looking into it.");
  await expect(entries.nth(4)).toHaveText(line("Priya Shah changed status from Pending to On-hold"));
  await expect(status.locator("option:checked")).toHaveText("On-hold");
  await expect(setTo.locator("option:checked")).toHaveText("Pending");

  await reply.fill("Still looking.");
  await setTo.selectOption("On-hold");
  await send.click();
  await expect(entries.nth(5)).toContainText("Still looking.");
  await page.reload();
  await expect(entries).toHaveCount(6);
  await expect(status.locator("option:checked")).toHaveText("On-hold");

  // A Solved ticket can be answered, which brings it back to the list.
  await status.selectOption("Solved");
  await expect(row(page, "Cannot print an invoice")).toHaveCount(0);
  await reply.fill("One more thing.");
  await expect(setTo.locator("option:checked")).toHaveText("Pending");
  await send.click();
  await expect(entries).toHaveCount(9);
  await expect(entries.nth(7)).toContainText("One more thing.");
  await expect(entries.nth(8)).toHaveText(line("Priya Shah changed status from Solved to Pending"));
  await expect(firstRow(page)).toContainText("Cannot print an invoice");
  await expectBadge(firstRow(page), "Pending");
});

test("a half-written reply stays with its ticket, and the reply box stays in sight while the conversation scrolls", { tag: ["@TC-958", "@TC-959"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const refund = await createTicket(page, { subject: "Refund for order 1042" });
  const invoice = await createTicket(page, { subject: "Cannot print an invoice", message: Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`).join("\n") });

  await invoice.reply.fill("Not finished");
  await row(page, "Refund for order 1042").click();
  await expect(refund.title).toBeVisible();
  await expect(refund.reply).toHaveValue("");
  await row(page, "Cannot print an invoice").click();
  await expect(invoice.title).toBeVisible();
  await expect(invoice.reply).toHaveValue("Not finished");

  // From the top of a long conversation to its end, the box doesn't move.
  await page.setViewportSize({ width: 1440, height: 600 });
  await invoice.title.scrollIntoViewIfNeeded();
  await expect(invoice.title).toBeInViewport();
  await expect(invoice.entries.last()).not.toBeInViewport();
  const place = await invoice.composer.boundingBox();
  await expect(invoice.send).toBeInViewport({ ratio: 1 });
  await invoice.entries.last().scrollIntoViewIfNeeded();
  await expect(invoice.entries.last()).toBeInViewport();
  await expect(invoice.title).not.toBeInViewport();
  await expect(invoice.send).toBeInViewport({ ratio: 1 });
  expect(await invoice.composer.boundingBox()).toEqual(place);
});

test("an internal note looks different from a reply, isn't emailed and leaves the status alone", { tag: ["@TC-961", "@TC-962", "@TC-963", "@TC-964", "@TC-965", "@TC-966", "@TC-967"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const sam = `sam-${Date.now()}@example.com`;
  await startHelpdesk(page);
  const refund = await createTicket(page, { subject: "Refund for order 1042" });
  const { status, entries, composer, half, asReply, asNote, reply, note, setTo, send, addNote } = await createTicket(page, { subject: "Cannot print an invoice", email: sam });
  await status.selectOption("Pending");
  await expect(entries).toHaveCount(3);

  // Yellow, with its own button, and nothing about who it goes to or a status.
  await asNote.check();
  await expect(half("Internal note")).toHaveCSS("background-color", colours.note);
  await expect(note).toHaveCSS("background-color", colours.note);
  await expect(addNote).toHaveCSS("background-color", colours.violet);
  await expect(composer.getByText("To", { exact: true })).toHaveCount(0);
  await expect(composer.getByRole("button", { name: "Add CC" })).toHaveCount(0);
  await expect(setTo).toHaveCount(0);
  await note.click();
  await expectOneFocusOutline(page);

  await addNote.click();
  await expectFieldRefused(note, "Enter a note");
  await note.fill("m".repeat(20_001));
  await addNote.click();
  await expectFieldRefused(note, "Keep it under 20,000 characters");
  await expect(note).toHaveValue("m".repeat(20_001));
  await expect(entries).toHaveCount(3);

  // One yellow card with a lock and its words, in sight; no email mark and no status line.
  await note.fill("Known bug, fix on Friday.");
  await expectBusy(page, "/inbox/", () => addNote.dblclick(), "Adding note");
  const added = entries.nth(3);
  await expect(added).toHaveText(new RegExp(`^Internal note\\s*Priya Shah\\s*${time}\\s*Known bug, fix on Friday\\.$`));
  await expect(added).toBeInViewport();
  await expect(added).toHaveCSS("background-color", colours.note);
  await expect(added).toHaveCSS("border-top-color", colours.noteEdge);
  await expect(added.getByText("Internal note", { exact: true })).toHaveCSS("color", colours.noteText);
  await expect(added.locator("svg")).toHaveCount(1);
  await expect(note).toHaveValue("");
  await page.reload();
  await expect(entries).toHaveCount(4);
  await expect(status.locator("option:checked")).toHaveText("Pending");

  // A reply sent after it has reached Sam, and the note hasn't.
  await expect(asReply).toBeChecked();
  await reply.fill("It will work again on Friday.");
  await send.click();
  const toSam = async () => (await readCapturedEmails()).filter((m) => m.to === sam).map((m) => m.text).join("\n");
  await expect.poll(toSam).toContain("It will work again on Friday.");
  expect(await toSam()).not.toContain("Known bug");

  // A note takes its ticket to the top of the list.
  await row(page, "Refund for order 1042").click();
  await expect(refund.title).toBeVisible();
  await expect(firstRow(page)).toContainText("Cannot print an invoice");
  await refund.asNote.check();
  await refund.note.fill("Check with the bank");
  await refund.addNote.click();
  await expect(refund.entries.last()).toContainText("Check with the bank");
  await expect(firstRow(page)).toContainText("Refund for order 1042");
  await expect(firstRow(page)).toContainText(await timeOf(refund.entries.last()));
});

test("tickets fit a phone and a narrow window", { tag: ["@TC-969", "@TC-970", "@TC-971"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { ticket, status, priority, assignee, edit, subject, composer, asReply, asNote, send, addNote } = await createTicket(page, { subject: "Cannot print an invoice" });
  const list = inboxList(page);
  const sheet = newTicketSheet(page);
  const back = ticket.getByRole("link", { name: "Back to inbox" });
  const box = async (e: Locator) => (await e.boundingBox())!;

  // A phone: the ticket over the full width, its menus under each other, the box above the bottom bar.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(list).toBeHidden();
  await expect(back).toBeInViewport();
  const pane = await box(ticket);
  expect([pane.x, pane.width]).toEqual([0, 375]);
  const menus = await Promise.all([status, priority, assignee].map(box));
  for (const menu of menus) expect([menu.x, menu.width, menu.height]).toEqual([16, 375 - 32, 44]);
  expect(menus[1].y).toBeGreaterThan(menus[0].y + 44);
  expect(menus[2].y).toBeGreaterThan(menus[1].y + 44);
  const form = await box(composer);
  expect(form.width).toBe(375);
  expect(Math.round(form.y + form.height)).toBe(812 - 64);
  await expect(send).toBeInViewport({ ratio: 1 });
  expect((await box(send)).width).toBe(375 - 32);
  await asNote.check();
  await expect(addNote).toBeInViewport({ ratio: 1 });
  expect((await box(addNote)).width).toBe(375 - 32);
  await back.click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(ticket).toHaveCount(0);
  expect((await box(list)).width).toBe(375);

  // The sheet covers it all, with Create ticket over Cancel at its foot.
  await list.getByRole("button", { name: "New ticket" }).click();
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  const [create, cancel] = await Promise.all(["Create ticket", "Cancel"].map((name) => box(sheet.getByRole("button", { name }))));
  expect([create.width, cancel.width]).toEqual([375 - 48, 375 - 48]);
  expect(cancel.y).toBeGreaterThan(create.y + create.height);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(list).toBeVisible();

  // 320 px is what every page must work at (docs/DESIGN.md): nothing sticks out.
  await page.setViewportSize({ width: 320, height: 640 });
  const expectToFit = async (part: Locator) => {
    const outside = await part.evaluate((e) =>
      [...e.querySelectorAll("*:not(option)")]
        // What only a screen reader hears is 1 px wide.
        .filter((inside) => inside.checkVisibility() && inside.getBoundingClientRect().width > 1)
        .filter((inside) => inside.getBoundingClientRect().left < 0 || inside.getBoundingClientRect().right > 320)
        .map((inside) => `${inside.tagName} ${inside.textContent}`),
    );
    expect(outside).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  };
  await row(page, "Cannot print an invoice").click();
  await expect(edit).toBeVisible();
  await expectToFit(ticket);
  await edit.click();
  await expect(subject).toBeVisible();
  await expectToFit(ticket);
  await ticket.getByRole("button", { name: "Cancel" }).click();
  await asNote.check();
  await expectToFit(ticket);
  await asReply.check();
  await expectToFit(ticket);
  await back.click();
  await expectToFit(list);
  await list.getByRole("button", { name: "New ticket" }).click();
  await expectToFit(sheet);
});

test("tickets follow the device's dark mode", { tag: "@TC-972" }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  const { ticket, title, entries, asNote, note, reply, addNote, send } = await createTicket(page, { subject: "Cannot print an invoice" });
  await reply.fill("Try the newest link.");
  await send.click();
  await expect(entries).toHaveCount(4);
  await asNote.check();
  await note.fill("Known bug, fix on Friday.");
  await addNote.click();
  await expect(entries).toHaveCount(5);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.mouse.move(0, 0);
  /** What still has a light fill, but for the small dot in a badge. */
  const lightBoxes = (part: Locator) =>
    part.evaluate((e) =>
      [e, ...e.querySelectorAll("*")]
        .filter((inside) => inside.checkVisibility() && inside.getBoundingClientRect().width > 12)
        .map((inside) => getComputedStyle(inside).backgroundColor)
        .filter((fill) => !fill.endsWith(", 0)") && Math.min(...fill.match(/\d+/g)!.slice(0, 3).map(Number)) > 128),
    );
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(title).toHaveCSS("color", darkColours.ink);
  await expect(entries.nth(0)).toHaveCSS("background-color", darkColours.message);
  await expect(entries.nth(2)).toHaveCSS("background-color", darkColours.card);
  await expect(entries.nth(2)).toHaveCSS("border-top-color", darkColours.line);
  await expect(entries.nth(4)).toHaveCSS("background-color", darkColours.note);
  await expect(entries.nth(4)).toHaveCSS("border-top-color", darkColours.noteEdge);
  await expect(entries.nth(4).getByText("Internal note", { exact: true })).toHaveCSS("color", darkColours.noteText);
  await expect(note).toHaveCSS("background-color", darkColours.note);
  await expect(note).toHaveCSS("color", darkColours.ink);
  await expect.poll(() => lightBoxes(ticket)).toEqual([]);

  const { sheet, email } = await openNewTicket(page);
  await expect(sheet).toHaveCSS("background-color", darkColours.card);
  await expect(sheet.getByRole("heading", { name: "New ticket" })).toHaveCSS("color", darkColours.ink);
  await expect(email).toHaveCSS("background-color", darkColours.card);
  await expect(email).toHaveCSS("color", darkColours.ink);
  await expect.poll(() => lightBoxes(sheet)).toEqual([]);
});

test("a ticket is created, changed and answered with the keyboard alone", { tag: "@TC-973" }, async ({ page }) => {
  test.setTimeout(60_000);
  await startHelpdesk(page);
  await createTicket(page, { subject: "Cannot print an invoice" });
  await openHere(page, "/inbox");
  /** Tab, until the cursor is there, with its violet ring. */
  const tabTo = async (target: Locator) => {
    await expect(target).toBeVisible();
    for (let presses = 0; presses < 60 && !(await target.evaluate((e) => e === document.activeElement)); presses++) await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    await expectOneFocusOutline(page);
  };
  await tabTo(inboxList(page).getByRole("button", { name: "New ticket" }));
  await page.keyboard.press("Enter");
  const sheet = newTicketSheet(page);
  await expect(sheet.getByLabel("Customer email")).toBeFocused();
  await page.keyboard.type("sam@example.com");
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.type("Keyboard only");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Hello");
  await tabTo(sheet.getByRole("button", { name: "Create ticket" }));
  await page.keyboard.press("Enter");
  const made = ticketOn(page, "Keyboard only");
  await expect(made.title).toBeVisible();

  // Edit opens with the subject selected, so typing takes its place; saving goes back to Edit.
  await tabTo(made.edit);
  await page.keyboard.press("Enter");
  await expect(made.subject).toBeFocused();
  await page.keyboard.type("Keyboard works");
  await page.keyboard.press("Enter");
  const { edit, status, priority, assignee, entries, asReply, asNote, note, addNote } = ticketOn(page, "Keyboard works");
  await expect(edit).toBeFocused();
  await expectOneFocusOutline(page);
  // Each menu keeps the cursor once its change is saved. (On a Mac an arrow key opens the menu first; here it chooses at once.)
  for (const [menu, key, change] of [
    [status, "ArrowDown", "status from New to Open"],
    [priority, "ArrowDown", "priority from Normal to High"],
    [assignee, "ArrowUp", "assignee from Priya Shah to Unassigned"],
  ] as const) {
    await tabTo(menu);
    await page.keyboard.press(key);
    await expect(entries.last()).toHaveText(line(`Priya Shah changed ${change}`));
    await expect(menu).toBeFocused();
  }

  await tabTo(asReply);
  await page.keyboard.press("ArrowRight");
  await expect(asNote).toBeChecked();
  await tabTo(note);
  await page.keyboard.type("Keyboard note");
  await tabTo(addNote);
  await page.keyboard.press("Enter");
  await expect(entries.last()).toHaveText(new RegExp(`^Internal note\\s*Priya Shah\\s*${time}\\s*Keyboard note$`));
  await page.reload();
  // The customer's message, created, subject, the three menus and the one note.
  await expect(entries).toHaveCount(7);
});

test("an owner sees a customer's tickets on their page and creates one for them there", { tag: ["@TC-830", "@TC-831", "@TC-832", "@TC-833", "@TC-834"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const email = `customer-tickets-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  // Someone else's ticket, #2 (the sample ticket is #1), which must never show on Sam's page.
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("alex@example.com");
  await sheet.getByLabel("Customer name").fill("Alex Kim");
  await sheet.getByLabel("Subject").fill("Alex's question");
  await sheet.getByLabel("Customer's message").fill("Hello.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alex's question");

  // A new customer has no tickets.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await addCustomer(page, "sam@example.com", "Sam Lee");
  const sam = page.getByRole("region", { name: "Sam Lee" });
  const tickets = sam.getByRole("region", { name: "Tickets" });
  await expect(tickets.getByText("No tickets yet")).toBeVisible();
  await expect(tickets.getByRole("table")).toHaveCount(0);
  const samUrl = page.url();

  // New ticket there knows who it is for. Each ticket opens once made, and Back shows it on their page.
  for (const subject of ["Where is my order?", "Change my address", "Refund for order 1042"]) {
    await tickets.getByRole("button", { name: "New ticket" }).click();
    await expect(sheet.getByLabel("Customer email")).toHaveValue("sam@example.com");
    await expect(sheet.getByText("Known customer: Sam Lee")).toHaveCSS("color", colours.green);
    await expect(sheet.getByLabel("Customer name")).toHaveCount(0);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
    await page.goBack();
    await expect(page).toHaveURL(samUrl);
    await expect(tickets.getByRole("link", { name: subject })).toBeVisible();
  }

  // Newest first, with each one's number, status and time; none of Alex's.
  const table = tickets.getByRole("table", { name: "Tickets" });
  await expect(table.getByRole("columnheader")).toHaveText(["#", "Subject", "Status", "Updated"]);
  await expect(table.getByRole("row")).toHaveText([
    /^#SubjectStatusUpdated$/,
    new RegExp(`^#5Refund for order 1042New${time}$`),
    new RegExp(`^#4Change my addressNew${time}$`),
    new RegExp(`^#3Where is my order\\?New${time}$`),
  ]);
  await expect(sam.getByText("Alex's question")).toHaveCount(0);

  // The table is under the form here, and beside it on a wide screen.
  const form = sam.getByRole("region", { name: "Details" });
  const under = async () => (await tickets.boundingBox())!.y >= (await form.boundingBox())!.y + (await form.boundingBox())!.height;
  expect(await under()).toBe(true);
  await page.setViewportSize({ width: 1760, height: 900 });
  expect(await under()).toBe(false);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Choosing one opens it. Solving the oldest changes its status there, not its place.
  await table.getByRole("link", { name: "Where is my order?" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Where is my order?");
  await page.getByRole("region", { name: "Where is my order?" }).getByLabel("Status", { exact: true }).selectOption("solved");
  await expect(page.getByRole("list", { name: "Conversation" }).getByText(/changed status from New to Solved/)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(samUrl);
  await expect(table.getByRole("row").last()).toHaveText(new RegExp(`^#3Where is my order\\?Solved${time}$`));
  await expectBadge(table.getByRole("row").last(), "Solved");
  await expectBadge(table.getByRole("row").nth(1), "New");

  // A long subject stays on one line, cut off, and the other columns keep their place.
  const longSubject = "My order 1042 has not arrived and the tracking page has said out for delivery since Monday, so I would like to know where it is, when it will come, and what you will do if it is lost on the way to me in the post";
  const statusColumn = async () => (await table.getByRole("columnheader", { name: "Status" }).boundingBox())!.x;
  const statusBefore = await statusColumn();
  const cutOff = async (subject: Locator) => {
    await expect(subject).toHaveCSS("text-overflow", "ellipsis");
    expect(await subject.evaluate((e) => e.scrollWidth > e.clientWidth && e.clientHeight < 2 * parseFloat(getComputedStyle(e).lineHeight))).toBe(true);
    await expectFits(page);
  };
  await tickets.getByRole("button", { name: "New ticket" }).click();
  await sheet.getByLabel("Subject").fill(longSubject);
  await sheet.getByLabel("Customer's message").fill("Please help.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(longSubject);
  await page.goBack();
  await expect(table.getByRole("row").nth(1)).toHaveText(new RegExp(`^#6${longSubject}New${time}$`));
  await cutOff(table.getByRole("link", { name: longSubject }));
  expect(await statusColumn()).toBe(statusBefore);

  // On a phone they are a list, in the same order.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(table).toBeHidden();
  await expect(tickets.getByRole("listitem")).toHaveText([/^My order 1042.*#6 · .*New$/, /^Refund for order 1042#5 · .*New$/, /^Change my address#4 · .*New$/, /^Where is my order\?#3 · .*Solved$/]);
  await cutOff(tickets.getByRole("listitem").getByText(longSubject));
  await tickets.getByRole("button", { name: "New ticket" }).click();
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await tickets.getByRole("link", { name: "Change my address" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change my address");
});

/** Signs up an owner, Priya Shah, whose customer Sam Lee has a phone number and these tickets, from #2. The last is open. */
async function startSamsTickets(page: Page, subjects: string[]) {
  const email = `customer-panel-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await addCustomer(page, "sam@example.com", "Sam Lee", "020 7946 0000");
  const title = page.getByRole("heading", { level: 1 });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  for (const subject of subjects) {
    await expect(title).toHaveText("Sam Lee");
    await page.getByRole("region", { name: "Tickets" }).getByRole("button", { name: "New ticket" }).click();
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(title).toHaveText(subject);
    if (subject !== subjects.at(-1)) await page.goBack();
  }
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  return {
    title,
    pane,
    lines: page.getByRole("list", { name: "Conversation" }).getByRole("listitem"),
    change: pane.getByRole("button", { name: "Change customer" }),
    customerEmail: pane.getByLabel("Customer email"),
    customerName: pane.getByLabel("Customer name"),
  };
}

test("an owner sees who is asking beside a ticket, and their other tickets", { tag: ["@TC-835", "@TC-836", "@TC-837", "@TC-838"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { title, pane } = await startSamsTickets(page, ["Change my address", "Where is my order?", "Refund for order 1042"]);
  const customerButton = page.getByRole("button", { name: /^Customer/ });
  const others = pane.getByRole("listitem");

  // A 300 px pane at 1280 px: who they are, in plain text, and their other tickets without the open one.
  await expect(customerButton).toBeHidden();
  expect((await pane.boundingBox())!.width).toBe(300);
  await expect(pane.getByRole("heading")).toHaveText(["Customer", "Sam Lee", "Other tickets"]);
  await expect(pane.getByText("sam@example.com", { exact: true })).toBeVisible();
  await expect(pane.getByText("+44 20 7946 0000", { exact: true })).toBeVisible();
  await expect(pane.getByRole("button", { name: "sam@example.com" })).toHaveCount(0);
  await expect(pane.getByRole("link", { name: "sam@example.com" })).toHaveCount(0);
  await page.mouse.move(0, 0);
  for (const button of [pane.getByRole("link", { name: "Open customer" }), pane.getByRole("button", { name: "Change customer" })]) {
    await expect(button).toHaveCSS("border-top-color", colours.violet);
  }
  await expect(others).toHaveText([new RegExp(`^Where is my order\\?\\s*#3 · ${time}\\s*New$`), new RegExp(`^Change my address\\s*#2 · ${time}\\s*New$`)]);

  // Another one opens from there. Changed last, it is then the first of the others, although it is the oldest.
  await others.filter({ hasText: "Change my address" }).getByRole("link").click();
  await expect(title).toHaveText("Change my address");
  await expect(others).toHaveText([/^Refund for order 1042/, /^Where is my order\?/]);
  await page.getByRole("region", { name: "Change my address" }).getByLabel("Status", { exact: true }).selectOption("solved");
  await expect(page.getByRole("list", { name: "Conversation" }).getByText(/changed status from New to Solved/)).toBeVisible();
  await others.filter({ hasText: "Refund for order 1042" }).getByRole("link").click();
  await expect(title).toHaveText("Refund for order 1042");
  await expect(others).toHaveText([/^Change my address[\s\S]*Solved$/, /^Where is my order\?[\s\S]*New$/]);

  await pane.getByRole("link", { name: "Open customer" }).click();
  await expect(page).toHaveURL(/\/customers\//);
  await expect(title).toHaveText("Sam Lee");
  await page.goBack();
  await expect(title).toHaveText("Refund for order 1042");

  // Narrower, a button opens the same in a side sheet. Escape leaves Change customer first, then shuts the sheet, back on its button.
  const sheet = page.getByRole("dialog", { name: "Customer", exact: true });
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(pane).toBeHidden();
    await expect(customerButton).toHaveText("Customer", { useInnerText: true });
    await expect(customerButton).toHaveCSS("border-top-color", colours.violet);
    await customerButton.click();
    expect((await sheet.boundingBox())!.width).toBe(480);
    for (const text of ["sam@example.com", "+44 20 7946 0000"]) await expect(sheet.getByText(text, { exact: true })).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Open customer" })).toBeVisible();
    await expect(sheet.getByRole("listitem")).toHaveCount(2);
    await sheet.getByRole("button", { name: "Change customer" }).click();
    await page.keyboard.press("Escape");
    await expect(sheet.getByRole("button", { name: "Change customer" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(customerButton).toBeFocused();
    await expectOneFocusOutline(page);
  }

  // On a phone, a full-width button names the customer and opens them full screen. Changing them there renames it.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(customerButton).toHaveText("Customer: Sam Lee", { useInnerText: true });
  const box = (await customerButton.boundingBox())!;
  expect(box.width).toBe(375 - 32);
  expect(box.height).toBe(44);
  await customerButton.click();
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await sheet.getByLabel("Customer email").fill("kim@example.com");
  await sheet.getByLabel("Customer name").fill("Kim Park");
  await sheet.getByLabel("Keep Sam Lee copied in as a CC").uncheck();
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await expect(sheet.getByRole("heading", { name: "Kim Park" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(customerButton).toHaveText("Customer: Kim Park", { useInnerText: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(pane.getByRole("heading", { name: "Kim Park" })).toBeVisible();
  await expect(customerButton).toBeHidden();
});

test("Change customer asks for an email, then a new customer's name, and changes nothing when left", { tag: ["@TC-839", "@TC-840", "@TC-841", "@TC-842", "@TC-843", "@TC-844"] }, async ({ page }) => {
  const { pane, lines, change, customerEmail, customerName } = await startSamsTickets(page, ["Where is my order?", "Change my address"]);
  const keep = pane.getByLabel("Keep Sam Lee copied in as a CC");
  const samIsBack = async () => {
    await expect(customerEmail).toHaveCount(0);
    await expect(pane.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
    await expect(change).toBeFocused();
    await expect(lines).toHaveCount(2);
  };
  await expect(lines).toHaveCount(2);

  // In place of who they are, over their other tickets.
  await change.click();
  await expect(customerEmail).toBeFocused();
  await expect(customerEmail).toHaveValue("");
  await expect(customerName).toHaveCount(0);
  await expect(keep).toBeChecked();
  await expect(pane.getByRole("heading")).toHaveText(["Customer", "Change customer", "Other tickets"]);
  await expect(pane.getByText("sam@example.com")).toHaveCount(0);
  await expect(pane.getByRole("link", { name: /Where is my order\?/ })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(change).toHaveCSS("background-color", colours.violet);
  await expect(pane.getByRole("button", { name: "Cancel" })).toHaveCSS("color", colours.violet);

  await change.click();
  await expectFieldMessage(customerEmail, "Enter a valid email address");
  await expect(customerEmail).toBeFocused();

  // Cancel and Escape change nothing, and what was typed is gone the next time.
  const escape = () => page.keyboard.press("Escape");
  for (const leave of [() => pane.getByRole("button", { name: "Cancel" }).click(), escape]) {
    await customerEmail.fill("alex@example.com");
    await expect(customerName).toBeVisible();
    await leave();
    await samIsBack();
    if (leave === escape) await expectOneFocusOutline(page);
    await change.click();
    await expect(customerEmail).toHaveValue("");
    await expect(customerName).toHaveCount(0);
  }

  // The customer it already has, in any case.
  await customerEmail.fill("SAM@example.com");
  await expect(pane.getByText("Known customer: Sam Lee")).toHaveCSS("color", colours.green);
  await expect(customerName).toHaveCount(0);
  await change.click();
  await samIsBack();

  // Someone new needs a name, of at most 100 characters.
  await change.click();
  await customerEmail.fill("alex@example.com");
  await expect(pane.getByText("New customer: they're added when you change the customer.")).toHaveCSS("color", colours.grey);
  await expect(customerName).toHaveValue("");
  await change.click();
  await expectFieldMessage(customerName, "Enter the customer's name");
  await expect(customerName).toBeFocused();
  expect(longCustomerName).toHaveLength(102);
  await customerName.fill(longCustomerName);
  await change.click();
  await expectFieldMessage(customerName, "Use 100 characters or fewer");
  await expect(customerName).toBeFocused();
  await expect(customerName).toHaveValue(longCustomerName);
  await expect(customerEmail).toHaveValue("alex@example.com");

  // None of it was saved, on the ticket or among the customers.
  await page.reload();
  await expect(pane.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(lines).toHaveCount(2);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await expect(page.getByRole("region", { name: "Customers", exact: true }).getByRole("listitem")).toHaveText([/^Sam Lee/, /^Sample customer/]);
});

test("an owner moves a ticket to a new customer, then to a known one", { tag: ["@TC-846", "@TC-847", "@TC-848"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { title, pane, lines, change, customerEmail, customerName } = await startSamsTickets(page, ["Where is my order?", "Change my address"]);
  const customers = customersList(page);
  const tickets = page.getByRole("region", { name: "Tickets" }).getByRole("table");
  await expect(lines.nth(0)).toContainText("Sam Lee");

  // The pane, the message, the inbox row and one history line show the new customer.
  await change.click();
  await customerEmail.fill("alex@example.com");
  await customerName.fill("Alex Kim");
  await pane.getByLabel("Keep Sam Lee copied in as a CC").uncheck();
  await expectBusy(page, new URL(page.url()).pathname, () => change.click(), "Changing customer");
  await expect(pane.getByRole("heading", { name: "Alex Kim" })).toBeVisible();
  await expect(pane.getByText("alex@example.com", { exact: true })).toBeVisible();
  await expect(pane.getByText("+44 20 7946 0000")).toHaveCount(0);
  await expect(pane.getByText("No other tickets")).toBeVisible();
  await expect(pane.getByRole("link", { name: "Open customer" })).toBeVisible();
  await expect(change).toBeVisible();
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText("Alex Kim");
  await expect(lines.nth(0)).not.toContainText("Sam Lee");
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah changed customer from Sam Lee to Alex Kim · ${time}$`));
  await expect(page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /Change my address/ })).toContainText("#3 · Alex Kim · Priya Shah");

  // It is on Alex's page now, and no longer on Sam's.
  await pane.getByRole("link", { name: "Open customer" }).click();
  await expect(title).toHaveText("Alex Kim");
  await expect(tickets.getByRole("row")).toHaveText([/^#Subject/, /^#3Change my address/]);
  await expect(customers.getByRole("listitem")).toHaveText([/^Alex Kim/, /^Sam Lee/, /^Sample customer/]);
  await customers.getByRole("link", { name: /^Sam Lee/ }).click();
  await expect(title).toHaveText("Sam Lee");
  await expect(tickets.getByRole("row")).toHaveText([/^#Subject/, /^#2Where is my order\?/]);

  // On to someone who is a customer already, by their email in another case.
  await addCustomer(page, "priya@example.com", "Priya Patel");
  await customers.getByRole("link", { name: /^Alex Kim/ }).click();
  await tickets.getByRole("link", { name: "Change my address" }).click();
  await expect(title).toHaveText("Change my address");
  await change.click();
  await customerEmail.fill("PRIYA@example.com");
  await expect(pane.getByText("Known customer: Priya Patel")).toHaveCSS("color", colours.green);
  await expect(customerName).toHaveCount(0);
  await pane.getByLabel("Keep Alex Kim copied in as a CC").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Priya Patel" })).toBeVisible();
  await expect(pane.getByText("priya@example.com", { exact: true })).toBeVisible();
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed customer from Alex Kim to Priya Patel · ${time}$`));
});

test("an owner deletes a ticket, undoes it, and restores one from Deleted tickets", { tag: "@TC-92-01" }, async ({ page, context }) => {
  const email = `delete-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const rows = inbox.getByRole("listitem");
  const title = page.getByRole("heading", { level: 1 });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string) => {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill("sam@example.com");
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    if (await sheet.getByLabel("Customer name").isVisible()) await sheet.getByLabel("Customer name").fill("Sam Lee");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill(`About: ${subject}`);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(title).toHaveText(subject);
  };
  await newTicket("Broken lamp");
  await newTicket("Where is my parcel");
  await rows.filter({ hasText: "Broken lamp" }).getByRole("link").click();
  await expect(title).toHaveText("Broken lamp");
  const lampAddress = page.url();
  const lamp = page.getByRole("region", { name: "Broken lamp" });
  await lamp.getByLabel("Priority").selectOption("High");
  await expect(lamp.getByText(/changed priority from Normal to High/)).toBeVisible();

  // The same ticket in another tab, with a reply being written.
  const otherTab = await context.newPage();
  await otherTab.goto(lampAddress);
  await otherTab.getByLabel("Your reply").fill("A new lamp is on its way.");

  // Delete has no dialog: the ticket goes at once, the bar says so, and the list and the customer panel lose it.
  const nothingOpen = page.getByRole("region", { name: "No ticket open" });
  const bar = nothingOpen.getByRole("status");
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText(/Ticket #2 deleted\. It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./);
  await expect(nothingOpen.getByText("No ticket open.")).toBeVisible();
  await expect(title).toHaveText("Inbox");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveText([/^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);

  // The other tab's reply is refused, and stays typed.
  await otherTab.getByRole("button", { name: "Send reply" }).click();
  await expect(otherTab.getByText("This ticket was deleted. Restore it to add this.")).toBeVisible();
  await expect(otherTab.getByLabel("Your reply")).toHaveValue("A new lamp is on its way.");

  // Undo is one Tab away, and puts the ticket back as it was, with both lines.
  await expect(bar).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(bar.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Broken lamp");
  await expect(lamp.getByRole("button", { name: "Delete" })).toBeFocused();
  await expect(lamp.getByLabel("Priority")).toHaveValue("high");
  await expect(lamp.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /About: Broken lamp/,
    /^Priya Shah created the ticket · /,
    /^Priya Shah changed priority from Normal to High · /,
    /^Priya Shah deleted the ticket · \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/,
    /^Priya Shah restored the ticket · \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/,
  ]);
  await expect(rows).toHaveCount(3);
  // Now the other tab's reply is taken.
  await otherTab.getByRole("button", { name: "Send reply" }).click();
  await expect(otherTab.getByRole("list", { name: "Conversation" }).getByText("A new lamp is on its way.")).toBeVisible();
  await otherTab.close();

  // Deleted again: its address still says so after a reload, and neither search, the other ticket's customer panel nor
  // the customer's page has it.
  await page.reload();
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText("Ticket #2 deleted.");
  await page.reload();
  await expect(bar).toContainText(/Ticket #2 deleted\. It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./);
  const box = inbox.getByRole("searchbox", { name: "Search tickets and customers" });
  for (const query of ["lamp", "#2"]) {
    await box.fill(query);
    await box.press("Enter");
    await expect(inbox.getByText(`No tickets or customers match "${query}".`)).toBeVisible();
  }
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await rows.filter({ hasText: "Where is my parcel" }).getByRole("link").click();
  await expect(title).toHaveText("Where is my parcel");
  await expect(page.getByRole("region", { name: "Customer", exact: true }).getByText("No other tickets")).toBeVisible();
  await page.getByRole("link", { name: "Open customer" }).click();
  await expect(title).toHaveText("Sam Lee");
  await expect(page.getByRole("table", { name: "Tickets" }).getByRole("row")).toHaveCount(2);

  // Deleted tickets is near the end of Status, after a separator, with only Held (#147) under it. It has no Sort, and Restore opens the ticket.
  await openHere(page, "/inbox?sort=number");
  await statusButton.click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(menu.getByRole("separator")).toHaveCount(1);
  await menu.getByRole("menuitemradio", { name: "Deleted tickets" }).click();
  await expect(statusButton).toHaveText("Status: Deleted");
  await expect(page).toHaveURL(/\/inbox\?status=deleted&sort=number$/);
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveCount(0);
  await expect(rows).toHaveText([/^Broken lamp#2 · Sam LeeDeleted for good on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}Restore$/]);
  // The date and time are on a line of their own, under the number and the name.
  const [who, when] = [rows.getByText("#2 · Sam Lee"), rows.getByText(/^Deleted for good on/)];
  expect((await when.boundingBox())!.y).toBeGreaterThan((await who.boundingBox())!.y);
  expect((await when.boundingBox())!.height).toBeLessThan(24);
  await expect(inbox.getByText("Deleted tickets stay 30 days, then they're gone for good.")).toBeVisible();
  const restore = rows.getByRole("button", { name: "Restore" });
  expect((await restore.boundingBox())!.height).toBe(32);
  await restore.click();
  await expect(title).toHaveText("Broken lamp");
  await expect(lamp.getByText(/restored the ticket/)).toHaveCount(2);
  await expect(inbox.getByText("No deleted tickets.")).toBeVisible();
  await inbox.getByRole("link", { name: "Show all statuses" }).click();
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveText("Sort: Number");
  await expect(rows).toHaveCount(3);

  // On a phone the bar fills the screen, with the way back to the list.
  await page.setViewportSize({ width: 375, height: 812 });
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText("Ticket #2 deleted.");
  expect((await bar.getByRole("button", { name: "Undo" }).boundingBox())!.height).toBe(44);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(rows).toHaveText([/^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);
});

test("an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets", { tag: "@TC-187-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `spammed-${Date.now()}@example.com`;
  const tom = `tom-spam-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  const suspended = panel.getByText("Suspended", { exact: true });
  const spam = page.getByRole("button", { name: "Mark as spam" });

  // Not on the sample ticket.
  await inbox.getByRole("link", { name: /^SAMPLE/ }).click();
  await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  await expect(spam).toHaveCount(0);

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  for (const subject of ["Where is my parcel", "Cheap watches"]) {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(tom);
    if (subject === "Where is my parcel") await sheet.getByLabel("Customer name").fill("Tom Baker");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Hello.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  }
  const ticket = page.getByRole("region", { name: "Cheap watches" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const bar = page.getByRole("status").filter({ hasText: "Ticket #3" });
  const goneAt = /It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./;

  // One click, no dialog: the ticket goes and its customer is suspended, so what they send next is held.
  await expect(ticket).toBeVisible();
  await spam.click();
  await expect(bar).toContainText("Ticket #3 marked as spam and deleted, and Tom Baker is suspended. It's deleted");
  await expect(bar).toContainText(goneAt);
  await expect(bar).toBeFocused();
  await expect(inbox.getByRole("link", { name: /^Cheap watches/ })).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: /^Where is my parcel/ })).toBeVisible();
  const context = await browser.newContext();
  const outside = await context.newPage();
  await outside.goto("/test-email");
  await outside.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await outside.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await outside.getByLabel("Subject").fill("Refund");
  await outside.getByLabel("Message", { exact: true }).fill("Hello.");
  await outside.getByRole("button", { name: "Send", exact: true }).click();
  await expect(outside.getByRole("status")).toHaveText("Held in Smoke Test Co: From a suspended customer. Nothing was sent.");
  await context.close();

  // Undo takes both back, and what was held is a ticket.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(ticket).toBeVisible();
  await expect(lines.nth(-2)).toContainText("Priya Shah marked the ticket as spam");
  await expect(lines.last()).toContainText("Priya Shah restored the ticket");
  await expect(spam).toBeFocused();
  await expect(suspended).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: /^Refund/ })).toBeVisible();

  // Restoring it from Deleted tickets leaves the customer suspended.
  await spam.click();
  await expect(bar).toContainText("and Tom Baker is suspended.");
  await openHere(page, "/inbox?status=deleted");
  const row = inbox.getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("#3 · Tom Baker · Marked as spam");
  await row.getByRole("button", { name: "Restore" }).click();
  await expect(ticket).toBeVisible();
  await expect(suspended).toBeVisible();

  // Suspended already: the bar doesn't say so, and Undo leaves them suspended.
  await spam.click();
  await expect(bar).toContainText("Ticket #3 marked as spam and deleted. It's deleted for good");
  await bar.getByRole("button", { name: "Undo" }).click();
  await expect(ticket).toBeVisible();
  await expect(suspended).toBeVisible();
});

// CCs (#192): the reply box's To / CC row, one email to everyone, and a CC's own bounce.
test("people are copied in on a ticket and taken off, a reply goes to everyone, and a CC's bounce names their address", { tag: "@TC-192-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const now = Date.now();
  const email = `ccs-${now}@example.com`;
  const [tom, sam, ana, lee] = ["tom", "sam", "ana", "lee"].map((name) => `${name}-ccs-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  for (const [address, name, subject] of [[sam, "Sam Lee", "Broken lid"], [tom, "Tom Baker", "Where is my parcel"]]) {
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(address);
    await sheet.getByLabel("Customer name").fill(name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("region", { name: subject })).toBeVisible();
  }

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const field = composer.getByLabel("CC's email");
  const addCc = composer.getByRole("button", { name: "Add CC", exact: true });

  // No CCs yet, so no word "CC".
  await expect(composer.getByText("Tom Baker", { exact: true })).toBeVisible();
  await expect(composer.getByText("CC", { exact: true })).toHaveCount(0);

  // A known customer, with Enter, which doesn't send the reply; the cursor goes back to Add CC.
  await addCc.click();
  await field.fill(sam);
  await expect(composer.getByText("Known customer: Sam Lee")).toBeVisible();
  await field.press("Enter");
  await expect(chips).toHaveText(["Sam Lee"]);
  await expect(addCc).toBeFocused();
  await expect(conversation).toContainText("Priya Shah added Sam Lee as a CC");

  // Once only; then someone new.
  await addCc.click();
  await field.fill(sam);
  await addCc.click();
  await expect(composer.getByText("Sam Lee is already a CC")).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill(ana);
  await expect(composer.getByText("New customer: they're added when you add the CC.")).toBeVisible();
  await addCc.click();
  await expect(chips).toHaveText(["Sam Lee", ana]);

  // Added and taken off again.
  await addCc.click();
  await field.fill(lee);
  await field.press("Enter");
  await expect(chips).toHaveCount(3);
  await composer.getByRole("button", { name: `Remove ${lee} from the CCs` }).click();
  await expect(chips).toHaveText(["Sam Lee", ana]);
  await expect(addCc).toBeFocused();
  await expect(conversation).toContainText(`Priya Shah removed ${lee} from the CCs`);

  // Not on an internal note.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(addCc).toHaveCount(0);
  await composer.getByRole("radio", { name: "Reply" }).check();

  // One email, to everyone.
  const toasts = toastsOn(page);
  await composer.getByLabel("Your reply").fill("It's on its way.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 2 CCs`);
  await expect(conversation.getByRole("button", { name: `Emailed to ${tom}, Emailed to ${sam}, Emailed to ${ana}` })).toBeVisible();
  const replies = async () => (await readCapturedEmails()).filter((mail) => mail.to === tom);
  expect(await replies()).toMatchObject([{ cc: [sam, ana], text: expect.stringContaining("It's on its way.") }]);

  // Sam's address fails: the mark and the toast name it, and the ticket is Open again.
  const context = await browser.newContext();
  const mail = await context.newPage();
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("3");
  await mail.getByLabel("Address it can't be delivered to").fill(sam);
  await mail.getByRole("button", { name: "Bounce", exact: true }).click();
  await expect(mail.getByRole("status")).toContainText(`couldn't be delivered to ${sam}.`);
  await context.close();
  await expect(toasts).toHaveText(`Couldn't be delivered to ${sam}`, { timeout: 75_000 });
  await expect(conversation.getByRole("button", { name: `Emailed to ${tom}, Couldn't be delivered to ${sam}, Emailed to ${ana}` })).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("open");

  // Sam's page has both tickets, and says which one they are only copied in on.
  await openHere(page, "/customers");
  await page.getByRole("link", { name: /^Sam Lee/ }).click();
  const tickets = page.getByRole("table", { name: "Tickets" });
  await expect(tickets.getByRole("row", { name: /Where is my parcel/ }).getByText("CC", { exact: true })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ }).getByText("CC", { exact: true })).toHaveCount(0);

  // Suspended, Sam stays a CC and is left off the next reply.
  await page.getByRole("button", { name: "Suspend customer" }).click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();
  await tickets.getByRole("link", { name: "Where is my parcel" }).click();
  await expect(chips).toHaveText(["Sam LeeSuspended", ana]);
  await composer.getByLabel("Your reply").fill("It arrives today.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 1 CC`);
  expect((await replies()).at(-1)).toMatchObject({ cc: [ana], text: expect.stringContaining("It arrives today.") });
});

// Change customer (#194): the old customer stays as a CC while the box is ticked.
test("a ticket moves to another customer, and the old one stays as a CC only while the box is ticked", { tag: "@TC-194-01" }, async ({ page }) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const email = `keep-cc-${now}@example.com`;
  const [tom, ana] = ["tom", "ana"].map((name) => `${name}-keep-cc-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  const firstMessage = conversation.getByRole("listitem").first();
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  const change = pane.getByRole("button", { name: "Change customer" });
  const toasts = toastsOn(page);
  const reply = async (text: string) => {
    await composer.getByLabel("Your reply").fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
  };
  // To this test's own addresses only: other tests' replies may say the same.
  const emailWith = async (text: string) => (await readCapturedEmails()).filter((mail) => mail.to.endsWith(`-keep-cc-${now}@example.com`) && mail.text.includes(text));

  // Ticked to start with: Tom is a CC, his message stays his, and the reply goes to both.
  await change.click();
  await expect(pane.getByLabel("Keep Tom Baker copied in as a CC")).toBeChecked();
  await pane.getByLabel("Customer email").fill(ana);
  await pane.getByLabel("Customer name").fill("Ana Diaz");
  await change.click();
  await expect(pane.getByRole("heading", { name: "Ana Diaz" })).toBeVisible();
  await expect(conversation).toContainText("Priya Shah changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC");
  await expect(chips).toHaveText(["Tom Baker"]);
  await expect(firstMessage).toContainText("Tom Baker");
  await expect(firstMessage.getByText("CC", { exact: true })).toBeVisible();
  await reply("It's on its way.");
  await expect(toasts).toHaveText(`Emailed to ${ana} and 1 CC`);
  expect((await emailWith("It's on its way.")).map(({ to, cc }) => ({ to, cc }))).toEqual([{ to: ana, cc: [tom] }]);

  // Back to Tom, a CC, and unticked: Tom is the customer only, and Ana is off the ticket.
  await change.click();
  await pane.getByLabel("Customer email").fill(tom);
  await expect(pane.getByText("Known customer: Tom Baker")).toBeVisible();
  await pane.getByLabel("Keep Ana Diaz copied in as a CC").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(conversation.getByRole("listitem").last()).toHaveText(/^Priya Shah changed customer from Ana Diaz to Tom Baker · /);
  await expect(chips).toHaveCount(0);
  await expect(firstMessage.getByText("CC", { exact: true })).toHaveCount(0);
  await reply("It arrives today.");
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  expect((await emailWith("It arrives today.")).map(({ to, cc }) => ({ to, cc: cc ?? [] }))).toEqual([{ to: tom, cc: [] }]);

  // Suspended, Tom can't become a CC: no box.
  await pane.getByRole("link", { name: "Open customer" }).click();
  await page.getByRole("button", { name: "Suspend customer" }).click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();
  await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: "Where is my parcel" }).click();
  await change.click();
  await expect(pane.getByLabel("Customer email")).toBeFocused();
  await expect(pane.getByRole("checkbox")).toHaveCount(0);
});
