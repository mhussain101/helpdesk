// Tickets: creating, changing, answering, moving to another customer, CCs, deleting and spam.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { colours, expectBusy, expectFits, expectOneFocusOutline, expectRedUnder, linkFor, openHere, sampleSubject, signUp, toastsOn, verify } from "./helpers";

test("an owner creates tickets for a new and a known customer, and opens them from the inbox", { tag: "@TC-84-01" }, async ({ page }) => {
  const email = `tickets-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  // The inbox starts with the sample ticket, #1 (#90), and offers New ticket in its header.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sampleRow = new RegExp(`^${sampleSubject}[\\s\\S]*#1 · Sample customer · Priya Shah[\\s\\S]*New$`);
  await expect(list.getByRole("listitem")).toHaveText([sampleRow]);
  const newTicket = list.getByRole("button", { name: "New ticket" });
  await expect(page.getByRole("region", { name: "No ticket open" }).getByText("No ticket open.")).toBeVisible();

  // The sheet: 480 px, Customer email first, Normal and you by default. Cancel and Escape save nothing.
  await newTicket.last().click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  expect((await sheet.boundingBox())!.width).toBe(480);
  const emailField = sheet.getByLabel("Customer email");
  const subject = sheet.getByLabel("Subject");
  const body = sheet.getByLabel("Customer's message");
  await expect(emailField).toBeFocused();
  await expect(sheet.getByLabel("Priority")).toHaveValue("normal");
  await expect(sheet.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(sheet.getByText('In their words. It shows as their message, marked "Added by Priya Shah".')).toBeVisible();
  await subject.fill("Nothing saved");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await newTicket.first().click();
  await expect(subject).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Each rule's error under its field; nothing typed is lost; focus goes to the first bad field.
  await newTicket.first().click();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Enter a subject")).toBeVisible();
  await expect(sheet.getByText("Enter the customer's message")).toBeVisible();
  await expect(emailField).toBeFocused();
  await emailField.fill("Sam@Example.com");
  await expect(sheet.getByText("New customer: they're added when you create the ticket.")).toBeVisible();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Enter the customer's name")).toBeVisible();
  await expect(sheet.getByLabel("Customer name")).toBeFocused();
  await sheet.getByLabel("Customer name").fill("Sam Lee");
  await subject.fill("s".repeat(251));
  await body.fill("m".repeat(20_001));
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(sheet.getByText("Keep it under 20,000 characters")).toBeVisible();
  await expect(subject).toBeFocused();
  await expect(emailField).toHaveValue("Sam@Example.com");
  await expect(sheet.getByLabel("Customer name")).toHaveValue("Sam Lee");

  // A new customer's ticket: markup shows as text, line breaks stay, a web address is a link to a new tab.
  await subject.fill("<script>alert(1)</script> Can't sign in");
  await body.fill("Hello,\nThe reset link on https://example.com/help. doesn't work.");
  await sheet.getByLabel("Priority").selectOption("High");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  const firstUrl = page.url();
  const ticket = page.getByRole("region", { name: "<script>alert(1)</script> Can't sign in" });
  await expect(ticket.getByRole("heading", { level: 1 })).toHaveText("<script>alert(1)</script> Can't sign in");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  // The sample ticket is #1, so the owner's first is #2.
  await expect(ticket.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("high");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  const thread = ticket.getByRole("list", { name: "Conversation" });
  await expect(thread.getByRole("listitem")).toHaveText([/^Sam Lee[\s\S]*Hello,\s*The reset link on[\s\S]*Added by Priya Shah$/, /^Priya Shah created the ticket · \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$/]);
  const link = thread.getByRole("link", { name: "https://example.com/help" });
  await expect(link).toHaveAttribute("href", "https://example.com/help");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  const firstRow = list.getByRole("link", { name: /Can't sign in/ });
  await expect(firstRow).toHaveAttribute("aria-current", "page");
  await expect(firstRow).toContainText("#2 · Sam Lee · Priya Shah");
  await expect(firstRow.locator("time")).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$/);
  await expect(firstRow).toContainText("High");
  await expect(firstRow).toContainText("New");

  // A known email, in any case, picks that customer: no name field. Unassigned shows in the row.
  await list.getByRole("button", { name: "New ticket" }).click();
  await emailField.fill("SAM@example.com");
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await expect(sheet.getByLabel("Customer name")).toHaveCount(0);
  await subject.fill("Refund for order 1042");
  await body.fill("Please refund my order.");
  await sheet.getByLabel("Assignee").selectOption("Unassigned");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Refund for order 1042");
  await expect(page.getByText(/^#3 · created/)).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveText([
    /^Refund for order 1042[\s\S]*#3 · Sam Lee · Unassigned[\s\S]*New$/,
    /Can't sign in[\s\S]*#2 · Sam Lee · Priya Shah/,
    sampleRow,
  ]);
  await list.getByRole("link", { name: /Can't sign in/ }).click();
  await expect(page).toHaveURL(firstUrl);

  // Sam is one customer, not two, beside the sample ticket's; and a ticket this workspace hasn't got isn't found.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await expect(page.getByRole("region", { name: "Customers", exact: true }).getByText("1–2 of 2")).toBeVisible();
  await openHere(page, "/inbox/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  // On a phone the ticket fills the screen with "Back to inbox", and the sheet is full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(firstUrl);
  await expect(list).toBeHidden();
  expect((await ticket.boundingBox())!.width).toBe(375);
  await ticket.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(list).toBeVisible();
  await list.getByRole("button", { name: "New ticket" }).click();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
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
  await page.getByRole("button", { name: "New customer" }).first().click();
  const newCustomer = page.getByRole("dialog", { name: "New customer" });
  await newCustomer.getByLabel("Email").fill("sam@example.com");
  await newCustomer.getByLabel("Name").fill("Sam Lee");
  await newCustomer.getByRole("button", { name: "Add customer" }).click();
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
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;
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
  await page.getByRole("region", { name: "Customer", exact: true }).getByRole("link", { name: "Open customer" }).click();
  await expect(page).toHaveURL(samUrl);
  await expect(table.getByRole("row").last()).toHaveText(new RegExp(`^#3Where is my order\\?Solved${time}$`));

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

test("an owner changes a ticket's status, priority, assignee and subject, each a line in its history", { tag: "@TC-86-01" }, async ({ page }) => {
  const email = `ticket-changes-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  /** Makes a ticket for Sam Lee from the New ticket sheet. */
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string) => {
    await list.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill("sam@example.com");
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    if (await sheet.getByLabel("Customer name").count()) await sheet.getByLabel("Customer name").fill("Sam Lee");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("I reset my password and now I can't sign in.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
  };
  await newTicket("Refund for order 1042");
  await newTicket("Can't sign in");

  const ticket = page.getByRole("region", { name: "Can't sign in" });
  const status = ticket.getByLabel("Status", { exact: true });
  const priority = ticket.getByLabel("Priority");
  const assignee = ticket.getByLabel("Assignee");
  const thread = ticket.getByRole("list", { name: "Conversation" });
  const lines = thread.getByRole("listitem");
  const at = String.raw` · \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$`;
  const row = (subject: string) => list.getByRole("link", { name: new RegExp(subject) });

  // The menus show the ticket as it is; New is offered while it is New, Closed never.
  await expect(status).toHaveValue("new");
  await expect(status.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(priority.locator("option")).toHaveText(["Low", "Normal", "High", "Urgent"]);
  await expect(priority).toHaveValue("normal");
  await expect(assignee.locator("option")).toHaveText(["Unassigned", "Priya Shah"]);
  await expect(assignee.locator("option:checked")).toHaveText("Priya Shah");
  await expect(lines).toHaveCount(2);
  for (const menu of [status, priority, assignee]) expect((await menu.boundingBox())!.height).toBe(36);

  // Each change saves at once, shows in the inbox row and adds one line with before and after.
  await status.selectOption("Pending");
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah changed status from New to Pending${at}`));
  await expect(row("Can't sign in")).toContainText("Pending");
  await expect(status.locator("option")).toHaveText(["Open", "Pending", "On-hold", "Solved"]);
  await priority.selectOption("Urgent");
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed priority from Normal to Urgent${at}`));
  await expect(row("Can't sign in")).toContainText("Urgent");
  await assignee.selectOption("Unassigned");
  await expect(lines.nth(4)).toHaveText(new RegExp(`^Priya Shah changed assignee from Priya Shah to Unassigned${at}`));
  await expect(row("Can't sign in")).toContainText("#3 · Sam Lee · Unassigned");

  // Choosing the value it already has adds nothing.
  await priority.selectOption("Urgent");
  await page.reload();
  await expect(lines).toHaveCount(5);
  await expect(status).toHaveValue("pending");

  // Edit: the subject becomes a field. Empty or over 250 is refused in place; Escape leaves it as it was.
  const edit = ticket.getByRole("button", { name: "Edit" });
  await edit.click();
  const subject = ticket.getByLabel("Subject");
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue("Can't sign in");
  await subject.fill("");
  await ticket.getByRole("button", { name: "Save subject" }).click();
  await expect(ticket.getByText("Enter a subject")).toBeVisible();
  await expect(subject).toHaveAttribute("aria-invalid", "true");
  await subject.fill("s".repeat(251));
  await subject.press("Enter");
  await expect(ticket.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(subject).toBeFocused();
  await subject.press("Escape");
  await expect(subject).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Can't sign in");
  await expect(edit).toBeFocused();
  await expect(lines).toHaveCount(5);
  await edit.click();
  await subject.fill("Can't sign in after a reset");
  await subject.press("Enter");
  const renamed = page.getByRole("region", { name: "Can't sign in after a reset" });
  await expect(renamed.getByRole("heading", { level: 1 })).toHaveText("Can't sign in after a reset");
  await expect(renamed.getByRole("listitem").nth(5)).toHaveText(
    new RegExp(`^Priya Shah changed subject from Can't sign in to Can't sign in after a reset${at}`),
  );
  await expect(row("Can't sign in after a reset")).toBeVisible();

  // Every change moves the ticket's updated time: the older ticket rises to the top of the inbox.
  await row("Refund for order 1042").click();
  await expect(list.getByRole("listitem").first()).toContainText("Can't sign in after a reset");
  await page.getByRole("region", { name: "Refund for order 1042" }).getByLabel("Status", { exact: true }).selectOption("On-hold");
  await expect(list.getByRole("listitem").first()).toContainText("Refund for order 1042");
  await expect(list.getByRole("listitem").first()).toContainText("On-hold");

  // On a phone the menus are full width and 44 px high.
  await page.setViewportSize({ width: 375, height: 812 });
  const onHold = page.getByRole("region", { name: "Refund for order 1042" });
  for (const label of ["Status", "Priority", "Assignee"]) {
    const box = (await onHold.getByLabel(label, { exact: true }).boundingBox())!;
    expect(box.height).toBe(44);
    expect(box.width).toBe(375 - 32);
  }
});

test("an owner replies to a ticket and adds an internal note, and the two can't be confused", { tag: "@TC-87-01" }, async ({ page }) => {
  const email = `replies-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("sam@example.com");
  await sheet.getByLabel("Customer name").fill("Sam Lee");
  await sheet.getByLabel("Subject").fill("Can't sign in");
  await sheet.getByLabel("Customer's message").fill("I reset my password and now I can't sign in.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Can't sign in" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const asReply = composer.getByRole("radio", { name: "Reply" });
  const asNote = composer.getByRole("radio", { name: "Internal note" });
  const reply = composer.getByLabel("Your reply");
  const note = composer.getByLabel("Your internal note");
  const setTo = composer.getByLabel("Then set status to");
  const status = ticket.getByLabel("Status", { exact: true });
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;

  // It starts as a reply, with Pending chosen; an empty one is refused.
  await expect(asReply).toBeChecked();
  await expect(setTo.locator("option:checked")).toHaveText("Pending");
  await expect(setTo.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(composer.getByText("Emailed to")).toHaveCount(0);
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(composer.getByText("Enter a reply")).toBeVisible();
  await expect(reply).toBeFocused();
  await expect(reply).toHaveCSS("outline-style", "solid");

  // Switching keeps the text; a note has its own colour, words and button, and no status menu.
  await reply.fill("Try the newest link.");
  const replyColour = await reply.evaluate((box) => getComputedStyle(box).backgroundColor);
  await asNote.check();
  await expect(note).toHaveValue("Try the newest link.");
  await note.focus();
  await expect(note).toHaveCSS("outline-style", "solid");
  expect(await note.evaluate((box) => getComputedStyle(box).backgroundColor)).not.toBe(replyColour);
  await expect(setTo).toHaveCount(0);
  await expect(composer.getByRole("button", { name: "Add note" })).toBeVisible();
  await asReply.check();
  await expect(reply).toHaveValue("Try the newest link.");

  // Enter adds a line; pressing the button twice adds one reply, with its status line.
  await reply.press("End");
  await reply.press("Enter");
  await reply.pressSequentially("It lasts an hour.");
  await expect(lines).toHaveCount(2);
  await composer.getByRole("button", { name: "Send reply" }).dblclick();
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed status from New to Pending · ${time}$`));
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah\\s*${time}\\s*Emailed to sam@example\\.com\\s*Try the newest link\\.\\s*It lasts an hour\\.$`));
  await expect(reply).toHaveValue("");
  await expect(status).toHaveValue("pending");
  await expect(list.getByRole("link", { name: /Can't sign in/ })).toContainText("Pending");
  await page.reload();
  await expect(lines).toHaveCount(4);

  // A note says so and leaves the status alone; too long a text is refused and kept.
  await asNote.check();
  await note.fill("n".repeat(20_001));
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(composer.getByText("Keep it under 20,000 characters")).toBeVisible();
  await expect(note).toHaveValue("n".repeat(20_001));
  await note.fill("Known bug, fix on Friday.");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(lines).toHaveCount(5);
  await expect(lines.nth(4)).toHaveText(new RegExp(`^Internal note\\s*Priya Shah\\s*${time}\\s*Known bug, fix on Friday\\.$`));
  await expect(lines.nth(4)).toBeInViewport();
  await expect(status).toHaveValue("pending");

  // On a phone the composer stays at the bottom, above the bottom bar, while the thread scrolls.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(composer.getByRole("button", { name: "Add note" })).toBeInViewport({ ratio: 1 });
  const box = (await composer.boundingBox())!;
  expect(box.width).toBe(375);
  expect(Math.round(box.y + box.height)).toBe(812 - 64);
  await asReply.check();
  await expect(composer.getByRole("button", { name: "Send reply" })).toBeInViewport({ ratio: 1 });
});

/** Signs up an owner, Priya Shah, whose customer Sam Lee has a phone number and these tickets, from #2. The last is open. */
async function startSamsTickets(page: Page, subjects: string[]) {
  const email = `customer-panel-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await page.getByRole("button", { name: "New customer" }).first().click();
  const newCustomer = page.getByRole("dialog", { name: "New customer" });
  await newCustomer.getByLabel("Email").fill("sam@example.com");
  await newCustomer.getByLabel("Name").fill("Sam Lee");
  await newCustomer.getByLabel("Number").fill("020 7946 0000");
  await newCustomer.getByRole("button", { name: "Add customer" }).click();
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

const ticketTime = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;

test("an owner sees who is asking beside a ticket, and their other tickets", { tag: ["@TC-835", "@TC-836", "@TC-837", "@TC-838"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { title, pane } = await startSamsTickets(page, ["Change my address", "Where is my order?", "Refund for order 1042"]);
  const samsButton = page.getByRole("button", { name: /^Customer/ });
  const others = pane.getByRole("listitem");

  // A 300 px pane at 1280 px: who they are, in plain text, and their other tickets without the open one.
  await expect(samsButton).toBeHidden();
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
  await expect(others).toHaveText([new RegExp(`^Where is my order\\?\\s*#3 · ${ticketTime}\\s*New$`), new RegExp(`^Change my address\\s*#2 · ${ticketTime}\\s*New$`)]);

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
    await expect(samsButton).toHaveText("Customer", { useInnerText: true });
    await samsButton.click();
    expect((await sheet.boundingBox())!.width).toBe(480);
    for (const text of ["sam@example.com", "+44 20 7946 0000"]) await expect(sheet.getByText(text, { exact: true })).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Open customer" })).toBeVisible();
    await expect(sheet.getByRole("listitem")).toHaveCount(2);
    await sheet.getByRole("button", { name: "Change customer" }).click();
    await page.keyboard.press("Escape");
    await expect(sheet.getByRole("button", { name: "Change customer" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(samsButton).toBeFocused();
    await expectOneFocusOutline(page);
  }

  // On a phone, a full-width button names the customer and opens them full screen. Changing them there renames it.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(samsButton).toHaveText("Customer: Sam Lee", { useInnerText: true });
  const box = (await samsButton.boundingBox())!;
  expect(box.width).toBe(375 - 32);
  expect(box.height).toBe(44);
  await samsButton.click();
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await sheet.getByLabel("Customer email").fill("kim@example.com");
  await sheet.getByLabel("Customer name").fill("Kim Park");
  await sheet.getByLabel("Keep Sam Lee copied in as a CC").uncheck();
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await expect(sheet.getByRole("heading", { name: "Kim Park" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(samsButton).toHaveText("Customer: Kim Park", { useInnerText: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(pane.getByRole("heading", { name: "Kim Park" })).toBeVisible();
  await expect(samsButton).toBeHidden();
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
  await expectRedUnder(customerEmail, "Enter a valid email address");
  await expect(customerEmail).toBeFocused();

  // Cancel and Escape change nothing, and what was typed is gone the next time.
  for (const leave of [() => pane.getByRole("button", { name: "Cancel" }).click(), () => page.keyboard.press("Escape")]) {
    await customerEmail.fill("alex@example.com");
    await expect(customerName).toBeVisible();
    await leave();
    await samIsBack();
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
  await expectRedUnder(customerName, "Enter the customer's name");
  await expect(customerName).toBeFocused();
  const tooLong = "Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley";
  expect(tooLong).toHaveLength(102);
  await customerName.fill(tooLong);
  await change.click();
  await expectRedUnder(customerName, "Use 100 characters or fewer");
  await expect(customerName).toBeFocused();
  await expect(customerName).toHaveValue(tooLong);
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
  const customers = page.getByRole("region", { name: "Customers", exact: true });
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
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText("Alex Kim");
  await expect(lines.nth(0)).not.toContainText("Sam Lee");
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah changed customer from Sam Lee to Alex Kim · ${ticketTime}$`));
  await expect(page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /Change my address/ })).toContainText("#3 · Alex Kim · Priya Shah");

  // It is on Alex's page now, and no longer on Sam's.
  await pane.getByRole("link", { name: "Open customer" }).click();
  await expect(title).toHaveText("Alex Kim");
  await expect(tickets.getByRole("row")).toHaveText([/^#Subject/, /^#3Change my address/]);
  await expect(customers.getByRole("listitem")).toHaveText([/^Alex Kim/, /^Sam Lee/, /^Sample customer/]);
  await customers.getByRole("link", { name: /^Sam Lee/ }).click();
  await expect(title).toHaveText("Sam Lee");
  await expect(tickets.getByRole("row")).toHaveText([/^#Subject/, /^#2Where is my order\?/]);

  // Back to Sam, a customer already, by their email in another case.
  await customers.getByRole("link", { name: /^Alex Kim/ }).click();
  await tickets.getByRole("link", { name: "Change my address" }).click();
  await expect(title).toHaveText("Change my address");
  await change.click();
  await customerEmail.fill("SAM@example.com");
  await expect(pane.getByText("Known customer: Sam Lee")).toHaveCSS("color", colours.green);
  await expect(customerName).toHaveCount(0);
  await pane.getByLabel("Keep Alex Kim copied in as a CC").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(pane.getByText("sam@example.com", { exact: true })).toBeVisible();
  await expect(pane.getByRole("link", { name: /Where is my order\?/ })).toBeVisible();
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed customer from Alex Kim to Sam Lee · ${ticketTime}$`));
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
