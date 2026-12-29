// Customers: adding, editing, suspending and asking them for their details.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import { expectCountryShown, linkFor, openHere, signUp, site, verify } from "./helpers";

test("an owner adds a customer, finds them in the list and opens their page", { tag: "@TC-82-01" }, async ({ page }) => {
  const email = `customers-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  // Customers joins the rail; the list starts with the sample ticket's customer (#90).
  const rail = page.getByRole("navigation", { name: "Main" });
  await rail.getByRole("link", { name: "Customers" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(rail.getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
  const list = page.getByRole("region", { name: "Customers", exact: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Customers");
  await expect(list.getByRole("listitem")).toHaveText([/^Sample customer\s*sample\.customer@example\.com$/]);
  await expect(page.getByRole("region", { name: "No customer open" }).getByText("No customer open.")).toBeVisible();

  // The sheet: 480 px from the right, Email first, the phone on United Kingdom here. Cancel and Escape save nothing.
  const newCustomer = list.getByRole("button", { name: "New customer" });
  await newCustomer.first().click();
  const sheet = page.getByRole("dialog", { name: "New customer" });
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(480);
  const emailField = sheet.getByLabel("Email");
  const nameField = sheet.getByLabel("Name");
  const country = sheet.getByLabel("Country");
  const number = sheet.getByLabel("Number");
  await expect(emailField).toBeFocused();
  await expect(country).toHaveValue("GB");
  await expect(sheet.getByText("Optional")).toHaveCount(1); // only the phone
  await emailField.fill("nobody@example.com");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await newCustomer.first().click();
  await expect(emailField).toHaveValue("");
  await emailField.fill("nobody@example.com");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Each bad field is refused under itself, nothing typed is lost, and focus goes to the first.
  await newCustomer.first().click();
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Enter a name")).toBeVisible();
  await nameField.fill("a".repeat(102));
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Use 100 characters or fewer")).toBeVisible();
  await expect(sheet.getByText("Enter a valid phone number")).toBeVisible();
  await expect(emailField).toBeFocused();
  await expect(nameField).toHaveValue("a".repeat(102));
  await expect(number).toHaveValue("030 1234567");
  await emailField.fill("priya-at-example.com");
  await nameField.fill("Priya Shah");
  await number.fill("020 7946 0000");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Use 100 characters or fewer")).toHaveCount(0);
  await expect(sheet.getByText("Enter a valid phone number")).toHaveCount(0);
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();

  // Added: the sheet shuts, the customer is selected in the list and their page opens.
  await emailField.fill("Priya@Example.com");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  const priyaUrl = page.url();
  const priya = page.getByRole("region", { name: "Priya Shah" });
  await expect(priya.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(priya.getByText(/^Customer since \d{1,2} [A-Z][a-z]{2,3}$/)).toBeVisible();
  await expect(priya.getByText("priya@example.com")).toBeVisible();
  await expect(priya.getByLabel("Country")).toHaveValue("GB");
  await expect(priya.getByLabel("Number")).toHaveValue("020 7946 0000");
  await expect(priya.getByText("No tickets yet")).toBeVisible();
  await expect(list.getByRole("link", { name: /^Priya Shah/ })).toHaveAttribute("aria-current", "page");
  await expect(list.getByText("1–2 of 2")).toBeVisible();
  await expect(list.getByRole("link", { name: "Next" })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Previous" })).toHaveCount(0);

  // The list is sorted by name.
  await list.getByRole("button", { name: "New customer" }).click();
  await emailField.fill("zed@example.com");
  await nameField.fill("Aaron Cole");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aaron Cole");
  await expect(list.getByRole("listitem")).toHaveText([/^Aaron Cole/, /^Priya Shah/, /^Sample customer/]);
  await expect(list.getByText("1–3 of 3")).toBeVisible();

  // A used email, in any case, is refused with a link that opens that customer.
  await list.getByRole("button", { name: "New customer" }).click();
  await emailField.fill("PRIYA@example.com");
  await nameField.fill("Priya Shah");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Another customer has that email.")).toBeVisible();
  await expect(emailField).toHaveValue("PRIYA@example.com");
  await sheet.getByRole("link", { name: "Open customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(priyaUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");

  // A customer this workspace hasn't got isn't found.
  await openHere(page, "/customers/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByText("Priya Shah")).toHaveCount(0);

  // The phone's country starts on the visitor's, from their IP address.
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "FR" });
  await page.goto(priyaUrl);
  await list.getByRole("button", { name: "New customer" }).click();
  await expect(country).toHaveValue("FR");
  await sheet.getByRole("button", { name: "Close" }).click();

  // On a phone the customer's page fills the screen with a "Customers" back link, then the list does; the sheet
  // is full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  const bar = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
  await expect(list).toBeHidden();
  expect((await priya.boundingBox())!.width).toBe(375);
  await priya.getByRole("link", { name: "Customers" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(list).toBeVisible();
  expect((await list.boundingBox())!.width).toBe(375);
  await list.getByRole("link", { name: /^Priya Shah/ }).click();
  await expect(priya.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");
  await priya.getByRole("link", { name: "Customers" }).click();
  await list.getByRole("button", { name: "New customer" }).click();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
});

test("an owner edits a customer, then emails or copies their address", { tag: "@TC-83-01" }, async ({ page, context }) => {
  const email = `edit-customer-${Date.now()}@example.com`;
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  // Two customers: Sam, then Priya, whose page stays open.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  const list = page.getByRole("region", { name: "Customers", exact: true });
  const sheet = page.getByRole("dialog", { name: "New customer" });
  for (const [address, name, number] of [
    ["sam@example.com", "Sam Lee", ""],
    ["priya@example.com", "Priya Shah", "020 7946 0000"],
  ]) {
    await list.getByRole("button", { name: "New customer" }).first().click();
    await sheet.getByLabel("Email").fill(address);
    await sheet.getByLabel("Name").fill(name);
    await sheet.getByLabel("Number").fill(number);
    await sheet.getByRole("button", { name: "Add customer" }).click();
    await expect(sheet).toHaveCount(0);
    // Their page is open: before that, the next click could find the button on the page being left.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  }
  const priyaUrl = page.url();

  // The form opens with what was saved; a saved phone with its own country. Created and Updated are shown.
  const main = page.getByRole("region", { name: "Priya Shah" });
  const details = main.getByRole("region", { name: "Details" });
  await expect(details.getByLabel("Name")).toHaveValue("Priya Shah");
  await expect(details.getByLabel("Email")).toHaveValue("priya@example.com");
  await expect(details.getByLabel("Country")).toHaveValue("GB");
  await expect(details.getByLabel("Number")).toHaveValue("020 7946 0000");
  await expectCountryShown(details, "GB", "+44");
  await expect(details.getByText("Created")).toBeVisible();
  const updated = details.locator("dd time").last();
  await expect(updated).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/);
  const updatedBefore = await updated.getAttribute("datetime");

  // Another customer's email, in any case, is refused with a link to them.
  await details.getByLabel("Email").fill("SAM@example.com");
  await details.getByRole("button", { name: "Save changes" }).click();
  await expect(details.getByText("Another customer has that email.")).toBeVisible();
  await expect(details.getByLabel("Email")).toBeFocused();
  await expect(details.getByRole("link", { name: "Open customer" })).toHaveAttribute("href", /\/customers\/[0-9a-f-]{36}$/);

  // Their own email in another case is fine. A new name and phone update the page and the list, and move Updated.
  await details.getByLabel("Email").fill("Priya@EXAMPLE.com");
  await details.getByLabel("Name").fill("Priya Patel");
  await details.getByLabel("Country").selectOption("DE");
  await details.getByLabel("Number").fill("030 1234567");
  await details.getByRole("button", { name: "Save changes" }).click();
  const patel = page.getByRole("region", { name: "Priya Patel" });
  await expect(patel.getByRole("heading", { level: 1 })).toHaveText("Priya Patel");
  await expect(patel.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  await expect(patel.getByLabel("Email")).toHaveValue("priya@example.com");
  await expect(list.getByRole("link", { name: /^Priya Patel/ })).toHaveAttribute("aria-current", "page");
  await expect(patel.locator("dd time").last()).not.toHaveAttribute("datetime", updatedBefore!);

  // Opened again, the phone has its own country.
  await page.goto(priyaUrl);
  await expect(patel.getByLabel("Country")).toHaveValue("DE");
  await expect(patel.getByLabel("Number")).toHaveValue("030 1234567");
  await expectCountryShown(patel, "DE", "+49");

  // A cleared name is refused and nothing is saved; a cleared phone is removed.
  await patel.getByLabel("Name").fill("");
  await patel.getByLabel("Number").fill("");
  await patel.getByRole("button", { name: "Save changes" }).click();
  await expect(patel.getByText("Enter a name")).toBeVisible();
  await expect(patel.getByLabel("Name")).toBeFocused();
  await expect(patel.getByRole("heading", { level: 1 })).toHaveText("Priya Patel");
  await patel.getByLabel("Name").fill("Priya Patel");
  await patel.getByRole("button", { name: "Save changes" }).click();
  await expect(patel.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  await page.reload();
  await expect(patel.getByLabel("Number")).toHaveValue("");
  await expect(list.getByRole("listitem")).toHaveText([/^Priya Patel/, /^Sam Lee/, /^Sample customer/]);

  // The email under the name: Send email is a mailto: link, Copy puts the address on the clipboard and says so.
  const emailButton = patel.getByRole("button", { name: "priya@example.com" });
  await emailButton.click();
  const menu = patel.getByRole("menu", { name: "priya@example.com" });
  await expect(menu.getByRole("menuitem", { name: "Send email" })).toHaveAttribute("href", "mailto:priya@example.com");
  await expect(menu.getByRole("menuitem", { name: "Send email" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(emailButton).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Copy email address" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(patel.getByRole("status").filter({ hasText: "Email address copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("priya@example.com");
});

test("the owner suspends a customer, whose replies are then saved but not emailed, and lifts it", { tag: "@TC-185-01" }, async ({ page }) => {
  const email = `suspender-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1360, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await inbox.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  await expect(panel.getByText("Suspended")).toHaveCount(0);

  // Suspending: no dialog, the pill beside the name and in the list, the box, and no more Suspend customer.
  await panel.getByRole("link", { name: "Open customer" }).click();
  const customer = page.getByRole("region", { name: "Tom Baker", exact: true });
  const suspend = customer.getByRole("button", { name: "Suspend customer" });
  const box = customer.getByRole("status").filter({ hasText: /suspen/i });
  await suspend.click();
  await expect(box).toContainText("Tom Baker is suspended. Anything new they send is held, and they are emailed nothing.");
  await expect(box).toBeFocused();
  await expect(suspend).toHaveCount(0);
  await expect(customer.getByText("Suspended", { exact: true })).toBeVisible();
  const list = page.getByRole("region", { name: "Customers", exact: true });
  await expect(list.getByRole("link", { name: /Tom Baker/ }).getByText("Suspended", { exact: true })).toBeVisible();
  await expect(list.getByText("Suspended", { exact: true })).toHaveCount(1);

  // The sample customer can't be suspended.
  await list.getByRole("link", { name: /Sample customer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample customer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suspend customer" })).toHaveCount(0);

  // Their ticket is as it was. A reply is saved with its status, with the warning before and the line after, and no email.
  await openHere(page, "/inbox");
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(panel.getByText("Suspended", { exact: true })).toBeVisible();
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(ticket.getByText("Tom Baker is suspended, so this reply won't be emailed.")).toBeVisible();
  await expect(ticket.getByText(`Emailed to ${tom}`)).toHaveCount(0);
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByLabel("Then set status to").selectOption("Solved");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText("Not emailed: the customer was suspended");
  await expect(lines.nth(3)).toContainText("changed status from New to Solved");
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  expect(await emailsToTom()).toEqual([]);

  // Lifted: the pill and the box go, and the page says so.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await box.getByRole("button", { name: "Lift suspension" }).click();
  await expect(box).toHaveText("Suspension lifted.");
  await expect(suspend).toBeVisible();
  // Not looked for on the whole page: the browser keeps the ticket just left, hidden, with its pill.
  await expect(customer.getByText("Suspended", { exact: true })).toHaveCount(0);
  await expect(list.getByText("Suspended", { exact: true })).toHaveCount(0);

  // The reply can now be sent.
  await customer.getByRole("link", { name: /Where is my parcel/ }).first().click();
  await expect(ticket.getByText("so this reply won't be emailed.")).toHaveCount(0);
  await expect(lines.nth(2)).toContainText("Not emailed: the customer was suspended");
  await lines.nth(2).getByRole("button", { name: "Send again" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  expect((await emailsToTom()).map((m) => m.text.split("\n")[0])).toEqual(["It's on its way."]);

  // Back on the customer's page, it doesn't say "Suspension lifted." again.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await expect(suspend).toBeVisible();
  await expect(customer.getByText("Suspension lifted.")).toHaveCount(0);
});

// What a suspended customer sends (#186) waits in Held, and nothing tells them.
test("a suspended customer's email, reply and form request are held, and lifting the suspension lets them through", { tag: "@TC-186-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `holder-${Date.now()}@example.com`;
  const tom = `tom-held-back-${Date.now()}@example.com`;
  const subjectsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom).map((m) => m.subject);
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext();
  const outside = await context.newPage();
  const heading = outside.getByRole("heading", { level: 1 });
  const sendIn = async (values: { subject: string; message?: string; inReplyTo?: string }) => {
    await outside.goto("/test-email");
    await outside.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await outside.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await outside.getByLabel("Subject").fill(values.subject);
    await outside.getByLabel("Message", { exact: true }).fill(values.message ?? "Hello.");
    await outside.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await outside.getByRole("button", { name: "Send", exact: true }).click();
    return outside.getByRole("status");
  };
  const sendForm = async (subject: string) => {
    await outside.goto(`${site(subdomain)}/contact`);
    await outside.getByLabel("First name").fill("Tom");
    await outside.getByLabel("Surname").fill("Baker");
    await outside.getByLabel("Email").fill(tom);
    await outside.getByLabel("Subject").fill(subject);
    await outside.getByLabel("Message").fill("Please help.");
    await outside.getByLabel("I'm not a robot").check();
    await outside.getByRole("button", { name: "Send request" }).click();
    await expect(heading).toHaveText("Check your email to send your request");
  };

  // Tom's ticket, and a request whose link he hasn't opened when he is suspended.
  await expect(await sendIn({ subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(subjectsToTom).toEqual(["Where is my parcel [#2]"].map((subject) => `Re: ${subject}`));
  await sendForm("Before");
  await expect.poll(async () => (await subjectsToTom()).length).toBe(2);
  const link = await linkFor(tom);
  await page.reload();
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  await panel.getByRole("link", { name: "Open customer" }).click();
  const customer = page.getByRole("region", { name: "Tom Baker", exact: true });
  const box = customer.getByRole("status").filter({ hasText: /suspen/i });
  await customer.getByRole("button", { name: "Suspend customer" }).click();
  await expect(box).toContainText("Tom Baker is suspended.");

  // Everything he sends looks sent to him.
  for (let opening = 1; opening <= 2; opening++) {
    await outside.goto(link);
    await expect(heading).toHaveText("Request sent");
    await expect(outside.getByText(`We'll reply by email to ${tom}.`)).toBeVisible();
    await expect(outside.getByText("reference")).toHaveCount(0);
    await expect(outside.getByRole("heading", { name: "One more thing" })).toHaveCount(0);
  }
  const heldNow = "Held in Smoke Test Co: From a suspended customer. Nothing was sent.";
  await expect(await sendIn({ subject: "Cheap watches" })).toHaveText(heldNow);
  await expect(await sendIn({ subject: "Any news", message: "Any news on my parcel?", inReplyTo: "2" })).toHaveText(heldNow);
  await sendForm("Refund");

  // All four wait in Held.
  await openHere(page, "/inbox?status=held");
  const rows = inbox.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  for (const subject of ["Before", "Cheap watches", "Any news", "Refund"]) {
    await expect(rows.filter({ hasText: subject })).toContainText("From a suspended customerDeleted for good in 14 days");
  }

  // Make a ticket lets one through, and he stays suspended.
  await rows.filter({ hasText: "Cheap watches" }).getByRole("button", { name: "Make a ticket" }).click();
  await expect(page.getByRole("region", { name: "Cheap watches" }).getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(rows).toHaveCount(3);
  await expect(panel.getByText("Suspended", { exact: true })).toBeVisible();
  expect(await subjectsToTom()).toHaveLength(2);

  // Lifting lets the rest through: the requests' receipts go, and the reply is on its ticket.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await box.getByRole("button", { name: "Lift suspension" }).click();
  await expect(box).toHaveText("Suspension lifted. 3 held messages from Tom Baker are now tickets.");
  await expect.poll(async () => (await subjectsToTom()).slice(2)).toEqual(["Before [#4]", "Refund [#5]"]);
  await openHere(page, "/inbox?status=held");
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await openHere(page, "/inbox");
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  const lines = page.getByRole("region", { name: "Where is my parcel" }).getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines.last()).toContainText("Any news on my parcel?");
  await context.close();
});

// Only a customer we have heard from can be asked (#202): this one writes first, by email, and gives no name.
test("staff ask a customer who wrote by email for their details, and the emailed form saves them once", { tag: "@TC-202-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `asker-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const asks = async () => (await readCapturedEmails()).filter((m) => m.to === tom && m.subject.includes("would like your"));
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  await customer.goto("/test-email");
  await customer.getByLabel("From").fill(tom);
  await customer.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await customer.getByLabel("Subject").fill("Where is my parcel");
  await customer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(customer.getByRole("status")).toContainText("Ticket #2 made in Smoke Test Co.");

  // In the ticket's panel: the button with its help. While email is down it says so, and stays.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  const button = panel.getByRole("button", { name: "Ask for details" });
  await expect(panel.getByText(`Emails ${tom} a link to add their name and phone number.`)).toBeVisible();
  await expect.poll(async () => (await readCapturedEmails()).filter((m) => m.to === tom).length).toBe(1); // the receipt
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await button.click();
    await expect(panel.getByText("The email couldn't be sent. Try again.")).toBeVisible({ timeout: 15_000 });
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await button.dblclick();
  const asked = /^Asked for details on \d{1,2} \w{3,4} \d{4}$/;
  await expect(panel.getByText(asked)).toBeVisible();
  await expect(button).toHaveCount(0);
  const [mail, ...others] = await asks();
  expect(others).toEqual([]);
  expect(mail.subject).toBe("Smoke Test Co Support would like your details");

  // The customer's page says the same. The sample customer has no button.
  await panel.getByRole("link", { name: "Open customer" }).click();
  const theirPage = page.getByRole("region", { name: tom.split("@")[0], exact: true });
  await expect(theirPage.getByText(asked)).toBeVisible();
  await page.getByRole("region", { name: "Customers", exact: true }).getByRole("link", { name: /Sample customer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample customer" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sample customer", exact: true }).getByRole("button", { name: "Ask for details" })).toHaveCount(0);

  // The form, on a narrow phone. Opening it twice is fine; with the keyboard alone, a refusal goes to the first bad field.
  const link = mail.text.match(/https?:\/\/\S+\/details\?\S+/)![0];
  await customer.goto(link);
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Your details");
  await expect(customer).toHaveTitle("Your details · Smoke Test Co");
  await expect(customer.getByText("Smoke Test Co Support asked for these, so they can reach you about your requests.")).toBeVisible();
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const name = customer.getByLabel("Your name");
  const number = customer.getByLabel("Number", { exact: true });
  await customer.getByRole("button", { name: "Save details" }).focus();
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter your name")).toBeVisible();
  await expect(customer.getByText("Enter a phone number")).toBeVisible();
  await expect(name).toBeFocused();
  await customer.keyboard.type("Tom Baker");
  await number.focus();
  await customer.keyboard.type("123");
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter a valid phone number")).toBeVisible();
  await expect(name).toHaveValue("Tom Baker");
  await expect(number).toBeFocused();
  await number.fill("020 7946 0000");
  await customer.keyboard.press("Enter");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Details saved");
  await expect(customer.getByText("Thanks. Smoke Test Co Support has your details.")).toBeVisible();

  // The link is used up, and shows nothing that was saved.
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
  await expect(customer.getByText("Your details were saved already, or the link is more than 7 days old.")).toBeVisible();
  await expect(customer.getByText("7946")).toHaveCount(0);
  await context.close();

  // Staff see both, and nothing more to ask for.
  await openHere(page, "/inbox");
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(panel.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(panel.getByText("+44 20 7946 0000")).toBeVisible();
  await expect(panel.getByText(asked)).toHaveCount(0);
  await expect(button).toHaveCount(0);
});
