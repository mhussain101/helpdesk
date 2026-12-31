// Emails in: new tickets, replies, held messages, bounces and CCs.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { linkFor, openHere, password, sampleSubject, signUp, site, toastsOn, verify } from "./helpers";

test("the owner reads held messages, makes a ticket of one and deletes another", { tag: "@TC-147-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `held-${Date.now()}@example.com`;
  const tom = `tom-held-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // Nothing is held yet: Held is the last choice in Status, and has no Sort.
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const title = page.getByRole("heading", { level: 1 });
  await statusButton.click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio").last()).toHaveText("Held");
  await menu.getByRole("menuitemradio", { name: "Held" }).click();
  await expect(page).toHaveURL(/\/inbox\?status=held$/);
  await expect(statusButton).toHaveText("Status: Held");
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveCount(0);
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await expect(page.getByRole("region", { name: "No message open" })).toContainText("No message open.Choose one from the list.");

  // Tom sends three requests and opens none of the links.
  const context = await browser.newContext();
  const customer = await context.newPage();
  const heading = customer.getByRole("heading", { level: 1 });
  const links: string[] = [];
  for (const subject of ["Cheap watches", "Where is my parcel", "Refund for order 1042"]) {
    await customer.goto(`${site(subdomain)}/contact`);
    await customer.getByLabel("First name").fill("Tom");
    await customer.getByLabel("Surname").fill("Baker");
    await customer.getByLabel("Email").fill(tom);
    await customer.getByLabel("Subject").fill(subject);
    await customer.getByLabel("Message").fill(`About: ${subject}\nPlease help.`);
    await customer.getByLabel("I'm not a robot").check();
    await customer.getByRole("button", { name: "Send request" }).click();
    await expect(heading).toHaveText("Check your email to send your request");
    await expect.poll(async () => (await emailsToTom()).length).toBe(links.length + 1);
    links.push(await linkFor(tom));
  }

  // The newest first, each with who sent it, why it is held, its days left and its two buttons.
  await page.reload();
  const rows = inbox.getByRole("listitem");
  const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
  const row = (subject: string) =>
    new RegExp(`^${subject}${time}Tom Baker · ${tom}Waiting for the sender to confirmDeleted for good in 7 daysMake a ticketDelete$`);
  await expect(rows).toHaveText([row("Refund for order 1042"), row("Where is my parcel"), row("Cheap watches")]);
  expect((await rows.first().getByRole("button", { name: "Delete" }).boundingBox())!.height).toBe(32);

  // Choosing one opens the whole message.
  await rows.filter({ hasText: "Where is my parcel" }).getByRole("link").click();
  await expect(title).toHaveText("Where is my parcel");
  await expect(rows.nth(1).getByRole("link")).toHaveAttribute("aria-current", "page");
  const message = page.getByRole("region", { name: "Where is my parcel" });
  await expect(message.getByText(new RegExp(`^Held · ${time}$`))).toBeVisible();
  await expect(message.getByText(`Tom Baker · ${tom}`)).toBeVisible();
  await expect(message.getByText("Waiting for the sender to confirm · Deleted for good in 7 days")).toBeVisible();
  await expect(message.getByText("About: Where is my parcel\nPlease help.")).toBeVisible();
  await expect(message.getByText("From the web form")).toBeVisible();

  // Make a ticket opens the ticket, beside the list without the message, and sends Tom his receipt. A search stays.
  await inbox.getByRole("searchbox", { name: "Search tickets and customers" }).fill("parcel");
  await expect(page).toHaveURL(/\/inbox\/held\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await message.getByRole("button", { name: "Make a ticket" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held$/);
  await expect(message.getByText(/^#2 · created .+ from the web form$/)).toBeVisible();
  const lines = message.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket from the web form");
  await expect(lines.nth(2)).toContainText("Priya Shah made the ticket from a held message");
  await expect(rows).toHaveText([row("Refund for order 1042"), row("Cheap watches")]);
  await expect.poll(async () => (await emailsToTom()).map((m) => m.subject).at(-1)).toBe("Where is my parcel [#2]");
  await customer.goto(links[1]);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();

  // Delete, from the row: gone at once with no dialog, the open ticket stays, and Tom's link no longer works.
  await rows.filter({ hasText: "Cheap watches" }).getByRole("button", { name: "Delete" }).click();
  await expect(rows).toHaveText([row("Refund for order 1042")]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(title).toHaveText("Where is my parcel");
  await expect(inbox.getByRole("group", { name: "Held" })).toBeFocused();
  await customer.goto(links[0]);
  await expect(heading).toHaveText("This link no longer works");

  // On a phone in dark mode the open message fills the screen; one Tom confirms meanwhile opens its ticket instead.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(statusButton).toHaveText("Status: Held");
  await rows.getByRole("link").click();
  await expect(title).toHaveText("Refund for order 1042");
  const refund = page.getByRole("region", { name: "Refund for order 1042" });
  const make = (await refund.getByRole("button", { name: "Make a ticket" }).boundingBox())!;
  expect(make.height).toBe(44);
  expect(make.width).toBeGreaterThan(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await customer.goto(links[2]);
  await expect(customer.getByText(/^Your reference is #3\./)).toBeVisible();
  await refund.getByRole("button", { name: "Delete" }).click();
  await expect(refund.getByText(/^#3 · created .+ from the web form$/)).toBeVisible();
  await expect(refund.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await inbox.getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton).toHaveText("Status: All");
  await expect(rows).toHaveCount(3);
  await context.close();
});

test("choosing another status while a held message is open leaves it and shows that list", { tag: "@TC-968" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const email = `leave-held-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // Tom sends a request and doesn't open its link.
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto(`${site(subdomain)}/contact`);
  await customer.getByLabel("First name").fill("Tom");
  await customer.getByLabel("Surname").fill("Baker");
  await customer.getByLabel("Email").fill(`tom-${email}`);
  await customer.getByLabel("Subject").fill("Where is my parcel");
  await customer.getByLabel("Message").fill("It was due on Monday.");
  await customer.getByLabel("I'm not a robot").check();
  await customer.getByRole("button", { name: "Send request" }).click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  await context.close();

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const title = page.getByRole("heading", { level: 1 });
  await openHere(page, "/inbox");
  await statusButton.click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: "Held", exact: true }).click();
  await inbox.getByRole("link", { name: /Where is my parcel/ }).click();
  await expect(title).toHaveText("Where is my parcel");
  await expect(statusButton).toHaveText("Status: Held");

  await statusButton.click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: "New", exact: true }).click();
  await expect(page).toHaveURL(/\/inbox\?status=new$/);
  await expect(statusButton).toHaveText("Status: New");
  await expect(inbox.getByRole("link", { name: new RegExp(sampleSubject) })).toBeVisible();
  await expect(title).toHaveText("Inbox");
  await expect(page.getByRole("region", { name: "No ticket open" })).toBeVisible();
});

