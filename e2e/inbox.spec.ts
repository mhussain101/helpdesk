// The inbox (#89), its search (#91) and the sample ticket a new owner starts with (#90). The cases: docs/test-scripts/area-10-inbox-and-search.md.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { closeSampleSheet, colours, darkColours, expectBusy, expectFieldRefused, expectNoMessage, linkFor, openHere, sampleSheet, sampleSubject, signIn, signOutFromInbox, signUp, tabTo, verify } from "./helpers";

const inbox = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });
const rows = (page: Page) => inbox(page).getByRole("listitem");
const statusButton = (page: Page) => inbox(page).getByRole("button", { name: /^Status: / });
const sortButton = (page: Page) => inbox(page).getByRole("button", { name: /^Sort: / });
const menu = (page: Page, name: "Status" | "Sort") => page.getByRole("menu", { name });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const openTicket = (page: Page, subject: string) => page.getByRole("region", { name: subject, exact: true });
const thread = (page: Page, subject: string) => openTicket(page, subject).getByRole("list", { name: "Conversation" }).getByRole("listitem");
const rail = (page: Page) => page.getByRole("navigation", { name: "Main" });
const box = (page: Page) => page.getByRole("searchbox", { name: "Search tickets and customers" });
const foundTickets = (page: Page) => page.getByRole("region", { name: /^Tickets · / });
const foundCustomers = (page: Page) => page.getByRole("region", { name: /^Customers · / });

const time = String.raw`\d{1,2} [A-Z][a-z]{2,3} \d{4}, \d\d:\d\d`;
const [lamp, signInProblem, parcel, refund] = ["Broken lamp", "Can't sign in", "Where is my parcel", "Refund for order 1042"];
const selectedRow = { light: colours.selected, dark: "rgb(42, 36, 64)" };

/** A new owner, Priya Shah, on a computer unless the page has another size, at the inbox. */
async function newOwner(page: Page, name: string, sample: "close" | "open" = "close") {
  const email = `${name}-${Date.now()}@example.com`;
  await signUp(page, email);
  await verify(page, await linkFor(email), sample);
  return email;
}

type NewTicket = { subject: string; message: string; email: string; name?: string; priority?: string; assignee?: string };

/** Creates a ticket, which opens. name: only for a customer who is new. */
async function newTicket(page: Page, ticket: NewTicket) {
  await inbox(page).getByRole("button", { name: "New ticket" }).first().click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await sheet.getByLabel("Customer email").fill(ticket.email);
  if (ticket.name) await sheet.getByLabel("Customer name").fill(ticket.name);
  await sheet.getByLabel("Subject").fill(ticket.subject);
  await sheet.getByLabel("Customer's message").fill(ticket.message);
  if (ticket.priority) await sheet.getByLabel("Priority").selectOption(ticket.priority);
  if (ticket.assignee) await sheet.getByLabel("Assignee").selectOption(ticket.assignee);
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText(ticket.subject);
}

const firstTicket: NewTicket = { subject: lamp, message: "It arrived in pieces and I would like a refund.", email: "sam@example.com", name: "Sam Lee", assignee: "Unassigned" };

/** The owner's four tickets, #2 to #5, after the sample ticket. */
async function createTickets(page: Page) {
  await newTicket(page, firstTicket);
  await newTicket(page, { subject: signInProblem, message: "I forgot my password.", email: "zoe@example.com", name: "Zoe Adams", priority: "Urgent" });
  await newTicket(page, { subject: parcel, message: "I ordered 2 lamps and they never came.", email: "ana@refunds.example", name: "Ana Diaz", priority: "High" });
  await newTicket(page, { subject: refund, message: "Please pay me back.", email: "ben@example.com", name: "Ben Ode", priority: "Low" });
}

/** Opens a ticket from the list, changes one of its menus, and waits until its history says so. */
async function change(page: Page, subject: string, field: "Status" | "Priority", value: string) {
  await inbox(page).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
  await expect(title(page)).toHaveText(subject);
  await openTicket(page, subject).getByLabel(field, { exact: true }).selectOption(value);
  await expect(thread(page, subject).last()).toHaveText(new RegExp(`^Priya Shah changed ${field.toLowerCase()} from .+ to ${value} · `));
}

/** One ticket Solved, one Open and one Pending, changed in that order. The other two stay New. */
async function giveStatuses(page: Page) {
  await change(page, refund, "Status", "Solved");
  await change(page, lamp, "Status", "Open");
  await change(page, parcel, "Status", "Pending");
}

/** The list shows exactly these tickets, in this order. */
const shows = (page: Page, ...subjects: string[]) => expect(rows(page)).toHaveText(subjects.map((subject) => new RegExp(`^${subject}`)));

async function chooseStatus(page: Page, status: string) {
  await statusButton(page).click();
  await menu(page, "Status").getByRole("menuitemradio", { name: status, exact: true }).click();
  await expect(statusButton(page)).toHaveText(`Status: ${status === "All statuses" ? "All" : status}`);
}

async function chooseSort(page: Page, item: string) {
  await sortButton(page).click();
  await menu(page, "Sort").getByRole("menuitemradio", { name: item, exact: true }).click();
  await expect(sortButton(page)).toHaveText(`Sort: ${item.split(",")[0]}`);
}

/** Only this row of the list or the results is the open one: a grey background and a violet bar on its left. */
async function expectOpenRow(page: Page, text: RegExp, mode: "light" | "dark" = "light") {
  // Off the rows: the one under the pointer has the background too.
  await page.mouse.move(0, 0);
  const open = inbox(page).locator('[aria-current="page"]');
  await expect(open).toHaveText([text]);
  await expect(open).toHaveCSS("background-color", selectedRow[mode]);
  await expect(open).toHaveCSS("box-shadow", new RegExp(`${(mode === "light" ? colours.violet : darkColours.violetText).replace(/[()]/g, "\\$&")} 3px 0px 0px 0px inset`));
  for (const other of await inbox(page).getByRole("listitem").getByRole("link").and(page.locator(":not([aria-current])")).all()) {
    await expect(other).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
}

/** After a full load: waits until the page listens to the keyboard and the mouse. It shows a moment before that. */
const expectLive = (page: Page) =>
  expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(box(page)).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: 10_000 });

