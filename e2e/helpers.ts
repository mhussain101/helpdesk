// What the browser tests share: signing up and in, onboarding, and reading the emails the app wrote.
import { expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { chmodSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";

export const password = "correct-horse-1";

/** A workspace's own address (#78): each works at its subdomain, locally <subdomain>.localhost:3000. */
export const site = (subdomain: string) => `http://${subdomain}.localhost:3000`;

/** Opens a path on the site the page is on now: page.goto("/…") would open the root site (Playwright's baseURL). */
export const openHere = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);

/** Signs up a new owner with a fresh subdomain, and returns the subdomain. region: a line of the "Data region" menu, else the one selected (UK). */
export async function signUp(page: Page, email: string, withPassword = password, region?: "EU (Frankfurt)" | "UK (London)"): Promise<string> {
  // A fresh address each time: the app and its database outlive a single run.
  const subdomain = `smoke-${Math.random().toString(36).slice(2, 10)}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Create your helpdesk" }).click();
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByLabel("Workspace name").fill("Smoke Test Co");
  await page.getByLabel("Subdomain").fill(subdomain);
  if (region) await page.getByLabel("Data region").selectOption(region);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  return subdomain;
}

/**
 * Text the person can see. Next keeps a page mounted, hidden, after leaving it, and an email field there can still hold
 * the address the new page shows, so a plain getByText may find it twice.
 */
export const shown = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

/** The verification link from the email captured for this address. */
export async function linkFor(email: string): Promise<string> {
  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email)).toBe(true);
  const mail = (await readCapturedEmails()).filter((m) => m.to === email).at(-1)!;
  return linkIn(mail);
}

/** The first link in an email. */
export const linkIn = (mail: { text: string }) => mail.text.match(/https?:\/\/\S+/)![0];

/** One region's workspace databases: locally each is a PGlite folder in .data/workspaces (#75), UK's in workspaces-uk (#94). */
export function databasesIn(region: "eu" | "uk"): string[] {
  const dir = path.join(process.cwd(), ".data", region === "uk" ? "workspaces-uk" : "workspaces");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

/** Every region's workspace databases. */
export const workspaceDatabases = () => [...databasesIn("eu"), ...databasesIn("uk")];

/** A computed style of the element, e.g. "rgb(18, 16, 25)" for a colour. */
export const style = (element: Locator, property: "color" | "backgroundColor" | "borderTopColor" | "boxShadow" | "fontFamily") =>
  element.evaluate((e, p) => getComputedStyle(e)[p], property);

/** docs/DESIGN.md's light colours. */
export const colours = {
  violet: "rgb(109, 40, 217)",
  grey: "rgb(75, 67, 99)",
  ink: "rgb(28, 21, 48)",
  red: "rgb(185, 28, 28)",
  green: "rgb(22, 101, 52)",
  fieldEdge: "rgb(139, 132, 163)",
  line: "rgb(228, 225, 238)",
  card: "rgb(255, 255, 255)",
  /** A chosen row, and the chosen half of a switch. */
  selected: "rgb(241, 245, 249)",
  /** What a customer wrote. */
  message: "rgb(243, 241, 249)",
  note: "rgb(255, 251, 235)",
  noteEdge: "rgb(253, 230, 138)",
  noteText: "rgb(146, 64, 14)",
  /** A filled button that is busy or can't be pressed yet, in dark mode too. */
  busy: "rgb(107, 114, 128)",
};

/** docs/DESIGN.md's dark colours. line is a card's edge too. */
export const darkColours = {
  page: "rgb(18, 16, 25)",
  card: "rgb(28, 24, 41)",
  line: "rgb(42, 36, 64)",
  ink: "rgb(238, 235, 245)",
  grey: "rgb(171, 164, 194)",
  violetText: "rgb(196, 181, 253)",
  green: "rgb(134, 239, 172)",
  red: "rgb(252, 165, 165)",
  fieldEdge: "rgb(119, 112, 143)",
  message: "rgb(36, 31, 51)",
  note: "rgb(43, 36, 16)",
  noteEdge: "rgb(124, 94, 20)",
  noteText: "rgb(252, 211, 77)",
};

/** What a status badge looks like in light mode (docs/DESIGN.md "Pills and status badges"). */
const badges = {
  New: { color: "rgb(91, 33, 182)", fill: "rgb(237, 233, 254)" },
  Open: { color: "rgb(6, 95, 70)", fill: "rgb(236, 253, 245)" },
  Pending: { color: "rgb(30, 64, 175)", fill: "rgb(219, 234, 254)" },
  "On-hold": { color: "rgb(21, 94, 117)", fill: "rgb(207, 250, 254)" },
  Solved: { color: "rgb(71, 85, 105)", fill: "rgb(241, 245, 249)" },
};
export async function expectBadge(on: Locator, status: keyof typeof badges) {
  const badge = on.getByText(status, { exact: true });
  await expect(badge).toHaveCSS("color", badges[status].color);
  await expect(badge).toHaveCSS("background-color", badges[status].fill);
  await expect(badge.locator("span")).toHaveCSS("width", "8px"); // its dot
}

/** A random IP address, so hardly ever one that another test has used (in the 198.18.0.0/15 benchmarking range): the app reads it from x-forwarded-for locally. */
export const freshIp = () => `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;

/** Gives the page its own IP address. The tests share one otherwise, and one may send only 5 emails an hour from the holding page (#45). */
export const useOwnIp = (page: Page) => page.setExtraHTTPHeaders({ "x-forwarded-for": freshIp() });

/** A page in another browser, signed out, at its own IP address: wrong passwords count for an address, 20 in 15 minutes (#12). */
export async function otherBrowser(browser: Browser, options: BrowserContextOptions = {}): Promise<Page> {
  // Setting headers replaces the ones in playwright.config.ts, so the country is given again.
  const extraHTTPHeaders = { "x-forwarded-for": freshIp(), "x-vercel-ip-country": "GB" };
  return (await browser.newContext({ extraHTTPHeaders, ...options })).newPage();
}

/** What a page outside the app says, from top to bottom, its logo first. Its own words only: Next.js keeps earlier pages, hidden. */
export const expectPageSays = (page: Page, words: string | RegExp) => expect(page.getByRole("main")).toHaveText(words, { useInnerText: true });

/** One thing has the violet outline of keyboard focus (light mode): the field or button that has it, or the box around it. */
export const expectOneFocusOutline = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate((violet) =>
        [...document.querySelectorAll("body *")]
          .filter((e) => getComputedStyle(e).outlineStyle === "solid" && getComputedStyle(e).outlineColor === violet)
          .map((e) => e.contains(document.activeElement)),
        colours.violet,
      ),
    )
    .toEqual([true]);

/** A sheet or dialog is over the dimmed page: a click beside it, here in the top left corner, lands on its scrim and not on the page. */
export const expectOverPage = (dialog: Locator) => expect.poll(() => dialog.evaluate((e) => document.elementFromPoint(5, 5) === e)).toBe(true);

/** Nothing sticks out of the window at the right, and the page doesn't move sideways. */
export const expectFits = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => [
        ...(document.documentElement.scrollWidth > innerWidth ? ["the page"] : []),
        ...[...document.querySelectorAll<HTMLElement>("body *")].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName} ${e.innerText}`),
      ]),
    )
    .toEqual([]);

/** In dark mode, nothing on screen is filled with white or another light colour, but for a badge's dot. */
export async function expectNoLightBox(page: Page) {
  // Off the buttons, whose colour changes under the pointer.
  await page.mouse.move(0, 0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [document.body, ...document.body.querySelectorAll<HTMLElement>("*")]
          .filter((e) => e.checkVisibility() && (e === document.body || e.getBoundingClientRect().width > 12))
          .filter((e) => {
            const [red, green, blue, opacity = 1] = getComputedStyle(e).backgroundColor.match(/[\d.]+/g)!.map(Number);
            return opacity > 0 && red + green + blue > 450;
          })
          .map((e) => `${e.tagName} ${e.innerText}`),
      ),
    )
    .toEqual([]);
}

/** A page outside the app in light mode: a rounded white card with a soft shadow under a centred title. */
export async function expectWhiteCard(page: Page) {
  // Off the links and buttons, whose colour changes under the pointer.
  await page.mouse.move(0, 0);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCSS("text-align", "center");
  const card = main.locator("> div").last();
  await expect(card).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(card).toHaveCSS("border-top-left-radius", "20px");
  await expect(card).toHaveCSS("box-shadow", /rgba\(60, 30, 120, 0\.1\) 0px 8px 30px/);
}

/** A white card whose links are all violet and underlined, and whose buttons are all violet. */
export async function expectLightCard(page: Page) {
  await expectWhiteCard(page);
  const main = page.getByRole("main");
  for (const link of await main.getByRole("link").all()) {
    await expect(link).toHaveCSS("color", colours.violet);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
  }
  for (const button of await main.getByRole("button").all()) {
    await expect(button).toHaveCSS("background-color", colours.violet);
    await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
  }
}

/** What draws a field's edge: the field, or the box right around it when it ends in something else, such as ".chatnow.help". */
const edgeOf = (field: Locator) => {
  const box = "contains(concat(' ', @class, ' '), ' rounded-field ')";
  return field.locator(`xpath=parent::*[${box}] | self::*[not(parent::*[${box}])]`);
};

/** This message is under the field, in red with its icon, and the field has a thick red edge. */
export async function expectFieldMessage(field: Locator, message: string) {
  // The field is refused before its ID is read, which it may get anew with the refusal.
  await expect(field).toHaveAttribute("aria-invalid", "true");
  // By attribute: an ID that React made up isn't one that a CSS "#" can take.
  const under = field.page().locator(`[id="${await field.getAttribute("id")}-error"]`);
  await expect(under).toHaveText(message);
  await expect(under).toHaveCSS("color", colours.red);
  await expect(under.locator("svg")).toBeVisible();
  await expect(edgeOf(field)).toHaveCSS("border-top-color", colours.red);
  await expect(edgeOf(field)).toHaveCSS("border-top-width", "2px");
}

/** Tab until this has the focus: where Tab starts isn't fixed on a page or step that has just opened. */
export async function tabTo(stop: Locator) {
  await expect(stop).toBeVisible();
  await expect(async () => {
    await stop.page().keyboard.press("Tab");
    await expect(stop).toBeFocused({ timeout: 200 });
  }).toPass({ timeout: 15_000, intervals: [0] });
}

/** The field is refused: its red message, and the cursor in it, with its violet ring. */
export async function expectFieldRefused(field: Locator, message: string) {
  await expectFieldMessage(field, message);
  await expect(field).toBeFocused();
  await expect(edgeOf(field)).toHaveCSS("outline-style", "solid");
  await expect(edgeOf(field)).toHaveCSS("outline-color", colours.violet);
}

/** Signs up another owner, in a browser of their own that is left at the inbox. */
export async function anotherOwner(browser: Browser): Promise<{ page: Page; subdomain: string }> {
  const page = await otherBrowser(browser);
  const email = `other-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { page, subdomain };
}