test("an email to the built-in address becomes a ticket, and its sender gets one receipt", { tag: "@TC-148-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `mail-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The test page stands in for the mail service: what it sends is handled as a real email.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const outcome = mail.getByRole("status");
  const send = mail.getByRole("button", { name: "Send", exact: true });
  await mail.goto("/test-email");
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Subject").fill("Where is my parcel");
  await mail.getByLabel("Message", { exact: true }).fill("It was due on Monday.\nIs it lost?");
  await send.click();
  await expect(outcome).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");

  // The ticket says how it came, and its customer is Tom Baker.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await expect(ticket.getByText(/^#2 · created .+ by email$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee")).toHaveValue("");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Tom Baker");
  await expect(lines.nth(0).getByText("It was due on Monday.\nIs it lost?")).toBeVisible();
  await expect(lines.nth(0).getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket by email");

  // The same email again makes nothing, and one to an address no workspace has is dropped: Tom has one receipt.
  await send.click();
  await expect(outcome).toHaveText("Ticket #2 in Smoke Test Co was already made from this email. Nothing new was made or sent.");
  await mail.getByRole("link", { name: "Start a new email" }).click();
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(`${subdomain}-x@mail.chatnow.help`);
  await send.click();
  await expect(outcome).toContainText("Dropped");
  await page.reload();
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toHaveCount(1);
  await expect.poll(async () => (await emailsToTom()).length).toBe(1);
  expect((await emailsToTom())[0]).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Re: Where is my parcel [#2]",
  });
  await context.close();
});