/** Opens an address of the inbox afresh. */
async function openInbox(page: Page, path: string) {
  await openHere(page, path);
  await expectLive(page);
}

/** The list's place says why it is empty: a picture in a light violet circle, and the reason in bold. button: its own, with a violet outline. */
async function expectReason(page: Page, reason: string, button?: string) {
  // Off the button, whose colour changes under the pointer.
  await page.mouse.move(0, 0);
  const says = inbox(page).getByText(reason, { exact: true });
  await expect(says).toHaveCSS("font-weight", "600");
  const picture = says.locator("xpath=preceding-sibling::span");
  await expect(picture).toHaveCSS("background-color", "rgb(237, 233, 254)");
  await expect(picture.locator("svg")).toBeVisible();
  if (button) await expect(inbox(page).getByRole("link", { name: button })).toHaveCSS("border-top-color", colours.violet);
}

/** Searches at once, with Enter, and waits for how much a screen reader hears was found. */
async function searchFor(page: Page, query: string, heard: string) {
  await box(page).fill(query);
  await box(page).press("Enter");
  await expect(page.getByRole("search").locator("xpath=following-sibling::*[@role='status']")).toHaveText(heard);
}

/** The keyboard is on this, and its violet outline shows it. */
async function expectOutlined(stop: Locator, violet = colours.violet) {
  await expect(stop).toBeFocused();
  await expect(stop).toHaveCSS("outline-style", "solid");
  await expect(stop).toHaveCSS("outline-color", violet);
}

/** In dark mode nothing bigger than a badge's dot has a light background. */
const expectNoLightBox = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [document.body, ...document.body.querySelectorAll("*")]
          .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 12)
          .map((e) => getComputedStyle(e).backgroundColor)
          .filter((fill) => !/, 0\)$/.test(fill) && fill.match(/\d+/g)!.slice(0, 3).every((part) => Number(part) > 120)),
      ),
    )
    .toEqual([]);

/** The page is as wide as the window, so it doesn't move sideways. */
const expectNoSideways = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

