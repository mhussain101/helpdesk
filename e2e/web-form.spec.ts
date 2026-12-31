// A business's own page and its web form, as its customers use them.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import {
  addCustomer, anotherOwner, colours, customersList, darkColours, expectBusy, expectCountryShown, expectFieldMessage, expectFieldRefused, expectFits, expectNoLightBox, expectNoMessage,
  expectOneFocusOutline, expectPageSays, expectWhiteCard, freshIp, holdBack, linkFor, linkIn, otherBrowser, sampleSubject, shown, signIn, signOutFromInbox, signUp, site, tabTo, verify,
} from "./helpers";

// The business's page: area 12 of the test pack, docs/test-scripts/area-12-….md. Its form is area 13's, further down.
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

// The web form: area 13, docs/test-scripts/area-13-web-form.md.
const parcel = { "First name": "Tom", Surname: "Baker", Subject: "Where is my parcel", Message: "It was due on Monday.\nIs it lost?" };
type Typed = Partial<typeof parcel & { Email: string }>;

const title = (page: Page) => page.getByRole("heading", { level: 1 });
/** A field of the form. In main, which leaves out an earlier page that Next.js keeps, hidden. */
const formField = (page: Page, label: string) => page.getByRole("main").getByLabel(label, { exact: true });
const robotBox = (page: Page) => page.getByRole("checkbox", { name: "I'm not a robot" });
const sendButton = (page: Page) => page.getByRole("button", { name: "Send request" });
const phoneCard = (page: Page) => page.getByRole("heading", { level: 2, name: "One more thing" });

async function fillIn(page: Page, typed: Typed) {
  for (const [label, value] of Object.entries(typed)) await formField(page, label).fill(value);
}

async function expectTyped(page: Page, typed: Typed) {
  for (const [label, value] of Object.entries(typed)) await expect(formField(page, label)).toHaveValue(value);
}

const nothing = { "First name": "", Surname: "", Email: "", Subject: "", Message: "" };
async function expectEmptyForm(page: Page) {
  await expect(title(page)).toHaveText("Contact Smoke Test Co");
  await expectTyped(page, nothing);
  await expect(robotBox(page)).not.toBeChecked();
}

/** Opens the form and waits until its script runs, which the cursor shows by going to the first bad field: only then does it keep what is typed. */
async function openForm(page: Page, subdomain: string) {
  await page.goto(`${site(subdomain)}/contact`);
  await sendButton(page).click();
  await expect(formField(page, "First name")).toBeFocused();
}

const checkEmail = (email: string) =>
  `Check your email to send your request We sent a link to ${email}. Your request is sent when you open it. The link works for 7 days.`;

/** Sends a request from this email address: Tom Baker's about his parcel, but for what is given. */
async function sendRequest(page: Page, subdomain: string, email: string, typed: Typed = {}) {
  await page.goto(`${site(subdomain)}/contact`);
  await fillIn(page, { ...parcel, Email: email, ...typed });
  await robotBox(page).check();
  await sendButton(page).click();
  await expectPageSays(page, checkEmail(email));
}

const emailsTo = async (address: string) => (await readCapturedEmails()).filter((m) => m.to === address);

/** The link that confirms the request with this subject. */
async function confirmLink(email: string, subject = parcel.Subject) {
  const found = async () => (await emailsTo(email)).find((m) => m.text.includes(`about "${subject}"`));
  await expect.poll(async () => Boolean(await found())).toBe(true);
  return linkIn((await found())!);
}

const inboxList = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });

test("the web form asks for what the business needs, and opens for staff too, but not where there is no helpdesk", { tag: ["@TC-1301", "@TC-1302", "@TC-1303", "@TC-1304"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  // Tall enough for the whole form.
  await visitor.setViewportSize({ width: 1280, height: 1300 });
  await visitor.goto(site(subdomain));
  await contactUs(visitor).click();
  await expect(visitor).toHaveTitle("Contact Smoke Test Co");
  await expectEmptyForm(visitor);
  // "Topic" is the trap for bots, far outside the window.
  await expectPageSays(
    visitor,
    "Contact Smoke Test Co First name Surname Email Subject Message Files (optional) Choose files Up to 5 files, 20 MB in total. Photos, videos, PDFs and documents. Topic I'm not a robot Send request",
  );
  expect((await visitor.getByText("Topic").boundingBox())!.x).toBeLessThan(-1000);
  await expectWhiteCard(visitor);
  await expect(visitor.getByRole("banner").getByRole("link")).toHaveText(["Smoke Test Co", "Sign in"]);
  const choose = visitor.getByRole("button", { name: "Choose files" });
  for (const edged of [staffSignIn(visitor), choose]) await expect(edged).toHaveCSS("border-top-color", colours.violet);
  await expect(sendButton(visitor)).toHaveCSS("background-color", colours.violet);
  await expect(chatNow(visitor)).toBeVisible();
  await expect(visitor.getByRole("img", { name: "ChatNow" })).toHaveCount(0);
  await expect(visitor.locator('[aria-invalid="true"]')).toHaveCount(0);
  const message = formField(visitor, "Message");
  const first = (await message.boundingBox())!;
  expect(first.height).toBeGreaterThan(2 * (await formField(visitor, "Subject").boundingBox())!.height);
  const send = (await sendButton(visitor).boundingBox())!;
  expect(send.width).toBe(first.width);

  // Its corner makes the message box taller, never wider, until the page is opened again.
  await visitor.mouse.move(first.x + first.width - 5, first.y + first.height - 5);
  await visitor.mouse.down();
  await visitor.mouse.move(first.x + first.width + 80, first.y + first.height + 95, { steps: 5 });
  await visitor.mouse.up();
  const pulled = (await message.boundingBox())!;
  expect(pulled.height).toBeGreaterThan(first.height + 50);
  expect(pulled.width).toBe(first.width);
  expect((await sendButton(visitor).boundingBox())!.y).toBeCloseTo(send.y + pulled.height - first.height, 0);
  await visitor.reload();
  await expect.poll(async () => (await message.boundingBox())?.height).toBe(first.height);

  // Staff who are signed in get the form, not their inbox.
  await page.goto(`${site(subdomain)}/contact`);
  await expectEmptyForm(page);
  await expect(page.getByRole("heading", { name: "Inbox" })).toHaveCount(0);

  await visitor.goto(`${site(`nobody-${Date.now()}`)}/contact`);
  await expect(title(visitor)).toHaveText("There's no helpdesk at this address");
  await expect(visitor.getByRole("main").getByRole("link")).toHaveText(["Go to localhost:3000"]);
  await expect(visitor.getByRole("textbox")).toHaveCount(0);
});

test("the web form refuses each bad field under itself, with the cursor in the first, and keeps what was typed", {
  tag: ["@TC-1305", "@TC-1306", "@TC-1307", "@TC-1308", "@TC-1309", "@TC-1310", "@TC-1311", "@TC-1312", "@TC-1313", "@TC-1314", "@TC-1315", "@TC-1316"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const refused = visitor.locator('[aria-invalid="true"], [data-invalid]');
  const field = (label: string) => formField(visitor, label);
  await visitor.goto(`${site(subdomain)}/contact`);
  await robotBox(visitor).check();

  // Everything missing is said at once.
  await sendButton(visitor).click();
  await expectFieldRefused(field("First name"), "Enter your first name");
  await expectFieldMessage(field("Surname"), "Enter your surname");
  await expectFieldMessage(field("Email"), "Enter a valid email address");
  await expectFieldMessage(field("Subject"), "Enter a subject");
  await expectFieldMessage(field("Message"), "Enter a message");
  await expect(refused).toHaveCount(5);
  await expect(title(visitor)).toHaveText("Contact Smoke Test Co");

  // One wrong field at a time, from the top. Each bad value stays, and nothing else is refused.
  const good = { ...parcel, Email: `tom-${Date.now()}@example.com` };
  await fillIn(visitor, good);
  const bad: [keyof typeof good, string, string][] = [
    ["First name", "   ", "Enter your first name"],
    ["First name", "a".repeat(51), "Use 50 characters or fewer"],
    ["Surname", "", "Enter your surname"],
    ["Surname", "a".repeat(51), "Use 50 characters or fewer"],
    ["Email", "tom@example", "Enter a valid email address"],
    ["Subject", "   ", "Enter a subject"],
    ["Subject", "a".repeat(251), "Use 250 characters or fewer"],
    ["Message", "   ", "Enter a message"],
    ["Message", "a".repeat(20_001), "Keep it under 20,000 characters"],
  ];
  for (const [label, value, message] of bad) {
    await fillIn(visitor, { ...good, [label]: value });
    await sendButton(visitor).click();
    await expectFieldRefused(field(label), message);
    await expect(refused).toHaveCount(1);
    await expectTyped(visitor, { ...good, [label]: value });
  }

  // Two wrong fields: both say so, the cursor is in the first, and the rest stays.
  const twoGone = { ...good, Surname: "", Subject: "" };
  await fillIn(visitor, twoGone);
  await sendButton(visitor).click();
  await expectFieldRefused(field("Surname"), "Enter your surname");
  await expectFieldMessage(field("Subject"), "Enter a subject");
  await expect(refused).toHaveCount(2);
  await expectTyped(visitor, twoGone);

  // A message goes as soon as its own field is changed.
  await field("Surname").fill("B");
  await expectNoMessage(field("Surname"), "Enter your surname");
  await expectFieldMessage(field("Subject"), "Enter a subject");
  expect(await emailsTo(good.Email)).toEqual([]);
});

test("the web form takes the longest name, subject and message allowed, and tidies the email", { tag: ["@TC-1319", "@TC-1320"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const longest = { "First name": "a".repeat(50), Surname: "b".repeat(50), Subject: "c".repeat(250), Message: "d".repeat(20_000) };
  const ann = `ann-${Date.now()}@example.com`;
  await sendRequest(visitor, subdomain, ann, longest);
  await confirmLink(ann, longest.Subject);

  const tom = `tom-${Date.now()}@example.com`;
  await visitor.goto(`${site(subdomain)}/contact`);
  await fillIn(visitor, parcel);
  // Typed, not filled in, so that the spaces go in as they do from a keyboard.
  await formField(visitor, "Email").pressSequentially(` ${tom.toUpperCase()} `);
  await robotBox(visitor).check();
  await sendButton(visitor).click();
  await expectPageSays(visitor, checkEmail(tom));
  await expect.poll(async () => (await emailsTo(tom)).map((m) => m.subject)).toEqual(["Confirm your request to Smoke Test Co Support"]);
});

test("what is typed on the web form stays in its own tab until the request is sent, and no ticket is made yet", {
  tag: ["@TC-1321", "@TC-1322", "@TC-1323", "@TC-1325", "@TC-1326", "@TC-1327", "@TC-1328", "@TC-1329"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const tom = `tom-${Date.now()}@example.com`;
  const typed = { ...parcel, Email: tom };
  const leaveAndComeBack = async () => {
    await visitor.getByRole("banner").getByRole("link", { name: "Smoke Test Co" }).click();
    await expectBusinessPage(visitor, "Smoke Test Co");
    await contactUs(visitor).click();
    await expect(title(visitor)).toHaveText("Contact Smoke Test Co");
  };

  // It is there after a reload, and after leaving the form, but not in another tab.
  await openForm(visitor, subdomain);
  await fillIn(visitor, typed);
  await visitor.reload();
  await expectTyped(visitor, typed);
  await leaveAndComeBack();
  await expectTyped(visitor, typed);
  const otherTab = await visitor.context().newPage();
  await openForm(otherTab, subdomain); // its script has run, which would put back what is typed
  await expectEmptyForm(otherTab);
  await otherTab.close();

  // Sent: the page says what is left to do, also after a reload, with one email and no ticket.
  await robotBox(visitor).check();
  await expectBusy(visitor, "/contact", () => sendButton(visitor).click(), "Sending request");
  const expectSent = async () => {
    await expectPageSays(visitor, checkEmail(tom));
    await expect(visitor).toHaveTitle("Check your email · Smoke Test Co");
    await expect(visitor.getByText(tom, { exact: true })).toHaveCSS("font-weight", "600");
    await expectWhiteCard(visitor);
    await expect(visitor.getByRole("banner").getByRole("link")).toHaveText(["Smoke Test Co", "Sign in"]);
    await expect(chatNow(visitor)).toBeVisible();
  };
  await expectSent();
  // Straight back, Next.js still has the form that was sent, which has to be emptied.
  await visitor.goBack();
  await expectEmptyForm(visitor);
  await visitor.goForward();
  await expectSent();
  await visitor.reload();
  await expectSent();
  expect((await emailsTo(tom)).map((m) => m.subject)).toEqual(["Confirm your request to Smoke Test Co Support"]);
  await page.reload();
  await expect(inboxList(page).getByRole("listitem")).toHaveText([new RegExp(`^${sampleSubject}`)]);

  // The form is empty again, whichever way back.
  await visitor.goBack();
  await expectEmptyForm(visitor);
  await leaveAndComeBack();
  await expectEmptyForm(visitor);
});

test("a double click sends one request, and the page after sending is only for who sent one", { tag: ["@TC-1330", "@TC-1331"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const tom = `tom-${Date.now()}@example.com`;
  await openForm(visitor, subdomain);
  await fillIn(visitor, { ...parcel, Email: tom });
  await robotBox(visitor).check();
  let sends = 0;
  visitor.on("request", (request) => {
    if (request.method() === "POST") sends++;
  });
  await sendButton(visitor).dblclick();
  await expectPageSays(visitor, checkEmail(tom));
  expect(sends).toBe(1);
  expect(await emailsTo(tom)).toHaveLength(1);

  // The owner's browser has sent nothing.
  await page.goto(`${site(subdomain)}/contact/check-email`);
  await expect(page).toHaveURL(`${site(subdomain)}/contact`);
  await expectEmptyForm(page);
  await expect(page.locator("body")).not.toContainText(tom);
});

test("the emailed link makes one ticket with a receipt, in any browser, and a wrong link makes none", {
  tag: ["@TC-1332", "@TC-1333", "@TC-1334", "@TC-1335", "@TC-1336", "@TC-1337", "@TC-1338", "@TC-1339", "@TC-1340", "@TC-1342", "@TC-1343", "@TC-1344"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const tom = `tom-${Date.now()}@example.com`;
  const fromBusiness = { from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`, replyTo: `${subdomain}@mail.chatnow.help` };

  // The email, and its button.
  await sendRequest(visitor, subdomain, tom);
  const link = await confirmLink(tom);
  const [confirm] = await emailsTo(tom);
  expect(confirm).toMatchObject({
    ...fromBusiness,
    subject: "Confirm your request to Smoke Test Co Support",
    text: `You wrote to Smoke Test Co Support about "Where is my parcel". Confirm your email address to send your request:\n\n${link}\n\nThe link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent.\n\nPowered by ChatNow: https://chatnow.help`,
  });
  expect(confirm.html).toContain("background: rgb(109, 40, 217)");
  expect(confirm.html).toContain(">Send my request</a>");

  // A link that is wrong, cut short or taken to another helpdesk does nothing.
  const other = await anotherOwner(browser);
  for (const wrong of [`${link.slice(0, -4)}AAAA`, `${site(subdomain)}/contact/confirm`, link.replace(subdomain, other.subdomain)]) {
    await visitor.goto(wrong);
    await expectPageSays(visitor, "This link no longer works Send your request again. Contact us");
    await expect(visitor).toHaveTitle("This link no longer works · Smoke Test Co");
    await expect(contactUs(visitor)).toHaveCSS("background-color", colours.violet);
  }
  await contactUs(visitor).click();
  await expectEmptyForm(visitor);
  expect(await emailsTo(tom)).toHaveLength(1);

  // The right one sends the request, in a browser that has never seen the form, and a receipt follows.
  const mailApp = await otherBrowser(browser);
  await mailApp.goto(link);
  await expect(title(mailApp)).toHaveText("Request sent");
  await expect(mailApp).toHaveTitle("Request sent · Smoke Test Co");
  await expect(shown(mailApp, `Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  for (const bold of ["#2", tom]) await expect(mailApp.getByText(bold, { exact: true })).toHaveCSS("font-weight", "600");
  await expect(phoneCard(mailApp)).toBeVisible();
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(2);
  expect((await emailsTo(tom))[1]).toMatchObject({
    ...fromBusiness,
    subject: "Where is my parcel [#2]",
    text: "We've got your request and we'll reply by email.\n\nYour reference is #2. To add anything, reply to this email.\n\nSmoke Test Co Support\n\nPowered by ChatNow: https://chatnow.help",
  });

  // Opened again it says so, and sends nothing more.
  await mailApp.goto(link);
  await expect(title(mailApp)).toHaveText("Request sent");
  await expect(shown(mailApp, "This request was already sent. Its reference is #2.")).toBeVisible();
  await mailApp.goto(`${link.slice(0, -4)}AAAA`);
  await expectPageSays(mailApp, "This link no longer works Send your request again. Contact us");

  // Code in a request is only text, in the email and on the ticket.
  const code = { Subject: '<b>Lid</b> & "box"', Message: "<i>Broken</i>" };
  const ann = `ann-${Date.now()}@example.com`;
  await sendRequest(visitor, subdomain, ann, code);
  await visitor.goto(await confirmLink(ann, code.Subject));
  await expect(shown(visitor, `Your reference is #3. We'll reply by email to ${ann}.`)).toBeVisible();
  expect((await emailsTo(ann))[0].html).toContain("&lt;b&gt;Lid&lt;/b&gt; &amp;");
  expect(await emailsTo(tom)).toHaveLength(2);

  // The inbox has each request once. The ticket is new and nobody's, in the customer's words.
  await page.reload();
  await expect(inboxList(page).getByRole("listitem")).toHaveText([/^<b>Lid<\/b> & "box"/, /^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);
  await inboxList(page).getByRole("link", { name: /^<b>Lid/ }).click();
  const lid = page.getByRole("region", { name: code.Subject });
  await expect(lid.getByText(code.Message, { exact: true })).toBeVisible();
  await inboxList(page).getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" }).format();
  await expect(ticket.getByText(`#2 · created ${today} from the web form`, { exact: true })).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee")).toHaveValue("");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Tom Baker");
  await expect(lines.nth(0)).toContainText("From the web form");
  await expect(lines.nth(0)).toContainText(/\d{2}:\d{2}/);
  await expect(lines.nth(0)).toHaveCSS("background-color", colours.message);
  expect(await lines.nth(0).innerText()).toContain(parcel.Message);
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket from the web form");

  // Whoever sent it is a customer now. The request with code in it came from a Tom Baker too, at another address.
  await page.goto(`${site(subdomain)}/customers`);
  await customersList(page).getByRole("link", { name: new RegExp(`^Tom Baker\\s*${tom}`) }).click();
  await expect(title(page)).toHaveText("Tom Baker");
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toHaveValue(tom);
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Tom Baker");
  await expect(page.getByRole("region", { name: "Tickets" }).getByRole("table")).toContainText("Where is my parcel");
});

test("a customer who is known keeps their saved name, and sees the same pages as a stranger", { tag: ["@TC-1345", "@TC-1346"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const tom = `tom-${Date.now()}@example.com`;
  await page.goto(`${site(subdomain)}/customers`);
  await addCustomer(page, tom, "Thomas B.");

  for (const [subject, number] of [["Where is my parcel", 2], ["Second parcel", 3]] as const) {
    await sendRequest(visitor, subdomain, tom, { Subject: subject });
    await expect(visitor.locator("body")).not.toContainText("Thomas");
    await visitor.goto(await confirmLink(tom, subject));
    await expect(title(visitor)).toHaveText("Request sent");
    await expect(shown(visitor, `Your reference is #${number}. We'll reply by email to ${tom}.`)).toBeVisible();
    await expect(phoneCard(visitor)).toBeVisible();
    await expect(visitor.locator("body")).not.toContainText("Thomas");
  }

  await page.goto(`${site(subdomain)}/customers`);
  await expect(customersList(page).getByRole("listitem")).toHaveText([/^Sample customer/, new RegExp(`^Thomas B\\.\\s*${tom}`)]);
  await customersList(page).getByRole("link", { name: /^Thomas B\./ }).click();
  await expect(title(page)).toHaveText("Thomas B.");
  const tickets = page.getByRole("region", { name: "Tickets" }).getByRole("table");
  for (const subject of ["Where is my parcel", "Second parcel"]) await expect(tickets).toContainText(subject);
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

test("a customer who confirms a request is asked once for a phone number, which staff then see", {
  tag: ["@TC-1355", "@TC-1357", "@TC-1358", "@TC-1359", "@TC-1360", "@TC-1361", "@TC-1362", "@TC-1363", "@TC-1364", "@TC-1365"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-phone-${Date.now()}@example.com`;
  const tom = `tom-phone-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The customer, on a narrow phone, sends a request and opens its link.
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  await sendRequest(customer, subdomain, tom);
  const link = await linkFor(tom);
  await customer.goto(link);
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  const card = phoneCard(customer);
  const number = customer.getByLabel("Number", { exact: true });
  const save = customer.getByRole("button", { name: "Save number" });
  await expect(card).toBeVisible();
  const help = customer.getByText("In case our emails don't reach you, we'll call or message you instead.");
  await expect(customer.getByText("Phone number", { exact: true })).toBeVisible();
  await expect(number).toHaveValue("");
  for (const small of [help, customer.getByText("Optional", { exact: true })]) await expect(small).toHaveCSS("color", colours.grey);
  await customer.mouse.move(0, 0); // off the buttons, whose colour changes under the pointer
  await expect(save).toHaveCSS("background-color", colours.violet);
  await expect(customer.getByRole("button", { name: "No thanks" })).toHaveCSS("color", colours.violet);
  await expectCountryShown(customer, "GB", "+44");
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // No thanks takes it away, until the link is opened again.
  await customer.getByRole("button", { name: "No thanks" }).click();
  await expectPageSays(customer, `Request sent Your reference is #2. We'll reply by email to ${tom}.`);
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toBeVisible();

  // Nothing typed, then a bad number: refused under the field, which keeps it and has the cursor. A change of either part takes the message away.
  const error = "Enter a valid phone number";
  await save.click();
  await expectFieldRefused(number, error);
  await expect(help).toHaveCount(0);
  await save.click();
  await expect(number).toBeFocused();
  await customer.keyboard.type("1");
  await expect(number).toHaveValue("1");
  await expectNoMessage(number, error);
  await save.click();
  await expectFieldRefused(number, error);
  await customer.getByLabel("Country").selectOption("DE");
  await expectNoMessage(number, error);
  await number.fill("123");
  // Waits for the answer: the country went back only with it.
  await expectBusy(customer, new URL(customer.url()).pathname, () => save.click(), "Saving");
  await expectFieldRefused(number, error);
  await expect(number).toHaveValue("123");
  await expectCountryShown(customer, "DE", "+49");
  await expect(customer.getByLabel("Country")).toHaveValue("DE");
  await customer.keyboard.type("4");
  await expectNoMessage(number, error);
  await expect(help).toBeVisible();

  // The same when pressed before the page's scripts have loaded, as on a slow phone: the browser posts the form itself.
  const scripts = /\/_next\/static\/.*\.js/;
  await customer.route(scripts, (route) => route.abort());
  await customer.goto(link);
  await number.fill("456");
  await save.click();
  await expect(customer.getByText(error)).toBeVisible();
  await expect(number).toHaveValue("456");
  await customer.unroute(scripts);
  await customer.goto(link);

  // A good one is saved, and the page never asks again nor shows it.
  // The flag follows once the page's script runs, so the press is its own.
  await customer.getByLabel("Country").selectOption("DE");
  await expectCountryShown(customer, "DE", "+49");
  await customer.getByLabel("Country").selectOption("GB");
  await number.fill("020 7946 0000");
  await expectBusy(customer, new URL(customer.url()).pathname, () => save.click(), "Saving");
  const thanks = customer.getByRole("status").getByText("Thanks, we've saved your number.");
  await expect(thanks).toHaveCSS("color", colours.green);
  await expect(thanks).toHaveCSS("border-top-color", colours.green);
  await expectPageSays(customer, "Request sent This request was already sent. Its reference is #2. Thanks, we've saved your number.");
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(customer.getByText("7946")).toHaveCount(0);

  // Staff see it beside the ticket and on the customer's page.
  await page.reload();
  await inboxList(page).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(page.getByText("+44 20 7946 0000")).toBeVisible();
  await page.getByRole("link", { name: "Open customer" }).click();
  await expect(title(page)).toHaveText("Tom Baker");
  await expectCountryShown(page, "GB", "+44");
  await expect(page.getByLabel("Number", { exact: true })).toHaveValue("020 7946 0000");
  await context.close();
});

test("the card for a phone number starts in the customer's own country, and never replaces a saved number", { tag: ["@TC-1356", "@TC-1366", "@TC-1367"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { subdomain } = await businessAndVisitor(page, browser);
  const customer = await otherBrowser(browser, { extraHTTPHeaders: { "x-forwarded-for": freshIp(), "x-vercel-ip-country": "DE" } });
  const leo = `leo-${Date.now()}@example.com`;
  const saveNumber = async (tab: Page, number: string) => {
    await tab.getByLabel("Country").selectOption("GB");
    await tab.getByLabel("Number", { exact: true }).fill(number);
    await tab.getByRole("button", { name: "Save number" }).click();
    await expect(phoneCard(tab)).toHaveCount(0);
  };

  // In Germany. The link is open in two tabs, and a number is saved in each: the first one stays.
  await sendRequest(customer, subdomain, leo, { "First name": "Leo", Surname: "Hart" });
  const link = await confirmLink(leo);
  await customer.goto(link);
  await expect(phoneCard(customer)).toBeVisible();
  await expectCountryShown(customer, "DE", "+49");
  const secondTab = await customer.context().newPage();
  await secondTab.goto(link);
  await expect(phoneCard(secondTab)).toBeVisible();
  const thanks = (tab: Page) => tab.getByRole("status").getByText("Thanks, we've saved your number.");
  await saveNumber(customer, "020 7946 0000");
  await expect(thanks(customer)).toBeVisible();
  await saveNumber(secondTab, "020 7946 0999");
  await expect(title(secondTab)).toHaveText("Request sent");
  await expect(thanks(secondTab)).toHaveCount(0);

  // Their next request doesn't ask, nor show the number.
  await sendRequest(customer, subdomain, leo, { Subject: "Second parcel" });
  await customer.goto(await confirmLink(leo, "Second parcel"));
  await expect(shown(customer, `Your reference is #3. We'll reply by email to ${leo}.`)).toBeVisible();
  await expect(phoneCard(customer)).toHaveCount(0);
  await expect(customer.locator("body")).not.toContainText("7946");

  await page.goto(`${site(subdomain)}/customers`);
  await customersList(page).getByRole("link", { name: /^Leo Hart/ }).click();
  await expect(title(page)).toHaveText("Leo Hart");
  await expect(page.getByLabel("Number", { exact: true })).toHaveValue("020 7946 0000");
});

test("the web form's pages follow the device's dark mode and fit a window 320 px wide", { tag: ["@TC-1368", "@TC-1369", "@TC-1370", "@TC-1371"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const eva = `eva-${Date.now()}@example.com`;
  const white = "rgb(255, 255, 255)";
  const darkViolet = "rgb(124, 58, 237)";
  /** This page, dark, with nothing light on it; and in 320 px, which is what 200% zoom leaves of a 640 px window, with all of these on it. */
  async function expectDarkAndFits(...parts: Locator[]) {
    await expect(visitor.locator("body")).toHaveCSS("background-color", darkColours.page);
    await expect(title(visitor)).toHaveCSS("color", darkColours.ink);
    await expect(visitor.getByRole("main").locator("> div").first()).toHaveCSS("background-color", darkColours.card);
    for (const violet of [staffSignIn(visitor), chatNow(visitor)]) await expect(violet).toHaveCSS("color", darkColours.violetText);
    await expectNoLightBox(visitor);
    await visitor.setViewportSize({ width: 320, height: 640 });
    for (const part of parts) {
      // To the middle: scrolled only as far as needed, its edge can end a part of a pixel outside the window.
      await part.evaluate((element) => element.scrollIntoView({ block: "center" }));
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    await expectFits(visitor);
    await visitor.setViewportSize({ width: 1280, height: 860 });
  }

  // The form, empty and then refused.
  await visitor.emulateMedia({ colorScheme: "dark" });
  await visitor.goto(`${site(subdomain)}/contact`);
  const choose = visitor.getByRole("button", { name: "Choose files" });
  const fields = Object.keys(nothing).map((label) => formField(visitor, label));
  await expect(visitor.getByText("First name", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(choose).toHaveCSS("color", darkColours.violetText);
  await expect(sendButton(visitor)).toHaveCSS("background-color", darkViolet);
  await expect(sendButton(visitor)).toHaveCSS("color", white);
  await expectDarkAndFits(...fields, choose, robotBox(visitor), sendButton(visitor));
  await sendButton(visitor).click();
  const errors = ["Enter your first name", "Enter your surname", "Enter a valid email address", "Enter a subject", "Enter a message"].map((error) =>
    visitor.getByText(error, { exact: true }),
  );
  for (const error of errors) await expect(error).toHaveCSS("color", "rgb(252, 165, 165)");
  await expectDarkAndFits(...fields, ...errors, choose, robotBox(visitor), sendButton(visitor));

  // The page after sending, and the one that the email opens.
  await fillIn(visitor, { ...parcel, Email: eva });
  await robotBox(visitor).check();
  await sendButton(visitor).click();
  await expectPageSays(visitor, checkEmail(eva));
  await expectDarkAndFits(visitor.getByText(eva, { exact: true }));
  await visitor.goto(await confirmLink(eva));
  await expect(title(visitor)).toHaveText("Request sent");
  const save = visitor.getByRole("button", { name: "Save number" });
  await expect(phoneCard(visitor)).toHaveCSS("color", darkColours.ink);
  await expect(save).toHaveCSS("background-color", darkViolet);
  await expect(save).toHaveCSS("color", white);
  const flag = visitor.locator('img[src="/flags/GB.svg"]');
  await expectDarkAndFits(
    visitor.getByText("#2", { exact: true }),
    visitor.getByText(eva, { exact: true }),
    flag,
    visitor.getByLabel("Number", { exact: true }),
    save,
    visitor.getByRole("button", { name: "No thanks" }),
  );
});

test("a request and a phone number can be sent with the keyboard alone", { tag: ["@TC-1372", "@TC-1373"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const { keyboard } = visitor;
  const tom = `tom-${Date.now()}@example.com`;
  const next = async (stop: Locator) => {
    await keyboard.press("Tab");
    await expect(stop).toBeFocused();
    await expectOneFocusOutline(visitor);
  };

  await visitor.goto(`${site(subdomain)}/contact`);
  await tabTo(formField(visitor, "First name"));
  await expectOneFocusOutline(visitor);
  await keyboard.type("Tom");
  for (const [label, value] of [["Surname", "Baker"], ["Email", tom], ["Subject", "Where is my parcel"], ["Message", "Hello."]]) {
    await next(formField(visitor, label));
    await keyboard.type(value);
  }
  await next(visitor.getByRole("button", { name: "Choose files" }));
  await next(robotBox(visitor));
  await next(sendButton(visitor));
  await keyboard.press("Shift+Tab");
  await expect(robotBox(visitor)).toBeFocused();
  await keyboard.press("Space");
  await expect(robotBox(visitor)).toBeChecked();
  await next(sendButton(visitor));
  await keyboard.press("Enter");
  await expectPageSays(visitor, checkEmail(tom));

  // The country's outline is round its flag and code, as its list is invisible over them.
  await visitor.goto(await confirmLink(tom));
  await tabTo(visitor.getByLabel("Country"));
  const flagAndCode = visitor.getByText("+44", { exact: true }).locator("xpath=..");
  await expect(flagAndCode).toHaveCSS("outline-style", "solid");
  await expect(flagAndCode).toHaveCSS("outline-color", colours.violet);
  const save = visitor.getByRole("button", { name: "Save number" });
  await next(visitor.getByLabel("Number", { exact: true }));
  await keyboard.type("020 7946 0000");
  await next(save);
  await next(visitor.getByRole("button", { name: "No thanks" }));
  await keyboard.press("Shift+Tab");
  await expect(save).toBeFocused();
  await keyboard.press("Enter");
  await expect(visitor.getByRole("status").getByText("Thanks, we've saved your number.")).toBeVisible();
});

test("the web form turns away bots and floods, and keeps what was typed", { tag: ["@TC-1317", "@TC-1318", "@TC-1347", "@TC-1348", "@TC-1349", "@TC-1350"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  // The visitor has an internet address of its own: the other tests' sends don't count towards its 10 a minute.
  const { subdomain, visitor } = await businessAndVisitor(page, browser);
  const tom = `tom-limits-${Date.now()}@example.com`;
  const toCloudflare: string[] = [];
  visitor.on("request", (request) => {
    if (request.url().includes("cloudflare")) toCloudflare.push(request.url());
  });
  const box = robotBox(visitor);
  const send = sendButton(visitor);
  const alert = visitor.getByRole("main").getByRole("alert");
  const typed = { ...parcel, Email: tom };
  async function openAndFillIn() {
    await visitor.goto(`${site(subdomain)}/contact`);
    await fillIn(visitor, typed);
  }
  const keptAsTyped = () => expectTyped(visitor, typed);
  /** Ticks the box, then gives it another token. In that order: on a click React puts the box's own token back. */
  async function tickWith(token: string) {
    await box.check();
    await box.evaluate((input: HTMLInputElement, value) => (input.value = value), token);
  }
  /** Presses Send request, and waits for the server's answer. */
  async function press() {
    const answered = visitor.waitForResponse((response) => response.request().method() === "POST");
    await send.click();
    await answered;
  }

  // Not ticked: said under the box, with nothing lost and no reload.
  await openAndFillIn();
  await send.click();
  const notTicked = visitor.getByText("Tick the box to show you're not a robot", { exact: true });
  await expect(notTicked).toHaveCSS("color", colours.red);
  await expect(notTicked.locator("xpath=..").locator("svg")).toBeVisible();
  const [boxAt, saidAt] = [(await box.boundingBox())!, (await notTicked.boundingBox())!];
  expect(saidAt.y).toBeGreaterThan(boxAt.y + boxAt.height);
  expect(saidAt.y).toBeLessThan((await send.boundingBox())!.y);
  await expect(box).toBeFocused();
  await keptAsTyped();

  // Ticking the box takes the message away, before anything is sent.
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await box.check();
  await expect(notTicked).toHaveCount(0);
  await expect(box).not.toHaveAttribute("aria-invalid");
  await expect(box).toBeChecked();

  // Also when it is ticked while the send is on its way, as Cloudflare's box can tick itself at any moment.
  await box.uncheck();
  await expect(notTicked).toBeVisible();
  const letGo = await holdBack(visitor, "/contact");
  await send.click();
  await expect(visitor.getByRole("button", { name: "Sending request" })).toBeVisible();
  await box.check();
  await letGo();
  await expect(send).toBeVisible();
  await expect(notTicked).toHaveCount(0);
  await expect(box).toBeChecked();

  // The page's own check bypassed: a made-up token is refused by the server. Opened again first, so that the message is a new one.
  await openAndFillIn();
  await tickWith("made-up");
  await press(); // the 1st send that counts
  await expect(box).not.toBeChecked();
  await expect(notTicked).toBeVisible();
  await keptAsTyped();

  // The check out of reach, as the form reports it when Cloudflare's box can't load: said at the top. Then it works in place.
  await tickWith("box-unreachable");
  await press(); // 2nd
  await expect(alert).toHaveText("We couldn't check you're not a robot. Try again in a moment.");
  await expect(alert).toBeInViewport();
  await keptAsTyped();
  await box.check();
  await press(); // 3rd
  await expect(title(visitor)).toHaveText("Check your email to send your request");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(1);

  // A bot fills in the trap field: it sees the same page, and nothing is sent.
  await openAndFillIn();
  await visitor.locator('input[name="topic"]').evaluate((input: HTMLInputElement) => (input.value = "Cheap pills"));
  await box.check();
  await send.click(); // doesn't count
  await expect(title(visitor)).toHaveText("Check your email to send your request");
  expect(await emailsTo(tom)).toHaveLength(1);

  // The 4th request to one address looks the same, with no email.
  for (const emails of [2, 3, 3]) {
    await openAndFillIn();
    await box.check();
    await send.click(); // 4th to 6th
    await expectPageSays(visitor, checkEmail(tom));
    expect(await emailsTo(tom)).toHaveLength(emails);
  }
  const ann = `ann-limits-${Date.now()}@example.com`;
  await sendRequest(visitor, subdomain, ann); // 7th
  expect(await emailsTo(ann)).toHaveLength(1);

  // The 11th send in a minute from one internet address is refused, whatever the box says.
  await openAndFillIn();
  for (let n = 8; n <= 11; n++) {
    await tickWith("made-up");
    await press();
    await expect(box).not.toBeChecked();
  }
  await expect(alert).toHaveText("There are too many people trying to send us a message from your location. Try again in a minute.");
  await keptAsTyped();
  await expect(alert.locator("div")).toHaveCSS("color", colours.red);
  await expect(alert.locator("div")).toHaveCSS("border-top-color", colours.red);
  await expect(alert).toBeInViewport({ ratio: 1 });
  expect(await emailsTo(tom)).toHaveLength(3);

  // Then it goes from the same page. Here at once, from another address: requests.test.ts checks the minute itself.
  await visitor.setExtraHTTPHeaders({ "x-forwarded-for": freshIp() });
  await fillIn(visitor, { Email: ann });
  await box.check();
  await send.click();
  await expectPageSays(visitor, checkEmail(ann));
  await expect.poll(async () => (await emailsTo(ann)).length).toBe(2);
  expect(toCloudflare).toEqual([]);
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