test("a reply by email joins its ticket and reopens it, and someone else's makes their own", { tag: "@TC-149-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `reply-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const sam = `sam-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  /** Sends an email in from the test page, which stands in for the mail service, and gives what became of it. */
  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; subject: string; message: string; inReplyTo?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(values.subject);
    await mail.getByLabel("Message", { exact: true }).fill(values.message);
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    return mail.getByRole("status");
  };
  const quoted = "\n\nOn Thu, 24 Dec 2026 at 10:02, Smoke Test Co Support <smoke@mail.chatnow.help> wrote:\n\n> Is this the right address?";

  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday." })).toContainText("Ticket #2 made");

  // Priya replies, which leaves the ticket Pending.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(status).toHaveValue("pending");

  // Tom's answer joins it, whatever its subject: only what is new, and the ticket is Open again.
  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Hello again", message: `Yes, it is.${quoted}`, inReplyTo: "2" })).toHaveText(
    "Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.",
  );
  await page.reload();
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(4)).toContainText("Tom Baker");
  await expect(lines.nth(4).getByText("Yes, it is.", { exact: true })).toBeVisible();
  await expect(lines.nth(4).getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.nth(5)).toContainText("Tom Baker replied, so status changed from Pending to Open");
  await expect(status).toHaveValue("open");
  await expect(list.getByRole("listitem").first()).toContainText("#2 · Tom Baker");

  // Sam's answer to the same email is a ticket of Sam's own, which leads to the first.
  await expect(await sendIn({ from: `Sam Lee <${sam}>`, subject: "Re: Where is my parcel [#2]", message: `I can answer that.${quoted}`, inReplyTo: "2" })).toContainText(
    "Ticket #3 made in Smoke Test Co.",
  );
  await page.reload();
  await expect(lines).toHaveCount(6);
  await list.getByRole("listitem").filter({ hasText: "#3 · Sam Lee" }).getByRole("link").click();
  await expect(ticket.getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0).getByText("I can answer that.", { exact: true })).toBeVisible();
  await expect(lines.nth(2)).toContainText("Sam Lee sent this in reply to ticket #2");
  await lines.nth(2).getByRole("link", { name: "#2" }).click();
  await expect(ticket.getByText(/^#2 · created .+ by email$/)).toBeVisible();
  await expect(lines).toHaveCount(6);
  await context.close();
});