test("a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2", {
  tag: ["@TC-1001", "@TC-1002", "@TC-1003", "@TC-1004", "@TC-1005", "@TC-1006", "@TC-1007", "@TC-1008", "@TC-1009"],
}, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const email = await newOwner(page, "sample", "open");

  // The sheet, over the darkened inbox: 480 px at the right, everything on it from top to bottom, and the cursor in the box.
  const sheet = sampleSheet(page);
  const reply = sheet.getByLabel("Reply");
  await expect(reply).toBeFocused();
  await expect(sheet).toHaveText(
    new RegExp(
      [
        "^Reply to a sample ticket",
        String.raw`See how answering a customer works before real tickets come in\. Write a reply and add it\. Everything is saved on the ticket\.`,
        "Sample customer",
        time,
        String.raw`Hi, this is a sample message so you can try replying\.`,
        String.raw`I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong\. I've tried three times\.`,
        String.raw`Can you help me get back into my account\?`,
        "Thanks",
        "Added by ChatNow",
        "Reply",
        "Add reply",
        "Open ticket",
        "Close$",
      ].join(String.raw`\s*`),
    ),
    { useInnerText: true },
  );
  expect(await sheet.boundingBox()).toEqual({ x: 800, y: 0, width: 480, height: 900 });
  expect(await sheet.evaluate((e) => getComputedStyle(e, "::backdrop").backgroundColor)).toBe("rgba(28, 21, 48, 0.32)");
  await expect(sheet).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(sheet.getByRole("heading", { name: "Reply to a sample ticket" })).toHaveCSS("font-weight", "700");
  await expect(sheet.getByText("Sample customer", { exact: true }).locator("xpath=../..")).toHaveCSS("background-color", "rgb(243, 241, 249)");
  const add = sheet.getByRole("button", { name: "Add reply" });
  await expect(add).toHaveCSS("background-color", colours.violet);
  const close = sheet.getByRole("button", { name: "Close" });
  await expect(close).toHaveCount(2); // the cross, then the one at the foot
  const openIt = sheet.getByRole("link", { name: "Open ticket" });
  for (const button of [close.last(), openIt]) await expect(button).toHaveCSS("border-top-color", colours.violet);
  expect((await close.last().boundingBox())!.x).toBeLessThan((await openIt.boundingBox())!.x);
  await expect(sheet.getByRole("combobox")).toHaveCount(0);

  // Refused in place. Each message goes with the first key that changes the box, once it can be typed in again.
  await add.click();
  await expectFieldRefused(reply, "Enter a reply");
  const tooLong = "m".repeat(20_001);
  await reply.fill(tooLong);
  await add.click();
  await expectFieldRefused(reply, "Keep it under 20,000 characters");
  await expect(reply).toHaveValue(tooLong);
  await expect(reply).toBeEditable();
  await reply.press("Backspace");
  await expectNoMessage(reply, "Keep it under 20,000 characters");
  await reply.fill("   \n   ");
  await add.click();
  await expectFieldRefused(reply, "Enter a reply");
  await expect(reply).toBeEditable();
  await reply.pressSequentially("T");
  await expect(reply).toHaveValue("   \n   T");
  await expectNoMessage(reply, "Enter a reply");

  // Close adds nothing: the ticket is #1, still New, and the owner's.
  await reply.fill("Never added");
  await closeSampleSheet(page);
  const onlyTheSample = async () => {
    await expect(rows(page)).toHaveText([new RegExp(`^${sampleSubject}\\s*${time}\\s*#1 · Sample customer · Priya Shah\\s*New$`)]);
    await expect(sheet).toHaveCount(0);
  };
  await onlyTheSample();
  await expect(inbox(page).getByText("1–1 of 1")).toBeVisible();
  await expect(page.getByRole("region", { name: "No ticket open" })).toHaveText("No ticket open.Choose one from the list.");

  // It never opens again: not after a reload, nor after signing in again.
  await page.reload();
  await expectLive(page);
  await onlyTheSample();
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inbox$/);
  await expectLive(page);
  await onlyTheSample();

  // A real ticket, made by ChatNow, with nothing from the closed sheet on it.
  await rows(page).getByRole("link").click();
  await expect(title(page)).toHaveText(sampleSubject);
  const ticket = openTicket(page, sampleSubject);
  await expect(ticket.getByText(/^#1 · created \d{1,2} [A-Z][a-z]{2,3} by ChatNow$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true }).locator("option:checked")).toHaveText("New");
  await expect(ticket.getByLabel("Priority").locator("option:checked")).toHaveText("Normal");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(thread(page, sampleSubject)).toHaveText([
    /^Sample customer[\s\S]*Hi, this is a sample message so you can try replying\.[\s\S]*Thanks\s*Added by ChatNow$/,
    new RegExp(`^ChatNow created the ticket · ${time}$`),
  ]);
  const customer = page.getByRole("region", { name: "Customer", exact: true });
  await expect(customer.getByRole("heading", { name: "Sample customer" })).toBeVisible();
  await expect(customer.getByText("sample.customer@example.com", { exact: true })).toBeVisible();

  // The owner's own first ticket is #2.
  await newTicket(page, firstTicket);
  await expect(openTicket(page, lamp).getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toBeVisible();
});

test("\"Open ticket\" on the sample ticket's sheet opens the ticket and adds nothing", { tag: "@TC-1010" }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "sample-open", "open");
  await sampleSheet(page).getByLabel("Reply").fill("Not sent");
  await sampleSheet(page).getByRole("link", { name: "Open ticket" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(sampleSheet(page)).toHaveCount(0);
  await expect(title(page)).toHaveText(sampleSubject);
  await expect(openTicket(page, sampleSubject).getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(thread(page, sampleSubject)).toHaveText([/^Sample customer[\s\S]*Added by ChatNow$/, /^ChatNow created the ticket · /]);

  // Back shows the inbox as the browser kept it, without the sheet.
  await page.goBack();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(title(page)).toHaveText("Inbox");
  await expect(page.getByRole("region", { name: "No ticket open" })).toBeVisible();
  await expect(sampleSheet(page)).toHaveCount(0);
});

test("the sample ticket's sheet follows dark mode, and works with the keyboard alone", { tag: ["@TC-1011", "@TC-1012"] }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "sample-keys", "open");
  const sheet = sampleSheet(page);
  const reply = sheet.getByLabel("Reply");
  await expect(reply).toBeFocused();
  // Off the buttons, whose colour changes under the pointer.
  await page.mouse.move(0, 0);

  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  for (const surface of [sheet, reply]) await expect(surface).toHaveCSS("background-color", darkColours.card);
  await expect(sheet.getByRole("heading", { name: "Reply to a sample ticket" })).toHaveCSS("color", darkColours.ink);
  await expect(sheet.getByText(/^See how answering a customer works/)).toHaveCSS("color", darkColours.ink);
  await expect(sheet.getByText("Sample customer", { exact: true }).locator("xpath=../..")).toHaveCSS("background-color", "rgb(36, 31, 51)");
  for (const small of [sheet.locator("time"), sheet.getByText("Added by ChatNow")]) await expect(small).toHaveCSS("color", darkColours.grey);
  const add = sheet.getByRole("button", { name: "Add reply" });
  await expect(add).toHaveCSS("background-color", "rgb(124, 58, 237)");
  await expect(add).toHaveCSS("color", "rgb(255, 255, 255)");
  const openIt = sheet.getByRole("link", { name: "Open ticket" });
  const close = sheet.getByRole("button", { name: "Close" });
  for (const outlined of [openIt, close.last()]) {
    await expect(outlined).toHaveCSS("color", darkColours.violetText);
    await expect(outlined).toHaveCSS("border-top-color", darkColours.violetText);
  }
  await expectNoLightBox(page);

  // Tab goes through the buttons, and never to the inbox behind the sheet.
  for (const stop of [add, openIt, close.last()]) {
    await page.keyboard.press("Tab");
    await expectOutlined(stop, darkColours.violetText);
  }
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement!.closest("dialog") !== null)).toBe(true);
  await expect(async () => {
    await page.keyboard.press("Shift+Tab");
    await expect(close.first()).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await expectOutlined(close.first(), darkColours.violetText);

  // Escape shuts it, and the ticket is as it was.
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(rows(page)).toHaveText([/#1 · Sample customer · Priya Shah\s*New$/]);
});

test("\"Add reply\" on the sample ticket, pressed twice on a phone, adds one reply and sets the ticket Pending", { tag: "@TC-1014" }, async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await newOwner(page, "sample-phone", "open");
  const sheet = sampleSheet(page);
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  // The buttons are as wide as the box, "Close" under "Open ticket".
  const place = async (part: Locator) => (await part.boundingBox())!;
  const reply = await place(sheet.getByLabel("Reply"));
  const openIt = await place(sheet.getByRole("link", { name: "Open ticket" }));
  const close = await place(sheet.getByRole("button", { name: "Close" }).last());
  for (const button of [await place(sheet.getByRole("button", { name: "Add reply" })), openIt, close]) expect(button.width).toBeCloseTo(reply.width, 0);
  expect(close.y).toBeGreaterThan(openIt.y);
  await sheet.getByLabel("Reply").fill("Thanks for getting in touch.\nTry the newest reset link.");
  await expectBusy(page, "/inbox", () => sheet.getByRole("button", { name: "Add reply" }).dblclick(), "Adding reply");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText(sampleSubject);
  await expect(openTicket(page, sampleSubject).getByLabel("Status", { exact: true })).toHaveValue("pending");
  await expect(thread(page, sampleSubject)).toHaveText([
    /^Sample customer[\s\S]*Added by ChatNow$/,
    /^ChatNow created the ticket/,
    new RegExp(`^Priya Shah\\s*${time}\\s*Not emailed\\s*Thanks for getting in touch\\.\\s*Try the newest reset link\\.$`),
    new RegExp(`^Priya Shah changed status from New to Pending · ${time}$`),
  ]);
  await expect(thread(page, sampleSubject).nth(2)).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("the inbox lists the tickets that need work, the last changed first, and shows which one is open", {
  tag: ["@TC-1015", "@TC-1016", "@TC-1017", "@TC-1018"],
}, async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "inbox-rows");
  await createTickets(page);

  // The newest on top, with how many there are, and nowhere else to go.
  await shows(page, refund, parcel, signInProblem, lamp, sampleSubject);
  await expect(inbox(page).getByText("1–5 of 5")).toBeVisible();
  for (const name of ["Previous", "Next"]) await expect(inbox(page).getByRole("link", { name })).toHaveCount(0);

  // The header, from top to bottom.
  const newTicketButton = inbox(page).getByRole("button", { name: "New ticket" });
  await expect(newTicketButton).toHaveCSS("background-color", colours.violet);
  await expect(statusButton(page)).toHaveText("Status: All");
  await expect(sortButton(page)).toHaveText("Sort: Updated");
  const [heading, button, search, status, sort] = await Promise.all(
    [inbox(page).getByRole("heading", { name: "Inbox" }), newTicketButton, inbox(page).getByRole("search"), statusButton(page), sortButton(page)].map(async (part) => (await part.boundingBox())!),
  );
  expect([button.height, search.height, status.height, sort.height]).toEqual([36, 40, 36, 36]);
  expect(button.x).toBeGreaterThan(heading.x + heading.width);
  expect(search.y).toBeGreaterThanOrEqual(button.y + button.height);
  expect(status.y).toBeGreaterThanOrEqual(search.y + search.height);
  expect(sort.y).toBe(status.y);
  expect(sort.x).toBeGreaterThan(status.x + status.width);

  // Each row: the subject and time, then the number, customer and assignee, the priority when it is high, and the status.
  const line = (subject: string, under: string, marks: string) => new RegExp(`^${subject}\\s*${time}\\s*${under}\\s*${marks}$`);
  await expect(rows(page)).toHaveText([
    line(refund, "#5 · Ben Ode · Priya Shah", "New"),
    line(parcel, "#4 · Ana Diaz · Priya Shah", String.raw`High\s*New`),
    line(signInProblem, "#3 · Zoe Adams · Priya Shah", String.raw`Urgent\s*New`),
    line(lamp, "#2 · Sam Lee · Unassigned", "New"),
    line(sampleSubject, "#1 · Sample customer · Priya Shah", "New"),
  ]);
  for (const row of await rows(page).all()) {
    await expect(row.getByText("New", { exact: true })).toHaveCSS("color", "rgb(91, 33, 182)");
    await expect(row.getByText("New", { exact: true })).toHaveCSS("background-color", "rgb(237, 233, 254)");
    await expect(row.getByText("New", { exact: true }).locator("span")).toHaveCSS("background-color", colours.violet); // its dot
    await expect(row.locator("time")).toHaveCSS("color", colours.grey);
  }
  await expect(rows(page).nth(0).getByText(refund)).toHaveCSS("font-weight", "600");
  for (const [row, priority, colour, arrows] of [[1, "High", colours.ink, /^M[^M]+$/], [2, "Urgent", colours.red, /^M[^M]+M[^M]+$/]] as const) {
    const mark = rows(page).nth(row).getByText(priority, { exact: true });
    await expect(mark).toHaveCSS("color", colour);
    await expect(mark.locator("svg")).toBeVisible();
    await expect(mark.locator("path")).toHaveAttribute("d", arrows); // one, or two
  }
  // The sample ticket's subject is too long for the pane.
  const long = rows(page).nth(4).getByText(sampleSubject);
  await expect(long).toHaveCSS("text-overflow", "ellipsis");
  expect(await long.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);

  // The open one is marked, and opening it doesn't move it.
  for (const subject of [signInProblem, lamp]) {
    await inbox(page).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
    await expect(title(page)).toHaveText(subject);
    await expectOpenRow(page, new RegExp(`^${subject}`));
    await shows(page, refund, parcel, signInProblem, lamp, sampleSubject);
  }

  // A solved ticket leaves the list, and stays open.
  await change(page, refund, "Status", "Solved");
  await shows(page, parcel, signInProblem, lamp, sampleSubject);
  await expect(inbox(page).getByText("1–4 of 4")).toBeVisible();
  await expect(title(page)).toHaveText(refund);
  await expect(openTicket(page, refund).getByLabel("Status", { exact: true })).toHaveValue("solved");
});

test("an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list", {
  tag: [
    "@TC-1019", "@TC-1020", "@TC-1021", "@TC-1022", "@TC-1023", "@TC-1024", "@TC-1025", "@TC-1026", "@TC-1027", "@TC-1028", "@TC-1029", "@TC-1030", "@TC-1031", "@TC-1032",
  ],
}, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "inbox-list");
  await createTickets(page);
  await change(page, refund, "Status", "Solved");
  await shows(page, parcel, signInProblem, lamp, sampleSubject);

  /** The open menu has these choices, and only the first has the violet tick. */
  const expectChoices = async (name: "Status" | "Sort", choices: string[]) => {
    const items = menu(page, name).getByRole("menuitemradio");
    await expect(items).toHaveText(choices);
    for (const [i] of choices.entries()) await expect(items.nth(i)).toHaveAttribute("aria-checked", String(i === 0));
    await expect(menu(page, name).locator("svg")).toHaveCount(1);
    await expect(items.first().locator("svg")).toHaveCSS("color", colours.violet);
  };
  await statusButton(page).click();
  await expectChoices("Status", ["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(menu(page, "Status").locator("> li").nth(6)).toHaveRole("separator"); // between Solved and Deleted tickets
  const [button, open] = [(await statusButton(page).boundingBox())!, (await menu(page, "Status").boundingBox())!];
  expect(open.y).toBeGreaterThanOrEqual(button.y + button.height);

  // Escape, or a click elsewhere, shuts it and changes nothing.
  for (const shut of [() => page.keyboard.press("Escape"), () => inbox(page).getByRole("heading", { name: "Inbox" }).click()]) {
    if (!(await menu(page, "Status").isVisible())) await statusButton(page).click();
    await expect(menu(page, "Status")).toBeVisible();
    await shut();
    await expect(menu(page, "Status")).toHaveCount(0);
    await expect(statusButton(page)).toHaveText("Status: All");
    await shows(page, parcel, signInProblem, lamp, sampleSubject);
  }

  // Each status shows its own tickets, with its own colour. All statuses leaves out Solved.
  await change(page, lamp, "Status", "Open");
  await change(page, parcel, "Status", "Pending");
  for (const [status, subjects, text, fill] of [
    ["New", [signInProblem, sampleSubject], "rgb(91, 33, 182)", "rgb(237, 233, 254)"],
    ["Open", [lamp], "rgb(6, 95, 70)", "rgb(236, 253, 245)"],
    ["Pending", [parcel], "rgb(30, 64, 175)", "rgb(219, 234, 254)"],
    ["Solved", [refund], "rgb(71, 85, 105)", "rgb(241, 245, 249)"],
  ] as const) {
    await chooseStatus(page, status);
    await shows(page, ...subjects);
    for (const row of await rows(page).all()) {
      await expect(row.getByText(status, { exact: true })).toHaveCSS("color", text);
      await expect(row.getByText(status, { exact: true })).toHaveCSS("background-color", fill);
    }
  }
  await expect(inbox(page).getByText("1–1 of 1")).toBeVisible();
  await chooseStatus(page, "All statuses");
  await shows(page, parcel, lamp, signInProblem, sampleSubject);

  // A status without tickets says so and offers the way back. The open ticket stays open.
  await chooseStatus(page, "On-hold");
  await expect(statusButton(page)).toBeFocused();
  await expectReason(page, "No On-hold tickets.", "Show all statuses");
  await expect(rows(page)).toHaveCount(0);
  await expect(title(page)).toHaveText(parcel);
  await inbox(page).getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton(page)).toHaveText("Status: All");
  await shows(page, parcel, lamp, signInProblem, sampleSubject);
  await expect(title(page)).toHaveText(parcel);

  // Each sort has its one direction.
  await sortButton(page).click();
  await expectChoices("Sort", ["Updated, newest first", "Priority, Urgent first", "Requester, A to Z", "Status, New to Solved", "Assignee, A to Z", "Number, newest first"]);
  await page.keyboard.press("Escape");
  for (const [sort, ...subjects] of [
    ["Priority, Urgent first", signInProblem, parcel, lamp, sampleSubject],
    ["Requester, A to Z", parcel, lamp, sampleSubject, signInProblem],
    ["Status, New to Solved", signInProblem, sampleSubject, lamp, parcel],
    ["Assignee, A to Z", lamp, parcel, signInProblem, sampleSubject],
    ["Number, newest first", parcel, signInProblem, lamp, sampleSubject],
    ["Updated, newest first", parcel, lamp, signInProblem, sampleSubject],
  ]) {
    await chooseSort(page, sort);
    await shows(page, ...subjects);
  }
  // A change moves a ticket to the top.
  await change(page, signInProblem, "Priority", "High");
  await shows(page, signInProblem, parcel, lamp, sampleSubject);
  await expect(rows(page).first()).toHaveText(/High\s*New$/);

  // The address has the status, the sort and the ticket, for a reload or another tab.
  await chooseStatus(page, "New");
  await chooseSort(page, "Priority, Urgent first");
  await inbox(page).getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  // Its title first: the address already looked like this with the ticket before it.
  await expect(title(page)).toHaveText(sampleSubject);
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=new&sort=priority$/);
  const expectSameList = async (on: Page) => {
    await expect(statusButton(on)).toHaveText("Status: New");
    await expect(sortButton(on)).toHaveText("Sort: Priority");
    await shows(on, signInProblem, sampleSubject);
    await expect(title(on)).toHaveText(sampleSubject);
    await expectOpenRow(on, new RegExp(`^${sampleSubject}`));
  };
  await page.reload();
  await expectLive(page);
  await expectSameList(page);
  const tab = await page.context().newPage();
  await tab.goto(page.url());
  await expectSameList(tab);
  await tab.close();

  // Back goes back a choice.
  await chooseStatus(page, "Pending");
  await shows(page, parcel);
  await page.goBack();
  await expectSameList(page);

  // A status, sort or page the inbox hasn't got is the default, not an error.
  for (const address of ["/inbox?status=closed&sort=subject&page=two", "/inbox?page=9"]) {
    await openHere(page, address);
    await expect(statusButton(page)).toHaveText("Status: All");
    await expect(sortButton(page)).toHaveText("Sort: Updated");
    await shows(page, signInProblem, parcel, lamp, sampleSubject);
    await expect(inbox(page).getByText("1–4 of 4")).toBeVisible();
  }
});

