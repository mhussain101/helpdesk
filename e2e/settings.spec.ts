// Your details and Settings: names, timezone, the subdomain, and emails to customers and staff.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { expectCountryShown, linkFor, openAccountMenu, openHere, password, signIn, signUp, site, verify } from "./helpers";

test("a staff member changes their name and phone in Your details, and the avatar shows them at once", { tag: "@TC-81-01" }, async ({
  page,
}) => {
  const email = `details-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  await signUp(page, email);
  // Onboarding names the owner Priya Shah and skips the phone.
  await verify(page, await linkFor(email));

  // The sheet opens from the avatar menu with the names, no phone, and no email or team size to change.
  const avatar = page.getByRole("button", { name: "Your account: Priya Shah" });
  await avatar.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  const sheet = page.getByRole("dialog", { name: "Your details" });
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(480);
  const firstName = sheet.getByLabel("First name");
  const surname = sheet.getByLabel("Surname");
  const country = sheet.getByLabel("Country");
  const number = sheet.getByLabel("Number");
  await expect(firstName).toBeFocused();
  await expect(firstName).toHaveValue("Priya");
  await expect(surname).toHaveValue("Shah");
  await expect(country).toHaveValue("GB");
  await expect(number).toHaveValue("");
  await expect(sheet.getByRole("textbox")).toHaveCount(3);
  await expect(sheet.getByText(email)).toHaveCount(0);
  await expect(sheet.getByText(/team/i)).toHaveCount(0);

  // Onboarding's rules and words: every bad field is refused, nothing typed is lost, focus goes to the first.
  await firstName.fill("  ");
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Enter your first name")).toBeVisible();
  await expect(sheet.getByText("Enter a valid phone number")).toBeVisible();
  await expect(firstName).toBeFocused();
  await expect(number).toHaveValue("030 1234567");
  await firstName.fill("a".repeat(51));
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Use 50 characters or fewer")).toBeVisible();

  // A good save shuts the sheet, and the avatar and its menu show the new name at once.
  await firstName.fill("Aisha");
  await surname.fill("Khan");
  await number.fill("020 7946 0000");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  const renamed = page.getByRole("button", { name: "Your account: Aisha Khan" });
  await expect(renamed).toHaveText("AK");
  await expect(renamed).toBeFocused();
  await renamed.click();
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
  await expect(page.getByText("Aisha Khan", { exact: true })).toBeVisible();

  // The saved phone opens with its own country; another country's number is saved for that country.
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(number).toHaveValue("020 7946 0000");
  await expect(country).toHaveValue("GB");
  await country.selectOption("DE");
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(country).toHaveValue("DE");
  await expect(number).toHaveValue("030 1234567");
  await expectCountryShown(sheet, "DE", "+49");

  // Cancel and Escape change nothing.
  await surname.fill("Changed");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(renamed).toBeFocused();
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(surname).toHaveValue("Khan");
  await surname.fill("Changed");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(renamed).toHaveText("AK");

  // Clearing the phone removes it; it stays gone after a reload.
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await number.fill("");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Your account: Aisha Khan" }).click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(number).toHaveValue("");
  await sheet.getByRole("button", { name: "Close" }).click();

  // On a phone it opens from More, full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await expect(firstName).toHaveValue("Aisha");
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "More" })).toBeFocused();
});

test("the owner changes the workspace's name and timezone in Settings, and the avatar menu shows the name at once", { tag: "@TC-140-01" }, async ({
  page,
}) => {
  const email = `settings-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The cog, at the bottom of the rail above the avatar, opens Settings on the Workspace page, with no tickets.
  const rail = page.getByRole("navigation", { name: "Main" });
  const cog = rail.getByRole("link", { name: "Settings" });
  const avatar = page.getByRole("button", { name: "Your account: Priya Shah" });
  const [cogBox, avatarBox, customersBox] = [
    (await cog.boundingBox())!,
    (await avatar.boundingBox())!,
    (await rail.getByRole("link", { name: "Customers" }).boundingBox())!,
  ];
  expect(cogBox.y).toBeGreaterThan(customersBox.y + customersBox.height);
  expect(cogBox.y + cogBox.height).toBeLessThanOrEqual(avatarBox.y);
  await cog.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle("Settings · ChatNow");
  await expect(cog).toHaveAttribute("aria-current", "page");
  const menuPane = page.getByRole("region", { name: "Settings" });
  const workspacePane = page.getByRole("region", { name: "Workspace" });
  const menu = page.getByRole("navigation", { name: "Settings" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Settings"]);
  await expect(workspacePane.getByRole("heading", { level: 2, name: "Workspace" })).toBeVisible();
  await expect(menu.getByRole("link")).toHaveText(["Workspace", "Email"]);
  await expect(menu.getByRole("link", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Email" })).not.toHaveAttribute("aria-current");
  expect((await menuPane.boundingBox())!.width).toBe(260);

  // The subdomain and the data region are shown, never fields.
  // By role, which passes over the copy of the form Next keeps hidden.
  const name = page.getByRole("textbox", { name: "Workspace name" });
  const timezone = page.getByRole("combobox", { name: "Timezone" });
  await expect(name).toHaveValue("Smoke Test Co");
  await expect(page.getByRole("group", { name: "Subdomain" })).toContainText(`${subdomain}.localhost`);
  await expect(page.getByRole("group", { name: "Data region" })).toHaveText(/(EU \(Frankfurt\)|UK \(London\))Can't be changed$/);
  await expect(workspacePane.getByRole("textbox")).toHaveCount(1);
  await expect(workspacePane.getByRole("combobox")).toHaveCount(1);
  expect((await name.boundingBox())!.height).toBe(40);

  // A bad name is refused under its field, which takes focus, and nothing typed is lost.
  const save = page.getByRole("button", { name: "Save changes" });
  await timezone.selectOption("Asia/Tokyo");
  await name.fill(" x ");
  await save.click();
  await expect(page.getByText("Use at least 3 characters")).toBeVisible();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue(" x ");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  await name.fill("x".repeat(61));
  await save.click();
  await expect(page.getByText("Use 60 characters or fewer")).toBeVisible();
  await expect(name).toHaveValue("x".repeat(61));

  // A good one changes the sender name too, so it asks first (#153). Escape and Cancel save nothing and keep what is typed.
  const dialog = page.getByRole("dialog", { name: "Change the sender name too?" });
  const proceed = dialog.getByRole("button", { name: "Proceed" });
  await name.fill("  Acme Help ");
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("The name customers see on your emails will also change, from Smoke Test Co Support to Acme Help Support.");
  await expect(proceed).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(save).toBeFocused();
  await save.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(save).toBeFocused();
  await expect(name).toHaveValue("  Acme Help ");
  await expect(page.getByText("Changes saved")).toHaveCount(0);

  // Proceed saves it, and the avatar menu shows it without a reload.
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(name).toHaveValue("Acme Help");
  await expect(save).toBeFocused();
  await avatar.click();
  await expect(page.getByText("Acme Help", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  // The page kept from the first visit comes back with what is stored now, never the old name, and no old message.
  await menu.getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(name).toHaveValue("Acme Help");
  await name.fill("Acme Support");
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await cog.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(name).toHaveValue("Acme Support");
  await expect(page.getByRole("status").getByText("Changes saved")).toHaveCount(0);
  await name.fill("Acme Help");
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Acme Help");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  await expect(page.getByText("Changes saved")).toHaveCount(0);

  // Dark mode comes from the tokens.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(workspacePane).toHaveCSS("background-color", "rgb(28, 24, 41)");
  await page.emulateMedia({ colorScheme: "light" });

  // Under 1024 px, one pane at a time: the menu, then the page with "Settings" to go back.
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(menuPane).toBeVisible();
  await expect(workspacePane).toBeHidden();

  // A phone: Settings is the first item under More, and nothing scrolls sideways at 320 px.
  await page.setViewportSize({ width: 320, height: 700 });
  await menuPane.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await page.getByRole("button", { name: "More" }).click();
  const items = page.getByRole("menu", { name: "Your account" }).getByRole("menuitem");
  await expect(items).toHaveText(["Settings", "Your details", "Your recent sign-ins", "Sign out"]);
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Settings"]);
  await menu.getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Workspace"]);
  await expect(menuPane).toBeHidden();
  const saveBox = (await save.boundingBox())!;
  expect(saveBox.height).toBe(44);
  expect(saveBox.width).toBe((await name.boundingBox())!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "More" }).click();
  await expect(items.first()).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await workspacePane.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menuPane).toBeVisible();
});

test("the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there", { tag: "@TC-152-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `move-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const old = await signUp(page, email);
  const moved = `${old}-b`;
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The same owner, signed in on a second computer.
  const second = await browser.newContext();
  const elsewhere = await second.newPage();
  await elsewhere.goto(`${site(old)}/sign-in`);
  await signIn(elsewhere, email);
  await expect(elsewhere).toHaveURL(`${site(old)}/inbox`);

  // Escape and Cancel shut the dialog, change nothing and give focus back to the button.
  await openHere(page, "/settings/workspace");
  const open = page.getByRole("region", { name: "Workspace" }).getByRole("button", { name: "Change subdomain" });
  const dialog = page.getByRole("dialog", { name: "Change subdomain" });
  const subdomain = dialog.getByRole("textbox", { name: "New subdomain" });
  const passwordBox = dialog.getByLabel("Your password");
  const change = dialog.getByRole("button", { name: "Change subdomain" });
  await open.click();
  await expect(subdomain).toBeFocused();
  expect((await dialog.boundingBox())!.width).toBe(480);
  await subdomain.fill(moved);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(subdomain).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  // It needs another subdomain that is free, and the owner's password; a refusal keeps what was typed.
  await open.click();
  await subdomain.fill(old);
  await expect(dialog.getByText("That's already your subdomain")).toBeVisible();
  await expect(dialog.getByText("Taken", { exact: true })).toHaveCount(0);
  await subdomain.fill(moved);
  await expect(dialog.getByText("Available", { exact: true })).toBeVisible();
  await expect(dialog.getByText(`${moved}.localhost is available`)).toBeVisible();
  await change.click();
  await expect(dialog.getByText("Enter your password")).toBeVisible();
  await expect(passwordBox).toBeFocused();
  await passwordBox.fill("not-the-password-1");
  await change.click();
  await expect(dialog.getByText("That password is wrong")).toBeVisible();
  await expect(passwordBox).toBeFocused();
  await expect(subdomain).toHaveValue(moved);

  // The right one moves the helpdesk: the owner is at the new address's sign-in page.
  await passwordBox.fill(password);
  await change.click();
  await expect(page).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await expect(page.getByText(`Your subdomain is now ${moved}. Sign in to carry on.`)).toBeVisible();

  // The second computer is signed out too: the old address leads to the same page at the new one, which asks to sign in.
  await elsewhere.goto(`${site(old)}/inbox`);
  await expect(elsewhere).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await elsewhere.goto(`${site(old)}/contact?from=old`);
  await expect(elsewhere).toHaveURL(`${site(moved)}/contact?from=old`);

  // The owner is told by email, and nobody else can take the old subdomain.
  const news = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Smoke Test Co's helpdesk has a new address");
  await expect.poll(async () => (await news()).length).toBe(1);
  const { text } = (await news())[0];
  expect(text).toContain(`Priya Shah changed the subdomain from ${old} to ${moved}.`);
  expect(text).toContain(`Your helpdesk's email address is now ${moved}@mail.chatnow.help.`);
  await elsewhere.goto("/sign-up");
  await elsewhere.getByLabel("Subdomain").fill(old);
  await expect(elsewhere.getByText("That subdomain is taken")).toBeVisible();

  // An email to the old address still becomes a ticket, answered from the new one.
  await elsewhere.goto("/test-email");
  await elsewhere.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await elsewhere.getByLabel("To", { exact: true }).fill(`${old}@mail.chatnow.help`);
  await elsewhere.getByLabel("Subject").fill("Where is my parcel");
  await elsewhere.getByRole("button", { name: "Send", exact: true }).click();
  await expect(elsewhere.getByRole("status")).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
  await expect.poll(async () => (await readCapturedEmails()).find((m) => m.to === tom)?.from).toBe(
    `Smoke Test Co Support <${moved}@mail.chatnow.help>`,
  );
  await second.close();

  // The owner signs in at the new address. Switching back is allowed, and is the second change of the 30 days.
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(moved)}/inbox`);
  await openHere(page, "/recent-sign-ins");
  await expect(page.getByText("Signed out: subdomain changed").first()).toBeVisible();
  await openHere(page, "/settings/workspace");
  await open.click();
  await subdomain.fill(old);
  await passwordBox.fill(password);
  await change.click();
  await expect(page).toHaveURL(new RegExp(`^${site(old)}/sign-in`));
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(old)}/inbox`);

  // A third is refused until the first of the two is 30 days old.
  await openHere(page, "/settings/workspace");
  await open.click();
  await expect(dialog.getByText(/^You've changed the subdomain twice in 30 days\. You can change it again on \d{1,2} [A-Z][a-z]{2} \d{4}\.$/)).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(open).toBeFocused();
});

test("the owner copies the helpdesk's address, and changes the sender name and the switch that emails to customers use", { tag: "@TC-153-01" }, async ({ page, context }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const email = `sender-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const menu = page.getByRole("navigation", { name: "Settings" });
  const pane = page.getByRole("region", { name: "Email", exact: true });
  const senderName = pane.getByRole("textbox", { name: "Sender name" });
  const poweredBy = pane.getByRole("switch", { name: 'Show "Powered by ChatNow" on emails' });
  const save = pane.getByRole("button", { name: "Save changes" });
  const saved = pane.getByRole("status").getByText("Changes saved");
  await openHere(page, "/settings");
  await menu.getByRole("link", { name: "Email" }).click();
  await expect(page).toHaveURL(/\/settings\/email$/);
  await expect(menu.getByRole("link", { name: "Email" })).toHaveAttribute("aria-current", "page");
  await expect(pane.getByRole("heading", { level: 2, name: "Email" })).toBeVisible();

  // The address, which Copy puts on the clipboard, saying so for 2 seconds.
  const address = pane.getByRole("group", { name: "Your helpdesk's email address" });
  await expect(address).toContainText(`${subdomain}@mail.chatnow.help`);
  await expect(address).toContainText("Email sent to this address becomes a ticket, and your replies come from it.");
  await address.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(address.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${subdomain}@mail.chatnow.help`);
  await expect(address.getByRole("button", { name: "Copy", exact: true })).toBeVisible();

  // What a workspace starts with.
  await expect(senderName).toHaveValue("Smoke Test Co Support");
  await expect(pane.getByText("The name customers see on your emails.")).toBeVisible();
  await expect(poweredBy).toBeChecked();
  await expect(pane.getByText("· On")).toBeVisible();
  expect(await poweredBy.boundingBox()).toMatchObject({ width: 48, height: 28 });
  await expect(pane.getByText("You can email customers 100 times a day. 0 used today.")).toBeVisible();

  // The switch turns by keyboard, and only Save changes saves it.
  await poweredBy.focus();
  await page.keyboard.press("Space");
  await expect(poweredBy).not.toBeChecked();
  await expect(pane.getByText("· Off")).toBeVisible();
  await page.reload();
  await expect(poweredBy).toBeChecked();

  // A bad sender name is refused under its field, which takes focus, and the switch stays as it was turned.
  await poweredBy.click();
  await senderName.fill(" ");
  await save.click();
  await expect(pane.getByText("Enter a sender name")).toBeVisible();
  await expect(senderName).toBeFocused();
  await expect(poweredBy).not.toBeChecked();
  await senderName.fill("x".repeat(61));
  await save.click();
  await expect(pane.getByText("Use 60 characters or fewer")).toBeVisible();

  // A good one is saved together with the switch.
  await senderName.fill("  Smoke Customer Care ");
  await save.click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(senderName).toHaveValue("Smoke Customer Care");
  await expect(poweredBy).not.toBeChecked();
  await expect(saved).toHaveCount(0);

  // The next reply comes from that name and is signed with it, without "Powered by ChatNow", and counts as used.
  await openHere(page, "/inbox");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
  expect((await readCapturedEmails()).find((m) => m.to === tom)).toMatchObject({
    from: `Smoke Customer Care <${subdomain}@mail.chatnow.help>`,
    text: "It's on its way.\n\nPriya\nSmoke Customer Care",
  });

  // The customer pages keep the line. A name the owner typed stays when the workspace is renamed, with no question.
  await openHere(page, "/contact");
  await expect(page.getByRole("contentinfo")).toHaveText("Powered by ChatNow");
  await openHere(page, "/settings/workspace");
  const workspacePane = page.getByRole("region", { name: "Workspace" });
  await workspacePane.getByRole("textbox", { name: "Workspace name" }).fill("Renamed Co");
  await workspacePane.getByRole("button", { name: "Save changes" }).click();
  await expect(workspacePane.getByRole("status").getByText("Changes saved")).toBeVisible();
  await menu.getByRole("link", { name: "Email" }).click();
  await expect(senderName).toHaveValue("Smoke Customer Care");
  await expect(pane.getByText("You can email customers 100 times a day. 1 used today.")).toBeVisible();

  // Dark mode comes from the tokens. A phone shows the page by itself, and nothing scrolls sideways at 320 px.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(pane).toHaveCSS("background-color", "rgb(28, 24, 41)");
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Email"]);
  expect((await save.boundingBox())!.height).toBe(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await pane.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menu.getByRole("link", { name: "Email" })).toBeVisible();
});

test("the owner adds support addresses and tests one, whose status changes without a reload, and a ticket says which one it was written to", { tag: "@TC-203-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const now = Date.now();
  const [email, support, billing] = [`support-${now}@example.com`, `help-${now}@example.com`, `billing-${now}@example.com`];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co
  const builtIn = `${subdomain}@mail.chatnow.help`;

  await openHere(page, "/settings/email");
  const part = page.getByRole("region", { name: "Your own support addresses" });
  const field = part.getByRole("textbox", { name: "Support address" });
  const add = part.getByRole("button", { name: "Add address" });
  const rows = part.getByRole("list", { name: "Your own support addresses" }).getByRole("listitem");
  await expect(part).toContainText(`to ${builtIn} and email sent to them becomes a ticket. Up to 5.`);

  // Refused in place, with the cursor back in the field.
  for (const [typed, error] of [["help", "Enter a valid email address"], [builtIn, "That's your helpdesk's own address"]]) {
    await field.fill(typed);
    await add.click();
    await expect(part.getByText(error)).toBeVisible();
    await expect(field).toBeFocused();
  }

  // A new address isn't tested yet, and says what to do.
  await field.fill(support);
  await add.click();
  await expect(rows).toHaveCount(1);
  await expect(field).toHaveValue("");
  await expect(rows.first().getByRole("status")).toHaveText("Not tested yet");
  await expect(rows.first()).toContainText(`In your email provider, forward ${support} to ${builtIn}. Then press Send test email.`);
  await field.fill(support.toUpperCase());
  await add.click();
  await expect(part.getByText("You've already added that address")).toBeVisible();

  // The test email goes out, is forwarded in, and the status changes by itself.
  await rows.first().getByRole("button", { name: "Send test email" }).click();
  await expect(rows.first().getByRole("status")).toHaveText("Waiting for the test email. This can take 2 minutes.");
  const tests = (await readCapturedEmails()).filter((m) => m.to === support);
  expect(tests).toHaveLength(1);
  expect(tests[0].subject).toBe("ChatNow forwarding test");
  const context = await browser.newContext();
  const mail = await context.newPage();
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace it is forwarded to").fill(builtIn);
  await mail.getByLabel("Support address", { exact: true }).fill(support);
  await mail.getByRole("button", { name: "Forward" }).click();
  await expect(mail.getByRole("status")).toHaveText(`The test email to ${support} was forwarded to Smoke Test Co.`);
  await expect(rows.first().getByRole("status")).toHaveText(/^Forwarding works · tested \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/, { timeout: 15_000 });

  // An email to the only address just says "By email"; with two, it says which one it was written to.
  await mail.goto("/test-email");
  await mail.getByLabel("From").fill(`Tom Baker <tom-${now}@example.com>`);
  await mail.getByLabel("To", { exact: true }).fill(`${billing}, ${builtIn}`);
  await field.fill(billing);
  await add.click();
  await expect(rows).toHaveCount(2);
  await mail.getByRole("button", { name: "Send", exact: true }).click();
  await expect(mail.getByRole("status")).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
  // From one of the business's own addresses it is held.
  await mail.getByRole("link", { name: "Start a new email" }).click();
  await mail.getByLabel("From").fill(support);
  await mail.getByLabel("To", { exact: true }).fill(builtIn);
  await mail.getByRole("button", { name: "Send", exact: true }).click();
  await expect(mail.getByRole("status")).toHaveText("Held in Smoke Test Co: From one of your own addresses. Nothing was sent.");
  await context.close();

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const byEmail = (words: string) => page.getByRole("list", { name: "Conversation" }).getByText(words, { exact: true });
  await openHere(page, "/inbox");
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(byEmail(`By email to ${billing}`)).toBeVisible();
  const ticketUrl = page.url();

  // Remove takes an address off at once, with no dialog. With one left the ticket says "By email".
  await openHere(page, "/settings/email");
  await part.getByRole("button", { name: `Remove ${billing}` }).click();
  await expect(rows).toHaveCount(1);
  await page.goto(ticketUrl);
  await expect(byEmail("By email")).toBeVisible();

  // A phone: each button is full width and 44 px high, and nothing scrolls sideways.
  await openHere(page, "/settings/email");
  await page.setViewportSize({ width: 320, height: 700 });
  const sendAgain = (await rows.first().getByRole("button", { name: "Send test email" }).boundingBox())!;
  expect([sendAgain.width, sendAgain.height]).toEqual([(await rows.first().boundingBox())!.width, 44]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("Google's code to confirm forwarding shows under its support address, and goes once that address's test passes", { tag: "@TC-204-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const now = Date.now();
  const [email, support, billing] = [`google-${now}@example.com`, `help-google-${now}@example.com`, `billing-google-${now}@example.com`];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const builtIn = `${subdomain}@mail.chatnow.help`;

  await openHere(page, "/settings/email");
  const part = page.getByRole("region", { name: "Your own support addresses" });
  const rows = part.getByRole("list", { name: "Your own support addresses" }).getByRole("listitem");
  for (const [i, address] of [support, billing].entries()) {
    await part.getByRole("textbox", { name: "Support address" }).fill(address);
    await part.getByRole("button", { name: "Add address" }).click();
    await expect(rows).toHaveCount(i + 1);
  }

  const context = await browser.newContext();
  const mail = await context.newPage();
  /** Google writes to the workspace about this address. Returns its code. */
  const sendCode = async (address: string) => {
    await mail.goto("/test-email");
    await mail.getByLabel("Workspace the code is sent to").fill(builtIn);
    await mail.getByLabel("Address Gmail is to forward").fill(address);
    await mail.getByRole("button", { name: "Send the code" }).click();
    await expect(mail.getByRole("status")).toContainText(`for ${address} was sent to Smoke Test Co.`);
    return (await mail.getByRole("status").innerText()).match(/\d{9}/)![0];
  };

  // Under the address it names, and a second code takes the first one's place.
  const first = await sendCode(billing);
  await openHere(page, "/settings/email");
  await expect(rows.nth(1)).toContainText(`Google sent a code to confirm forwarding from ${billing}: ${first}`);
  await expect(rows.nth(0)).not.toContainText("Google sent a code");
  const second = await sendCode(billing);
  // One for an address that isn't listed shows nowhere.
  await sendCode(`someone-${now}@example.com`);
  await openHere(page, "/settings/email");
  await expect(part.getByText("Google sent a code")).toHaveCount(1);
  await expect(rows.nth(1)).toContainText(`forwarding from ${billing}: ${second}`);
  await expect(rows.nth(1)).toContainText("Enter it in Gmail's forwarding settings, or open Google's confirmation link. Then send a test email.");
  const link = rows.nth(1).getByRole("link", { name: "open Google's confirmation link" });
  await expect(link).toHaveAttribute("href", /^https:\/\/mail-settings\.google\.com\/mail\/vf-/);

  // A phone: nothing scrolls sideways.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Once the address's test passes, the box goes.
  await rows.nth(1).getByRole("button", { name: "Send test email" }).click();
  await expect(rows.nth(1).getByRole("status")).toHaveText("Waiting for the test email. This can take 2 minutes.");
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace it is forwarded to").fill(builtIn);
  await mail.getByLabel("Support address", { exact: true }).fill(billing);
  await mail.getByRole("button", { name: "Forward" }).click();
  await expect(rows.nth(1).getByRole("status")).toHaveText(/^Forwarding works/, { timeout: 15_000 });
  await expect(part.getByText("Google sent a code")).toHaveCount(0);
  await context.close();

  // None of Google's emails became a ticket.
  await openHere(page, "/inbox");
  await expect(page.getByRole("region", { name: "Inbox", exact: true }).getByText(/Gmail Forwarding Confirmation/)).toHaveCount(0);
});

test("the owner adds their own domain, sees its records found and the domain verified without a reload, and removes it", { tag: "@TC-205-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const now = Date.now();
  const [email, domain] = [`domain-${now}@example.com`, `acme-${now}.example`];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const builtIn = `${subdomain}@mail.chatnow.help`;

  await openHere(page, "/settings/email");
  const part = page.getByRole("region", { name: "Send from your own domain" });
  const field = part.getByRole("textbox", { name: "Your domain" });
  const add = part.getByRole("button", { name: "Add domain" });
  await expect(part).toContainText(`Your emails to customers come from ${builtIn}.`);

  // Refused in place, with the cursor back in the field.
  for (const [typed, error] of [
    ["", "Enter a domain, like acme.com"],
    ["https://acme.com", "That isn't a domain. Enter it like acme.com"],
    ["gmail.com", "Free email domains like gmail.com can't be used. Enter a domain your business owns."],
    ["chatnow.help", "Another helpdesk already uses that domain"],
  ]) {
    await field.fill(typed);
    await add.click();
    await expect(part.getByText(error)).toBeVisible();
    await expect(field).toBeFocused();
  }

  // Added: 3 records, none found yet, each to copy, and the days left.
  await field.fill(domain.toUpperCase());
  await add.click();
  await expect(part.getByText("Not verified yet")).toBeVisible();
  await expect(part.getByRole("heading", { name: "Send from your own domain" })).toBeFocused();
  await expect(part).toContainText(`Add these 3 records where you manage ${domain}'s DNS, then press Check now.`);
  await expect(part).toContainText("A domain that isn't verified within 7 days is removed. 7 days left.");
  const records = part.getByRole("table").getByRole("row").filter({ hasText: "CNAME" });
  await expect(records).toHaveCount(3);
  await expect(records.getByText("Not found", { exact: true })).toHaveCount(3);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const name = await records.first().getByRole("cell").nth(1).locator("span").first().innerText();
  expect(name).toMatch(new RegExp(`^[0-9a-f]{32}\\._domainkey\\.${domain.replace(".", "\\.")}$`));
  // Only the page's own part scrolls, never the window.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(900);
  await records.first().getByRole("button", { name: "Copy name" }).click();
  await expect(records.first().getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(name);

  // A phone: the page doesn't scroll sideways, the table does.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(await part.getByRole("region", { name: "DNS records" }).evaluate((table) => table.scrollWidth > table.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });

  // The mail service says it is verified while Check now looks: the page changes by itself.
  const context = await browser.newContext();
  const service = await context.newPage();
  /** The mail service says this of the domain from now on. */
  const say = async (state: "Verified" | "Not verified") => {
    await service.goto("/test-email");
    await service.getByLabel("Own domain").fill(domain);
    await service.getByRole("button", { name: state, exact: true }).click();
    await expect(service.getByRole("status")).toHaveText(`${domain} in Smoke Test Co is ${state.toLowerCase()} now.`);
  };
  await part.getByRole("button", { name: "Check now" }).click();
  await expect(part.getByRole("button", { name: "Checking" })).toBeVisible();
  await expect(part).toContainText("This page updates by itself.");
  await say("Verified");
  await expect(part.getByRole("status")).toHaveText(`${domain} is verified.`, { timeout: 15_000 });
  await expect(part.getByText("Verified", { exact: true })).toBeVisible();
  await expect(part.getByRole("table")).toHaveCount(0);
  await expect(part).not.toContainText("days left");
  await expect(part.getByText(/^Last checked \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\. All 3 records found\.$/)).toBeVisible();
  // And back: its records show again.
  await say("Not verified");
  await openHere(page, "/settings/email");
  await expect(records.getByText("Not found", { exact: true })).toHaveCount(3);
  await expect(part.getByText("Not verified", { exact: true })).toBeVisible();
  await context.close();

  // Removing asks first: Cancel changes nothing.
  const dialog = page.getByRole("dialog", { name: `Remove ${domain}?` });
  const remove = part.getByRole("button", { name: "Remove domain" });
  await remove.click();
  await expect(dialog).toContainText(
    `Your emails to customers will come from ${builtIn} again, at most 100 a day. Your support addresses stay, and customers can still write to them.`,
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(records).toHaveCount(3);
  await remove.click();
  await dialog.getByRole("button", { name: "Remove domain" }).click();
  await expect(field).toBeVisible();
  await expect(part.getByRole("heading", { name: "Send from your own domain" })).toBeFocused();
  await expect(records).toHaveCount(0);

  // It can be added again.
  await field.fill(domain);
  await add.click();
  await expect(records).toHaveCount(3);
});

/** In Settings, Email: adds the support address and sends its test, which the business's email provider forwards in, on the test page in service. */
async function addTestedAddress(page: Page, service: Page, builtIn: string, address: string) {
  const addresses = page.getByRole("region", { name: "Your own support addresses" });
  const row = addresses.getByRole("listitem").filter({ hasText: address });
  await addresses.getByRole("textbox", { name: "Support address" }).fill(address);
  await addresses.getByRole("button", { name: "Add address" }).click();
  await expect(row).toBeVisible();
  await expect(addresses.getByRole("button", { name: `Use for replies: ${address}` })).toHaveCount(0);
  await row.getByRole("button", { name: "Send test email" }).click();
  await expect(row.getByRole("status")).toHaveText("Waiting for the test email. This can take 2 minutes.");
  await service.goto("/test-email");
  await service.getByLabel("Workspace it is forwarded to").fill(builtIn);
  await service.getByLabel("Support address", { exact: true }).fill(address);
  await service.getByRole("button", { name: "Forward" }).click();
  await expect(service.getByRole("status")).toHaveText(`The test email to ${address} was forwarded to Smoke Test Co.`);
  await expect(row.getByRole("status")).toHaveText(/^Forwarding works/, { timeout: 15_000 });
}

test("emails to customers come from a tested address at the verified domain, the owner chooses another, and removing it hands over", { tag: "@TC-206-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const domain = `acme-${now}.example`;
  const [email, tom, support, billing] = [`reply-${now}@example.com`, `tom-${now}@example.com`, `support@${domain}`, `billing@${domain}`];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co
  const builtIn = `${subdomain}@mail.chatnow.help`;
  const context = await browser.newContext();
  const service = await context.newPage();

  await openHere(page, "/settings/email");
  const addresses = page.getByRole("region", { name: "Your own support addresses" });
  const own = page.getByRole("region", { name: "Send from your own domain" });
  const row = (address: string) => addresses.getByRole("listitem").filter({ hasText: address });
  const chooseButton = (address: string) => addresses.getByRole("button", { name: `Use for replies: ${address}` });
  const limit = page.getByText("You can email customers 100 times a day.");

  // A verified domain isn't enough: one step is left.
  await own.getByRole("textbox", { name: "Your domain" }).fill(domain);
  await own.getByRole("button", { name: "Add domain" }).click();
  await expect(own.getByText("Not verified yet")).toBeVisible();
  await service.goto("/test-email");
  await service.getByLabel("Own domain").fill(domain);
  await service.getByRole("button", { name: "Verified", exact: true }).click();
  await expect(service.getByRole("status")).toHaveText(`${domain} in Smoke Test Co is verified now.`);
  await openHere(page, "/settings/email");
  await expect(own).toContainText(`One step left. Add a support address at ${domain} and send it a test email. Until then your emails to customers come from ${builtIn}.`);
  await expect(limit).toBeVisible();

  const addTested = (address: string) => addTestedAddress(page, service, builtIn, address);

  // The first tested address becomes the reply address without a click or a reload.
  await addTested(support);
  await expect(row(support).getByText("Reply address", { exact: true })).toBeVisible();
  await expect(addresses.getByText(`Your emails to customers now come from ${support}.`)).toBeVisible();
  await expect(own).toContainText(`Your emails to customers come from ${support}.`);
  await expect(page.getByText(`Email sent to this address becomes a ticket. Your replies come from ${support}.`)).toBeVisible();
  await expect(limit).toHaveCount(0);

  // A second one can be chosen instead.
  await addTested(billing);
  await expect(row(billing).getByText("Reply address", { exact: true })).toHaveCount(0);
  await chooseButton(billing).click();
  await expect(row(billing).getByText("Reply address", { exact: true })).toBeVisible();
  await expect(addresses.getByText(`Your emails to customers now come from ${billing}.`)).toBeVisible();
  await expect(chooseButton(support)).toBeVisible();

  // A receipt and a reply come from it; the reply's bounce is told of by that address, and finds its ticket.
  const settingsUrl = page.url();
  await service.goto("/test-email");
  await service.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await service.getByLabel("To", { exact: true }).fill(builtIn);
  await service.getByRole("button", { name: "Send", exact: true }).click();
  await expect(service.getByRole("status")).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
  await openHere(page, "/inbox");
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  await page.getByLabel("Your reply").fill("It's on its way.");
  await page.getByRole("button", { name: "Send reply" }).click();
  const emails = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await expect.poll(async () => (await emails()).map(({ from, replyTo }) => ({ from, replyTo }))).toEqual(Array(2).fill({ from: `Smoke Test Co Support <${billing}>`, replyTo: billing }));
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  await expect(conversation).toContainText(`Emailed to ${tom}`);
  await service.goto("/test-email");
  await service.getByLabel("Workspace's address").fill(builtIn);
  await service.getByLabel("Bounce the last reply on ticket #").fill("2");
  await service.getByRole("button", { name: "Bounce", exact: true }).click();
  await expect(service.getByRole("status")).toHaveText(`The last reply on ticket #2 in Smoke Test Co couldn't be delivered to ${tom}.`);
  await context.close();
  await page.reload();
  await expect(conversation).toContainText(`Couldn't be delivered to ${tom}`);
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("open");

  // Removing the reply address asks first, and says who takes over: the other address, then the built-in one.
  await page.goto(settingsUrl);
  await addresses.getByRole("button", { name: `Remove ${billing}` }).click();
  const dialog = (address: string) => page.getByRole("dialog", { name: `Remove ${address}?` });
  await expect(dialog(billing)).toContainText(
    `It's your reply address. Your emails to customers will come from ${support} instead, and email sent to ${billing} will no longer become a ticket.`,
  );
  await dialog(billing).getByRole("button", { name: "Cancel" }).click();
  await expect(row(billing).getByText("Reply address", { exact: true })).toBeVisible();
  await addresses.getByRole("button", { name: `Remove ${billing}` }).click();
  await dialog(billing).getByRole("button", { name: "Remove address" }).click();
  await expect(row(billing)).toHaveCount(0);
  await expect(addresses.getByRole("heading", { name: "Your own support addresses" })).toBeFocused();
  await expect(row(support).getByText("Reply address", { exact: true })).toBeVisible();
  await addresses.getByRole("button", { name: `Remove ${support}` }).click();
  await expect(dialog(support)).toContainText(
    `It's your reply address. Your emails to customers will come from ${builtIn} again, at most 100 a day, and email sent to ${support} will no longer become a ticket.`,
  );
  await dialog(support).getByRole("button", { name: "Remove address" }).click();
  await expect(own).toContainText("One step left.");
  await expect(limit).toBeVisible();
});

test("a domain that stops being verified falls back to the built-in address, and is back as it was when its records are, with one email to the owner each time", { tag: "@TC-207-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const domain = `acme-${now}.example`;
  const [email, tom, support] = [`broken-${now}@example.com`, `tom-broken-${now}@example.com`, `support@${domain}`];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co
  const builtIn = `${subdomain}@mail.chatnow.help`;
  const context = await browser.newContext();
  const service = await context.newPage();
  const own = page.getByRole("region", { name: "Send from your own domain" });
  const limit = page.getByText("You can email customers 100 times a day.");
  const say = async (state: "Verified" | "Not verified") => {
    await service.goto("/test-email");
    await service.getByLabel("Own domain").fill(domain);
    await service.getByRole("button", { name: state, exact: true }).click();
    await expect(service.getByRole("status")).toHaveText(`${domain} in Smoke Test Co is ${state === "Verified" ? "" : "not "}verified now.`);
  };
  const aboutDomain = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject.startsWith(domain)).map(({ subject }) => subject);

  await openHere(page, "/settings/email");
  await own.getByRole("textbox", { name: "Your domain" }).fill(domain);
  await own.getByRole("button", { name: "Add domain" }).click();
  await expect(own.getByText("Not verified yet")).toBeVisible();
  await say("Verified");
  await openHere(page, "/settings/email");
  await addTestedAddress(page, service, builtIn, support);
  await expect(own).toContainText(`Your emails to customers come from ${support}.`);

  // It breaks: Settings says so, with the records back.
  await say("Not verified");
  await openHere(page, "/settings/email");
  await expect(own.getByText("Not verified", { exact: true })).toBeVisible();
  await expect(own).toContainText(
    `${domain} is no longer verified, so your emails to customers come from ${builtIn}, at most 100 a day. Put back the records marked Not found and it works again by itself.`,
  );
  await expect(own.getByText("Not found", { exact: true })).toHaveCount(3);
  await expect(own).not.toContainText("is removed.");
  await expect(limit).toBeVisible();
  const broke = `${domain} is no longer verified for Smoke Test Co's helpdesk`;
  await expect.poll(aboutDomain).toEqual([broke]);
  const settingsUrl = page.url();

  // Emails to customers come from the built-in address meanwhile.
  await service.goto("/test-email");
  await service.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await service.getByLabel("To", { exact: true }).fill(builtIn);
  await service.getByRole("button", { name: "Send", exact: true }).click();
  await expect(service.getByRole("status")).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
  const senders = async () => (await readCapturedEmails()).filter((m) => m.to === tom).map(({ from }) => from);
  await expect.poll(senders).toEqual([`Smoke Test Co Support <${builtIn}>`]);

  // It works again by itself. Said twice, it is still one email each.
  await say("Not verified");
  await say("Verified");
  await say("Verified");
  await page.goto(settingsUrl);
  await expect(own.getByText("Verified", { exact: true })).toBeVisible();
  await expect(own).toContainText(`Your emails to customers come from ${support}.`);
  await expect(limit).toHaveCount(0);
  await expect.poll(aboutDomain).toEqual([broke, `${domain} is verified again`]);
  await context.close();
});

test("a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out", { tag: "@TC-154-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `staff-mail-${Date.now()}@example.com`;
  const tom = `tom-staff-mail-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const aboutTickets = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.text.includes("open Your details"));
  const latest = async (sent: number) => {
    await expect.poll(async () => (await aboutTickets()).length).toBe(sent);
    return (await aboutTickets()).at(-1)!;
  };

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const emailIn = async (subject: string, message: string, outcome: string, inReplyTo = "") => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Message", { exact: true }).fill(message);
    await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    await expect(mail.getByRole("status")).toContainText(outcome);
  };

  // Off until they turn it on: this ticket is never emailed, as the count of emails below shows.
  await emailIn("Before the switch", "Hello?", "Ticket #2 made");

  // The switch works by keyboard, says its state in words, and is saved by Save changes only.
  const sheet = page.getByRole("dialog", { name: "Your details" });
  const toggle = sheet.getByRole("switch", { name: "Email me about new tickets and customer replies" });
  const openDetails = async () => {
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name: "Your details" }).click();
  };
  await openDetails();
  await expect(toggle).not.toBeChecked();
  await expect(sheet.getByText("· Off")).toBeVisible();
  await toggle.press("Space");
  await expect(sheet.getByText("· On")).toBeVisible();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await openDetails();
  await expect(toggle).not.toBeChecked();
  await toggle.press("Space");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await openDetails();
  await expect(toggle).toBeChecked();
  await expect(sheet.getByText("· On")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();

  // A new ticket, then a reply on it: each one email, from ChatNow itself, with the customer's message.
  await emailIn("Where is my parcel", "It was due on Monday.", "Ticket #3 made");
  const first = await latest(1);
  expect(first.subject).toBe("New ticket #3: Where is my parcel");
  expect(first.text).toContain(`Tom Baker (${tom}) wrote:\n\nIt was due on Monday.`);
  expect(first.from).toBeUndefined();
  await emailIn("Re: Where is my parcel", "Any news?", "Reply added to ticket #3", "3");
  const second = await latest(2);
  expect(second.subject).toBe("Tom Baker replied on #3: Where is my parcel");
  expect(second.text).toContain("Any news?");

  // The owner's own reply isn't emailed to them, but its bounce is.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("3");
  await mail.getByRole("button", { name: "Bounce", exact: true }).click();
  const third = await latest(3);
  expect(third.subject).toBe("Your reply on #3 couldn't be delivered");
  expect(third.text).toContain(`couldn't be delivered to ${tom}. Check the address is right. The ticket is Open again.`);

  // "Open ticket", in a browser that isn't signed in: signing in leads on to the ticket.
  const link = third.html.match(/<a href="([^"]+)"[^>]*>Open ticket<\/a>/)![1];
  expect(new URL(link).origin).toBe(site(subdomain));
  await mail.goto(link);
  await expect(mail).toHaveURL(/\/sign-in\?ticket=/);
  await signIn(mail, email);
  await expect(mail).toHaveURL(link);
  await expect(mail.getByRole("region", { name: "Where is my parcel" })).toBeVisible();
  // Signed in there already, it opens at once.
  await page.goto(link);
  await expect(ticket).toBeVisible();
  await context.close();
});
