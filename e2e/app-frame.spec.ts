// The app's frame (#80) and "Your details" (#81): the rail, the avatar menu, the phone's bar, and your own name, phone and switch.
// The cases: docs/test-scripts/area-07-app-frame-and-your-details.md.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  colours, darkColours, expectBusy, expectCountryShown, expectFieldMessage, expectNoMessage, expectOneFocusOutline, linkFor, openAccountMenu, openHere, otherBrowser, sampleSubject, saveChanges, signIn,
  signOutFromInbox, signUp, site, tabTo, verify,
} from "./helpers";
import { inbox, nothingOpen, sampleRow } from "./inbox-list";
import { ticketOn } from "./open-ticket";
import { phoneField } from "./phone-field";

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const sampleTicket = (page: Page) => ticketOn(page, sampleSubject).ticket;
/** The avatar of this person. By its label, not its role, as the page behind an open sheet can't be used. */
const avatar = (page: Page, name = "Priya Shah") => page.locator(`button[aria-label="Your account: ${name}"]`).filter({ visible: true });
const menu = (page: Page) => page.getByRole("menu", { name: "Your account" });
/** The menu's card: who you are and the helpdesk, above the menu itself. */
const menuCard = (page: Page) => menu(page).locator("xpath=..");
const item = (page: Page, name: string) => menu(page).getByRole("menuitem", { name, exact: true });

const sheet = (page: Page) => page.getByRole("dialog", { name: "Your details" });
const firstName = (page: Page) => sheet(page).getByLabel("First name");
const surname = (page: Page) => sheet(page).getByLabel("Surname");
const switchLabel = "Email me about new tickets and customer replies";
const toggle = (page: Page) => sheet(page).getByRole("switch", { name: switchLabel });
const cancel = (page: Page) => sheet(page).getByRole("button", { name: "Cancel" });
const close = (page: Page) => sheet(page).getByRole("button", { name: "Close" });

const white = "rgb(255, 255, 255)";
const selected = "rgb(241, 245, 249)";
/** The violet line on the left of what is current. */
const violetLine = /rgb\(109, 40, 217\) 3px 0px 0px 0px inset/;

