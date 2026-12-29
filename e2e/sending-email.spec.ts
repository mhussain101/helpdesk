// Emails out: replies to customers, their marks, the daily limit and the region they are sent from.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import { linkFor, openHere, password, sampleSubject, signUp, site, style, toastsOn, verify } from "./helpers";

test("a public reply is emailed to the customer, and its mark says so, or its line offers Send again when it couldn't be sent", { tag: "@TC-142-01" }, async ({ page }) => {
  const email = `emailed-${Date.now()}@example.com`;
  const customer = `tom-${Date.now()}@example.com`;
  const emailsToCustomer = async () => (await readCapturedEmails()).filter((m) => m.to === customer);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const reply = composer.getByLabel("Your reply");

  // Nothing under the button; sent, the reply's mark says it went, without a reload, and the draft being typed stays.
  await expect(composer.getByText("Emailed to")).toHaveCount(0);
  await reply.fill("It's on its way.\nIt should arrive today.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(reply).toHaveValue("");
  await reply.fill("A draft");
  await expect(lines.nth(2)).toContainText(`Emailed to ${customer}`);
  await expect(reply).toHaveValue("A draft");
  const [mail, ...others] = await emailsToCustomer();
  expect(others).toEqual([]);
  expect(mail).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Re: Where is my parcel [#2]",
    text: "It's on its way.\nIt should arrive today.\n\nPriya\nSmoke Test Co Support\n\nPowered by ChatNow: https://chatnow.help",
  });
  // ChatNow's own emails name no sender of their own: they come from EMAIL_FROM.
  expect((await readCapturedEmails()).find((m) => m.to === email)!.from).toBeUndefined();

  // An internal note is not emailed.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.getByLabel("Your internal note").fill("The courier lost it once.");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(lines).toHaveCount(5);
  await expect(lines.nth(4)).not.toContainText(/email/i);

  // The mail service is down: here, the folder that takes the emails is locked. The reply and its status are kept, and
  // Send again sends the same words once it is back.
  await composer.getByRole("radio", { name: "Reply" }).check();
  await reply.fill("It has arrived.");
  await composer.getByLabel("Then set status to").selectOption("Solved");
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(lines.nth(5).getByRole("button", { name: "Send again" })).toBeVisible({ timeout: 15_000 });
    await expect(lines.nth(5).getByRole("paragraph").filter({ hasText: "Not sent" })).toBeVisible();
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await expect(lines.nth(6)).toContainText("changed status from Pending to Solved");
  expect(await emailsToCustomer()).toHaveLength(1);
  await lines.nth(5).getByRole("button", { name: "Send again" }).dblclick();
  await expect(lines.nth(5)).toContainText(`Emailed to ${customer}`);
  await expect(lines.nth(5).getByRole("button", { name: "Send again" })).toHaveCount(0);
  expect((await emailsToCustomer()).map((m) => m.text.split("\n")[0])).toEqual(["It's on its way.", "It has arrived."]);
  await expect(lines).toHaveCount(7);

  // The sample customer is never emailed, and the ticket says so.
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = page.getByRole("region", { name: sampleSubject });
  await expect(sample.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await sample.getByLabel("Your reply").fill("Try the newest link.");
  await sample.getByRole("button", { name: "Send reply" }).click();
  await expect(sample.getByRole("list", { name: "Conversation" }).getByRole("listitem").nth(2)).toContainText("Not emailed");
  expect((await readCapturedEmails()).filter((m) => m.to === "sample.customer@example.com")).toEqual([]);
});

test("the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box", { tag: "@TC-143-01" }, async ({ page }) => {
  // It really sends 100 replies, one after another.
  test.setTimeout(240_000);
  const email = `limit-${Date.now()}@example.com`;
  const customer = `tom-limit-${Date.now()}@example.com`;
  const emailsToCustomer = async () => (await readCapturedEmails()).filter((m) => m.to === customer);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const box = composer.getByLabel("Your reply");
  const warning = composer.getByText("Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow.");
  const send = async (text: string) => {
    await box.fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(box).toHaveValue("");
  };

  // The first 99 leave no warning; the 100th is emailed too, and then the warning shows.
  for (let n = 1; n <= 99; n++) await send(`Reply ${n}`);
  await expect(warning).toHaveCount(0);
  await send("Reply 100");
  await expect(lines.last()).toContainText("Reply 100");
  await expect(lines.last()).toContainText(`Emailed to ${customer}`);
  await expect(warning).toBeVisible();
  await expect.poll(async () => (await emailsToCustomer()).length).toBe(100);

  // The 101st is saved, not sent, and Send again says the same until tomorrow.
  const limitLine = "Not sent: today's limit of 100 emails is used up";
  await send("Reply 101");
  await expect(lines.last()).toContainText("Reply 101");
  await expect(lines.last()).toContainText(limitLine);
  await expect(toastsOn(page)).toHaveText("", { timeout: 10_000 });
  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  await lines.last().getByRole("button", { name: "Send again" }).click();
  await answered;
  await expect(toastsOn(page)).toHaveText(limitLine);
  await expect(lines.last()).toContainText(limitLine);
  await expect(lines.last().getByRole("button", { name: "Send again" })).toBeVisible();
  await page.reload();
  await expect(lines.last()).toContainText(limitLine);
  await expect(warning).toBeVisible();
  expect(await emailsToCustomer()).toHaveLength(100);

  // An internal note isn't emailed, so it has no warning; nor has the sample ticket, which says why.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(warning).toHaveCount(0);
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = page.getByRole("region", { name: sampleSubject });
  await expect(sample.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await expect(sample.getByText(/Today's limit/)).toHaveCount(0);
});

test("a UK and an EU workspace's emails are each sent from their own data region, and nothing else about them changes", { tag: "@TC-188-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const customer = await (await browser.newContext()).newPage();
  for (const [region, label] of [["uk", "UK (London)"], ["eu", "EU (Frankfurt)"]] as const) {
    const email = `from-${region}-${Date.now()}@example.com`;
    const tom = `tom-${region}-${Date.now()}@example.com`;
    const sentTo = async (address: string) => (await readCapturedEmails()).filter((m) => m.to === address);

    // ChatNow's own email goes from the region picked at sign-up.
    const subdomain = await signUp(page, email, password, label);
    await verify(page, await linkFor(email));
    expect(await sentTo(email)).toMatchObject([{ subject: "Confirm your email address", region }]);

    const address = `${subdomain}@mail.chatnow.help`;
    await openHere(page, "/settings/email");
    await expect(page.getByRole("group", { name: "Your helpdesk's email address" })).toContainText(address);

    // A customer's request on the web form gets its confirm email, its receipt, then a reply, all from the workspace's region.
    await customer.goto(`${site(subdomain)}/contact`);
    await customer.getByLabel("First name").fill("Tom");
    await customer.getByLabel("Surname").fill("Baker");
    await customer.getByLabel("Email").fill(tom);
    await customer.getByLabel("Subject").fill("Where is my parcel");
    await customer.getByLabel("Message").fill("It was due on Monday.");
    await customer.getByLabel("I'm not a robot").check();
    await customer.getByRole("button", { name: "Send request" }).click();
    const heading = customer.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Check your email to send your request");
    await customer.goto(await linkFor(tom));
    await expect(heading).toHaveText("Request sent");
    await expect.poll(async () => (await sentTo(tom)).length).toBe(2);

    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
    const ticket = page.getByRole("region", { name: "Where is my parcel" });
    await ticket.getByLabel("Your reply").fill("It's on its way.");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
    const from = `Smoke Test Co Support <${address}>`;
    expect(await sentTo(tom)).toMatchObject([
      { region, from, replyTo: address, subject: "Confirm your request to Smoke Test Co Support" },
      { region, from, replyTo: address, subject: "Where is my parcel [#2]", text: expect.stringContaining("Your reference is #2.") },
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("It's on its way.") },
    ]);
  }
});

// The mark by a reply's time (#250): what became of its email, without a reload, with its words in its details and in toasts.
test("a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go", { tag: "@TC-250-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const email = `marks-${Date.now()}@example.com`;
  const tom = `tom-marks-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const reply = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem").nth(2);
  const toasts = toastsOn(page);
  const mark = (words: string) => reply.getByRole("button", { name: words, exact: true });
  // Its details repeat the mark's own words, for the eyes only.
  const details = (words: string) => reply.locator('[aria-hidden="true"]').getByText(words, { exact: true });
  const colour = async (words: string) => style(mark(words).locator("svg"), "color");

  // Emailed: a toast that goes by itself, a grey tick, and no line.
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  expect(await colour(`Emailed to ${tom}`)).toBe("rgb(75, 67, 99)");
  await expect(toasts).toHaveText("", { timeout: 10_000 });
  await expect(reply.getByRole("paragraph")).toHaveCount(1);

  // The details, by mouse and shut with Escape.
  await mark(`Emailed to ${tom}`).hover();
  await expect(details(`Emailed to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(`Emailed to ${tom}`)).toHaveCount(0);

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  await mail.goto("/test-email");
  await mail.getByLabel("Address of the workspace").fill(address);
  await mail.getByLabel("Deliver the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Deliver" }).click();
  await expect(mail.getByRole("status")).toHaveText(`The last reply on ticket #2 in Smoke Test Co was delivered to ${tom}.`);

  // Delivered: green, with no toast. By keyboard the details open too.
  await expect(mark(`Delivered to ${tom}`)).toBeVisible({ timeout: 75_000 });
  expect(await colour(`Delivered to ${tom}`)).toBe("rgb(22, 101, 52)");
  await expect(toasts).toHaveText("");
  await page.keyboard.press("Tab");
  await mark(`Delivered to ${tom}`).focus();
  await expect(details(`Delivered to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");

  // Bounced after all: red, with a toast, no Send again, and the ticket is Open.
  await mail.getByLabel("Workspace's address").fill(address);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Bounce", exact: true }).click();
  await expect(mail.getByRole("status")).toContainText("couldn't be delivered");
  await context.close();
  await expect(toasts).toHaveText(`Couldn't be delivered to ${tom}`, { timeout: 75_000 });
  await expect(mark(`Couldn't be delivered to ${tom}`)).toBeVisible();
  expect(await colour(`Couldn't be delivered to ${tom}`)).toBe("rgb(185, 28, 28)");
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("open");

  // On a phone the details stay inside the screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await mark(`Couldn't be delivered to ${tom}`).evaluate((element) => element.scrollIntoView({ block: "center" }));
  await mark(`Couldn't be delivered to ${tom}`).click();
  await expect(details(`Couldn't be delivered to ${tom}`)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