// Held emails (#150): what a machine or the business itself sends waits in Held, and nothing is sent back.
test("automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket", { tag: "@TC-150-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `held-mail-${Date.now()}@example.com`;
  const tom = `tom-away-${Date.now()}@example.com`;
  const loop = `loop-${Date.now()}@example.com`;
  const emailsTo = async (to: string) => (await readCapturedEmails()).filter((m) => m.to === to).length;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  /** Sends an email in from the test page, which stands in for the mail service, and gives what became of it. */
  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; subject: string; message?: string; inReplyTo?: string; kind?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(values.subject);
    await mail.getByLabel("Message", { exact: true }).fill(values.message ?? "Hello.");
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByLabel("Kind of email").selectOption({ label: values.kind ?? "Ordinary email" });
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    return mail.getByRole("status");
  };

  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(() => emailsTo(tom)).toBe(1);

  // Priya replies, which leaves the ticket Pending.
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const rows = inbox.getByRole("listitem");
  const parcel = page.getByRole("region", { name: "Where is my parcel" });
  const lines = parcel.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await page.reload();
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = parcel.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(lines).toHaveCount(4);
  const [sentToTom, sentToPriya] = [await emailsTo(tom), await emailsTo(email)];

  // An out-of-office answer, delivered twice, a failure notice and Priya's own email are held.
  const away = { from: `Tom Baker <${tom}>`, subject: "Out of office", message: "I am away until Monday.", inReplyTo: "2", kind: "Automatic reply" };
  await expect(await sendIn(away)).toHaveText("Held in Smoke Test Co: Automatic reply. Nothing was sent.");
  await mail.getByRole("button", { name: "Send", exact: true }).click();
  await expect(mail.getByRole("status")).toHaveText("Already held in Smoke Test Co from this email: Automatic reply. Nothing new was held or sent.");
  await expect(await sendIn({ from: "Mail Delivery <mailer-daemon@example.com>", subject: "Undelivered mail", kind: "Delivery failure notice" })).toHaveText(
    "Held in Smoke Test Co: Delivery failure notice. Nothing was sent.",
  );
  await expect(await sendIn({ from: email, subject: "A note to myself" })).toHaveText("Held in Smoke Test Co: From a staff member. Nothing was sent.");

  // The ticket has nothing new; the three wait in Held, the newest first.
  await page.reload();
  await expect(lines).toHaveCount(4);
  await expect(parcel.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await inbox.getByRole("button", { name: /^Status: / }).click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: "Held" }).click();
  const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
  const row = (subject: string, sender: string, reason: string) =>
    new RegExp(`^${subject}${time}${sender}${reason}Deleted for good in 14 daysMake a ticketDelete$`);
  await expect(rows).toHaveText([
    row("A note to myself", email, "From a staff member"),
    row("Undelivered mail", "Mail Delivery · mailer-daemon@example.com", "Delivery failure notice"),
    row("Out of office", `Tom Baker · ${tom}`, "Automatic reply"),
  ]);

  // Let through, Tom's joins the ticket it answers and reopens it.
  await rows.filter({ hasText: "Out of office" }).getByRole("link").click();
  const message = page.getByRole("region", { name: "Out of office" });
  await expect(message.getByText("Automatic reply · Deleted for good in 14 days")).toBeVisible();
  await expect(message.getByText("I am away until Monday.")).toBeVisible();
  await expect(message.getByText("By email", { exact: true })).toBeVisible();
  await message.getByRole("button", { name: "Make a ticket" }).click();
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(4)).toContainText("I am away until Monday.");
  await expect(lines.nth(5)).toContainText("Tom Baker replied, so status changed from Pending to Open");

  // Priya's own becomes a ticket of its own, which says who made it.
  await rows.filter({ hasText: "A note to myself" }).getByRole("button", { name: "Make a ticket" }).click();
  const note = page.getByRole("region", { name: "A note to myself" });
  await expect(note.getByText(/^#3 · created .+ by email$/)).toBeVisible();
  const noteLines = note.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(noteLines).toHaveCount(3);
  await expect(noteLines.nth(2)).toContainText("Priya Shah made the ticket from a held message");
  await expect(rows).toHaveCount(1);

  // The 21st email from one sender within the hour is held.
  for (let number = 4; number <= 23; number++) {
    await expect(await sendIn({ from: `Loop <${loop}>`, subject: "Loop" })).toContainText(`Ticket #${number} made`);
  }
  await expect(await sendIn({ from: `Loop <${loop}>`, subject: "Loop" })).toHaveText("Held in Smoke Test Co: Too many emails from this sender. Nothing was sent.");
  // The 20 receipts are the last emails: nothing went to anyone whose email was held.
  await expect.poll(() => emailsTo(loop)).toBe(20);
  expect([await emailsTo(tom), await emailsTo(email), await emailsTo("mailer-daemon@example.com")]).toEqual([sentToTom, sentToPriya, 0]);
  await context.close();
});

