// A business's own page and its web form, as its customers use them.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import {
  anotherOwner, colours, darkColours, expectBusy, expectCountryShown, expectFits, expectNoLightBox, expectNoMessage, expectOneFocusOutline, linkFor, otherBrowser, sampleSubject, shown,
  signIn, signOutFromInbox, signUp, site, tabTo, verify,
} from "./helpers";

// The business's page: area 12 of the test pack, docs/test-scripts/area-12-….md. Its form is #144, further down.
const contactUs = (page: Page) => page.getByRole("link", { name: "Contact us" });
const staffSignIn = (page: Page) => page.getByRole("link", { name: "Sign in" });
const chatNow = (page: Page) => page.getByRole("contentinfo").getByRole("link", { name: "ChatNow" });

/** The page of the business with this name, which its tab gives too. */
async function expectBusinessPage(page: Page, name: string) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page).toHaveTitle(name);
  await expect(shown(page, "How can we help?")).toBeVisible();
}

/** Signs up an owner, and gives their helpdesk's subdomain and a visitor in a browser of their own. */
async function businessAndVisitor(page: Page, browser: Browser) {
  const email = `page-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const visitor = await otherBrowser(browser);
  return { email, subdomain, visitor };
}

test("a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff", {
  tag: ["@TC-1233", "@TC-1234", "@TC-1235", "@TC-1236", "@TC-1237", "@TC-1238", "@TC-1239"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { email, subdomain, visitor } = await businessAndVisitor(page, browser);

  // The page, with the business and not ChatNow at the top.
  await visitor.goto(site(subdomain));
  await expectBusinessPage(visitor, "Smoke Test Co");
  await expect(visitor.locator("body")).toHaveText("Sign in Smoke Test Co How can we help? Contact us Powered by ChatNow", { useInnerText: true });
  await expect(visitor.getByRole("img", { name: "ChatNow" })).toHaveCount(0);
  await expect(visitor.getByText("How can we help?", { exact: true })).toHaveCSS("color", colours.grey);
  await expect(contactUs(visitor)).toHaveCSS("background-color", colours.violet);
  await expect(staffSignIn(visitor)).toHaveCSS("border-top-color", colours.violet);
  await expect(chatNow(visitor)).toHaveCSS("color", colours.violet);
  await expect(chatNow(visitor)).toHaveCSS("text-decoration-line", "underline");
  const signInBox = (await staffSignIn(visitor).boundingBox())!;
  expect(signInBox.x + signInBox.width).toBeGreaterThan(visitor.viewportSize()!.width - 40);
  expect(signInBox.y).toBeLessThan(40);

  // Its form, whose top left leads back.
  await contactUs(visitor).click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/contact`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Contact Smoke Test Co");
  await visitor.getByRole("banner").getByRole("link", { name: "Smoke Test Co" }).click();
  await expectBusinessPage(visitor, "Smoke Test Co");

  // Staff sign in from it. From then on they get their inbox there, until they sign out.
  await staffSignIn(visitor).click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
  await visitor.goto(site(subdomain));
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
  await expect(visitor.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await signOutFromInbox(visitor);
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await visitor.goto(site(subdomain));
  await expectBusinessPage(visitor, "Smoke Test Co");

  // Another helpdesk's staff are visitors here.
  const other = await anotherOwner(browser);
  await other.page.goto(site(other.subdomain));
  await expect(other.page).toHaveURL(`${site(other.subdomain)}/inbox`);
  await other.page.goto(site(subdomain));
  await expect(other.page).toHaveURL(`${site(subdomain)}/`);
  await expectBusinessPage(other.page, "Smoke Test Co");
  await expect(shown(other.page, sampleSubject)).toHaveCount(0);

  await chatNow(visitor).click();
  await expect(visitor).toHaveURL("http://localhost:3000/");
  await expect(visitor).toHaveTitle("ChatNow");
  await expect(visitor.getByRole("link", { name: "Create your helpdesk" })).toBeVisible();
});