test("an owner finds tickets and customers from the search box, and gets the list back as it was", {
  tag: [
    "@TC-1033", "@TC-1034", "@TC-1035", "@TC-1036", "@TC-1037", "@TC-1038", "@TC-1039", "@TC-1040", "@TC-1041",
    "@TC-1042", "@TC-1043", "@TC-1044", "@TC-1045", "@TC-1046", "@TC-1047", "@TC-1048", "@TC-1049", "@TC-1050",
  ],
}, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "search");
  await createTickets(page);
  await giveStatuses(page);
  await openTicket(page, parcel).getByText("Internal note", { exact: true }).click();
  await openTicket(page, parcel).getByLabel("Your internal note").fill("Check the lighthouse depot");
  await openTicket(page, parcel).getByRole("button", { name: "Add note" }).click();
  await expect(thread(page, parcel).last()).toHaveText(/Check the lighthouse depot$/);

  // The list that every search gives back: New tickets by number.
  await openInbox(page, "/inbox?status=new&sort=number");
  const expectListBack = async () => {
    await expect(statusButton(page)).toHaveText("Status: New");
    await expect(sortButton(page)).toHaveText("Sort: Number");
    await shows(page, signInProblem, sampleSubject);
    await expect(box(page)).toHaveValue("");
  };
  await expectListBack();
  const around = page.getByRole("search");
  await expect(around).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(around).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(around.locator("svg")).toBeVisible();
  await expect(box(page)).toHaveAttribute("placeholder", "Search tickets and customers");
  await expect(around.getByText(/^(⌘K|Ctrl K)$/)).toBeVisible();

  // The shortcut goes to the box, as ⌘K does on a Mac.
  for (const keys of ["Control+k", "Meta+k"]) {
    await inbox(page).getByRole("heading", { name: "Inbox" }).click();
    await expect(box(page)).not.toBeFocused();
    await page.keyboard.press(keys);
    await expect(box(page)).toBeFocused();
    await expect(around).toHaveCSS("outline-color", colours.violet);
    await expect(around).toHaveCSS("outline-style", "solid");
  }

  // Typed a letter at a time and without Enter, the results take the list's place, and the box keeps the cursor.
  await box(page).pressSequentially("refund", { delay: 120 });
  await expect(foundTickets(page).getByRole("heading")).toHaveText("Tickets · 2");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · …would like a refund\.Open$/, /^Refund for order 1042.*#5 · Ben Ode · Priya ShahSolved$/]);
  const match = foundTickets(page).locator("strong");
  await expect(match).toHaveText("refund");
  await expect(match).toHaveCSS("color", colours.ink);
  await expect(match).toHaveCSS("font-weight", "600");
  await expect(foundCustomers(page).getByRole("heading")).toHaveText("Customers · 1");
  await expect(foundCustomers(page).getByRole("listitem")).toHaveText(["Ana Diazana@refunds.example"]);
  expect((await foundCustomers(page).boundingBox())!.y).toBeGreaterThan((await foundTickets(page).boundingBox())!.y);
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue("refund");
  await expect(around.getByRole("button", { name: "Clear search" })).toHaveCSS("color", colours.violet);
  await expect(around.getByText(/^(⌘K|Ctrl K)$/)).toHaveCount(0);
  for (const gone of [statusButton(page), sortButton(page), inbox(page).getByText(/^\d+–\d+ of \d+$/)]) await expect(gone).toHaveCount(0);
  await expect(page).toHaveURL(/\/inbox\?status=new&sort=number&q=refund$/);

  // A ticket opens beside the results. So does a customer, with the rail still on Inbox, and a reload shows it all again.
  await foundTickets(page).getByRole("link", { name: /^Broken lamp/ }).click();
  await expect(title(page)).toHaveText(lamp);
  await expectOpenRow(page, /^Broken lamp/);
  await expect(box(page)).toHaveValue("refund");
  await foundCustomers(page).getByRole("link").click();
  const expectAna = async () => {
    await expect(title(page)).toHaveText("Ana Diaz");
    await expect(page.getByRole("region", { name: "Ana Diaz" }).getByRole("link", { name: parcel }).first()).toBeVisible();
    await expectOpenRow(page, /^Ana Diaz/);
    await expect(rail(page).locator('[aria-current="page"]')).toHaveAccessibleName("Inbox");
    await expect(box(page)).toHaveValue("refund");
    await expect(foundTickets(page).getByRole("listitem")).toHaveCount(2);
  };
  await expectAna();
  await page.reload();
  await expectLive(page);
  await expectAna();

  // The start of a word finds a ticket, in capitals too. Any part of a name or email finds a customer.
  // "fund" goes first: "REFU" finds the same as the "refund" before it, so nothing would show that it searched.
  await searchFor(page, "fund", "1 customer found");
  await expect(foundTickets(page)).toHaveCount(0);
  await expect(foundCustomers(page).getByRole("listitem")).toHaveText([/^Ana Diaz/]);
  await searchFor(page, "REFU", "2 tickets and 1 customer found");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Broken lamp/, /^Refund for order 1042/]);

  // Notes are searched too, and every word is needed, in any order, wherever it is in the ticket.
  await searchFor(page, "depot light", "1 ticket found");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Where is my parcel.*#4 · Check the lighthouse depotHighPending$/]);
  await expect(foundTickets(page).locator("strong")).toHaveText(["lighthouse", "depot"]);
  await expect(foundCustomers(page)).toHaveCount(0);
  const byItsMessage = /^Where is my parcel.*#4 · I ordered 2 lamps and they never came\.HighPending$/;
  const nothingFor = (query: string) => expect(inbox(page).getByText(`No tickets or customers match "${query}".`, { exact: true })).toBeVisible();
  await searchFor(page, "parcel pieces", "No tickets or customers found");
  await nothingFor("parcel pieces");
  await searchFor(page, "parcel lamp", "1 ticket found");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([byItsMessage]);
  await expect(foundTickets(page).locator("strong")).toHaveText(["lamps"]);

  // A number finds its ticket first, then those that mention it. A customer is found by name or email.
  for (const [number, customer] of [["2", "lee"], ["#2", "sam@example"]]) {
    await searchFor(page, number, "2 tickets found");
    await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · Sam Lee · UnassignedOpen$/, byItsMessage]);
    await expect(foundTickets(page).locator("strong")).toHaveText(["2"]);
    await searchFor(page, customer, "1 customer found");
    await expect(foundTickets(page)).toHaveCount(0);
    await expect(foundCustomers(page).getByRole("listitem")).toHaveText(["Sam Leesam@example.com"]);
  }

  // Symbols are only text. The button under the message brings back the list, Back the search, and the box's own button the list again.
  const odd = `100% "off" _'\\`;
  await searchFor(page, odd, "No tickets or customers found");
  await expectReason(page, `No tickets or customers match "${odd}".`, "Clear search");
  await inbox(page).getByRole("link", { name: "Clear search" }).click();
  await expectListBack();
  await page.goBack();
  await expect(box(page)).toHaveValue(odd);
  await nothingFor(odd);
  await around.getByRole("button", { name: "Clear search" }).click();
  await expectListBack();
  await expect(box(page)).toBeFocused();

  // So does deleting what was typed.
  await box(page).pressSequentially("lamp");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Where is my parcel/, /^Broken lamp/]);
  for (let letters = 0; letters < 4; letters++) await page.keyboard.press("Backspace");
  await expectListBack();

  // The same box on Customers: a customer opens there, and a ticket in the inbox, with the results.
  await rail(page).getByRole("link", { name: "Customers" }).click();
  await expect(title(page)).toHaveText("Customers");
  await searchFor(page, "LAMP", "2 tickets found");
  await expect(foundTickets(page).getByRole("listitem")).toHaveText([/^Where is my parcel/, /^Broken lamp/]);
  await searchFor(page, "sam@example", "1 customer found");
  await foundCustomers(page).getByRole("link", { name: /^Sam Lee/ }).click();
  await expect(title(page)).toHaveText("Sam Lee");
  await expect(foundCustomers(page)).toBeVisible();
  await expect(rail(page).locator('[aria-current="page"]')).toHaveAccessibleName("Customers");
  await searchFor(page, "lamp", "2 tickets found");
  await foundTickets(page).getByRole("link", { name: /^Broken lamp/ }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?q=lamp$/);
  await expect(title(page)).toHaveText(lamp);
  await expect(foundTickets(page).getByRole("listitem")).toHaveCount(2);
  await expect(box(page)).toHaveValue("lamp");
  await expect(rail(page).locator('[aria-current="page"]')).toHaveAccessibleName("Inbox");

  // A pasted text is cut to 200 characters.
  const pasted = "a long paragraph ".repeat(15);
  await box(page).fill("");
  await box(page).focus();
  await page.keyboard.insertText(pasted);
  await expect(box(page)).toHaveValue(pasted.slice(0, 200));
  await nothingFor(pasted.slice(0, 200).trim());
  await around.getByRole("button", { name: "Clear search" }).click();
  await expect(statusButton(page)).toHaveText("Status: All");
});

