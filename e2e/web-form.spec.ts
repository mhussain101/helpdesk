// A business's own page and its web form, as its customers use them.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import { expectCountryShown, linkFor, sampleSubject, signIn, signUp, site, verify } from "./helpers";

test("a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff", { tag: "@TC-141-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `page-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const visitor = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  const noHelpdesk = visitor.getByRole("heading", { level: 1, name: "There's no helpdesk at this address" });

  // Until the sign-up is verified there is nothing at its subdomain, as at one nobody has.
  for (const name of [subdomain, `nobody-${Date.now()}`]) {
    await visitor.goto(site(name));
    await expect(noHelpdesk).toBeVisible();
  }

  // Its signed-in owner still gets the inbox.
  await verify(page, await linkFor(email));
  await page.goto(site(subdomain));
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);

  // A signed-out visitor gets the business's page, with the business and not ChatNow in the browser tab.
  await visitor.goto(site(subdomain));
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Smoke Test Co");
  await expect(visitor).toHaveTitle("Smoke Test Co");
  await expect(visitor.getByText("How can we help?", { exact: true })).toBeVisible();
  const contact = visitor.getByRole("link", { name: "Contact us" });
  await expect(contact).toHaveAttribute("href", "/contact");
  await expect(visitor.getByRole("contentinfo")).toHaveText("Powered by ChatNow");
  await expect(visitor.getByRole("contentinfo").getByRole("link", { name: "ChatNow" })).toHaveAttribute("href", "http://localhost:3000");

  // Dark mode, and 320 px wide (what 200% zoom leaves of a 640 px window): everything fits, nothing scrolls sideways.
  await expect(visitor.locator("body")).toHaveCSS("background-color", "rgb(18, 16, 25)");
  await visitor.setViewportSize({ width: 320, height: 640 });
  const signInLink = visitor.getByRole("link", { name: "Sign in" });
  for (const control of [signInLink, contact]) await expect(control).toBeInViewport({ ratio: 1 });
  expect((await signInLink.boundingBox())!.height).toBe(44);
  const chatNow = visitor.getByRole("contentinfo").getByRole("link", { name: "ChatNow" });
  expect((await chatNow.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // "Sign in" is the staff sign-in page, which leads to the inbox.
  await signInLink.click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);

  // ChatNow's own address still opens its landing page.
  await visitor.goto("/");
  await expect(visitor.getByRole("link", { name: "Create your helpdesk" })).toBeVisible();
  await expect(visitor).toHaveTitle("ChatNow");
});