// A bounce (#151): staff see it on the reply, and the ticket comes back, with the ticket left open on screen.
test("a reply that couldn't be delivered says so and reopens the ticket, without a reload", { tag: "@TC-151-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `bounce-${Date.now()}@example.com`;
  const tom = `tom-bounce-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  const bounceLastReply = async (number: string) => {
    await mail.goto("/test-email");
    await mail.getByLabel("Workspace's address").fill(address);
    await mail.getByLabel("Bounce the last reply on ticket #").fill(number);
    await mail.getByRole("button", { name: "Bounce", exact: true }).click();
    return mail.getByRole("status");
  };
  await mail.goto("/test-email");
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(address);
  await mail.getByLabel("Subject").fill("Where is my parcel");
  await mail.getByRole("button", { name: "Send", exact: true }).click();
  await expect(mail.getByRole("status")).toContainText("Ticket #2 made");
  await expect(await bounceLastReply("2")).toHaveText("Nothing bounced: that workspace has no such ticket, or no reply on it was emailed.");

  // Two replies; the ticket is left Pending.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  for (const [text, line] of [["Is this the right address?", 2], ["Are you there?", 4]] as const) {
    await composer.getByLabel("Your reply").fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(lines.nth(line)).toContainText(text);
    await expect(lines.nth(line)).toContainText(`Emailed to ${tom}`);
  }
  await expect(lines).toHaveCount(5);
  await expect(status).toHaveValue("pending");
  // What is being typed stays when the news comes.
  await composer.getByLabel("Your reply").fill("One more thing");

  // The second bounces: its mark, the status and the history change by themselves, and a screen reader hears it.
  const words = "A reply couldn't be delivered, so status changed from Pending to Open";
  await expect(await bounceLastReply("2")).toHaveText(`The last reply on ticket #2 in Smoke Test Co couldn't be delivered to ${tom}.`);
  await expect(lines.nth(4)).toContainText(`Couldn't be delivered to ${tom}`, { timeout: 75_000 });
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(5)).toContainText(words);
  await expect(ticket.getByRole("status").filter({ hasText: words })).toHaveCount(1);
  await expect(status).toHaveValue("open");
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  await expect(composer.getByLabel("Your reply")).toHaveValue("One more thing");
  await expect(list.getByRole("listitem").filter({ hasText: "#2 · Tom Baker" })).toContainText("Open");

  // The same bounce again changes nothing.
  await expect(await bounceLastReply("2")).toHaveText("The last reply on ticket #2 in Smoke Test Co had already bounced. Nothing changed.");
  await page.reload();
  await expect(lines).toHaveCount(6);
  await context.close();
});

// The mail service's verdicts (#189): an email with a virus, or that looks like spam, waits in Held until the owner lets it through.
test("an email that may contain a virus and one that looks like spam are held, and each can be made a ticket", { tag: "@TC-189-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `verdicts-${Date.now()}@example.com`;
  const tom = `tom-verdicts-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext();
  const mail = await context.newPage();
  for (const [subject, kind] of [["Your invoice", "May contain a virus"], ["Cheap watches", "Looks like spam"]]) {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Message", { exact: true }).fill("Please have a look.");
    await mail.getByLabel("Kind of email").selectOption({ label: kind });
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    await expect(mail.getByRole("status")).toHaveText(`Held in Smoke Test Co: ${kind}. Nothing was sent.`);
  }
  await context.close();

  // Both wait in Held with their reasons, the newest first.
  await openHere(page, "/inbox?status=held");
  const rows = page.getByRole("region", { name: "Inbox", exact: true }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(/^Cheap watches.*Looks like spamDeleted for good in 14 days/);
  await expect(rows.nth(1)).toContainText(/^Your invoice.*May contain a virusDeleted for good in 14 days/);

  // Make a ticket recovers each, and its sender is sent nothing.
  for (const [subject, number] of [["Your invoice", 2], ["Cheap watches", 3]] as const) {
    await rows.filter({ hasText: subject }).getByRole("button", { name: "Make a ticket" }).click();
    await expect(page.getByRole("region", { name: subject }).getByText(new RegExp(`^#${number} · created .+ by email$`))).toBeVisible();
  }
  await expect(rows).toHaveCount(0);
  expect((await readCapturedEmails()).filter((m) => m.to === tom)).toHaveLength(0);
});