/** A new owner, Priya Shah of Smoke Test Co, in their inbox at 1280 px. */
async function startInInbox(page: Page, name: string) {
  const email = `${name}-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, subdomain };
}

async function openDetails(page: Page) {
  await openAccountMenu(page);
  await item(page, "Your details").click();
  await expect(sheet(page)).toBeVisible();
}

/** Presses Save changes, which shuts the sheet. */
async function save(page: Page) {
  await saveChanges(sheet(page)).click();
  await expect(sheet(page)).toHaveCount(0);
}

/** This icon of the rail is marked as where you are, and the other two aren't. */
async function expectCurrent(page: Page, current: "Inbox" | "Customers" | "Settings") {
  // Off the icons, which are darker under the pointer.
  await page.mouse.move(640, 5);
  for (const name of ["Inbox", "Customers", "Settings"]) {
    const link = nav(page).getByRole("link", { name, exact: true });
    if (name === current) {
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(link).toHaveCSS("color", colours.violet);
      await expect(link).toHaveCSS("background-color", selected);
      await expect(link).toHaveCSS("box-shadow", violetLine);
    } else {
      await expect(link).not.toHaveAttribute("aria-current");
      await expect(link).toHaveCSS("color", colours.grey);
      await expect(link).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
  }
}

/** The switch is on or off, in how it looks and in words. */
async function expectSwitch(page: Page, on: boolean) {
  await page.mouse.move(640, 5);
  await expect(toggle(page)).toBeChecked({ checked: on });
  await expect(sheet(page).getByText(on ? "· On" : "· Off", { exact: true })).toBeVisible();
  await expect(sheet(page).getByText(on ? "· Off" : "· On", { exact: true })).toHaveCount(0);
  await expect(toggle(page)).toHaveCSS("background-color", on ? colours.violet : white);
  await expect(toggle(page)).toHaveCSS("border-top-color", on ? colours.violet : colours.fieldEdge);
  const knob = toggle(page).locator("+ span");
  await expect(knob).toHaveCSS("background-color", on ? white : colours.fieldEdge);
  await expect(toggle(page).locator("xpath=..").locator("svg")).toBeVisible({ visible: on });
  // The knob slides, so wait until it is there.
  const middle = async (of: Locator) => {
    const box = (await of.boundingBox())!;
    return box.x + box.width / 2;
  };
  await expect.poll(async () => (await middle(knob)) > (await middle(toggle(page)))).toBe(on);
}

test("the rail takes you round the app and marks where you are", { tag: ["@TC-701", "@TC-702", "@TC-703", "@TC-704", "@TC-705", "@TC-706"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startInInbox(page, "rail");
  const rail = nav(page);
  await expect(page).toHaveTitle("Inbox · ChatNow");
  await expect(rail.getByRole("img", { name: "ChatNow" }).locator("circle")).toHaveCSS("fill", colours.violet);
  await expect(rail).toHaveCSS("background-color", white);
  expect((await rail.boundingBox())!.width).toBe(72);
  // From top to bottom: the areas, then at the foot Settings and you.
  const links = rail.getByRole("link");
  await expect(links).toHaveCount(3);
  for (const [i, name] of ["Inbox", "Customers", "Settings"].entries()) await expect(links.nth(i)).toHaveAccessibleName(name);
  await expectCurrent(page, "Inbox");
  await expect(avatar(page)).toHaveText("PS");
  await expect(avatar(page)).toHaveCSS("background-color", "rgb(237, 233, 254)");
  await expect(avatar(page)).toHaveCSS("color", "rgb(91, 33, 182)");
  const [settingsBox, avatarBox] = [(await links.nth(2).boundingBox())!, (await avatar(page).boundingBox())!];
  expect(settingsBox.y).toBeGreaterThan(700);
  expect(avatarBox.y).toBeGreaterThan(settingsBox.y);

  // Two white cards on a pale grey page, and no bar across the top.
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(rail.locator("xpath=..")).toHaveCSS("background-color", "rgb(246, 245, 251)");
  await expect(inbox(page).getByRole("heading", { level: 1 })).toHaveText("Inbox");
  await expect(sampleRow(page)).toBeVisible();
  await expect(nothingOpen(page).getByText("No ticket open.")).toBeVisible();
  await expect(nothingOpen(page).getByText("Choose one from the list.")).toBeVisible();
  for (const card of [inbox(page), nothingOpen(page)]) await expect(card).toHaveCSS("background-color", white);
  expect((await inbox(page).boundingBox())!.width).toBe(380);
  expect((await nothingOpen(page).boundingBox())!.width).toBeGreaterThanOrEqual(460);

  // Each icon's name shows to its right while the pointer is on it.
  for (const name of ["Inbox", "Customers", "Settings"]) {
    const link = rail.getByRole("link", { name, exact: true });
    const label = rail.locator("span", { hasText: new RegExp(`^${name}$`) });
    await expect(label).toBeHidden();
    await link.hover();
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS("background-color", white);
    const linkBox = (await link.boundingBox())!;
    expect((await label.boundingBox())!.x).toBeGreaterThan(linkBox.x + linkBox.width);
    await page.mouse.move(640, 5);
    await expect(label).toBeHidden();
  }

  await links.nth(1).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(page).toHaveTitle("Customers · ChatNow");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Customers");
  await expect(page.getByRole("region", { name: "Customers", exact: true }).getByRole("link", { name: /Sample customer/ })).toBeVisible();
  await expect(page.getByText("No customer open.")).toBeVisible();
  await expect(page.getByRole("region", { name: "No customer open" }).getByText("Choose one from the list.")).toBeVisible();
  await expectCurrent(page, "Customers");

  await nav(page).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveTitle("Settings · ChatNow");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  await expect(page.getByRole("heading", { level: 2, name: "Workspace" })).toBeVisible();
  for (const name of ["Workspace", "Email"]) await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(inbox(page)).toHaveCount(0);
  await expectCurrent(page, "Settings");
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expectCurrent(page, "Inbox");

  // An open ticket is still the inbox, and the icon leads back to it with nothing open.
  await sampleRow(page).click();
  await expect(sampleTicket(page)).toBeVisible();
  await expect(inbox(page)).toBeVisible();
  await expectCurrent(page, "Inbox");
  await nav(page).getByRole("link", { name: "Inbox" }).click();
  await expect(nothingOpen(page)).toBeVisible();
  await expect(sampleTicket(page)).toHaveCount(0);

  // Under 1024 px, one card at a time beside the rail.
  await page.setViewportSize({ width: 900, height: 860 });
  await expect(nothingOpen(page)).toHaveCount(0);
  // The window, less the rail and 16 px on each side.
  expect((await inbox(page).boundingBox())!.width).toBe(900 - 72 - 32);
  await sampleRow(page).click();
  await expect(sampleTicket(page)).toBeVisible();
  await expect(inbox(page)).toHaveCount(0);
  await expect(nav(page)).toBeVisible();
  await sampleTicket(page).getByRole("link", { name: "Back to inbox" }).click();
  await expect(inbox(page)).toBeVisible();
  await expect(sampleTicket(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(inbox(page)).toBeVisible();
  await expect(nothingOpen(page)).toBeVisible();
});

test("the avatar menu says who you are and which helpdesk this is, and shuts when you are done", { tag: ["@TC-707", "@TC-708", "@TC-709", "@TC-710", "@TC-711"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { email, subdomain } = await startInInbox(page, "menu");
  const address = `${subdomain}.localhost`;
  const expectMenu = () =>
    expect(menuCard(page)).toHaveText(`Priya Shah ${email} Smoke Test Co ${address} Your details Your recent sign-ins Sign out`, { useInnerText: true });

  await avatar(page).click();
  await expectMenu();
  const card = menuCard(page);
  await expect(card).toHaveCSS("background-color", white);
  await expect(card).toHaveCSS("border-top-left-radius", "12px");
  await expect(card).toHaveCSS("box-shadow", /rgba\(28, 21, 48, 0\.18\) 0px 12px 40px/);
  const avatarBox = (await avatar(page).boundingBox())!;
  expect((await card.boundingBox())!.x).toBeGreaterThan(avatarBox.x + avatarBox.width);
  for (const [text, colour, weight] of [["Priya Shah", colours.ink, "600"], [email, colours.grey, "400"], ["Smoke Test Co", colours.ink, "600"], [address, colours.grey, "400"]]) {
    await expect(card.getByText(text, { exact: true })).toHaveCSS("color", colour);
    await expect(card.getByText(text, { exact: true })).toHaveCSS("font-weight", weight);
  }

  // A thin line above the helpdesk and above the menu.
  for (const part of [card.locator("> div").nth(1), menu(page)]) {
    await expect(part).toHaveCSS("border-top-width", "1px");
    await expect(part).toHaveCSS("border-top-color", colours.line);
  }

  // The avatar, the page and Escape each shut it, and nothing else happens.
  const shut = [
    () => avatar(page).click(),
    () => page.mouse.click(900, 600),
    () => page.keyboard.press("Escape"),
  ];
  for (const [i, shutIt] of shut.entries()) {
    if (i > 0) await openAccountMenu(page);
    await shutIt();
    await expect(menu(page)).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(nothingOpen(page)).toBeVisible();
  }

  await openAccountMenu(page);
  await item(page, "Your recent sign-ins").click();
  await expect(page).toHaveURL(/\/recent-sign-ins$/);
  await expect(page).toHaveTitle("Your recent sign-ins · ChatNow");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your recent sign-ins");
  await expect(page.getByRole("main").getByRole("list")).toHaveCSS("background-color", white);
  await expect(page.getByRole("main").getByRole("listitem").first()).toContainText("Signed in");
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  for (const area of ["Customers", "Settings"]) {
    await nav(page).getByRole("link", { name: area }).click();
    await expect(page).toHaveTitle(`${area} · ChatNow`);
    await openAccountMenu(page);
    await expectMenu();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
  }

  await nav(page).getByRole("link", { name: "Inbox" }).click();
  await expect(sampleRow(page)).toBeVisible();
  await signOutFromInbox(page);
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  // Back doesn't let anyone in again.
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.reload();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(sampleSubject)).toHaveCount(0);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleRow(page)).toBeVisible();
  // The list has the newest first, and says that they signed out in between.
  await openAccountMenu(page);
  await item(page, "Your recent sign-ins").click();
  for (const [i, event] of ["Signed in", "Signed out", "Signed in"].entries()) {
    await expect(page.getByRole("main").getByRole("listitem").nth(i)).toContainText(event);
  }
});

test("Your details opens over the page you are on, and keeps nothing until you save", { tag: ["@TC-712", "@TC-713", "@TC-714", "@TC-715", "@TC-716", "@TC-735", "@TC-736", "@TC-737"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { email } = await startInInbox(page, "details");
  // Over an open ticket, which is still there afterwards.
  await sampleRow(page).click();
  await expect(sampleTicket(page)).toBeVisible();
  const ticketUrl = page.url();
  await openDetails(page);

  // On the right, from top to bottom, over a dimmed page.
  expect(await sheet(page).boundingBox()).toEqual({ x: 800, y: 0, width: 480, height: 860 });
  await expect(sheet(page)).toHaveCSS("background-color", white);
  expect(await sheet(page).evaluate((e) => getComputedStyle(e, "::backdrop").backgroundColor)).toBe("rgba(28, 21, 48, 0.32)");
  await expect(sheet(page).getByRole("heading")).toHaveText("Your details");
  await expect(sheet(page).getByRole("heading")).toHaveCSS("font-weight", "700");
  const crossBox = (await close(page).boundingBox())!;
  expect(crossBox.x).toBeGreaterThan(1200);
  expect(crossBox.y).toBeLessThan(40);
  const tops = await Promise.all([firstName(page), surname(page), phoneField(sheet(page)).number, toggle(page), saveChanges(sheet(page))].map(async (e) => (await e.boundingBox())!.y));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  await expect(firstName(page)).toBeFocused();
  const expectSaved = async () => {
    await expect(firstName(page)).toHaveValue("Priya");
    await expect(surname(page)).toHaveValue("Shah");
    await expect(phoneField(sheet(page)).number).toHaveValue("");
    await expect(phoneField(sheet(page)).country).toHaveValue("GB");
  };
  await expectSaved();
  await expectCountryShown(sheet(page), "GB", "+44");
  await expect(sheet(page).getByText("Phone number", { exact: true })).toBeVisible();
  await expect(sheet(page).getByText("Optional", { exact: true })).toHaveCSS("color", colours.grey);
  await expectSwitch(page, false);
  await expect(saveChanges(sheet(page))).toHaveCSS("background-color", colours.violet);
  await expect(saveChanges(sheet(page))).toHaveCSS("color", white);
  await expect(cancel(page)).toHaveCSS("color", colours.violet);
  await expect(cancel(page)).toHaveCSS("border-top-color", colours.violet);
  await expect(cancel(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // Nothing else to fill in: no email, password or team size.
  await expect(sheet(page).getByRole("textbox")).toHaveCount(3);
  await expect(sheet(page).getByText(email)).toHaveCount(0);
  await expect(sheet(page).getByText(/password|team/i)).toHaveCount(0);

  // The cross, Cancel and Escape each shut it, over the same ticket, and keep nothing.
  const shut = [() => close(page).click(), () => cancel(page).click(), () => page.keyboard.press("Escape")];
  for (const shutIt of shut) {
    await surname(page).fill("Changed");
    await phoneField(sheet(page)).number.fill("020 7946 0000");
    await shutIt();
    await expect(sheet(page)).toHaveCount(0);
    await expect(avatar(page)).toHaveText("PS");
    await expect(sampleTicket(page)).toBeVisible();
    expect(page.url()).toBe(ticketUrl);
    await openDetails(page);
    await expectSaved();
  }

  // A click on the dimmed page does nothing, not even where it would open the ticket.
  await cancel(page).click();
  await nav(page).getByRole("link", { name: "Inbox" }).click();
  await expect(nothingOpen(page)).toBeVisible();
  const rowBox = (await sampleRow(page).boundingBox())!;
  await openDetails(page);
  await surname(page).fill("Changed");
  await page.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
  await expect(sheet(page)).toBeVisible();
  await expect(surname(page)).toHaveValue("Changed");
  await expect(page).toHaveURL(/\/inbox$/);
  await cancel(page).click();
  await expect(sheet(page)).toHaveCount(0);

  // The switch, or its words, turn it on and off; only Save changes keeps it.
  await openDetails(page);
  await toggle(page).click();
  await expectSwitch(page, true);
  await sheet(page).getByText(switchLabel).click();
  await expectSwitch(page, false);
  await toggle(page).click();
  await expectSwitch(page, true);
  await cancel(page).click();
  await openDetails(page);
  await expectSwitch(page, false);
  await toggle(page).click();
  await save(page);
  await page.reload();
  await openDetails(page);
  await expectSwitch(page, true);
  await toggle(page).click();
  await save(page);
  await openDetails(page);
  await expectSwitch(page, false);

  // A refused save leaves the switch as it was set, on or off, and the next save keeps that.
  for (const on of [true, false]) {
    await toggle(page).click();
    await firstName(page).fill("");
    await saveChanges(sheet(page)).click();
    await expectFieldMessage(firstName(page), "Enter your first name");
    await expectSwitch(page, on);
    await firstName(page).fill("Priya");
    await save(page);
    await page.reload();
    await openDetails(page);
    await expectSwitch(page, on);
  }
});

test("a name in Your details is needed, has at most 50 characters, and shows everywhere once saved", { tag: ["@TC-717", "@TC-718", "@TC-719", "@TC-720", "@TC-721", "@TC-722", "@TC-723", "@TC-724", "@TC-725", "@TC-726"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startInInbox(page, "names");
  await openDetails(page);
  await firstName(page).fill("");
  await surname(page).fill("");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(firstName(page), "Enter your first name");
  await expectFieldMessage(surname(page), "Enter your surname");
  await expect(avatar(page)).toHaveText("PS");

  // The cursor is in the first of them; with only the surname missing, it goes there.
  await expect(firstName(page)).toBeFocused();
  // Its message goes with the first letter typed, and the other field's stays.
  await page.keyboard.type("P");
  await expectNoMessage(firstName(page), "Enter your first name");
  await expectFieldMessage(surname(page), "Enter your surname");
  await page.keyboard.type("riya");
  await expect(firstName(page)).toHaveValue("Priya");
  await saveChanges(sheet(page)).click();
  await expect(surname(page)).toBeFocused();
  await expectFieldMessage(surname(page), "Enter your surname");
  await expect(sheet(page).getByText("Enter your first name")).toHaveCount(0);
  await page.keyboard.type("Shah");
  await expect(surname(page)).toHaveValue("Shah");
  await expectNoMessage(surname(page), "Enter your surname");

  // Spaces alone are no name.
  await firstName(page).fill("   ");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(firstName(page), "Enter your first name");
  await expect(sheet(page).getByText("Enter your surname")).toHaveCount(0);
  await expect(surname(page)).toHaveValue("Shah");

  const tooLong = "Maximilian Alexander Bartholomew Christopher Edward";
  expect(tooLong).toHaveLength(51);
  await firstName(page).fill(tooLong);
  await surname(page).fill(tooLong);
  await saveChanges(sheet(page)).click();
  for (const field of [firstName(page), surname(page)]) {
    await expectFieldMessage(field, "Use 50 characters or fewer");
    await expect(field).toHaveValue(tooLong);
  }

  // One letter less is fine, and the menu has room for it.
  const longest = tooLong.slice(0, 50);
  await firstName(page).fill(longest);
  await expect(firstName(page)).not.toHaveAttribute("aria-invalid");
  await expectFieldMessage(surname(page), "Use 50 characters or fewer");
  await surname(page).fill(longest);
  await expectNoMessage(surname(page), "Use 50 characters or fewer");
  await save(page);
  const longName = `${longest} ${longest}`;
  await expect(avatar(page, longName)).toHaveText("MM");
  await openAccountMenu(page);
  const shownName = menuCard(page).getByText(longName, { exact: true });
  await expect(shownName).toBeVisible();
  expect(await shownName.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  const [nameBox, cardBox] = [(await shownName.boundingBox())!, (await menuCard(page).boundingBox())!];
  expect(nameBox.x + nameBox.width).toBeLessThan(cardBox.x + cardBox.width);
  expect(cardBox.y).toBeGreaterThanOrEqual(0);

  // Without the spaces around it, at once: on the avatar, in the menu, in the list and on the ticket.
  await item(page, "Your details").click();
  await firstName(page).fill(" Aisha ");
  await surname(page).fill(" Khan ");
  await save(page);
  await expect(avatar(page, "Aisha Khan")).toHaveText("AK");
  await expect(avatar(page, "Aisha Khan")).toBeFocused();
  // The end of the ticket's second line, before its status.
  await expect(sampleRow(page)).toContainText(/#1\s*·\s*Sample customer\s*·\s*Aisha Khan\s*New$/);
  await expect(inbox(page)).not.toContainText(/Maximilian|Priya/);
  await openAccountMenu(page);
  await expect(menuCard(page).getByText("Aisha Khan", { exact: true })).toBeVisible();
  await item(page, "Your details").click();
  await expect(firstName(page)).toHaveValue("Aisha");
  await expect(surname(page)).toHaveValue("Khan");
  await cancel(page).click();
  await sampleRow(page).click();
  const { assignee } = ticketOn(page, sampleSubject);
  await expect(assignee.locator("option:checked")).toHaveText("Aisha Khan");
  await expect(assignee).not.toContainText(/Maximilian|Priya/);
  await nav(page).getByRole("link", { name: "Inbox" }).click();
  await expect(nothingOpen(page)).toBeVisible();

  // Initials are capitals, and the name stays as it was typed.
  await openDetails(page);
  await firstName(page).fill("priya");
  await surname(page).fill("shah");
  await save(page);
  await expect(avatar(page, "priya shah")).toHaveText("PS");
  await openAccountMenu(page);
  await expect(menuCard(page).getByText("priya shah", { exact: true })).toBeVisible();

  // Pressed twice, it says that it is busy, then shuts once.
  await item(page, "Your details").click();
  await firstName(page).fill("Priya");
  await surname(page).fill("Shah");
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") saves++;
  });
  await expectBusy(page, "/inbox", () => saveChanges(sheet(page)).dblclick(), "Saving");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(avatar(page)).toHaveText("PS");
  await expect(inbox(page)).toContainText("Priya Shah");
  expect(saves).toBe(1);
});

test("a phone number in Your details is checked for its country, and shown again the way it is written there", { tag: ["@TC-727", "@TC-728", "@TC-729", "@TC-730", "@TC-731", "@TC-732", "@TC-733", "@TC-734"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startInInbox(page, "phone");
  const refused = "Enter a valid phone number";
  await openDetails(page);
  await phoneField(sheet(page)).number.fill("12345");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(phoneField(sheet(page)).number, refused);
  await expect(phoneField(sheet(page)).number).toBeFocused();
  await expect(phoneField(sheet(page)).number).toHaveValue("12345");
  // Off the button, as a field under the pointer has a darker edge.
  await page.mouse.move(640, 5);
  await expect(phoneField(sheet(page)).country.locator("+ div")).toHaveCSS("border-top-color", colours.fieldEdge);

  // The message goes with one more digit, or with another country.
  await phoneField(sheet(page)).number.pressSequentially("6");
  await expectNoMessage(phoneField(sheet(page)).number, refused);
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(phoneField(sheet(page)).number, refused);
  await phoneField(sheet(page)).country.selectOption("DE");
  await expectNoMessage(phoneField(sheet(page)).number, refused);

  // A number in Berlin isn't one in the United Kingdom. In a sheet opened again, with no message left from before.
  await cancel(page).click();
  await openDetails(page);
  await expect(sheet(page).getByText(refused)).toHaveCount(0);
  await phoneField(sheet(page)).number.fill("030 1234567");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(phoneField(sheet(page)).number, refused);
  await expect(phoneField(sheet(page)).number).toHaveValue("030 1234567");
  await expectCountryShown(sheet(page), "GB", "+44");

  // With one field wrong, none is saved.
  await cancel(page).click();
  await openDetails(page);
  await surname(page).fill("Changed");
  await phoneField(sheet(page)).number.fill("12345");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(phoneField(sheet(page)).number, refused);
  await expect(surname(page)).toHaveValue("Changed");
  await cancel(page).click();
  await expect(avatar(page)).toHaveText("PS");
  await openDetails(page);
  await expect(surname(page)).toHaveValue("Shah");
  await expect(phoneField(sheet(page)).number).toHaveValue("");

  // Typed with its code, it is shown without it.
  await phoneField(sheet(page)).number.fill("+44 20 7946 0000");
  await save(page);
  await openDetails(page);
  await expect(phoneField(sheet(page)).number).toHaveValue("020 7946 0000");
  await expectCountryShown(sheet(page), "GB", "+44");

  // The same Berlin number, with its own country.
  await phoneField(sheet(page)).country.selectOption({ label: "Germany (+49)" });
  await expectCountryShown(sheet(page), "DE", "+49");
  // The country stays after a refused save, so the right number is then saved with it.
  await phoneField(sheet(page)).number.fill("12345");
  await saveChanges(sheet(page)).click();
  await expectFieldMessage(phoneField(sheet(page)).number, refused);
  await expect(phoneField(sheet(page)).country).toHaveValue("DE");
  await expectCountryShown(sheet(page), "DE", "+49");
  await phoneField(sheet(page)).number.fill("030 1234567");
  await save(page);
  await page.reload();
  await openDetails(page);
  await expect(phoneField(sheet(page)).country).toHaveValue("DE");
  await expectCountryShown(sheet(page), "DE", "+49");
  await expect(phoneField(sheet(page)).number).toHaveValue("030 1234567");

  // Emptied, it is gone, and the country is the one they are in: France by now, so not one kept from before.
  await phoneField(sheet(page)).number.fill("");
  await save(page);
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "FR" });
  await page.reload();
  await openDetails(page);
  await expect(phoneField(sheet(page)).number).toHaveValue("");
  await expectCountryShown(sheet(page), "FR", "+33");
});

test("new details show in your other browser, and saving after signing out in another tab asks you to sign in", { tag: ["@TC-738", "@TC-739"] }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { email, subdomain } = await startInInbox(page, "elsewhere");
  const other = await otherBrowser(browser, { viewport: { width: 1280, height: 860 } });
  await other.goto(`${site(subdomain)}/sign-in`);
  await signIn(other, email);
  await expect(avatar(other)).toHaveText("PS");

  await openDetails(page);
  await firstName(page).fill("Aisha");
  await surname(page).fill("Khan");
  await save(page);
  await other.reload();
  await expect(avatar(other, "Aisha Khan")).toHaveText("AK");
  await openAccountMenu(other);
  await expect(menuCard(other).getByText("Aisha Khan", { exact: true })).toBeVisible();
  await other.context().close();

  // Signed out in a second tab while the sheet is open in the first.
  await openDetails(page);
  await surname(page).fill("Lost");
  const tab = await page.context().newPage();
  await tab.setViewportSize({ width: 1280, height: 860 });
  await tab.goto(`${site(subdomain)}/inbox`);
  await signOutFromInbox(tab);
  await expect(tab).toHaveURL(/\/sign-in$/);
  await saveChanges(sheet(page)).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(sheet(page)).toHaveCount(0);
  await signIn(page, email);
  await expect(avatar(page, "Aisha Khan")).toHaveText("AK");
  await openDetails(page);
  await expect(surname(page)).toHaveValue("Khan");
});

test("each helpdesk with the same email keeps its own name for you", { tag: "@TC-740" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const email = `two-names-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const first = await signUp(page, email);
  const firstLink = await linkFor(email);
  const other = await otherBrowser(browser, { viewport: { width: 1280, height: 860 } });
  const second = await signUp(other, email);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(other, await linkFor(email));
  await verify(page, firstLink);

  await openDetails(other);
  await firstName(other).fill("Other");
  await surname(other).fill("Name");
  await save(other);
  await expect(avatar(other, "Other Name")).toHaveText("ON");
  await openAccountMenu(other);
  await expect(menuCard(other)).toContainText(`${second}.localhost`);

  await page.reload();
  await expect(avatar(page)).toHaveText("PS");
  await openAccountMenu(page);
  await expect(menuCard(page).getByText("Priya Shah", { exact: true })).toBeVisible();
  await expect(menuCard(page)).toContainText(`${first}.localhost`);
  await other.context().close();
});