test("a customer sends a request on the web form, confirms it by email, and it arrives as a ticket with a receipt", { tag: "@TC-144-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `form-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The customer: 320 px wide, in dark mode.
  const context = await browser.newContext({ colorScheme: "dark", viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  const heading = customer.getByRole("heading", { level: 1 });
  const fits = async () => expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await customer.goto(site(subdomain));
  await customer.getByRole("link", { name: "Contact us" }).click();
  await expect(heading).toHaveText("Contact Smoke Test Co");
  await expect(customer).toHaveTitle("Contact Smoke Test Co");
  await expect(customer.locator("body")).toHaveCSS("background-color", "rgb(18, 16, 25)");
  await fits();

  // Every missing field says so under itself, with focus on the first; what is typed stays.
  const field = (label: string) => customer.getByLabel(label, { exact: true });
  const send = customer.getByRole("button", { name: "Send request" });
  await send.click();
  for (const error of [
    "Enter your first name",
    "Enter your surname",
    "Enter a valid email address",
    "Enter a subject",
    "Enter a message",
    "Tick the box to show you're not a robot",
  ]) {
    await expect(customer.getByText(error, { exact: true })).toBeVisible();
  }
  await expect(field("First name")).toBeFocused();
  await field("First name").fill("Tom");
  await field("Surname").fill("B".repeat(51));
  await field("Email").fill(tom);
  await field("Subject").fill("s".repeat(251));
  await field("Message").fill("It was due on Monday.\nIs it lost?");
  await send.click();
  await expect(customer.getByText("Use 50 characters or fewer")).toBeVisible();
  await expect(customer.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(field("Surname")).toBeFocused();
  await expect(field("Message")).toHaveValue("It was due on Monday.\nIs it lost?");
  await field("Surname").fill("Baker");
  await field("Subject").fill("Where is my parcel");

  // A reload keeps it all; another tab doesn't have it.
  await customer.reload();
  await expect(field("Surname")).toHaveValue("Baker");
  await expect(field("Message")).toHaveValue("It was due on Monday.\nIs it lost?");
  const otherTab = await context.newPage();
  await otherTab.goto(`${site(subdomain)}/contact`);
  await expect(otherTab.getByLabel("First name")).toHaveValue("");
  await otherTab.close();

  // Sent: one confirm email and no ticket yet, and the form is empty again.
  await customer.getByLabel("I'm not a robot").check();
  await send.click();
  await expect(heading).toHaveText("Check your email to send your request");
  await expect(customer).toHaveTitle("Check your email · Smoke Test Co");
  await expect(customer.getByText(`We sent a link to ${tom}. Your request is sent when you open it. The link works for 7 days.`)).toBeVisible();
  await fits();
  expect((await emailsToTom()).map((m) => m.subject)).toEqual(["Confirm your request to Smoke Test Co Support"]);
  await customer.goBack();
  await expect(send).toBeVisible();
  await expect(field("First name")).toHaveValue("");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await page.reload();
  await expect(list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toHaveCount(0);

  // The link sends it, once; opened again it says so, and a made-up one doesn't work.
  const link = await linkFor(tom);
  await customer.goto(link);
  await expect(heading).toHaveText("Request sent");
  await expect(customer).toHaveTitle("Request sent · Smoke Test Co");
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  await fits();
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await customer.goto(`${site(subdomain)}/contact/confirm?token=made-up`);
  await expect(heading).toHaveText("This link no longer works");
  await expect(customer).toHaveTitle("This link no longer works · Smoke Test Co");
  await customer.getByRole("link", { name: "Contact us" }).click();
  await expect(heading).toHaveText("Contact Smoke Test Co");
  await expect.poll(async () => (await emailsToTom()).length).toBe(2);
  expect((await emailsToTom())[1]).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Where is my parcel [#2]",
  });

  // The ticket says how it came, and its customer is Tom Baker.
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await expect(ticket.getByText(/^#2 · created .+ from the web form$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Assignee")).toHaveValue("");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Tom Baker");
  await expect(lines.nth(0)).toContainText("From the web form");
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket from the web form");
  await context.close();
});

test("a web form request made while email is down is kept, and its sender is told the link comes later", { tag: "@TC-144-04" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `form-down-${Date.now()}@example.com`;
  const tom = `tom-down-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto(`${site(subdomain)}/contact`);
  await customer.getByLabel("First name").fill("Tom");
  await customer.getByLabel("Surname").fill("Baker");
  await customer.getByLabel("Email").fill(tom);
  await customer.getByLabel("Subject").fill("Where is my parcel");
  await customer.getByLabel("Message").fill("It was due on Monday.");
  await customer.getByLabel("I'm not a robot").check();
  // Here, the mail service is the folder that takes the emails: locked, it is down.
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await customer.getByRole("button", { name: "Send request" }).click();
    await expect(
      customer.getByText(
        `Our email isn't working right now, so your link to ${tom} may take a day or so to arrive. We've kept your request: you don't need to send it again.`,
      ),
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  expect((await readCapturedEmails()).filter((m) => m.to === tom)).toEqual([]);
  await context.close();
});

test("a customer who confirms a request is asked once for a phone number, which staff then see", { tag: "@TC-146-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-phone-${Date.now()}@example.com`;
  const tom = `tom-phone-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The customer, on a narrow phone, sends a request and opens its link.
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  await customer.goto(`${site(subdomain)}/contact`);
  for (const [label, value] of Object.entries({
    "First name": "Tom",
    Surname: "Baker",
    Email: tom,
    Subject: "Where is my parcel",
    Message: "It was due on Monday.",
  })) {
    await customer.getByLabel(label, { exact: true }).fill(value);
  }
  await customer.getByLabel("I'm not a robot").check();
  await customer.getByRole("button", { name: "Send request" }).click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  const link = await linkFor(tom);
  await customer.goto(link);
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  const card = customer.getByRole("heading", { level: 2, name: "One more thing" });
  const number = customer.getByLabel("Number", { exact: true });
  const save = customer.getByRole("button", { name: "Save number" });
  await expect(card).toBeVisible();
  await expect(customer.getByText("In case our emails don't reach you, we'll call or message you instead.")).toBeVisible();
  await expectCountryShown(customer, "GB", "+44");
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // No thanks takes it away, until the link is opened again.
  await customer.getByRole("button", { name: "No thanks" }).click();
  await expect(card).toHaveCount(0);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Request sent");
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toBeVisible();

  // Nothing typed, then a bad number: refused under the field, which keeps it.
  const error = customer.getByText("Enter a valid phone number");
  await save.click();
  await expect(error).toBeVisible();
  await number.fill("123");
  await save.click();
  await expect(number).toHaveValue("123");
  await expect(error).toBeVisible();

  // The same when pressed before the page's scripts have loaded, as on a slow phone: the browser posts the form itself.
  const scripts = /\/_next\/static\/.*\.js/;
  await customer.route(scripts, (route) => route.abort());
  await customer.goto(link);
  await number.fill("456");
  await save.click();
  await expect(error).toBeVisible();
  await expect(number).toHaveValue("456");
  await customer.unroute(scripts);
  await customer.goto(link);

  // A good one is saved, and the page never asks again nor shows it.
  await number.fill("020 7946 0000");
  await save.click();
  await expect(customer.getByRole("status").getByText("Thanks, we've saved your number.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(customer.getByText("7946")).toHaveCount(0);

  // Staff see it beside the ticket and on the customer's page.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(page.getByText("+44 20 7946 0000")).toBeVisible();
  await page.getByRole("link", { name: "Open customer" }).click();
  await expect(page.getByLabel("Number", { exact: true })).toHaveValue("020 7946 0000");
  await context.close();
});

test("the web form turns away bots and floods, and keeps what was typed", { tag: "@TC-145-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-limits-${Date.now()}@example.com`;
  const tom = `tom-limits-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  // Its own internet address: the other tests' sends don't count towards its 10 a minute.
  const ip = `198.19.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const customer = await context.newPage();
  const toCloudflare: string[] = [];
  customer.on("request", (request) => {
    if (request.url().includes("cloudflare")) toCloudflare.push(request.url());
  });
  const heading = customer.getByRole("heading", { level: 1 });
  const box = customer.getByLabel("I'm not a robot");
  const send = customer.getByRole("button", { name: "Send request" });
  const alert = customer.getByRole("main").getByRole("alert");
  const field = (label: string) => customer.getByLabel(label, { exact: true });
  const typed = { "First name": "Tom", Surname: "Baker", Email: tom, Subject: "Where is my parcel", Message: "It was due on Monday." };
  async function fillIn() {
    await customer.goto(`${site(subdomain)}/contact`);
    for (const [label, value] of Object.entries(typed)) await field(label).fill(value);
  }
  async function keptAsTyped() {
    for (const [label, value] of Object.entries(typed)) await expect(field(label)).toHaveValue(value);
  }
  /** Ticks the box, then gives it another token. In that order: on a click React puts the box's own token back. */
  async function tickWith(token: string) {
    await box.check();
    await box.evaluate((input: HTMLInputElement, value) => (input.value = value), token);
  }
  /** Presses Send request, and waits for the server's answer. */
  async function press() {
    const answered = customer.waitForResponse((response) => response.request().method() === "POST");
    await send.click();
    await answered;
  }

  // Not ticked: said under the box, with nothing lost and no reload.
  await fillIn();
  await send.click();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await expect(box).toBeFocused();
  await keptAsTyped();

  // The page's own check bypassed: a made-up token is refused by the server.
  await tickWith("made-up");
  await press(); // the 1st send that counts
  await expect(box).not.toBeChecked();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await keptAsTyped();

  // The check out of reach, as the form reports it when Cloudflare's box can't load: said at the top. Then it works in place.
  await tickWith("box-unreachable");
  await press(); // 2nd
  await expect(alert).toHaveText("We couldn't check you're not a robot. Try again in a moment.");
  await expect(alert).toBeInViewport();
  await keptAsTyped();
  await box.check();
  await press(); // 3rd
  await expect(heading).toHaveText("Check your email to send your request");
  await expect.poll(async () => (await emailsToTom()).length).toBe(1);

  // A bot fills in the trap field: it sees the same page, and nothing is sent.
  await fillIn();
  await customer.locator('input[name="topic"]').evaluate((input: HTMLInputElement) => (input.value = "Cheap pills"));
  await box.check();
  await send.click(); // doesn't count
  await expect(heading).toHaveText("Check your email to send your request");
  expect(await emailsToTom()).toHaveLength(1);

  // The 4th request to one address looks the same, with no email.
  for (const emails of [2, 3, 3]) {
    await fillIn();
    await box.check();
    await send.click(); // 4th to 6th
    await expect(heading).toHaveText("Check your email to send your request");
    await expect(customer.getByText(`We sent a link to ${tom}. Your request is sent when you open it. The link works for 7 days.`)).toBeVisible();
    expect(await emailsToTom()).toHaveLength(emails);
  }

  // The 11th send in a minute from one internet address is refused, whatever the box says.
  await fillIn();
  for (let n = 7; n <= 11; n++) {
    await tickWith("made-up");
    await press();
    await expect(box).not.toBeChecked();
  }
  await expect(alert).toHaveText("There are too many people trying to send us a message from your location. Try again in a minute.");
  await keptAsTyped();
  expect(await emailsToTom()).toHaveLength(3);
  expect(toCloudflare).toEqual([]);
  await context.close();
});

// Files (#199): chosen on the form, uploaded only once it is sent and the bot check has passed, and on the ticket once confirmed.
test("a customer adds files to a web form request, which reach the store only once the bot check has passed, and then the ticket", { tag: "@TC-199-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-files-${Date.now()}@example.com`;
  const tom = `tom-files-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // A real picture of one pixel, so that the browser can draw it.
  const buffer = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const picture = (name: string) => ({ name, mimeType: "image/png", buffer });
  const zip = { name: "order.zip", mimeType: "application/zip", buffer: Buffer.from("PK\x03\x04 order") };
  const video = (name: string) => ({ name, mimeType: "video/mp4", buffer: Buffer.alloc(11 * 1024 * 1024) });

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await context.newPage();
  const uploads: string[] = [];
  customer.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/file-store")) uploads.push(request.url());
  });
  await customer.goto(`${site(subdomain)}/contact`);
  for (const [label, value] of Object.entries({ "First name": "Tom", Surname: "Baker", Email: tom, Subject: "Broken lid", Message: "The lid is broken." })) {
    await customer.getByLabel(label, { exact: true }).fill(value);
  }
  const choose = customer.getByRole("button", { name: "Choose files" });
  const chooser = customer.locator('input[type="file"]');
  const send = customer.getByRole("button", { name: "Send request" });
  const remove = (name: string) => customer.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
  const chosen = customer.getByRole("list", { name: "Files" }).getByRole("listitem");
  const box = customer.getByLabel("I'm not a robot");
  await expect(customer.getByText("Up to 5 files, 20 MB in total. Photos, videos, PDFs and documents.")).toBeVisible();

  // Each error shows as the files are chosen, stops the send, and goes with the file.
  const wrongType = customer.getByText("order.zip can't be sent: that type of file isn't allowed");
  await chooser.setInputFiles([picture("lid.png"), zip]);
  await expect(wrongType).toBeVisible();
  await box.check();
  await send.click();
  await expect(choose).toBeFocused();
  await remove("order.zip");
  await expect(wrongType).toHaveCount(0);
  await expect(choose).toBeFocused();
  const tooMany = customer.getByText("You can attach at most 5 files", { exact: true });
  await chooser.setInputFiles([1, 2, 3, 4, 5].map((n) => picture(`extra-${n}.png`)));
  await expect(tooMany).toBeVisible();
  for (const n of [1, 2, 3, 4]) await remove(`extra-${n}.png`);
  await expect(tooMany).toHaveCount(0);
  const tooBig = customer.getByText("Your files are over 20 MB in total. Remove one or more.");
  await chooser.setInputFiles([video("one.mp4"), video("two.mp4")]);
  await expect(tooBig).toBeVisible();
  for (const name of ["one.mp4", "two.mp4"]) await remove(name);
  await expect(tooBig).toHaveCount(0);
  await expect(chosen).toHaveCount(2);
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // A bot check that is refused uploads nothing, and keeps the files.
  await box.check();
  await box.evaluate((input: HTMLInputElement) => (input.value = "made-up"));
  await send.click();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await expect(chosen).toHaveCount(2);
  expect(uploads).toEqual([]);

  // An upload that fails says so, and can be tried again.
  await customer.route("**/api/file-store", (route) => route.abort());
  await box.check();
  await send.click();
  await expect(customer.getByText("We couldn't upload your files. Try again.")).toBeVisible();
  await expect(box).not.toBeChecked();
  await customer.unroute("**/api/file-store");

  // So does losing the connection once they are uploaded, just before the request itself goes.
  let sends = 0;
  await customer.route("**/contact", (route) => (route.request().method() === "POST" && ++sends === 2 ? route.abort() : route.continue()));
  await expect(box).not.toBeChecked();
  await box.check();
  await send.click();
  await expect.poll(() => sends).toBe(2);
  await expect(customer.getByText("We couldn't upload your files. Try again.")).toBeVisible();
  await expect(chosen).toHaveCount(2);
  await customer.unroute("**/contact");

  // The button says so throughout: here, while the uploads are held up.
  let letThrough = () => {};
  const heldUp = new Promise<void>((resolve) => (letThrough = resolve));
  await customer.route("**/api/file-store", async (route) => {
    await heldUp;
    await route.continue();
  });
  uploads.length = 0;
  await box.check();
  await send.click();
  await expect.poll(() => uploads.length).toBe(2);
  await expect(customer.getByRole("button", { name: "Sending request" })).toBeVisible();
  await expect(customer.getByRole("button", { name: "Remove lid.png" })).toHaveCount(0);
  letThrough();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  await customer.goBack();
  await expect(send).toBeVisible();
  await expect(chosen).toHaveCount(0);

  // Confirmed, both pictures are on the ticket's first message.
  await customer.goto(await linkFor(tom));
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Broken lid/ }).click();
  const first = page.getByRole("region", { name: "Broken lid" }).getByRole("list", { name: "Conversation" }).locator(":scope > li").first();
  for (const name of ["lid.png", "extra-5.png"]) await expect(first.getByRole("img", { name })).toBeVisible();
  await context.close();
});