// A bounce (#190) of the last reply on a solved ticket of a UK workspace: only that ticket comes back.
test("a reply on a solved ticket that bounces brings that ticket back to Open and names the address, and no other ticket changes", { tag: "@TC-190-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `failed-${Date.now()}@example.com`;
  const customerOf = (name: string) => `${name}-failed-${Date.now()}@example.com`;
  const [tom, ana] = [customerOf("tom"), customerOf("ana")];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email, password, "UK (London)");
  await verify(page, await linkFor(email));

  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  for (const [from, subject, number] of [[tom, "Where is my parcel", 2], [ana, "Wrong size", 3]] as const) {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(from);
    await mail.getByLabel("To", { exact: true }).fill(address);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    await expect(mail.getByRole("status")).toContainText(`Ticket #${number} made`);
  }

  // A reply on each leaves it Solved.
  for (const [subject, to] of [["Where is my parcel", tom], ["Wrong size", ana]]) {
    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
    const ticket = page.getByRole("region", { name: subject });
    await ticket.getByLabel("Your reply").fill("It's sorted.");
    await ticket.getByLabel("Then set status to").selectOption("Solved");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${to}`);
    await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("solved");
  }

  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(address);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Bounce", exact: true }).click();
  await expect(mail.getByRole("status")).toHaveText(`The last reply on ticket #2 in Smoke Test Co couldn't be delivered to ${tom}.`);
  await context.close();

  // Only the first is back in the inbox, which shows no solved ticket.
  await openHere(page, "/inbox");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Wrong size/ })).toHaveCount(0);
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const back = page.getByRole("region", { name: "Where is my parcel" });
  await expect(back.getByLabel("Status", { exact: true })).toHaveValue("open");
  const conversation = back.getByRole("list", { name: "Conversation" });
  await expect(conversation).toContainText(`Couldn't be delivered to ${tom}`);
  await expect(conversation).toContainText("A reply couldn't be delivered, so status changed from Solved to Open");
});

// Amazon is tried out on previews only (#191): with MAIL_SERVICE empty, as on the live site and here, email comes in and
// goes out at the one address, and Amazon's regional addresses reach nobody.
test("while Resend is in use, a UK and an EU workspace each receive and answer at their one address, and not at Amazon's regional one", { tag: "@TC-191-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const context = await browser.newContext();
  const mail = await context.newPage();
  for (const [region, label] of [["uk", "UK (London)"], ["eu", "EU (Frankfurt)"]] as const) {
    const email = `one-address-${region}-${Date.now()}@example.com`;
    const tom = `tom-one-address-${region}-${Date.now()}@example.com`;
    const subdomain = await signUp(page, email, password, label);
    await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co
    const address = `${subdomain}@mail.chatnow.help`;
    const send = async (to: string, message: string, inReplyTo = "") => {
      await mail.goto("/test-email");
      await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
      await mail.getByLabel("To", { exact: true }).fill(to);
      await mail.getByLabel("Subject").fill("Where is my parcel");
      await mail.getByLabel("Message", { exact: true }).fill(message);
      await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
      await mail.getByRole("button", { name: "Send", exact: true }).click();
    };
    const outcome = mail.getByRole("status");

    // Amazon's address for the workspace is nobody's; its own makes a ticket.
    await send(`${subdomain}@${region}.mail.chatnow.help`, "It was due on Monday.");
    await expect(outcome).toHaveText("Dropped: no workspace has that address, or From has no email address. Nothing was made or sent.");
    await send(address, "It was due on Monday.");
    await expect(outcome).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
    const sent = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
    await expect.poll(async () => (await sent()).length).toBe(1);

    // The reply goes out from the same address, and the customer's answer to it joins the ticket.
    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
    const ticket = page.getByRole("region", { name: "Where is my parcel" });
    await ticket.getByLabel("Your reply").fill("It's on its way.");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
    const from = `Smoke Test Co Support <${address}>`;
    expect(await sent()).toMatchObject([
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("Your reference is #2.") },
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("It's on its way.") },
    ]);
    await send(address, "Thank you, it came.", "2");
    await expect(outcome).toHaveText("Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.");
    await page.reload();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText("Thank you, it came.");
  }
  await context.close();
});