test("on a phone the bar at the bottom and More take the rail's place, down to 320 px wide", { tag: ["@TC-741", "@TC-742", "@TC-743", "@TC-744"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { email, subdomain } = await startInInbox(page, "narrow");
  // The narrowest a computer's window goes, then a phone.
  for (const width of [500, 375]) {
    await page.setViewportSize({ width, height: 812 });
    const bar = nav(page);
    await expect(avatar(page)).toHaveCount(0);
    expect(await bar.boundingBox()).toEqual({ x: 0, y: 812 - 64, width, height: 64 });
    await expect(bar).toHaveCSS("background-color", white);
    await expect(bar).toHaveText("Inbox Customers More", { useInnerText: true });
    await expect(bar.locator("svg")).toHaveCount(3);
    await expect(sampleRow(page)).toBeVisible();
    expect((await inbox(page).boundingBox())!.width).toBe(width);
    for (const [area, elsewhere] of [["Customers", "Inbox"], ["Inbox", "Customers"]]) {
      await bar.getByRole("link", { name: area }).click();
      await expect(page).toHaveURL(new RegExp(`/${area.toLowerCase()}$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(area);
      await expect(bar.getByRole("link", { name: area })).toHaveAttribute("aria-current", "page");
      await expect(bar.getByRole("link", { name: area })).toHaveCSS("color", colours.violet);
      await expect(bar.getByRole("link", { name: area })).toHaveCSS("font-weight", "700");
      await expect(bar.getByRole("link", { name: elsewhere })).toHaveCSS("color", colours.grey);
    }
  }

  // More holds what the avatar does, with Settings first, in a card above the bar.
  const more = nav(page).getByRole("button", { name: "More" });
  await more.click();
  await expect(menuCard(page)).toHaveText(
    `Priya Shah ${email} Smoke Test Co ${subdomain}.localhost Settings Your details Your recent sign-ins Sign out`,
    { useInnerText: true },
  );
  const cardBox = (await menuCard(page).boundingBox())!;
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(812 - 64);
  await item(page, "Settings").click();
  await expect(page).toHaveTitle("Settings · ChatNow");
  await openAccountMenu(page);
  await expect(item(page, "Settings")).toHaveAttribute("aria-current", "page");
  await expect(item(page, "Settings")).toHaveCSS("background-color", selected);
  await expect(item(page, "Settings")).toHaveCSS("box-shadow", violetLine);
  await page.keyboard.press("Escape");
  await nav(page).getByRole("link", { name: "Inbox" }).click();
  await expect(sampleRow(page)).toBeVisible();

  // Your details fills the screen, with Save changes above Cancel, each as wide as the fields.
  await openDetails(page);
  expect(await sheet(page).boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  const [saveBox, cancelBox, nameBox] = await Promise.all([saveChanges(sheet(page)), cancel(page), firstName(page)].map(async (e) => (await e.boundingBox())!));
  expect(saveBox.y + saveBox.height).toBeLessThan(cancelBox.y);
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(812);
  for (const box of [saveBox, cancelBox]) expect([box.x, box.width]).toEqual([nameBox.x, nameBox.width]);
  await close(page).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(nav(page).getByRole("button", { name: "More" })).toBeFocused();

  // 320 px is what every page must work at (docs/DESIGN.md).
  await page.setViewportSize({ width: 320, height: 740 });
  /** Nothing in it is past the window's sides, and none of what can be pressed or filled in is over another. */
  const expectToFit = async (part: Locator) => {
    const wrong = await part.evaluate((root) => {
      const shownIn = (what: string) => [...root.querySelectorAll(what)].filter((e) => e.checkVisibility());
      const name = (e: Element) => `${e.tagName} ${e.getAttribute("aria-label") ?? e.getAttribute("name") ?? e.textContent}`;
      const outside = shownIn("*:not(option)").filter((e) => {
        const { left, right } = e.getBoundingClientRect();
        return left < -1 || right > 321;
      });
      const controls = shownIn("a, button, input");
      const over = controls.flatMap((a, i) =>
        controls.slice(i + 1).filter((b) => {
          if (a.contains(b) || b.contains(a)) return false;
          const [one, two] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
          return one.left < two.right - 1 && two.left < one.right - 1 && one.top < two.bottom - 1 && two.top < one.bottom - 1;
        }),
      );
      return { outside: outside.map(name), over: over.map(name), sideways: root.scrollWidth - root.clientWidth };
    });
    expect(wrong).toEqual({ outside: [], over: [], sideways: 0 });
  };
  await expect(sampleRow(page)).toBeVisible();
  await expectToFit(inbox(page));
  await expectToFit(nav(page));
  await openAccountMenu(page);
  expect((await menuCard(page).boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await expectToFit(menuCard(page));
  await item(page, "Your details").click();
  await expect(sheet(page)).toBeVisible();
  await expectToFit(sheet(page));
  await toggle(page).scrollIntoViewIfNeeded();
  await expect(sheet(page).getByText("· Off", { exact: true })).toBeInViewport();
  await expect(cancel(page)).toBeInViewport({ ratio: 1 });
  await cancel(page).click();
  await expect(sheet(page)).toHaveCount(0);

  await signOutFromInbox(page);
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("the frame, the menu and Your details follow dark mode, and work with the keyboard alone", { tag: ["@TC-745", "@TC-746", "@TC-747"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { email } = await startInInbox(page, "dark-keys");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.mouse.move(640, 5);
  const rail = nav(page);
  await expect(rail.locator("xpath=..")).toHaveCSS("background-color", darkColours.page);
  for (const card of [rail, inbox(page), nothingOpen(page)]) {
    await expect(card).toHaveCSS("background-color", darkColours.card);
    await expect(card).toHaveCSS("border-right-color", darkColours.line);
  }
  await expect(rail.getByRole("link", { name: "Inbox" })).toHaveCSS("color", darkColours.violetText);
  await expect(avatar(page)).toHaveCSS("color", darkColours.violetText);
  await expect(inbox(page).getByRole("heading", { level: 1 })).toHaveCSS("color", darkColours.ink);
  await openAccountMenu(page);
  await expect(menuCard(page)).toHaveCSS("background-color", darkColours.card);
  await expect(menuCard(page)).toHaveCSS("border-top-color", darkColours.line);
  await expect(menuCard(page).getByText("Priya Shah", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(menuCard(page).getByText(email, { exact: true })).toHaveCSS("color", darkColours.grey);
  for (const name of ["Your details", "Your recent sign-ins", "Sign out"]) await expect(item(page, name)).toHaveCSS("color", darkColours.ink);
  await item(page, "Your details").click();
  await expect(sheet(page)).toHaveCSS("background-color", darkColours.card);
  await expect(sheet(page)).toHaveCSS("border-left-color", darkColours.line);
  await expect(sheet(page).getByRole("heading")).toHaveCSS("color", darkColours.ink);
  for (const field of [firstName(page), surname(page), phoneField(sheet(page)).number, phoneField(sheet(page)).country.locator("+ div")]) {
    await expect(field).toHaveCSS("color", darkColours.ink);
    await expect(field).toHaveCSS("background-color", darkColours.card);
  }
  await expect(sheet(page).getByText(switchLabel)).toHaveCSS("color", darkColours.ink);
  await expect(toggle(page)).toHaveCSS("background-color", darkColours.card);
  await expect(cancel(page)).toHaveCSS("color", darkColours.violetText);
  await expect(saveChanges(sheet(page))).toHaveCSS("background-color", "rgb(124, 58, 237)");
  await expect(saveChanges(sheet(page))).toHaveCSS("color", white);
  await cancel(page).click();
  // The phone's bar, and More's menu, are dark too.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(rail).toHaveCSS("background-color", darkColours.card);
  await expect(rail).toHaveCSS("border-top-color", darkColours.line);
  await expect(rail.getByRole("link", { name: "Inbox" })).toHaveCSS("color", darkColours.violetText);
  await expect(rail.getByRole("link", { name: "Customers" })).toHaveCSS("color", darkColours.grey);
  await openAccountMenu(page);
  await expect(menuCard(page)).toHaveCSS("background-color", darkColours.card);
  await expect(item(page, "Settings")).toHaveCSS("color", darkColours.ink);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 860 });

  // From here on with the keyboard only.
  await page.emulateMedia({ colorScheme: "light" });
  /** Enter on the avatar opens the menu on its first item. Again if the page wasn't listening yet, having just opened. */
  const openByEnter = () =>
    expect(async () => {
      if ((await menu(page).count()) === 0) await page.keyboard.press("Enter");
      await expect(item(page, "Your details")).toBeFocused({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
  await page.reload();
  await tabTo(rail.getByRole("link", { name: "Inbox" }));
  await expectOneFocusOutline(page);
  await expect(rail.locator("span", { hasText: /^Inbox$/ })).toBeVisible();
  for (const stop of [rail.getByRole("link", { name: "Customers" }), rail.getByRole("link", { name: "Settings" }), avatar(page)]) {
    await page.keyboard.press("Tab");
    await expect(stop).toBeFocused();
    await expectOneFocusOutline(page);
  }
  await openByEnter();
  await expectOneFocusOutline(page);
  await page.keyboard.press("ArrowUp");
  await expect(item(page, "Sign out")).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Your details")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(avatar(page)).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Your details")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Your recent sign-ins")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/recent-sign-ins$/);

  // Your details: every field and button in turn, and Enter in a field saves.
  await openHere(page, "/inbox");
  await tabTo(avatar(page));
  await openByEnter();
  await page.keyboard.press("Enter");
  await expect(firstName(page)).toBeFocused();
  for (const stop of [surname(page), phoneField(sheet(page)).country, phoneField(sheet(page)).number, toggle(page), saveChanges(sheet(page)), cancel(page)]) {
    await page.keyboard.press("Tab");
    await expect(stop).toBeFocused();
    if (await stop.evaluate((e) => e.tagName === "SELECT")) {
      // The list of countries is invisible, over the flag and code: the outline is round those.
      await expect(stop.locator("+ div")).toHaveCSS("outline-style", "solid");
      await expect(stop.locator("+ div")).toHaveCSS("outline-color", colours.violet);
    } else await expectOneFocusOutline(page);
  }
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+Tab");
  await expect(surname(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Khan");
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toHaveCount(0);
  await expect(avatar(page, "Priya Khan")).toHaveText("PK");
  await expect(avatar(page, "Priya Khan")).toBeFocused();
  await expectOneFocusOutline(page);
});