test("a helpdesk finds nothing of another one's, and says when every ticket is solved or there are none", {
  tag: ["@TC-1051", "@TC-1052", "@TC-1053"],
}, async ({ page, browser }) => {
  test.setTimeout(60_000);
  await newOwner(page, "search-own");
  await newTicket(page, firstTicket);
  await searchFor(page, "lamp", "1 ticket found");
  await searchFor(page, "sam@example.com", "1 customer found");

  const other = await (await browser.newContext()).newPage();
  await newOwner(other, "search-other");
  for (const query of ["lamp", "sam@example.com"]) {
    await searchFor(other, query, "No tickets or customers found");
    await expect(inbox(other).getByText(`No tickets or customers match "${query}".`, { exact: true })).toBeVisible();
  }
  await other.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await shows(other, sampleSubject);

  /** The list's place says why it is empty, with its own New ticket. */
  const expectEmpty = async (says: string, more: string) => {
    await expectReason(other, says);
    await expect(inbox(other).getByText(more, { exact: true })).toHaveCSS("color", colours.grey);
    await expect(inbox(other).getByRole("button", { name: "New ticket" })).toHaveCount(2);
    await expect(rows(other)).toHaveCount(0);
  };
  await change(other, sampleSubject, "Status", "Solved");
  await expectEmpty("Every ticket is solved.", "Choose Solved in Status to see them.");
  await chooseStatus(other, "Solved");
  await expect(rows(other)).toHaveText([/Solved$/]);
  await openTicket(other, sampleSubject).getByRole("button", { name: "Delete" }).click();
  await expect(other.getByText("Ticket #1 deleted.")).toBeVisible();
  for (const status of ["All statuses", "On-hold"]) {
    await chooseStatus(other, status);
    await expectEmpty("No tickets yet.", "When customers get in touch, their requests appear here.");
  }
});