// CCs by email (#193): who an email copies in, and what they write back.
test("people copied in on an email become CCs, and a CC's reply joins the ticket with their tag and reopens it", { tag: "@TC-193-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const now = Date.now();
  const email = `cc-mail-${now}@example.com`;
  const [tom, sam, ana, lee] = ["tom", "sam", "ana", "lee"].map((name) => `${name}-cc-mail-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; to?: string; cc?: string; message: string; inReplyTo?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill([`${subdomain}@mail.chatnow.help`, ...(values.to ? [values.to] : [])].join(", "));
    await mail.getByLabel("Cc", { exact: true }).fill(values.cc ?? "");
    await mail.getByLabel("Subject").fill("Where is my parcel");
    await mail.getByLabel("Message", { exact: true }).fill(values.message);
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    return mail.getByRole("status");
  };

  // Sam and Ana become CCs; the helpdesk's own address and Priya, who is staff, don't.
  await expect(
    await sendIn({ from: `Tom Baker <${tom}>`, cc: `Sam Lee <${sam}>, Ana Diaz <${ana}>, Priya Shah <${email}>`, message: "It was due on Monday." }),
  ).toContainText("Ticket #2 made");
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz"]);
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(2)).toContainText("Tom Baker copied in Sam Lee and Ana Diaz");
  await expect(lines.nth(0).getByText("CC", { exact: true })).toHaveCount(0);

  // The reply goes to all three, and leaves the ticket Pending.
  const toasts = toastsOn(page);
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 2 CCs`);
  await expect(status).toHaveValue("pending");

  // Sam answers, and copies in Lee.
  const before = (await readCapturedEmails()).length;
  await expect(await sendIn({ from: `Sam Lee <${sam}>`, to: tom, cc: `Lee Wong <${lee}>`, message: "I can answer that.", inReplyTo: "2" })).toHaveText(
    "Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.",
  );
  await page.reload();
  await expect(status).toHaveValue("open");
  const samsMessage = lines.filter({ hasText: "I can answer that." });
  await expect(samsMessage.getByText("Sam Lee", { exact: true })).toBeVisible();
  await expect(samsMessage.getByText("CC", { exact: true })).toBeVisible();
  await expect(samsMessage.getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.filter({ hasText: "Sam Lee replied, so status changed from Pending to Open" })).toBeVisible();
  await expect(lines.filter({ hasText: "Sam Lee copied in Lee Wong" })).toBeVisible();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz", "Lee Wong"]);
  expect((await readCapturedEmails()).length).toBe(before);

  // Taken off by Priya, Lee isn't brought back by an email.
  await composer.getByRole("button", { name: "Remove Lee Wong from the CCs" }).click();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz"]);
  // Ten more people: 8 fit, and the history names the other two.
  const others = Array.from({ length: 10 }, (_, i) => `Person ${i + 1} <p${i + 1}-${now}@example.com>`);
  await expect(await sendIn({ from: `Tom Baker <${tom}>`, cc: [`Lee Wong <${lee}>`, ...others].join(", "), message: "Adding everyone.", inReplyTo: "2" })).toContainText("Reply added");
  await page.reload();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz", ...Array.from({ length: 8 }, (_, i) => `Person ${i + 1}`)]);
  for (const name of ["Person 9", "Person 10"]) {
    await expect(lines.filter({ hasText: `${name} wasn't added as a CC: a ticket can have at most 10` })).toBeVisible();
  }
  await context.close();
});