test("the business's page shows a new name, however long, and never as HTML", { tag: ["@TC-1240", "@TC-1241", "@TC-1242"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  await page.goto(`${site(subdomain)}/settings/workspace`);
  const rename = async (name: string) => {
    await page.getByRole("textbox", { name: "Workspace name" }).fill(name);
    await page.getByRole("button", { name: "Save changes" }).click();
    // It asks about the sender name first, which follows the workspace's here.
    await page.getByRole("dialog").getByRole("button", { name: "Proceed" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  };
  await visitor.goto(site(subdomain));
  await expectBusinessPage(visitor, "Smoke Test Co");
  await rename("QA Settings Ltd");
  await visitor.reload();
  await expectBusinessPage(visitor, "QA Settings Ltd");

  // The longest name wraps in the narrowest window, also when it is one word.
  await visitor.setViewportSize({ width: 320, height: 640 });
  for (const longest of ["The Extraordinarily Long Named Trading Company of London Ltd", "x".repeat(60)]) {
    await rename(longest);
    await visitor.reload();
    await expectBusinessPage(visitor, longest);
    const title = (await visitor.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(title.x).toBeGreaterThanOrEqual(16);
    expect(title.x + title.width).toBeLessThanOrEqual(304);
    expect((await staffSignIn(visitor).boundingBox())!.y).toBeLessThan(title.y);
    expect((await contactUs(visitor).boundingBox())!.y).toBeGreaterThan(title.y + title.height);
    await expectFits(visitor);
  }

  await rename("<b>QA</b> & Sons");
  await visitor.reload();
  await expectBusinessPage(visitor, "<b>QA</b> & Sons");
  await expect(visitor.getByRole("heading", { level: 1 }).locator("b")).toHaveCount(0);
});

test("there is no helpdesk at an address that nobody has, that is reserved, or whose sign-up isn't finished", { tag: ["@TC-1243", "@TC-1244", "@TC-1245"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const unfinished = await signUp(page, `page-${Date.now()}@example.com`);
  const visitor = await otherBrowser(browser);
  for (const subdomain of [unfinished, "support", `nobody-${Date.now()}`]) {
    await visitor.goto(site(subdomain));
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("There's no helpdesk at this address");
    await expect(visitor).toHaveTitle("No helpdesk here · ChatNow");
    await expect(visitor.getByRole("main").getByRole("img", { name: "ChatNow" })).toBeVisible();
    await expect(visitor.locator("body")).not.toContainText("Smoke Test Co");
    await expect(visitor.getByRole("main").getByRole("link")).toHaveText(["Go to localhost:3000"]);
  }
  await visitor.getByRole("link", { name: "Go to localhost:3000" }).click();
  await expect(visitor).toHaveURL("http://localhost:3000/");
  await expect(visitor.getByRole("link", { name: "Create your helpdesk" })).toBeVisible();
});

test("the business's page follows the device's dark mode, fits 320 px and works with the keyboard alone", { tag: ["@TC-1246", "@TC-1247", "@TC-1248"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  await visitor.emulateMedia({ colorScheme: "dark" });
  await visitor.goto(site(subdomain));
  await expectBusinessPage(visitor, "Smoke Test Co");
  await expect(visitor.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveCSS("color", darkColours.ink);
  await expect(visitor.getByText("How can we help?", { exact: true })).toHaveCSS("color", darkColours.grey);
  await expect(contactUs(visitor)).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(contactUs(visitor)).toHaveCSS("background-color", "rgb(124, 58, 237)");
  for (const violet of [staffSignIn(visitor), chatNow(visitor)]) await expect(violet).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(visitor);

  // 320 px wide is what 200% zoom leaves of a 640 px window: all of it fits, and each link is big enough to press.
  await visitor.setViewportSize({ width: 320, height: 640 });
  for (const link of [staffSignIn(visitor), contactUs(visitor), chatNow(visitor)]) {
    await expect(link).toBeInViewport({ ratio: 1 });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expectFits(visitor);

  await visitor.emulateMedia({ colorScheme: "light" });
  await visitor.setViewportSize({ width: 1280, height: 860 });
  await visitor.reload();
  await expectBusinessPage(visitor, "Smoke Test Co");
  // Nothing else on the page can be a stop.
  await expect(visitor.locator("a, button, input").filter({ visible: true })).toHaveText(["Sign in", "Contact us", "ChatNow"]);
  const stops = [staffSignIn(visitor), contactUs(visitor), chatNow(visitor)];
  for (const link of stops) {
    if (link === stops[0]) await tabTo(link);
    else await visitor.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expectOneFocusOutline(visitor);
  }
  await visitor.keyboard.press("Shift+Tab");
  await expect(contactUs(visitor)).toBeFocused();
  await visitor.keyboard.press("Enter");
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Contact Smoke Test Co");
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

  // Every missing field says so under itself, with focus on the first; what is typed stays. Typing in a field takes its message away.
  const field = (label: string) => customer.getByLabel(label, { exact: true });
  const send = customer.getByRole("button", { name: "Send request" });
  await send.click();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await expect(field("First name")).toBeFocused();
  for (const [label, error, value] of [
    ["First name", "Enter your first name", "Tom"],
    ["Surname", "Enter your surname", "B".repeat(51)],
    ["Email", "Enter a valid email address", tom],
    ["Subject", "Enter a subject", "s".repeat(251)],
    ["Message", "Enter a message", "It was due on Monday.\nIs it lost?"],
  ]) {
    await expect(customer.getByText(error, { exact: true })).toBeVisible();
    await expect(field(label)).toHaveAttribute("aria-invalid", "true");
    await field(label).fill(value);
    await expect(customer.getByText(error, { exact: true })).toHaveCount(0);
    await expect(field(label)).not.toHaveAttribute("aria-invalid");
  }
  await send.click();
  await expect(customer.getByText("Use 50 characters or fewer")).toBeVisible();
  await expect(customer.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(field("Surname")).toBeFocused();
  await expect(field("Message")).toHaveValue("It was due on Monday.\nIs it lost?");
  await field("Surname").fill("Baker");
  await expect(customer.getByText("Use 50 characters or fewer")).toHaveCount(0);
  await expect(customer.getByText("Use 250 characters or fewer")).toBeVisible();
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

  // Nothing typed, then a bad number: refused under the field, which keeps it. The message goes once the number or its country is changed.
  const error = customer.getByText("Enter a valid phone number");
  await save.click();
  await expect(error).toBeVisible();
  await expect(number).toBeFocused();
  await customer.getByLabel("Country").selectOption("DE");
  await expectNoMessage(number, "Enter a valid phone number");
  await save.click();
  await expect(error).toBeVisible();
  await number.fill("123");
  await expectNoMessage(number, "Enter a valid phone number");
  // Waits for the answer: the country went back only with it.
  await expectBusy(customer, new URL(customer.url()).pathname, () => save.click(), "Saving");
  await expect(number).toHaveValue("123");
  await expectCountryShown(customer, "DE", "+49");
  await expect(customer.getByLabel("Country")).toHaveValue("DE");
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
  await customer.getByLabel("Country").selectOption("GB");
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