/** The field has neither this message nor a red edge. */
export async function expectNoMessage(field: Locator, message: string) {
  await expect(field.page().getByText(message, { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(field).not.toHaveCSS("border-top-color", colours.red);
}

/** expectFieldMessage and expectFieldRefused for a field of a page outside the app, by its label. */
export const expectRedMessage = (page: Page, label: string, message: string) => expectFieldMessage(page.getByRole("main").getByLabel(label), message);
export const expectRefused = (page: Page, label: string, message: string) => expectFieldRefused(page.getByRole("main").getByLabel(label), message);

/** A refusal's red box is the first thing in the card: above the Email label. */
export async function expectAboveEmail(page: Page, box: Locator) {
  const [notice, label] = await Promise.all([box.boundingBox(), page.getByRole("main").getByText("Email", { exact: true }).boundingBox()]);
  expect(notice!.y + notice!.height).toBeLessThan(label!.y);
}

/**
 * A page outside the app follows the device's dark mode (docs/DESIGN.md): a card with an edge and no shadow, and no light box left.
 * button: the fill of its button, grey while it can't be pressed, or null when it has none. others: what else is filled, such as a progress bar.
 */
export async function expectDark(page: Page, button: string | null = "rgb(124, 58, 237)", others: string[] = []) {
  // Off the buttons, whose colour changes under the pointer.
  await page.mouse.move(0, 0);
  const fills = () =>
    page.evaluate(() => {
      const shownNow = [document.body, ...document.body.querySelectorAll("*")].filter((e) => e.checkVisibility());
      return [...new Set(shownNow.map((e) => getComputedStyle(e).backgroundColor))].filter((fill) => fill !== "rgba(0, 0, 0, 0)").sort();
    });
  await expect.poll(fills).toEqual([darkColours.page, darkColours.card, ...(button ? [button] : []), ...others].sort());
  const main = page.getByRole("main");
  const card = main.locator("> div").last();
  await expect(card).toHaveCSS("background-color", darkColours.card);
  await expect(card).toHaveCSS("border-top-color", darkColours.line);
  await expect(card).toHaveCSS("box-shadow", "none");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCSS("color", darkColours.ink);
  await expect(main.getByRole("img", { name: "ChatNow" }).locator("circle")).toHaveCSS("fill", darkColours.violetText);
  for (const link of await main.getByRole("link").all()) await expect(link).toHaveCSS("color", darkColours.violetText);
}

/** Holds back what the page sends to `path`, so that what shows meanwhile can be checked, until the function it gives is called. */
export async function holdBack(page: Page, path: string) {
  let letGo = () => {};
  const released = new Promise<void>((done) => (letGo = done));
  await page.route(`**${path}`, async (route) => {
    await released;
    await route.continue();
  });
  return async () => {
    letGo();
    await page.unrouteAll({ behavior: "wait" });
  };
}

/** While a press is on its way to `path`, slowed down so that it can be seen, the button is grey and says `label`. */
export async function expectBusy(page: Page, path: string, press: () => Promise<void>, label: string) {
  await page.route(`**${path}*`, async (route) => {
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  });
  await press();
  const button = page.getByRole("button", { name: label });
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveCSS("background-color", colours.busy);
  await expect(button).toHaveCount(0);
  await page.unrouteAll({ behavior: "wait" });
}

/** Opens the avatar menu (#80), where the workspace, "Your details", "Your recent sign-ins" and "Sign out" are: More on a phone. */
export async function openAccountMenu(page: Page) {
  // Only one of the two is on screen at a time; the other is hidden from the page.
  await page.getByRole("button", { name: /^Your account: / }).or(page.getByRole("button", { name: "More" })).click();
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
}

/** Signs out from the inbox, through the avatar menu. */
export async function signOutFromInbox(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}

/** The inbox is open, in this workspace: its name is in the avatar menu. */
export async function expectInboxOf(page: Page, workspace: string) {
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByText(workspace, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
}

export async function signIn(page: Page, email: string, withPassword = password) {
  // In main, which leaves out an earlier page that Next.js keeps, hidden.
  const main = page.getByRole("main");
  await main.getByLabel("Email").fill(email);
  await main.getByLabel("Password").fill(withPassword);
  await main.getByRole("button", { name: "Sign in" }).click();
}

export const customersList = (page: Page) => page.getByRole("region", { name: "Customers", exact: true });

/** One character more than a customer's name may have. */
export const longCustomerName = "Maximilian Alexander Bartholomew Christopher Edward Montgomery Fitzgerald Wellington-Smythe of Hartley";

/** Opens New customer, whose fields are empty, with the cursor in Email. */
export async function openNewCustomer(page: Page) {
  await customersList(page).getByRole("button", { name: "New customer" }).click();
  const sheet = page.getByRole("dialog", { name: "New customer" });
  await expect(sheet.getByLabel("Email")).toBeFocused();
  for (const label of ["Email", "Name", "Number"]) await expect(sheet.getByLabel(label)).toHaveValue("");
  return { sheet, email: sheet.getByLabel("Email"), name: sheet.getByLabel("Name"), number: sheet.getByLabel("Number"), add: sheet.getByRole("button", { name: "Add customer" }) };
}

/** Adds a customer, whose page opens. */
export async function addCustomer(page: Page, email: string, name: string, number = "") {
  const form = await openNewCustomer(page);
  await form.email.fill(email);
  await form.name.fill(name);
  await form.number.fill(number);
  await form.add.click();
  await expect(form.sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

/** "Send reminder" (#79), with the message at the top of its card, if there is one. */
export const reminderPage = (message = "") =>
  `ChatNow Send reminder ${message && `${message} `}Fill in your email below and we'll send you a quick reminder of the unique web address you chose when setting up your account. Work email Remind me Back to sign in`;
const reminderAnswer = "If that email has a workspace, we've sent a reminder";

/** Presses "Remind me" with this address, and waits until that press is answered. */
export async function remind(page: Page, address: string) {
  await page.getByRole("main").getByLabel("Work email").fill(address);
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/forgot-subdomain"),
    page.getByRole("button", { name: "Remind me" }).click(),
  ]);
  // "Sending reminder" until the answer is on the page.
  await expect(page.getByRole("button", { name: "Remind me" })).toBeVisible();
}

/** The answer every well-formed email gets, in green at the top of the card, over the form with the address still in it. */
export async function expectReminderAnswer(page: Page, address: string) {
  await expectPageSays(page, reminderPage(reminderAnswer));
  const box = page.getByRole("main").getByRole("status");
  await expect(box).toHaveText(reminderAnswer);
  await expect(box).toHaveCSS("color", colours.green);
  await expect(box).toHaveCSS("border-top-color", colours.green);
  await expect(page.getByRole("main").getByLabel("Work email")).toHaveValue(address);
}

/** The reminders this address was sent, oldest first. */
export const reminderEmails = async (email: string) => (await readCapturedEmails()).filter((m) => m.to.toLowerCase() === email && /^Your helpdesk/.test(m.subject));

/** The sample ticket every new workspace starts with (#90): #1, from "Sample customer". */
export const sampleSubject = "SAMPLE: Unable to sign in after a password reset";

/** "Reply to a sample ticket" (#90): the sheet the inbox opens once, straight after the owner's onboarding. */
export const sampleSheet = (page: Page) => page.getByRole("dialog", { name: "Reply to a sample ticket" });

/** Shuts that sheet with Close at its foot, which changes nothing. */
export async function closeSampleSheet(page: Page) {
  await sampleSheet(page).getByRole("button", { name: "Close" }).last().click();
  await expect(sampleSheet(page)).toHaveCount(0);
}

/**
 * Onboarding (#77): the steps a newly verified owner goes through, from the first one, to the inbox. It opens with
 * "Reply to a sample ticket" (#90), which is shut here unless `sample` is "open".
 */
export async function onboard(page: Page, sample: "close" | "open" = "close") {
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await page.getByLabel("First name").fill("Priya");
  await page.getByLabel("Surname").fill("Shah");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("radio", { name: "2–5" }).check();
  await page.getByRole("button", { name: "Go to your inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
  if (sample === "close") await closeSampleSheet(page);
}

/** Opens the verification link in the browser that signed up, which signs it in at its subdomain, then onboards. */
export async function verify(page: Page, link: string, sample: "close" | "open" = "close") {
  await page.goto(link);
  await onboard(page, sample);
}

/** The phone field shows the country as its flag, really drawn, and its code. */
export async function expectCountryShown(on: Page | Locator, country: string, code: string) {
  await expect(on.getByText(code, { exact: true })).toBeVisible();
  const flag = on.locator(`img[src="/flags/${country}.svg"]`);
  await expect(flag).toBeVisible();
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
}

/** The open ticket's toasts (#250), empty when there are none; by role too, which leaves out a page that Next keeps hidden. */
export const toastsOn = (page: Page) => page.getByRole("status").and(page.locator("[data-toasts]"));

/** Another browser on the test page (/test-email), which stands in for the mail service of the helpdesk with this subdomain. */
export async function mailServiceOf(browser: Browser, subdomain: string) {
  const page = await otherBrowser(browser);
  const address = `${subdomain}@mail.chatnow.help`;
  /** Fills in one of its forms, by label, sends it, and gives where the answer shows. */
  const press = async (fields: Record<string, string>, button: string) => {
    await page.goto("/test-email");
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole("button", { name: button, exact: true }).click();
    return page.getByRole("status");
  };
  return {
    /** The last reply on ticket #number was delivered. */
    deliver: (number: number) => press({ "Address of the workspace": address, "Deliver the last reply on ticket #": String(number) }, "Deliver"),
    /** It couldn't be delivered. */
    bounce: (number: number) => press({ "Workspace's address": address, "Bounce the last reply on ticket #": String(number) }, "Bounce"),
    /** An email comes in from Tom Baker. inReplyTo: the ticket it answers, else it makes one. */
    send: (from: string, { subject = "Where is my parcel", message = "It was due on Monday.", inReplyTo = "" }) =>
      press({ From: `Tom Baker <${from}>`, To: address, Subject: subject, Message: message, "In reply to ticket #": inReplyTo }, "Send"),
  };
}

/** The emails sent to this address, oldest first. */
export const emailsTo = async (address: string) => (await readCapturedEmails()).filter((m) => m.to === address);

/** The mail service is down meanwhile: here, the folder that takes the emails is locked. */
export async function whileMailIsDown(act: () => Promise<void>) {
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await act();
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
}

/** The open ticket with this subject, and what is on it. */
export function openTicketOn(page: Page, subject = "Where is my parcel") {
  const ticket = page.getByRole("region", { name: subject, exact: true });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const reply = composer.getByLabel("Your reply");
  return {
    ticket,
    composer,
    reply,
    /** The conversation: messages and history lines, oldest first. */
    lines: ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem"),
    status: ticket.getByLabel("Status", { exact: true }),
    /** The mark by a reply's time, by its words. */
    mark: (words: string) => ticket.getByRole("button", { name: words, exact: true }),
    /** The mark's details, which repeat its words, for the eyes only. */
    details: (words: string) => ticket.locator('[aria-hidden="true"]').getByText(words, { exact: true }),
    sendAgain: ticket.getByRole("button", { name: "Send again" }),
    /** Sends a reply. then: the status it sets, if not the one chosen already. */
    send: async (text: string, then?: string) => {
      await reply.fill(text);
      if (then) await composer.getByLabel("Then set status to").selectOption(then);
      await composer.getByRole("button", { name: "Send reply" }).click();
      await expect(reply).toHaveValue("");
    },
  };
}

/** Types in a ticket from New ticket, in the inbox, and gives it, open. */
export async function typeInTicket(page: Page, customer: string, { subject = "Where is my parcel", name = "Tom Baker" } = {}) {
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  // A known customer's name isn't asked for.
  await expect(sheet.getByText(/^(New|Known) customer: /)).toBeVisible();
  if (await sheet.getByLabel("Customer name").count()) await sheet.getByLabel("Customer name").fill(name);
  await sheet.getByLabel("Subject").fill(subject);
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const made = openTicketOn(page, subject);
  await expect(made.ticket).toBeVisible();
  return made;
}

/** Corrects the email address of this customer, on their page. */
export async function changeEmailOf(page: Page, name: string, email: string) {
  await openHere(page, "/customers");
  await customersList(page).getByRole("link", { name: new RegExp(`^${name}`) }).click();
  const details = page.getByRole("region", { name: "Details" });
  await details.getByLabel("Email").fill(email);
  await details.getByRole("button", { name: "Save changes" }).click();
  await expect(details.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
}