// Files on a customer's email (#198): on their message, on a reply by email, and on a held email that becomes a ticket.
test("files on a customer's email are on their message, one of another type is left out, and a held email keeps its files", { tag: "@TC-198-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `email-files-${Date.now()}@example.com`;
  const tom = `tom-email-files-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const photo = { name: "lid-photo.png", mimeType: "image/png", buffer: pixel };
  const invoice = { name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${"x".repeat(300 * 1024)}`) };
  const zip = { name: "order.zip", mimeType: "application/zip", buffer: Buffer.from("PK\x03\x04 order") };
  const leftOut = "Left out: order.zip (that type of file isn't allowed)";

  const context = await browser.newContext();
  const mail = await context.newPage();
  const send = async (subject: string, files: (typeof photo)[], { inReplyTo = "", kind = "Ordinary email" } = {}) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Files").setInputFiles(files);
    await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
    await mail.getByLabel("Kind of email").selectOption({ label: kind });
    await mail.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("Broken lid", [photo, zip]);
  await expect(mail.getByRole("status")).toContainText("Ticket #2 made");
  await send("Re: Broken lid", [invoice], { inReplyTo: "2" });
  await expect(mail.getByRole("status")).toContainText("Reply added to ticket #2");
  await send("Your invoice", [photo, invoice, zip], { kind: "May contain a virus" });
  await expect(mail.getByRole("status")).toContainText("Held in Smoke Test Co: May contain a virus.");
  await context.close();

  // Each message has its own email's files.
  await openHere(page, "/inbox");
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Broken lid/ }).click();
  const ticket = page.getByRole("region", { name: "Broken lid" });
  const messages = ticket.getByRole("list", { name: "Conversation" }).locator(":scope > li");
  const [first, reply] = [messages.filter({ hasText: leftOut }), messages.filter({ hasText: "300 KB" })];
  await expect(first.getByRole("img", { name: "lid-photo.png" })).toBeVisible();
  await expect(first.getByRole("link", { name: "invoice.pdf" })).toHaveCount(0);
  await expect(reply.getByRole("link", { name: "invoice.pdf" })).toBeVisible();
  await expect(reply.getByText("Left out")).toHaveCount(0);
  await expect(ticket.getByRole("button", { name: "Files (2)" })).toBeVisible();

  // The held one names its files and opens none, until it is a ticket.
  await openHere(page, "/inbox?status=held");
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Your invoice/ }).click();
  const held = page.getByRole("region", { name: "Your invoice" });
  await expect(held.getByText("2 files: lid-photo.png (1 KB), invoice.pdf (300 KB). Make a ticket to open them.")).toBeVisible();
  await expect(held.getByText(leftOut)).toBeVisible();
  await expect(held.getByRole("link", { name: "invoice.pdf" })).toHaveCount(0);
  await held.getByRole("button", { name: "Make a ticket" }).click();
  await expect(held.getByRole("button", { name: "Files (2)" })).toBeVisible();
  await expect(held.getByRole("img", { name: "lid-photo.png" })).toBeVisible();
  await expect(held.getByText(leftOut)).toBeVisible();
  const downloading = page.waitForEvent("download");
  await held.getByRole("link", { name: "invoice.pdf" }).click();
  expect((await downloading).suggestedFilename()).toBe("invoice.pdf");
});
