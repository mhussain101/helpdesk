// The inbox: filters, sorting, the sample ticket and search.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { closeSampleSheet, linkFor, openHere, sampleSheet, sampleSubject, signIn, signOutFromInbox, signUp, verify } from "./helpers";

test("an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list", { tag: "@TC-89-01" }, async ({ page }) => {
  const email = `inbox-list-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = list.getByRole("button", { name: /^Status: / });
  const sortButton = list.getByRole("button", { name: /^Sort: / });
  const statusMenu = page.getByRole("menu", { name: "Status" });
  const sortMenu = page.getByRole("menu", { name: "Sort" });
  const rows = list.getByRole("listitem");
  const title = page.getByRole("heading", { level: 1 });
  /** The list shows exactly these tickets, in this order. */
  const shows = (...subjects: string[]) => expect(rows).toHaveText(subjects.map((subject) => new RegExp(`^${subject}`)));
  const chooseStatus = async (status: string) => {
    await statusButton.click();
    await statusMenu.getByRole("menuitemradio", { name: status, exact: true }).click();
    await expect(statusButton).toHaveText(`Status: ${status === "All statuses" ? "All" : status}`);
  };
  const chooseSort = async (item: string) => {
    await sortButton.click();
    await sortMenu.getByRole("menuitemradio", { name: item, exact: true }).click();
    await expect(sortButton).toHaveText(`Sort: ${item.split(",")[0]}`);
  };

  // The inbox starts with the sample ticket (#90): the oldest, #1, Normal, New and the owner's, so it is last in
  // every list here but Requester's. The menus are 36 px, and the status is in the URL.
  await expect(statusButton).toHaveText("Status: All");
  await expect(sortButton).toHaveText("Sort: Updated");
  for (const button of [statusButton, sortButton]) expect((await button.boundingBox())!.height).toBe(36);
  await shows(sampleSubject);
  await chooseStatus("On-hold");
  await expect(page).toHaveURL(/\/inbox\?status=on-hold$/);
  await expect(list.getByText("No On-hold tickets.")).toBeVisible();
  await chooseStatus("All statuses");
  await expect(page).toHaveURL(/\/inbox$/);

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string, customer: { email: string; name: string }, priority: string) => {
    await list.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(customer.email);
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    await sheet.getByLabel("Customer name").fill(customer.name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
    await sheet.getByLabel("Priority").selectOption(priority);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(title).toHaveText(subject);
  };
  await newTicket("Refund for order 1042", { email: "sam@example.com", name: "Sam Lee" }, "Normal");
  await newTicket("Can't sign in", { email: "zoe@example.com", name: "Zoe Adams" }, "Urgent");
  await newTicket("Where is my parcel", { email: "ana@example.com", name: "Ana Diaz" }, "High");
  const parcel = page.getByRole("region", { name: "Where is my parcel" });

  // The default: every status but Solved, most recently updated first, with the count and no Previous or Next.
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(list.getByText("1–4 of 4")).toBeVisible();
  await expect(list.getByRole("link", { name: "Previous" })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Next" })).toHaveCount(0);

  // The Status menu: the chosen one is ticked, Escape shuts it.
  await statusButton.click();
  await expect(statusMenu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(statusMenu.getByRole("menuitemradio", { name: "All statuses" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(statusMenu).toHaveCount(0);
  await expect(statusButton).toBeFocused();

  // A status with no tickets says so and offers the way back; the open ticket stays open.
  await chooseStatus("On-hold");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]+\?status=on-hold$/);
  await expect(list.getByText("No On-hold tickets.")).toBeVisible();
  await expect(rows).toHaveCount(0);
  await expect(title).toHaveText("Where is my parcel");
  await list.getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton).toHaveText("Status: All");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);

  // Each sort has its one direction; the choice is in the URL and on the button.
  await sortButton.click();
  await expect(sortMenu.getByRole("menuitemradio")).toHaveText([
    "Updated, newest first",
    "Priority, Urgent first",
    "Requester, A to Z",
    "Status, New to Solved",
    "Assignee, A to Z",
    "Number, newest first",
  ]);
  await expect(sortMenu.getByRole("menuitemradio", { name: "Updated, newest first" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await chooseSort("Priority, Urgent first");
  await expect(page).toHaveURL(/\?sort=priority$/);
  await shows("Can't sign in", "Where is my parcel", "Refund for order 1042", sampleSubject);
  await chooseSort("Requester, A to Z");
  await shows("Where is my parcel", "Refund for order 1042", sampleSubject, "Can't sign in");
  await parcel.getByLabel("Assignee").selectOption("Unassigned");
  await parcel.getByLabel("Status", { exact: true }).selectOption("Pending");
  await chooseSort("Status, New to Solved");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject, "Where is my parcel");
  await chooseSort("Assignee, A to Z");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await chooseSort("Number, newest first");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);

  // Opening another ticket keeps the status and sort, and a reload (or the copied link) shows the same list and ticket.
  await chooseSort("Priority, Urgent first");
  await chooseStatus("New");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await rows.nth(1).getByRole("link").click();
  await expect(title).toHaveText("Refund for order 1042");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]+\?status=new&sort=priority$/);
  await page.reload();
  await expect(statusButton).toHaveText("Status: New");
  await expect(sortButton).toHaveText("Sort: Priority");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(title).toHaveText("Refund for order 1042");
  await expect(rows.nth(1).getByRole("link")).toHaveAttribute("aria-current", "page");

  // A status, sort or page the inbox hasn't got is the default, not an error.
  // The workspace's own address, wherever the test's sign-in left the browser.
  const at = (address: string) => new URL(address, page.url()).href;
  await page.goto(at("/inbox?status=closed&sort=subject&page=two"));
  await expect(statusButton).toHaveText("Status: All");
  await expect(sortButton).toHaveText("Sort: Updated");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await page.goto(at("/inbox?page=9"));
  await expect(list.getByText("1–4 of 4")).toBeVisible();

  // A Solved ticket leaves "All statuses" and is found under Solved.
  await rows.first().getByRole("link").click();
  await parcel.getByLabel("Status", { exact: true }).selectOption("Solved");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(list.getByText("1–3 of 3")).toBeVisible();
  await expect(title).toHaveText("Where is my parcel");
  await chooseStatus("Solved");
  await shows("Where is my parcel");
  await expect(list.getByText("1–1 of 1")).toBeVisible();

  // With every ticket solved, "All statuses" says so.
  for (const subject of ["Can't sign in", "Refund for order 1042", sampleSubject]) {
    await chooseStatus("All statuses");
    await list.getByRole("link", { name: new RegExp(`^${subject}`) }).click();
    await page.getByRole("region", { name: subject }).getByLabel("Status", { exact: true }).selectOption("Solved");
    await expect(list.getByRole("link", { name: new RegExp(`^${subject}`) })).toHaveCount(0);
  }
  await expect(list.getByText("Every ticket is solved.")).toBeVisible();
  await expect(list.getByText("Choose Solved in Status to see them.")).toBeVisible();
  await chooseStatus("Solved");
  await expect(rows).toHaveCount(4);

  // On a phone the list fills the screen and its menus are 44 px.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(at("/inbox?status=solved"));
  for (const button of [statusButton, sortButton]) expect((await button.boundingBox())!.height).toBe(44);
});

test("a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2", { tag: "@TC-90-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `sample-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email), "open"); // the owner is Priya Shah

  // Finishing onboarding opens the inbox with the sheet over it: 480 px, the sample message and a reply box, and
  // none of the ticket page's extras.
  const sheet = sampleSheet(page);
  const reply = sheet.getByLabel("Reply");
  expect((await sheet.boundingBox())!.width).toBe(480);
  await expect(
    sheet.getByText("See how answering a customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket."),
  ).toBeVisible();
  await expect(sheet.getByText("Sample customer")).toBeVisible();
  await expect(sheet.getByText(/^Hi, this is a sample message so you can try replying\.\s*I reset my password this morning/)).toBeVisible();
  await expect(sheet.getByText("Added by ChatNow")).toBeVisible();
  await expect(reply).toBeFocused();
  await expect(sheet.getByRole("combobox")).toHaveCount(0);
  await expect(sheet.getByText("Replies to the sample customer aren't emailed.")).toHaveCount(0);
  await expect(sheet.getByRole("link", { name: "Open ticket" })).toBeVisible();

  // An empty reply is refused in place. Close adds nothing: the ticket is #1, still New, and the owner's.
  await sheet.getByRole("button", { name: "Add reply" }).click();
  await expect(sheet.getByText("Enter a reply")).toBeVisible();
  await expect(reply).toBeFocused();
  await reply.fill("Never added");
  await closeSampleSheet(page);
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("listitem")).toHaveText([new RegExp(`^${sampleSubject}[\\s\\S]*#1 · Sample customer · Priya Shah[\\s\\S]*New$`)]);

  // The sheet appears once: not after a refresh, nor after signing in again.
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(sheet).toHaveCount(0);
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(sheet).toHaveCount(0);

  // It is a real ticket, made and added by ChatNow, with nothing from the closed sheet on it.
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const ticket = page.getByRole("region", { name: sampleSubject });
  await expect(ticket.getByText(/^#1 · created \d{1,2} [A-Z][a-z]{2,3} by ChatNow$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /^Sample customer[\s\S]*Hi, this is a sample message so you can try replying\.[\s\S]*Thanks\s*Added by ChatNow$/,
    new RegExp(`^ChatNow created the ticket · ${time}$`),
  ]);
  const customer = page.getByRole("region", { name: "Customer", exact: true });
  await expect(customer.getByRole("heading", { name: "Sample customer" })).toBeVisible();
  await expect(customer.getByText("sample.customer@example.com", { exact: true })).toBeVisible();

  // The owner's own first ticket is #2.
  const newTicket = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).click();
  await newTicket.getByLabel("Customer email").fill("sam@example.com");
  await newTicket.getByLabel("Customer name").fill("Sam Lee");
  await newTicket.getByLabel("Subject").fill("Refund for order 1042");
  await newTicket.getByLabel("Customer's message").fill("Please refund my order.");
  await newTicket.getByRole("button", { name: "Create ticket" }).click();
  await expect(page.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toBeVisible();

  // Another new owner chooses Open ticket: the ticket opens as it was, with no reply.
  const second = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const secondEmail = `sample-open-${Date.now()}@example.com`;
  await signUp(second, secondEmail);
  await verify(second, await linkFor(secondEmail), "open");
  await sampleSheet(second).getByRole("link", { name: "Open ticket" }).click();
  await expect(second).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(sampleSheet(second)).toHaveCount(0);
  const opened = second.getByRole("region", { name: sampleSubject });
  await expect(opened.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(opened.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveCount(2);
  await second.goBack();
  await expect(second).toHaveURL(/\/inbox$/);
  await expect(second.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await expect(sampleSheet(second)).toHaveCount(0);

  // A third, on a phone: the sheet fills the screen. Add reply, pressed twice, adds one ordinary public reply, sets
  // the ticket Pending and opens it.
  const phone = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  const phoneEmail = `sample-phone-${Date.now()}@example.com`;
  await signUp(phone, phoneEmail);
  await verify(phone, await linkFor(phoneEmail), "open");
  const phoneSheet = sampleSheet(phone);
  expect(await phoneSheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  await phoneSheet.getByLabel("Reply").fill("Thanks for getting in touch.\nTry the newest reset link.");
  await phoneSheet.getByRole("button", { name: "Add reply" }).dblclick();
  await expect(phone).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(phoneSheet).toHaveCount(0);
  const replied = phone.getByRole("region", { name: sampleSubject });
  await expect(replied.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await expect(replied.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /^Sample customer[\s\S]*Added by ChatNow$/,
    /^ChatNow created the ticket/,
    new RegExp(`^Priya Shah\\s*${time}\\s*Not emailed\\s*Thanks for getting in touch\\.\\s*Try the newest reset link\\.$`),
    new RegExp(`^Priya Shah changed status from New to Pending · ${time}$`),
  ]);
});

test("an owner finds tickets and customers from the search box, and gets the list back as it was", { tag: "@TC-91-01" }, async ({ page }) => {
  const email = `search-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const customers = page.getByRole("region", { name: "Customers", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string, message: string, customer: { email: string; name: string }) => {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(customer.email);
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    await sheet.getByLabel("Customer name").fill(customer.name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill(message);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
  };
  await newTicket("Broken lamp", "It arrived in pieces and I would like a refund.", { email: "sam@example.com", name: "Sam Lee" });
  await newTicket("Where is my parcel", "It never came.", { email: "ana@refunds.example", name: "Ana Diaz" });
  const parcel = page.getByRole("region", { name: "Where is my parcel" });
  await parcel.getByText("Internal note", { exact: true }).click();
  await parcel.getByLabel("Your internal note").fill("Check the lighthouse depot");
  await parcel.getByRole("button", { name: "Add note" }).click();
  await expect(parcel.getByText("Check the lighthouse depot")).toBeVisible();

  // The list as it will be put back: New tickets by number, with nothing open.
  await openHere(page, "/inbox?status=new&sort=number");
  const box = inbox.getByRole("searchbox", { name: "Search tickets and customers" });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const tickets = inbox.getByRole("region", { name: /^Tickets · / });
  const people = inbox.getByRole("region", { name: /^Customers · / });
  await expect(statusButton).toHaveText("Status: New");
  expect((await box.locator("..").boundingBox())!.height).toBe(40);
  await expect(inbox.getByText("Ctrl K").or(inbox.getByText("⌘K"))).toBeVisible();

  // Ctrl K goes to the box. Typed a letter at a time, the results take the list's place and the box keeps what is
  // typed and the cursor.
  await page.keyboard.press("Control+k");
  await expect(box).toBeFocused();
  await box.pressSequentially("refund", { delay: 120 });
  await expect(inbox.getByRole("heading", { name: "Tickets · 1" })).toBeVisible();
  await expect(tickets.getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · …would like a refund\.New$/]);
  await expect(tickets.locator("strong")).toHaveText("refund");
  await expect(people.getByRole("listitem")).toHaveText(["Ana Diazana@refunds.example"]);
  await expect(inbox.getByRole("status")).toHaveText("1 ticket and 1 customer found");
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("refund");
  await expect(page).toHaveURL(/\/inbox\?status=new&sort=number&q=refund$/);
  await expect(statusButton).toHaveCount(0);

  // A ticket opens beside the results; so does a customer, on their page, with the rail still on Inbox.
  await tickets.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Broken lamp");
  await expect(tickets.getByRole("link")).toHaveAttribute("aria-current", "page");
  await people.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana Diaz");
  await expect(page).toHaveURL(/\/inbox\/customers\/[0-9a-f-]{36}\?status=new&sort=number&q=refund$/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Ana Diaz" }).getByRole("link", { name: "Where is my parcel" }).first()).toBeVisible();
  // The results are in the address, so a reload or a copied link shows them.
  await page.reload();
  await expect(box).toHaveValue("refund");
  await expect(tickets.getByRole("listitem")).toHaveCount(1);

  // An internal note is searched too; a number finds its ticket, with or without #; symbols are only text.
  const searchFor = async (query: string, heard: string) => {
    await box.fill(query);
    await box.press("Enter");
    await expect(inbox.getByRole("status")).toHaveText(heard);
  };
  await searchFor("light depot", "1 ticket found");
  await expect(tickets.getByRole("listitem")).toHaveText([/^Where is my parcel.*#3 · Check the lighthouse depotNew$/]);
  for (const query of ["2", "#2"]) {
    await searchFor(query, "1 ticket found");
    await expect(tickets.getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · Sam Lee · Priya ShahNew$/]);
    await searchFor("lee", "1 customer found");
  }
  await searchFor(`100% "off" _'\\`, "No tickets or customers found");
  await expect(inbox.getByText(`No tickets or customers match "100% "off" _'\\".`)).toBeVisible();

  // Clear search, in the box, brings back the list as it was, with the cursor in the box.
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(statusButton).toHaveText("Status: New");
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveText("Sort: Number");
  await expect(inbox.getByRole("listitem")).toHaveText([/^Where is my parcel/, /^Broken lamp/, new RegExp(`^${sampleSubject}`)]);
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page).toHaveURL(/\/inbox\/customers\/[0-9a-f-]{36}\?status=new&sort=number$/);

  // Back shows the search again, in the box too; and so does the button under "No tickets or customers match".
  await page.goBack();
  await expect(box).toHaveValue(`100% "off" _'\\`);
  await inbox.getByRole("link", { name: "Clear search" }).click();
  await expect(box).toHaveValue("");
  await expect(statusButton).toHaveText("Status: New");

  // The same box on Customers: a customer opens there; a ticket opens in the inbox, with the results.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await customers.getByRole("searchbox", { name: "Search tickets and customers" }).fill("LAMP");
  await expect(customers.getByRole("status")).toHaveText("1 ticket found");
  await customers.getByRole("searchbox").fill("sam@example");
  await expect(customers.getByRole("status")).toHaveText("1 customer found");
  await customers.getByRole("link", { name: /^Sam Lee/ }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}\?q=sam%40example$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sam Lee");
  await customers.getByRole("searchbox").fill("lamp");
  await customers.getByRole("link", { name: /^Broken lamp/ }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?q=lamp$/);
  await expect(box).toHaveValue("lamp");

  // On a phone the box is 44 px, and "Back to inbox" goes back to the results.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(tickets.getByRole("listitem")).toHaveCount(1);
  expect((await box.locator("..").boundingBox())!.height).toBe(44);
});