test("the inbox shows 50 tickets to a page in the sort's order, and a search its first 50", {
  tag: ["@TC-1054", "@TC-1055", "@TC-1056", "@TC-1057", "@TC-1058", "@TC-1059", "@TC-1060"],
}, async ({ page }) => {
  // It creates 51 tickets, one by one as a person does: there is no quicker way in.
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "inbox-pages");
  for (let n = 1; n <= 51; n++) {
    await newTicket(page, { subject: `Question ${n}`, message: "Where is the lighthouse?", email: "kate@example.com", name: n === 1 ? "Kate Long" : undefined, priority: n === 51 ? "Low" : undefined });
  }

  const list = inbox(page);
  const previous = list.getByRole("link", { name: "Previous" });
  const next = list.getByRole("link", { name: "Next" });
  const subject = (row: Locator) => row.locator("span.truncate").first();
  /** From Question `first` down to Question `last`, 50 in all. */
  const expectQuestions = async (first: number, last: number) => {
    await expect(rows(page)).toHaveCount(50);
    await expect(subject(rows(page).first())).toHaveText(`Question ${first}`);
    await expect(subject(rows(page).last())).toHaveText(`Question ${last}`);
  };
  const expectFirstPage = async () => {
    await expect(list.getByText("1–50 of 52")).toBeInViewport();
    // Off the button, whose colour changes under the pointer: "Next" comes to where "Previous" was clicked.
    await page.mouse.move(0, 0);
    await expect(next).toHaveCSS("border-top-color", colours.violet);
    await expect(previous).toHaveCount(0);
  };
  const expectLastPage = async (...subjects: string[]) => {
    await expect(rows(page)).toHaveCount(2);
    for (const [i, one] of subjects.entries()) await expect(subject(rows(page).nth(i))).toHaveText(one);
    await expect(list.getByText("51–52 of 52")).toBeVisible();
    await expect(previous).toBeVisible();
    await expect(next).toHaveCount(0);
  };

  await openInbox(page, "/inbox");
  await expectQuestions(51, 2);
  await rows(page).last().scrollIntoViewIfNeeded();
  await expectFirstPage();
  await next.click();
  await expect(page).toHaveURL(/\/inbox\?page=2$/);
  await expectLastPage("Question 1", sampleSubject);
  await previous.click();
  await expectQuestions(51, 2);
  await expectFirstPage();

  // The sort goes on from one page to the next, and a reload stays there.
  await chooseSort(page, "Priority, Urgent first");
  await expectQuestions(50, 1);
  await next.click();
  await expectLastPage(sampleSubject, "Question 51");
  await rows(page).last().getByRole("link").click();
  await expect(title(page)).toHaveText("Question 51");
  await page.reload();
  await expectLive(page);
  await expect(sortButton(page)).toHaveText("Sort: Priority");
  await expectLastPage(sampleSubject, "Question 51");
  await expect(title(page)).toHaveText("Question 51");
  await expectOpenRow(page, /^Question 51/);

  // Another status starts from its first page, and a page past the end is the last one.
  await chooseStatus(page, "New");
  await expectFirstPage();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=new&sort=priority$/);
  await expect(sortButton(page)).toHaveText("Sort: Priority");
  await expect(title(page)).toHaveText("Question 51");
  await openInbox(page, "/inbox?page=9");
  await expectLastPage("Question 1", sampleSubject);

  // A search counts them all, shows its first 50, and says how to find fewer.
  const more = list.getByText("Showing the first 50. Add a word to narrow it down.");
  await searchFor(page, "lighthouse", "51 tickets found");
  await expect(foundTickets(page).getByRole("heading")).toHaveText("Tickets · 51");
  await expectQuestions(51, 2);
  await expect(more).toHaveCSS("color", colours.grey);
  await box(page).press("End");
  await box(page).pressSequentially(" 51");
  await expect(foundTickets(page).getByRole("heading")).toHaveText("Tickets · 1");
  await expect(subject(rows(page).first())).toHaveText("Question 51");
  await expect(more).toHaveCount(0);
});

test("the inbox and its search follow dark mode, work with the keyboard alone, and fit a narrow window", {
  tag: ["@TC-1061", "@TC-1062", "@TC-1063", "@TC-1064"],
}, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await newOwner(page, "inbox-devices");
  await createTickets(page);
  await giveStatuses(page);

  // Dark mode: the list and its menu, then the results with a ticket open.
  await page.emulateMedia({ colorScheme: "dark" });
  await openInbox(page, "/inbox");
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(inbox(page)).toHaveCSS("background-color", darkColours.card);
  await expect(rows(page).first().getByText(parcel)).toHaveCSS("color", darkColours.ink);
  await expect(rows(page).first().locator("time")).toHaveCSS("color", darkColours.grey);
  for (const [row, status, text, fill] of [
    [0, "Pending", "rgb(147, 197, 253)", "rgb(19, 35, 63)"],
    [1, "Open", "rgb(110, 231, 183)", "rgb(11, 42, 34)"],
    [2, "New", "rgb(196, 181, 253)", "rgb(42, 31, 74)"],
  ] as const) {
    const badge = rows(page).nth(row).getByText(status, { exact: true });
    await expect(badge).toHaveCSS("color", text);
    await expect(badge).toHaveCSS("border-top-color", text);
    await expect(badge).toHaveCSS("background-color", fill);
  }
  await statusButton(page).click();
  await expect(menu(page, "Status")).toHaveCSS("background-color", darkColours.card);
  await expect(menu(page, "Status")).toHaveCSS("border-top-color", darkColours.line);
  await expectNoLightBox(page);
  await page.keyboard.press("Escape");
  await searchFor(page, "refund", "2 tickets and 1 customer found");
  await expect(foundTickets(page).locator("strong")).toHaveCSS("color", darkColours.ink);
  await expect(page.getByRole("search").getByRole("button", { name: "Clear search" })).toHaveCSS("color", darkColours.violetText);
  await foundTickets(page).getByRole("link", { name: /^Broken lamp/ }).click();
  await expect(title(page)).toHaveText(lamp);
  await expectOpenRow(page, /^Broken lamp/, "dark");
  await expectNoLightBox(page);
  await page.emulateMedia({ colorScheme: "light" });

  // The menus with the keyboard alone.
  await openInbox(page, "/inbox");
  await shows(page, parcel, lamp, signInProblem, sampleSubject);
  await tabTo(statusButton(page));
  await expectOutlined(statusButton(page));
  await page.keyboard.press("Enter");
  const choice = (name: string) => page.getByRole("menuitemradio", { name, exact: true });
  await expectOutlined(choice("All statuses"));
  for (const status of ["New", "Open", "Pending"]) {
    await page.keyboard.press("ArrowDown");
    await expectOutlined(choice(status));
  }
  await page.keyboard.press("Enter");
  await expect(statusButton(page)).toHaveText("Status: Pending");
  await expect(menu(page, "Status")).toHaveCount(0);
  await shows(page, parcel);
  // A choice leaves the keyboard on the button, so the next Tab is the menu beside it.
  await expectOutlined(statusButton(page));
  await page.keyboard.press("Tab");
  await expectOutlined(sortButton(page));
  await page.keyboard.press("ArrowDown");
  await expectOutlined(choice("Updated, newest first"));
  await page.keyboard.press("End");
  await expectOutlined(choice("Number, newest first"));
  await page.keyboard.press("Enter");
  await expect(sortButton(page)).toHaveText("Sort: Number");
  await expect(menu(page, "Sort")).toHaveCount(0);
  await expectOutlined(sortButton(page));
  await page.keyboard.press("Shift+Tab");
  await expectOutlined(statusButton(page));
  for (const shut of ["Escape", "Tab"]) {
    await page.keyboard.press("Enter");
    await expect(menu(page, "Status")).toBeVisible();
    await page.keyboard.press(shut);
    await expect(menu(page, "Status")).toHaveCount(0);
    await expectOutlined(statusButton(page));
    await expect(statusButton(page)).toHaveText("Status: Pending");
    await shows(page, parcel);
  }

  // The search too: the shortcut, then Tab to the first result.
  await page.keyboard.press("Control+k");
  await page.keyboard.type("refund");
  await expect(foundTickets(page).getByRole("listitem")).toHaveCount(2);
  await page.keyboard.press("Tab");
  await expectOutlined(page.getByRole("search").getByRole("button", { name: "Clear search" }));
  await page.keyboard.press("Tab");
  await expectOutlined(foundTickets(page).getByRole("link", { name: /^Broken lamp/ }));
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText(lamp);
  await expect(foundTickets(page).getByRole("listitem")).toHaveCount(2);

  // A phone's width, and the narrowest that every page works at: one pane at a time, over a bar at the bottom.
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(openTicket(page, lamp)).toBeVisible();
    await expect(inbox(page)).toBeHidden();
    for (const name of ["Inbox", "Customers"]) await expect(rail(page).getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    await expect(rail(page).getByRole("button", { name: "More" })).toBeInViewport({ ratio: 1 });
    await expectNoSideways(page);
    await page.getByRole("link", { name: "Back to inbox" }).click();
    await expect(foundTickets(page).getByRole("listitem")).toHaveCount(2);
    expect((await inbox(page).boundingBox())!.width).toBe(width);
    expect((await page.getByRole("search").boundingBox())!.height).toBe(44);
    await expectNoSideways(page);
    await page.getByRole("search").getByRole("button", { name: "Clear search" }).click();
    await expect(page.getByRole("search").getByText(/^(⌘K|Ctrl K)$/)).toBeHidden();
    for (const [button, name] of [[statusButton(page), "Status"], [sortButton(page), "Sort"]] as const) {
      expect((await button.boundingBox())!.height).toBe(44);
      await button.click();
      await expect(menu(page, name)).toBeInViewport({ ratio: 1 });
      await expectNoSideways(page);
      await page.keyboard.press("Escape");
    }
    expect((await statusButton(page).boundingBox())!.y).toBe((await sortButton(page).boundingBox())!.y);
    // Back to the results and the open ticket, for the next width.
    await searchFor(page, "refund", "2 tickets and 1 customer found");
    await foundTickets(page).getByRole("link", { name: /^Broken lamp/ }).click();
    await expect(title(page)).toHaveText(lamp);
  }
});
