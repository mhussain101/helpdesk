// Settings: the name, timezone, subdomain, and emails to customers and staff.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  anotherOwner, colours, darkColours, emailsTo, expectBusy, expectFieldMessage, expectFieldRefused, expectFits, expectNoLightBox, expectNoMessage, expectOneFocusOutline, expectOverPage, holdBack, linkFor, linkIn, mailServiceOf, openAccountMenu, openHere,
  openTicketOn, otherBrowser, password, sampleSubject, shown, signIn, signUp, site, tabTo, useOwnIp, verify,
} from "./helpers";
import { typeInTicket } from "./new-ticket-sheet";

// Settings, Workspace: area 12 of the test pack, docs/test-scripts/area-12-….md. The business's page is in web-form.spec.ts.
const workspacePane = (page: Page) => page.getByRole("region", { name: "Workspace" });
const settingsMenu = (page: Page) => page.getByRole("navigation", { name: "Settings" });
// By role, which passes over the copy of the form Next keeps hidden.
const workspaceName = (page: Page) => page.getByRole("textbox", { name: "Workspace name" });
const timezoneList = (page: Page) => page.getByRole("combobox", { name: "Timezone" });
const saveChanges = (page: Page) => workspacePane(page).getByRole("button", { name: "Save changes" });
const changesSaved = (page: Page) => workspacePane(page).getByRole("status").getByText("Changes saved");
const senderQuestion = (page: Page) => page.getByRole("dialog", { name: "Change the sender name too?" });
const subdomainShown = (page: Page) => page.getByRole("group", { name: "Subdomain" });

/** Signs up an owner, Priya Shah of Smoke Test Co, and opens Settings, Workspace on a computer. */
async function ownerInSettings(page: Page) {
  const email = `settings-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await openHere(page, "/settings/workspace");
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co");
  return { email, subdomain };
}

/** The green box "Changes saved", above the first field. */
async function expectSaved(page: Page) {
  await expect(changesSaved(page)).toBeVisible();
  await expect(changesSaved(page)).toHaveCSS("color", colours.green);
  await expect(changesSaved(page)).toHaveCSS("border-top-color", colours.green);
  expect((await changesSaved(page).boundingBox())!.y).toBeLessThan((await workspaceName(page).boundingBox())!.y);
}

test("the cog opens Settings on the Workspace page, with what the helpdesk was set up with", { tag: ["@TC-1201", "@TC-1202", "@TC-1203", "@TC-1204"] }, async ({ page }) => {
  const { subdomain } = await ownerInSettings(page);
  await openHere(page, "/inbox");
  const rail = page.getByRole("navigation", { name: "Main" });
  const cog = rail.getByRole("link", { name: "Settings" });
  const menuPane = page.getByRole("region", { name: "Settings" });
  const pane = workspacePane(page);

  // The cog is at the bottom of the rail, just above the avatar, and says what it is under the pointer.
  const boxes = [rail.getByRole("link", { name: "Customers" }), cog, page.getByRole("button", { name: "Your account: Priya Shah" })];
  const [customers, own, avatar] = await Promise.all(boxes.map(async (e) => (await e.boundingBox())!));
  expect(own.y).toBeGreaterThan(customers.y + customers.height);
  expect(own.y + own.height).toBeLessThanOrEqual(avatar.y);
  const tooltip = rail.getByText("Settings", { exact: true });
  await expect(tooltip).toBeHidden();
  await cog.hover();
  await expect(tooltip).toBeVisible();

  /** It has the grey fill and the violet line of the current one, or not. */
  const expectCurrent = async (link: Locator, current = true) => {
    if (current) await expect(link).toHaveAttribute("aria-current", "page");
    else await expect(link).not.toHaveAttribute("aria-current");
    await expect(link).toHaveCSS("background-color", current ? colours.selected : "rgba(0, 0, 0, 0)");
    await expect(link).toHaveCSS("box-shadow", current ? /rgb\(109, 40, 217\) 3px 0px 0px 0px inset/ : "none");
  };
  await cog.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle("Settings · ChatNow");
  await page.mouse.move(0, 0);
  await expectCurrent(cog);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Settings"]);
  await expect(shown(page, sampleSubject)).toHaveCount(0);
  expect((await menuPane.boundingBox())!.width).toBe(260);
  expect((await pane.boundingBox())!.x).toBeGreaterThan((await menuPane.boundingBox())!.x + 260);

  // The Workspace page, from top to bottom. The list of timezones is in its text too.
  await expect(pane.getByRole("heading", { level: 2, name: "Workspace" })).toBeVisible();
  await expect(pane).toHaveText(
    new RegExp(
      `^Workspace\\s+Workspace name\\s+Subdomain\\s+${subdomain}\\s*\\.localhost\\s+Change subdomain\\s+Data region\\s+UK \\(London\\)\\s+Can't be changed\\s+Timezone[\\s\\S]*\\sFiles: 0 MB of 1 GB used\\s+Save changes$`,
    ),
    { useInnerText: true },
  );
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co");
  await expect(timezoneList(page).locator("option:checked")).toHaveText(/^London \(UTC\+0[01]:00\)$/);
  await expect(saveChanges(page)).toHaveCSS("background-color", colours.violet);
  await expect(pane.getByRole("button", { name: "Change subdomain" })).toHaveCSS("border-top-color", colours.violet);

  await expect(subdomainShown(page).locator("b")).toHaveText(subdomain);
  await expect(subdomainShown(page).locator("b")).toHaveCSS("font-weight", "600");
  await expect(subdomainShown(page).getByText(".localhost", { exact: true })).toHaveCSS("color", colours.grey);

  // The subdomain and the data region are boxes, never fields: typing in them does nothing.
  for (const [label, text] of [["Subdomain", `${subdomain}.localhost`], ["Data region", "UK (London)"]]) {
    const box = page.getByRole("group", { name: label });
    await box.getByText(text).click();
    await page.keyboard.type("abc");
    await expect(box).toContainText(text);
    await expect(page.locator(":focus")).toHaveCount(0);
  }
  await expect(pane.getByRole("textbox")).toHaveCount(1);
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co");

  // The menu: each page in turn, and back to the inbox.
  const link = (name: string) => settingsMenu(page).getByRole("link", { name });
  await expect(settingsMenu(page).getByRole("link")).toHaveText(["Workspace", "Email"]);
  await page.mouse.move(0, 0);
  await expectCurrent(link("Workspace"));
  await expectCurrent(link("Email"), false);
  await link("Email").click();
  await expect(page.getByRole("region", { name: "Email", exact: true }).getByRole("heading", { level: 2, name: "Email" })).toBeVisible();
  await page.mouse.move(0, 0);
  await expectCurrent(link("Email"));
  await expectCurrent(link("Workspace"), false);
  await link("Workspace").click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(pane.getByRole("heading", { level: 2, name: "Workspace" })).toBeVisible();
  await menuPane.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
});

test("Settings opens only for the helpdesk's own staff", { tag: ["@TC-1205", "@TC-1206"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await ownerInSettings(page);
  const expectSignInOnly = async (on: Page, path: string) => {
    await on.goto(`${site(subdomain)}${path}`);
    await expect(on).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
    await expect(on.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect(on.locator("body")).not.toContainText("Smoke Test Co");
  };
  const visitor = await otherBrowser(browser);
  for (const path of ["/settings", "/settings/workspace"]) await expectSignInOnly(visitor, path);

  // The owner of another helpdesk gets their own settings at their own address, and none at this one.
  const other = await anotherOwner(browser);
  await openHere(other.page, "/settings");
  await expect(subdomainShown(other.page)).toContainText(`${other.subdomain}.localhost`);
  for (const path of ["/settings", "/settings/workspace"]) await expectSignInOnly(other.page, path);
});

test("a workspace name needs 3 to 60 characters, and a refusal keeps what was typed", { tag: ["@TC-1207", "@TC-1208", "@TC-1209", "@TC-1210", "@TC-1211", "@TC-1212"] }, async ({ page }) => {
  await ownerInSettings(page);
  await timezoneList(page).selectOption("Asia/Tokyo");
  // No message comes twice in a row, so that each is this press's own.
  for (const [typed, message] of [
    ["", "Enter your workspace name"],
    ["QA", "Use at least 3 characters"],
    ["   ", "Enter your workspace name"],
    ["x".repeat(61), "Use 60 characters or fewer"],
  ]) {
    await workspaceName(page).fill(typed);
    await saveChanges(page).click();
    await expectFieldRefused(workspaceName(page), message);
    await expect(workspaceName(page)).toHaveValue(typed);
    await expect(timezoneList(page)).toHaveValue("Asia/Tokyo");
    await expect(changesSaved(page)).toHaveCount(0);
    await expect(senderQuestion(page)).toHaveCount(0);
    // The message goes with the first letter typed, before another press.
    await workspaceName(page).pressSequentially("X");
    await expectNoMessage(workspaceName(page), message);
  }

  // Nothing was saved, the timezone neither.
  await page.reload();
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co");
  await expect(timezoneList(page)).toHaveValue("Europe/London");
  await expect(page.getByText("Use 60 characters or fewer")).toHaveCount(0);
});

test("the timezone is saved without a question, and the times in the helpdesk follow it", { tag: ["@TC-1213", "@TC-1214", "@TC-1215", "@TC-1216"] }, async ({ page }) => {
  await ownerInSettings(page);
  await openHere(page, "/inbox");
  /** When the inbox says the sample ticket changed, read as if it were UTC. */
  const timeInInbox = async () => {
    const row = await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("listitem").first().innerText();
    return Date.parse(`${row.match(/\d{1,2} \w+ \d{4}, \d{2}:\d{2}/)![0].replace(",", "")} UTC`);
  };
  const inLondon = await timeInInbox();
  await page.getByRole("link", { name: "Settings" }).click();

  const list = timezoneList(page);
  // First, as what follows doesn't wait for the page.
  await expect(list).toHaveValue("Europe/London");
  const headings = await list.locator("optgroup").evaluateAll((groups) => groups.map((group) => (group as HTMLOptGroupElement).label));
  expect(headings).toEqual(["Africa", "America", "Antarctica", "Arctic", "Asia", "Atlantic", "Australia", "Europe", "Indian", "Pacific"]);
  const zones = await list.locator("optgroup option").allTextContents();
  expect(zones.filter((zone) => !/ \(UTC[+-]\d{2}:\d{2}\)$/.test(zone))).toEqual([]);
  expect(zones).toContain("Tokyo (UTC+09:00)");

  await list.selectOption("Asia/Tokyo");
  await saveChanges(page).click();
  await expectSaved(page);
  await expect(senderQuestion(page)).toHaveCount(0);
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co");
  await expect(list).toHaveValue("Asia/Tokyo");

  // Tokyo is 9 hours ahead of London, or 8 in British summer time.
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect.poll(async () => [8, 9].includes(((await timeInInbox()) - inLondon) / 3_600_000)).toBe(true);

  // Back in Settings, and after a reload, it is still Tokyo, and nothing says "Changes saved" any more.
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(list).toHaveValue("Asia/Tokyo");
  await expect(changesSaved(page)).toHaveCount(0);
  await page.reload();
  await expect(list).toHaveValue("Asia/Tokyo");
  await expect(changesSaved(page)).toHaveCount(0);
  await list.selectOption("Europe/London");
  await saveChanges(page).click();
  await expectSaved(page);
});

test("a new workspace name asks about the sender name first, then shows at once", {
  tag: ["@TC-1217", "@TC-1218", "@TC-1219", "@TC-1220", "@TC-1221", "@TC-1222", "@TC-1223", "@TC-1224", "@TC-1225"],
}, async ({ page }) => {
  test.setTimeout(60_000);
  const { subdomain } = await ownerInSettings(page);
  const name = workspaceName(page);
  const save = saveChanges(page);
  const question = senderQuestion(page);
  const proceed = question.getByRole("button", { name: "Proceed" });
  const expectQuestion = (from: string, to: string) =>
    expect(question).toHaveText(
      `Change the sender name too? The name customers see on your emails will also change, from ${from} Support to ${to} Support. Proceed Cancel`,
      { useInnerText: true },
    );
  /** The avatar menu, which takes the name from the page: nothing is reloaded. */
  const expectNameInMenu = async (workspace: string) => {
    await openAccountMenu(page);
    await expect(page.getByText(workspace, { exact: true })).toBeVisible();
    // Its own line: the box "Subdomain" behind the menu says the same.
    await expect(page.locator("p", { hasText: `${subdomain}.localhost` })).toBeVisible();
    await page.keyboard.press("Escape");
  };

  // The cog's address has a form of its own, which Next keeps with the old name in it while the other one saves.
  const cog = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Settings" });
  await cog.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(name).toHaveValue("Smoke Test Co");
  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);

  // The question, before anything is saved.
  await name.fill("QA Renamed");
  await save.click();
  await expectQuestion("Smoke Test Co", "QA Renamed");
  for (const sender of ["Smoke Test Co Support", "QA Renamed Support"]) await expect(question.getByText(sender, { exact: true })).toHaveCSS("font-weight", "600");
  await expect(proceed).toBeFocused();
  await page.mouse.move(0, 0);
  await expect(proceed).toHaveCSS("background-color", colours.violet);
  await expect(question.getByRole("button", { name: "Cancel" })).toHaveCSS("color", colours.violet);
  await expect(changesSaved(page)).toHaveCount(0);

  // Cancel and Escape save nothing, and keep what is typed.
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(name).toHaveValue("QA Renamed");
  await expect(save).toBeFocused();
  await expectNameInMenu("Smoke Test Co");
  await save.click();
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(name).toHaveValue("QA Renamed");
  await expect(save).toBeFocused();
  await expect(save).toHaveCSS("outline-color", colours.violet);
  await expect(save).toHaveCSS("outline-style", "solid");
  await expect(changesSaved(page)).toHaveCount(0);

  // Enter in the field asks too, and Proceed saves both names.
  await name.click();
  await page.keyboard.press("Enter");
  await expectQuestion("Smoke Test Co", "QA Renamed");
  const letGo = await holdBack(page, "/settings/workspace");
  await proceed.click();
  const saving = question.getByRole("button", { name: "Saving" });
  await expect(saving).toHaveAttribute("aria-disabled", "true");
  await expect(saving).toHaveCSS("background-color", colours.busy);
  await letGo();
  await expect(question).toHaveCount(0);
  await expectSaved(page);
  await expectNameInMenu("QA Renamed");
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await expect(page.getByRole("textbox", { name: "Sender name" })).toHaveValue("QA Renamed Support");
  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(name).toHaveValue("QA Renamed");
  await expect(changesSaved(page)).toHaveCount(0);
  await cog.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(name).toHaveValue("QA Renamed");
  await expect(changesSaved(page)).toHaveCount(0);

  // The shortest name, without the spaces around it, then the longest, which fits in the question.
  await name.fill("  QAB  ");
  await save.click();
  await expectQuestion("QA Renamed", "QAB");
  await proceed.click();
  await expectSaved(page);
  await expect(name).toHaveValue("QAB");
  const longest = "The Extraordinarily Long Named Trading Company of London Ltd";
  expect(longest).toHaveLength(60);
  await name.fill(longest);
  await save.click();
  await expectQuestion("QAB", longest);
  expect(await question.evaluate((card) => card.scrollWidth - card.clientWidth)).toBe(0);
  await proceed.click();
  await expect(question).toHaveCount(0);
  await expectSaved(page);

  // Pressed twice, each button does its work once.
  await name.fill("Smoke Test Co");
  await save.dblclick();
  await expectQuestion(longest, "Smoke Test Co");
  await expect(question).toHaveCount(1);
  await proceed.dblclick();
  await expect(question).toHaveCount(0);
  await expectSaved(page);
  await expect(name).toHaveValue("Smoke Test Co");
});

test("a sender name the owner typed stays when the workspace is renamed, without a question", { tag: "@TC-1226" }, async ({ page }) => {
  await ownerInSettings(page);
  const emailPane = page.getByRole("region", { name: "Email", exact: true });
  const senderName = emailPane.getByRole("textbox", { name: "Sender name" });
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await senderName.fill("The QA team");
  await emailPane.getByRole("button", { name: "Save changes" }).click();
  await expect(emailPane.getByRole("status").getByText("Changes saved")).toBeVisible();

  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();
  await workspaceName(page).fill("QA Settings Ltd");
  await saveChanges(page).click();
  await expectSaved(page);
  await expect(senderQuestion(page)).toHaveCount(0);
  await openHere(page, "/settings/email");
  await expect(senderName).toHaveValue("The QA team");
  await openHere(page, "/settings/workspace");
  await expect(workspaceName(page)).toHaveValue("QA Settings Ltd");
  await workspaceName(page).fill("Smoke Test Co");
  await saveChanges(page).click();
  await expectSaved(page);
  await expect(senderQuestion(page)).toHaveCount(0);
});

test("Settings shows one pane at a time in a narrow window, and fits 320 px", { tag: ["@TC-1227", "@TC-1228"] }, async ({ page }) => {
  await ownerInSettings(page);
  await openHere(page, "/settings");
  const menuPane = page.getByRole("region", { name: "Settings" });
  const pane = workspacePane(page);
  const back = pane.getByRole("link", { name: "Settings" });

  await page.setViewportSize({ width: 800, height: 900 });
  await expect(menuPane).toBeVisible();
  await expect(pane).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Settings" })).toBeVisible();
  for (const link of await settingsMenu(page).getByRole("link").all()) await expect(link.locator("svg")).toBeVisible();
  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Workspace"]);
  await expect(menuPane).toBeHidden();
  await back.click();
  await expect(menuPane).toBeVisible();
  await expect(pane).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(menuPane).toBeVisible();
  await expect(pane).toBeVisible();

  // A small phone: Settings is the first item under More, and its menu fills the screen.
  await page.setViewportSize({ width: 320, height: 640 });
  await openHere(page, "/inbox");
  await openAccountMenu(page);
  const items = page.getByRole("menu", { name: "Your account" }).getByRole("menuitem");
  await expect(items).toHaveText(["Settings", "Your details", "Your recent sign-ins", "Sign out"]);
  await items.first().click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menuPane).toBeVisible();
  expect((await menuPane.boundingBox())!.width).toBe(320);
  await expectFits(page);
  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();
  await expect(workspaceName(page)).toBeVisible();
  const box = async (of: Locator) => (await of.boundingBox())!;
  const change = await box(pane.getByRole("button", { name: "Change subdomain" }));
  const shownAt = await box(subdomainShown(page).getByText(".localhost"));
  expect(change.y).toBeGreaterThan(shownAt.y + shownAt.height);
  await saveChanges(page).scrollIntoViewIfNeeded();
  await expect(saveChanges(page)).toBeInViewport({ ratio: 1 });
  expect((await box(saveChanges(page))).width).toBe((await box(workspaceName(page))).width);
  expect((await box(saveChanges(page))).height).toBe(44);
  await expectFits(page);
});

test("Settings follows the device's dark mode, and works with the keyboard alone", { tag: ["@TC-1229", "@TC-1230"] }, async ({ page }) => {
  await ownerInSettings(page);
  const pane = workspacePane(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.mouse.move(0, 0);
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(pane).toHaveCSS("background-color", darkColours.card);
  await expect(pane).toHaveCSS("border-top-color", darkColours.line);
  for (const label of ["Subdomain", "Data region"]) await expect(page.getByRole("group", { name: label }).locator("div.rounded-field")).toHaveCSS("background-color", darkColours.page);
  for (const words of [pane.getByRole("heading", { level: 2, name: "Workspace" }), pane.getByText("Data region", { exact: true }), workspaceName(page)]) await expect(words).toHaveCSS("color", darkColours.ink);
  for (const violet of [page.getByRole("link", { name: "Back to inbox" }), pane.getByRole("button", { name: "Change subdomain" })]) await expect(violet).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
  await saveChanges(page).click();
  await expect(changesSaved(page)).toHaveCSS("color", darkColours.green);
  await expectNoLightBox(page);

  // Tab goes from field to field, past what can't be changed.
  await page.emulateMedia({ colorScheme: "light" });
  await workspaceName(page).focus();
  await expectOneFocusOutline(page);
  for (const next of [pane.getByRole("button", { name: "Change subdomain" }), timezoneList(page), saveChanges(page)]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expectOneFocusOutline(page);
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+Tab");
  await expect(workspaceName(page)).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(" Two");
  // Enter saves. The sender name follows the workspace's here, so it asks first, and a second Enter answers.
  await page.keyboard.press("Enter");
  await expect(senderQuestion(page).getByRole("button", { name: "Proceed" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expectSaved(page);
  await page.reload();
  await expect(workspaceName(page)).toHaveValue("Smoke Test Co Two");
});

/** "Change subdomain" and what is in it. open: the button on the page behind it. */
function changeSubdomainDialog(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Change subdomain" });
  return {
    open: workspacePane(page).getByRole("button", { name: "Change subdomain" }),
    dialog,
    subdomain: dialog.getByRole("textbox", { name: "New subdomain" }),
    password: dialog.getByLabel("Your password"),
    change: dialog.getByRole("button", { name: "Change subdomain" }),
    cancel: dialog.getByRole("button", { name: "Cancel" }),
    available: dialog.getByText("Available", { exact: true }),
    taken: dialog.getByText("Taken", { exact: true }),
  };
}

const freshSubdomain = (start: string) => `${start}-${Math.random().toString(36).slice(2, 10)}`;

/** Moves the helpdesk that is signed in on this page, and leaves the page at the new address's sign-in page. */
async function moveTo(page: Page, subdomain: string) {
  const form = changeSubdomainDialog(page);
  await openHere(page, "/settings/workspace");
  await form.open.click();
  await form.subdomain.fill(subdomain);
  await expect(form.available).toBeVisible();
  await form.password.fill(password);
  await form.change.click();
  await expect(page).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(page.getByRole("status")).toHaveText(`Your subdomain is now ${subdomain}. Sign in to carry on.`);
}

test("Change subdomain says, as it is typed, whether the owner can have a subdomain", {
  tag: ["@TC-1252", "@TC-1253", "@TC-1254", "@TC-1255", "@TC-1256", "@TC-1257", "@TC-1258", "@TC-1259", "@TC-1260", "@TC-1261"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain: own } = await ownerInSettings(page);
  const { subdomain: others } = await anotherOwner(browser);
  // Its email is never confirmed.
  const unfinished = await signUp(await otherBrowser(browser), `unfinished-${Date.now()}@example.com`);
  const { open, dialog, subdomain, available, taken } = changeSubdomainDialog(page);
  await open.click();

  const expectAvailable = async (typed: string) => {
    await subdomain.fill(typed);
    await expect(available).toBeVisible();
    await expect(available).toHaveCSS("color", colours.green);
    await expect(available.locator("svg")).toBeVisible();
    expect((await available.boundingBox())!.y).toBeLessThan((await subdomain.boundingBox())!.y);
    await expect(dialog.getByText(`${typed}.localhost is available`)).toBeVisible();
    await expect(dialog.getByText(`${typed}.localhost`, { exact: true })).toHaveCSS("font-weight", "600");
  };
  /** Refused as it is typed, with "Taken" beside the label or without it. */
  const expectNo = async (typed: string, message: string, isTaken = false) => {
    // Off the last message first, which may be the same one.
    await subdomain.fill("");
    await expect(dialog.getByText(message)).toHaveCount(0);
    await subdomain.fill(typed);
    await expectFieldRefused(subdomain, message);
    await expect(subdomain).toHaveValue(typed);
    await expect(available).toHaveCount(0);
    await expect(taken).toHaveCount(isTaken ? 1 : 0);
  };

  await expectAvailable(freshSubdomain("free"));
  await expectNo(own, "That's already your subdomain");
  await expectNo(others, "That subdomain is taken", true);
  await expect(taken).toHaveCSS("color", "rgb(153, 27, 27)");
  await expectNo(unfinished, "That subdomain is taken", true);
  await expectNo("qa", "Use at least 3 characters");
  const longest = freshSubdomain("long").padEnd(30, "x");
  await expectNo(`${longest}y`, "Use 30 characters or fewer");
  await expectAvailable(longest);
  expect(await dialog.evaluate((card) => card.scrollWidth - card.clientWidth)).toBe(0);
  for (const typed of ["QA-Moved", "qa moved", "qa_moved"]) await expectNo(typed, "Use only lowercase letters, numbers and hyphens");
  for (const typed of ["-moved", "moved-"]) await expectNo(typed, "Don't start or end with a hyphen");
  await expectNo("support", "That subdomain is reserved");
});

test("Change subdomain can be shut without a change, and needs a free subdomain and the owner's password", {
  tag: ["@TC-1250", "@TC-1251", "@TC-1262", "@TC-1263", "@TC-1264", "@TC-1265", "@TC-1266"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain: own } = await ownerInSettings(page);
  const { subdomain: others } = await anotherOwner(browser);
  const { open, dialog, subdomain, password: passwordBox, change, cancel } = changeSubdomainDialog(page);
  const free = freshSubdomain("free");

  await open.click();
  await expect(dialog).toHaveText(
    "Change subdomain Your helpdesk moves to the new address straight away. Everyone is signed out and signs in there. The old address takes people to the new one for 90 days, and your helpdesk's email address changes with it. New subdomain .localhost Your password Change subdomain Cancel",
    { useInnerText: true },
  );
  expect((await dialog.boundingBox())!.width).toBe(480);
  await expect(subdomain).toBeFocused();
  await expect(subdomain).toHaveValue("");
  await expect(passwordBox).toHaveValue("");
  await expect(passwordBox).toHaveAttribute("type", "password");
  await page.mouse.move(0, 0);
  await expect(change).toHaveCSS("background-color", colours.violet);
  await expect(cancel).toHaveCSS("color", colours.violet);

  // Escape and Cancel shut it, and it opens empty the next time.
  await subdomain.fill(free);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(open).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(subdomain).toBeFocused();
  await expect(subdomain).toHaveValue("");
  await cancel.click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(subdomainShown(page)).toContainText(`${own}.localhost`);

  // Both fields are needed. The cursor goes to the first that is wrong.
  await open.click();
  await change.click();
  await expectFieldRefused(subdomain, "Use at least 3 characters");
  await expectFieldMessage(passwordBox, "Enter your password");
  // The password's message goes with the first letter typed in it, and the subdomain's stays.
  await passwordBox.pressSequentially("w");
  await expectNoMessage(passwordBox, "Enter your password");
  await expectFieldMessage(subdomain, "Use at least 3 characters");
  await passwordBox.fill("");
  await subdomain.fill(free);
  await expect(dialog.getByText("Use at least 3 characters")).toHaveCount(0);
  await change.click();
  await expectFieldRefused(passwordBox, "Enter your password");
  await expect(subdomain).toHaveValue(free);
  await passwordBox.fill("wrong-password-1");
  await change.click();
  await expectFieldRefused(passwordBox, "That password is wrong");
  await expect(subdomain).toHaveValue(free);
  await passwordBox.fill("");
  await passwordBox.pressSequentially("w");
  await expectNoMessage(passwordBox, "That password is wrong");
  await expect(subdomain).toHaveValue(free);

  // The right password doesn't get someone else's subdomain.
  await subdomain.fill(others);
  await expect(dialog.getByText("That subdomain is taken")).toBeVisible();
  await passwordBox.fill(password);
  await change.click();
  // The answer puts the cursor in the subdomain, and has nothing to say about the password.
  await expectFieldRefused(subdomain, "That subdomain is taken");
  await expect(dialog.getByText("That password is wrong")).toHaveCount(0);
  await cancel.click();
  await page.reload();
  await expect(page).toHaveURL(`${site(own)}/settings/workspace`);
  await expect(subdomainShown(page)).toContainText(`${own}.localhost`);
});

test("Change subdomain is as it was left after Back and Forward, over a dimmed page, and still shuts", { tag: "@TC-1297" }, async ({ page }) => {
  await ownerInSettings(page);
  const { open, dialog, subdomain } = changeSubdomainDialog(page);
  const senderName = page.getByRole("textbox", { name: "Sender name" });
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await expect(senderName).toBeVisible();
  await settingsMenu(page).getByRole("link", { name: "Workspace" }).click();

  await open.click();
  await subdomain.fill("half-typed");
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await senderName.click();
  await expect(senderName).toBeFocused();

  await page.goForward();
  await expect(dialog).toBeVisible();
  await expectOverPage(dialog);
  await expect(subdomain).toHaveValue("half-typed");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(open).toHaveCSS("outline-style", "solid");
});

test("Change subdomain follows the device's dark mode, fits 320 px and keeps the keyboard inside", { tag: ["@TC-1267", "@TC-1268", "@TC-1269"] }, async ({ page }) => {
  await ownerInSettings(page);
  const { open, dialog, subdomain, password: passwordBox, change, cancel, available } = changeSubdomainDialog(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await open.click();
  await subdomain.fill(freshSubdomain("free"));
  await expect(available).toHaveCSS("color", darkColours.green);
  await page.mouse.move(0, 0);
  await expect(dialog).toHaveCSS("background-color", darkColours.card);
  await expect(dialog).toHaveCSS("border-top-color", darkColours.line);
  for (const words of [dialog.getByRole("heading", { name: "Change subdomain" }), dialog.getByText(/^Your helpdesk moves/), subdomain]) await expect(words).toHaveCSS("color", darkColours.ink);
  await expect(cancel).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
  await cancel.click();
  await page.emulateMedia({ colorScheme: "light" });

  // A small phone's width: the card has a gap at both sides, and all of it can be reached.
  await page.setViewportSize({ width: 320, height: 640 });
  await open.click();
  const card = (await dialog.boundingBox())!;
  expect(card.x).toBe(16);
  expect(card.width).toBe(288);
  for (const control of [subdomain, passwordBox, change, cancel]) {
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport({ ratio: 1 });
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThan(card.x);
    expect(box.x + box.width).toBeLessThan(card.x + card.width);
  }
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await expectFits(page);
  await cancel.click();
  await page.setViewportSize({ width: 1280, height: 860 });

  // By keyboard: in, round, and out again to the button that opened it.
  await workspaceName(page).focus();
  await page.keyboard.press("Tab");
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(subdomain).toBeFocused();
  await expectOneFocusOutline(page);
  for (const next of [passwordBox, change, cancel]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expectOneFocusOutline(page);
  }
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    // Between two rounds the browser's own bar has its turn, and the page has none.
    expect(await page.evaluate(() => document.activeElement === document.body || document.querySelector("dialog[open]")!.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expectOneFocusOutline(page);
});

test("the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there", {
  tag: ["@TC-1273", "@TC-1274", "@TC-1275", "@TC-1276", "@TC-1277", "@TC-1278", "@TC-1279", "@TC-1280", "@TC-1281", "@TC-1282"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { email, subdomain: old } = await ownerInSettings(page);
  const moved = freshSubdomain("moved");
  const { page: othersPage } = await anotherOwner(browser);

  // The same owner, signed in on a second computer, and a ticket whose address someone kept.
  const elsewhere = await otherBrowser(browser);
  await elsewhere.goto(`${site(old)}/sign-in`);
  await signIn(elsewhere, email);
  await expect(elsewhere).toHaveURL(`${site(old)}/inbox`);
  await elsewhere.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  await expect(elsewhere).toHaveURL(new RegExp(`^${site(old)}/inbox/.+`));
  const ticketPath = new URL(elsewhere.url()).pathname;
  await elsewhere.goto(`${site(old)}/inbox`);

  // Pressed twice, it moves the helpdesk once: the owner is at the new address's sign-in page.
  const { open, dialog, subdomain, password: passwordBox, change, cancel, available } = changeSubdomainDialog(page);
  await open.click();
  await subdomain.fill(moved);
  await expect(available).toBeVisible();
  await passwordBox.fill(password);
  const letGo = await holdBack(page, "/settings/workspace");
  await change.dblclick();
  const changing = dialog.getByRole("button", { name: "Changing subdomain" });
  await expect(changing).toHaveAttribute("aria-disabled", "true");
  await expect(changing).toHaveCSS("background-color", colours.busy);
  // It can't be stopped any more.
  await expect(cancel).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(changing).toBeVisible();
  await letGo();
  await expect(page).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  const notice = page.getByRole("status");
  await expect(notice).toHaveText(`Your subdomain is now ${moved}. Sign in to carry on.`);
  await expect(notice).toHaveCSS("color", colours.green);
  await expect(notice).toHaveCSS("border-top-color", colours.green);
  expect((await notice.boundingBox())!.y).toBeLessThan((await page.getByLabel("Email").boundingBox())!.y);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);

  // The second computer is signed out too.
  await elsewhere.reload();
  await expect(elsewhere).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await expect(elsewhere.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(shown(elsewhere, sampleSubject)).toHaveCount(0);

  // The email about it, once.
  const news = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Smoke Test Co's helpdesk has a new address");
  await expect.poll(async () => (await news()).length).toBe(1);
  const [{ text, html }] = await news();
  expect(text.trim()).toBe(
    [
      `Priya Shah changed the subdomain from ${old} to ${moved}.`,
      `Sign in at ${moved}.localhost. The old address takes you there for 90 days.`,
      `Your helpdesk's email address is now ${moved}@mail.chatnow.help. The old one keeps receiving for 90 days.`,
    ].join("\n\n"),
  );

  // The old address leads to the same page at the new one, a ticket's too, once signed in.
  await elsewhere.goto(site(old));
  await expect(elsewhere).toHaveURL(`${site(moved)}/`);
  await expect(elsewhere.getByRole("heading", { level: 1, name: "Smoke Test Co" })).toBeVisible();
  await elsewhere.goto(`${site(old)}/contact?from=old`);
  await expect(elsewhere).toHaveURL(`${site(moved)}/contact?from=old`);
  await expect(elsewhere.getByRole("heading", { level: 1, name: "Contact Smoke Test Co" })).toBeVisible();
  await elsewhere.goto(`${site(old)}${ticketPath}`);
  await expect(elsewhere).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await signIn(elsewhere, email);
  await expect(elsewhere).toHaveURL(`${site(moved)}${ticketPath}`);
  await expect(elsewhere.getByRole("region", { name: sampleSubject })).toBeVisible();

  // So does the email's link, to the sign-in page. The tickets are all there.
  const link = html.match(/href="([^"]+)">([^<]+)</)!;
  expect(link.slice(1)).toEqual([`${site(moved)}/sign-in`, `${moved}.localhost`]);
  await page.goto(link[1]);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(moved)}/inbox`);
  await expect(page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();

  // The new address shows in the menu, in Settings, and in the helpdesk's email address.
  await openAccountMenu(page);
  await expect(page.getByText("Smoke Test Co", { exact: true })).toBeVisible();
  await expect(page.getByText(`${moved}.localhost`, { exact: true })).toBeVisible();
  await expect(page.getByText(`${old}.localhost`)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await openHere(page, "/settings");
  await expect(subdomainShown(page)).toContainText(`${moved}.localhost`);
  await expect(page.getByText(`${old}.localhost`)).toHaveCount(0);
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await expect(page.getByRole("group", { name: "Your helpdesk's email address" })).toContainText(`${moved}@mail.chatnow.help`);

  // Both computers' sign-ins, and before them why each was signed out.
  await openHere(page, "/recent-sign-ins");
  const lines = page.getByRole("main").getByRole("listitem");
  for (const [i, words] of ["Signed in", "Signed in", "Signed out: subdomain changed", "Signed out: subdomain changed"].entries()) {
    await expect(lines.nth(i).getByText(words, { exact: true })).toBeVisible();
  }

  // Nobody else can have the old subdomain: not on sign-up, and not another helpdesk.
  const stranger = await otherBrowser(browser);
  await stranger.goto("/sign-up");
  const wanted = stranger.getByLabel("Subdomain");
  await wanted.fill(old);
  await expectFieldRefused(wanted, "That subdomain is taken");
  await expect(stranger.getByText("Taken", { exact: true })).toBeVisible();
  const theirs = changeSubdomainDialog(othersPage);
  await openHere(othersPage, "/settings/workspace");
  await theirs.open.click();
  await theirs.subdomain.fill(old);
  await expectFieldRefused(theirs.subdomain, "That subdomain is taken");
  await expect(theirs.taken).toBeVisible();
  expect(await news()).toHaveLength(1);
});

test("emails to the old subdomain still arrive, and replies come from the new one", { tag: ["@TC-1283", "@TC-1284", "@TC-1285"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { email, subdomain: old } = await ownerInSettings(page);
  const moved = freshSubdomain("moved");
  const tom = `tom-${Date.now()}@example.com`;
  const mail = await otherBrowser(browser);
  /** Tom writes to the old address, from the test page that stands in for the mail service. */
  const tomWrites = async (subject: string, message: string, inReplyTo = "") => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${old}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Message", { exact: true }).fill(message);
    await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
    await mail.getByRole("button", { name: "Send", exact: true }).click();
    return mail.getByRole("status");
  };
  /** Who the email to Tom with these words comes from. */
  const senderOf = (words: string) => expect.poll(async () => (await readCapturedEmails()).find((m) => m.to === tom && `${m.subject}\n${m.text}`.includes(words))?.from);

  await expect(await tomWrites("Where is my parcel", "It was due on Monday.")).toContainText("Ticket #2 made in Smoke Test Co.");
  await senderOf("Where is my parcel").toBe(`Smoke Test Co Support <${old}@mail.chatnow.help>`);
  await moveTo(page, moved);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(moved)}/inbox`);

  // A new email to the old address is a ticket, and its receipt comes from the new one.
  await expect(await tomWrites("Old address", "Does this arrive?")).toContainText("Ticket #3 made in Smoke Test Co.");
  await senderOf("Old address").toBe(`Smoke Test Co Support <${moved}@mail.chatnow.help>`);

  // So does an answer to an email from before the move: it joins its ticket.
  await expect(await tomWrites("Re: Where is my parcel [#2]", "It is still not here.", "2")).toContainText("Reply added to ticket #2 in Smoke Test Co.");
  await page.reload();
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("listitem").filter({ hasText: "Old address" })).toContainText("Tom Baker");
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await expect(ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem").last().getByText("It is still not here.", { exact: true })).toBeVisible();

  // The reply to it comes from the new address.
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("We are looking for it.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await senderOf("We are looking for it.").toBe(`Smoke Test Co Support <${moved}@mail.chatnow.help>`);
});

test("a second change leads the first two subdomains on, and a third is refused until its date", { tag: ["@TC-1286", "@TC-1287", "@TC-1288", "@TC-1289"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { email, subdomain: old } = await ownerInSettings(page);
  const between = freshSubdomain("between");
  /** 30 days from now, as the page writes it, in the workspace's timezone. */
  const in30Days = () =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" }).format(Date.now() + 30 * 24 * 60 * 60 * 1000);
  // Two, as midnight may pass during the first change.
  const dates = [in30Days()];
  await moveTo(page, between);
  dates.push(in30Days());
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(between)}/inbox`);

  // The subdomain that was left is the owner's to take back.
  await moveTo(page, old);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(old)}/inbox`);
  await expect(page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  const visitor = await otherBrowser(browser);
  await visitor.goto(`${site(between)}/contact`);
  await expect(visitor).toHaveURL(`${site(old)}/contact`);
  await expect(visitor.getByRole("heading", { level: 1, name: "Contact Smoke Test Co" })).toBeVisible();

  // Both changes are used up: only the day of the next one, and Close.
  const { open, dialog } = changeSubdomainDialog(page);
  await openHere(page, "/settings/workspace");
  await open.click();
  const refusal = dialog.getByText(/^You've changed the subdomain twice in 30 days\. You can change it again on .+\.$/);
  await expect(refusal).toBeVisible();
  expect(dates).toContain((await refusal.innerText()).match(/again on (.+)\.$/)![1]);
  await expect(dialog.locator("input")).toHaveCount(0);
  await expect(dialog.getByRole("button")).toHaveText(["Close"]);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(subdomainShown(page)).toContainText(`${old}.localhost`);
});

test("5 wrong passwords in Change subdomain lock the account, and the owner stays signed in", { tag: ["@TC-1290", "@TC-1291", "@TC-1292", "@TC-1293"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { email, subdomain: own } = await ownerInSettings(page);
  await useOwnIp(page);
  const { open, dialog, subdomain, password: passwordBox, change, cancel } = changeSubdomainDialog(page);
  const free = freshSubdomain("free");
  const locked = dialog.getByRole("alert");
  const lockedFor15 = "This account is locked for 15 minutes after too many wrong passwords.";
  const tryPassword = async (typed: string) => {
    await passwordBox.fill(typed);
    // The same message may be there already: wait for this try's own answer.
    const answer = page.waitForResponse((response) => response.request().method() === "POST" && response.request().headers()["next-action"] !== undefined);
    await change.click();
    await (await answer).finished();
    await expect(dialog.getByRole("button", { name: "Changing subdomain" })).toHaveCount(0);
  };
  await open.click();
  await subdomain.fill(free);
  await expect(dialog.getByText("Available", { exact: true })).toBeVisible();
  for (let i = 1; i <= 4; i++) {
    await tryPassword(`wrong-password-${i}`);
    await expectFieldRefused(passwordBox, "That password is wrong");
    await expect(locked).toHaveCount(0);
  }
  await tryPassword("wrong-password-5");
  await expect(locked).toHaveText(lockedFor15);
  await expect(locked).toHaveCSS("color", colours.red);
  await expect(locked).toHaveCSS("border-top-color", colours.red);
  expect((await locked.boundingBox())!.y).toBeLessThan((await subdomain.boundingBox())!.y);
  await expect(dialog.getByText("That password is wrong")).toHaveCount(0);
  await expect(subdomain).toHaveValue(free);

  // The right one is refused too, and nothing has changed: not the subdomain, nor who is signed in.
  await tryPassword(password);
  await expect(locked).toHaveText(lockedFor15);
  await cancel.click();
  await expect(subdomainShown(page)).toContainText(`${own}.localhost`);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(`${site(own)}/inbox`);
  await page.reload();
  await expect(page).toHaveURL(`${site(own)}/inbox`);

  const emails = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Your account was locked");
  await expect.poll(async () => (await emails()).length).toBe(1);
  const [lockedEmail] = await emails();
  expect(lockedEmail.text).toContain(
    "Someone entered the wrong password for your account 5 times, so we locked it for 15 minutes. If this wasn't you, reset your password:",
  );
  expect(linkIn(lockedEmail)).toBe(`${site(own)}/forgot-password`);
  await openHere(page, "/recent-sign-ins");
  const lines = page.getByRole("main").getByRole("listitem");
  // Each with its time, where it was from, and the browser.
  for (let i = 0; i < 5; i++) await expect(lines.nth(i)).toHaveText(/^Wrong password\d{1,2} \w+ \d{4}, \d{2}:\d{2}.+ · Chrome on \w+$/);
  await expect(lines.nth(5).getByText("Signed in", { exact: true })).toBeVisible();
});

// Settings, Email: area 14 of the test pack, docs/test-scripts/area-14-….md. Its support addresses are #203 and its own domain #205, further down.
function emailPage(page: Page) {
  const pane = page.getByRole("region", { name: "Email", exact: true });
  return {
    pane,
    address: pane.getByRole("group", { name: "Your helpdesk's email address" }),
    senderName: pane.getByRole("textbox", { name: "Sender name" }),
    poweredBy: pane.getByRole("switch", { name: 'Show "Powered by ChatNow" on emails' }),
    save: pane.getByRole("button", { name: "Save changes" }),
    saved: pane.getByRole("status").getByText("Changes saved"),
    used: (count: number) => pane.getByText(`You can email customers 100 times a day. ${count} used today.`),
  };
}

/** Signs up an owner, Priya Shah of Smoke Test Co, and opens Settings, Email on a computer. */
async function ownerInEmailSettings(page: Page) {
  const email = `sender-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await openHere(page, "/settings/email");
  await expect(emailPage(page).senderName).toHaveValue("Smoke Test Co Support");
  return { email, subdomain, tom: `tom-${Date.now()}@example.com` };
}

/** Tom Baker sends a request on this helpdesk's web form and confirms it. confirming: runs in between. Gives the two emails he gets, the one to confirm and the receipt. */
async function requestOnForm(customer: Page, subdomain: string, tom: string, subject: string, confirming = async () => {}) {
  const before = (await emailsTo(tom)).length;
  await customer.goto(`${site(subdomain)}/contact`);
  for (const [label, value] of [["First name", "Tom"], ["Surname", "Baker"], ["Email", tom], ["Subject", subject], ["Message", "Hello there."]]) {
    await customer.getByLabel(label, { exact: true }).fill(value);
  }
  await customer.getByLabel("I'm not a robot").check();
  await customer.getByRole("button", { name: "Send request" }).click();
  const heading = customer.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Check your email to send your request");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(before + 1);
  await confirming();
  await customer.goto(linkIn((await emailsTo(tom))[before]));
  await expect(heading).toHaveText("Request sent");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(before + 2);
  return (await emailsTo(tom)).slice(before);
}

test("Settings, Email shows the helpdesk's address to copy and what customers see on emails, to its own staff only", { tag: ["@TC-1420", "@TC-1421", "@TC-1422", "@TC-1423"] }, async ({ page, context, browser }) => {
  test.setTimeout(60_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { subdomain } = await ownerInEmailSettings(page);
  const { pane, address, senderName, poweredBy, save, used } = emailPage(page);
  await openHere(page, "/settings");
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await expect(page).toHaveURL(/\/settings\/email$/);
  await expect(settingsMenu(page).getByRole("link", { name: "Email" })).toHaveAttribute("aria-current", "page");

  // From top to bottom, what a workspace starts with.
  const builtIn = `${subdomain}@mail.chatnow.help`;
  await expect(address).toContainText(builtIn);
  await expect(poweredBy).toBeChecked();
  await expect(poweredBy).toHaveCSS("background-color", colours.violet);
  expect(await poweredBy.boundingBox()).toMatchObject({ width: 48, height: 28 });
  await expect(save).toHaveCSS("background-color", colours.violet);
  let above = 0;
  for (const next of [
    pane.getByRole("heading", { level: 2, name: "Email", exact: true }), address.getByText(builtIn, { exact: true }), pane.getByText("Email sent to this address becomes a ticket, and your replies come from it."),
    senderName, pane.getByText("The name customers see on your emails."), poweredBy, save, used(0),
  ]) {
    const box = (await next.boundingBox())!;
    expect(box.y).toBeGreaterThan(above);
    above = box.y;
  }
  await expect(pane.getByText("· On")).toBeVisible();
  await expect(pane.getByText("0 used today.", { exact: true })).toHaveCSS("font-weight", "600");

  // Copy puts the address on the clipboard, and says so for 2 seconds.
  const copy = address.getByRole("button");
  await expect(copy).toHaveText("Copy");
  await copy.click();
  await expect(copy).toHaveText("Copied");
  await expect(copy.locator("svg")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(builtIn);
  await expect(copy).toHaveText("Copy");

  // The switch turns at once, and only Save changes keeps it.
  await poweredBy.click();
  await expect(poweredBy).not.toBeChecked();
  await expect(poweredBy).not.toHaveCSS("background-color", colours.violet);
  await expect(pane.getByText("· Off")).toBeVisible();
  await page.reload();
  await expect(poweredBy).toBeChecked();
  await expect(pane.getByText("· On")).toBeVisible();

  // Another helpdesk's owner sees their own, and has to sign in here.
  const other = await anotherOwner(browser);
  await openHere(other.page, "/settings/email");
  await expect(emailPage(other.page).address).toContainText(`${other.subdomain}@mail.chatnow.help`);
  await other.page.goto(`${site(subdomain)}/settings/email`);
  await expect(other.page).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(shown(other.page, "Sender name")).toHaveCount(0);
  await expect(shown(other.page, builtIn)).toHaveCount(0);
});

test("a sender name needs 1 to 60 characters, and is saved together with the switch", { tag: ["@TC-1424", "@TC-1425", "@TC-1426", "@TC-1427", "@TC-1428", "@TC-1429"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await ownerInEmailSettings(page);
  const { pane, address, senderName, poweredBy, save, saved } = emailPage(page);
  const longest = "The Extraordinarily Long Named Trading Company of London Ltd";
  expect(longest).toHaveLength(60);

  // Filled in by us from the longest workspace name, it has 68, and saves.
  await openHere(page, "/settings/workspace");
  await workspaceName(page).fill(longest);
  await saveChanges(page).click();
  await senderQuestion(page).getByRole("button", { name: "Proceed" }).click();
  await expect(changesSaved(page)).toBeVisible();
  await settingsMenu(page).getByRole("link", { name: "Email" }).click();
  await expect(senderName).toHaveValue(`${longest} Support`);
  await save.click();
  await expect(saved).toBeVisible();
  await expect(pane.getByText("Use 60 characters or fewer")).toHaveCount(0);

  // Typed, an empty one and one of 61 characters are refused, with the cursor in the field, and the switch stays as it was turned.
  await poweredBy.click();
  for (const [typed, message] of [[" ", "Enter a sender name"], [`${longest}.`, "Use 60 characters or fewer"]]) {
    await senderName.fill(typed);
    await save.click();
    await expectFieldRefused(senderName, message);
    await expect(senderName).toHaveValue(typed);
    await expect(pane.getByText("The name customers see on your emails.")).toHaveCount(0);
    await expect(poweredBy).not.toBeChecked();
    await expect(pane.getByText("· Off")).toBeVisible();
    await expect(saved).toHaveCount(0);
    // The message goes with the first change, before anything is saved.
    await senderName.press("Backspace");
    await expectNoMessage(senderName, message);
    await expect(pane.getByText("The name customers see on your emails.")).toBeVisible();
  }

  // One of 60 is saved without the spaces around it, together with the switch.
  await senderName.fill(` ${longest} `);
  await save.click();
  await expect(saved).toBeVisible();
  await expect(saved).toHaveCSS("color", colours.green);
  await expect(saved).toHaveCSS("border-top-color", colours.green);
  expect((await saved.boundingBox())!.y).toBeLessThan((await address.boundingBox())!.y);
  await page.reload();
  await expect(senderName).toHaveValue(longest);
  await expect(poweredBy).not.toBeChecked();
  await expect(saved).toHaveCount(0);

  await senderName.fill("Smoke Customer Care");
  await expectBusy(page, "/settings/email", () => save.click(), "Saving");
  await expect(saved).toBeVisible();
  await expect(save).toHaveCSS("background-color", colours.violet);
});

test("every email to a customer uses the saved sender name and switch, and only replies count as used today", {
  tag: ["@TC-1430", "@TC-1431", "@TC-1432", "@TC-1433", "@TC-1434", "@TC-1435"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { subdomain, tom } = await ownerInEmailSettings(page);
  const { senderName, poweredBy, save, saved, used } = emailPage(page);
  const address = `${subdomain}@mail.chatnow.help`;
  const setSender = async (name: string) => {
    await openHere(page, "/settings/email");
    await senderName.fill(name);
    await save.click();
    await expect(saved).toBeVisible();
  };
  await poweredBy.click();
  await senderName.fill("Smoke Customer Care");
  await save.click();
  await expect(saved).toBeVisible();

  await openHere(page, "/inbox");
  const { ticket, composer, lines, mark, send } = await typeInTicket(page, { email: tom, nameIfNew: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday." });
  const ticketAddress = page.url();
  /** Sends a reply on the ticket, and gives its email. */
  const emailed = async (text: string) => {
    const before = (await emailsTo(tom)).length;
    await page.goto(ticketAddress);
    await expect(ticket).toBeVisible();
    await send(text);
    await expect(lines.filter({ has: page.getByText(text, { exact: true }) })).toContainText(`Emailed to ${tom}`);
    const mails = await emailsTo(tom);
    expect(mails).toHaveLength(before + 1);
    return mails[before];
  };
  const reply = await emailed("It has arrived.");
  expect(reply).toMatchObject({ from: `Smoke Customer Care <${address}>`, text: "It has arrived.\n\nPriya\nSmoke Customer Care" });
  expect(reply.html).not.toContain("Powered by");

  // A name with symbols is quoted in From, and signs the email as it was typed.
  await setSender('Smith & Sons, "Care" Team');
  const symbols = await emailed("Is it the right size?");
  expect(symbols).toMatchObject({ from: `"Smith & Sons, \\"Care\\" Team" <${address}>`, text: 'Is it the right size?\n\nPriya\nSmith & Sons, "Care" Team' });
  expect(symbols.html).toContain("Smith &amp; Sons, &quot;Care&quot; Team");
  await setSender("Smoke Customer Care");

  // The two emails about a web form request follow both too, while the customer pages keep the line.
  const customer = await otherBrowser(browser);
  const [confirm, receipt] = await requestOnForm(customer, subdomain, tom, "Wrong size");
  expect(confirm).toMatchObject({ from: `Smoke Customer Care <${address}>`, subject: "Confirm your request to Smoke Customer Care" });
  expect(receipt).toMatchObject({
    from: `Smoke Customer Care <${address}>`,
    subject: "Wrong size [#3]",
    text: "We've got your request and we'll reply by email.\n\nYour reference is #3. To add anything, reply to this email.\n\nSmoke Customer Care",
  });
  for (const mail of [confirm, receipt]) expect(mail.text + mail.html).not.toContain("Powered by");
  for (const path of ["/", "/contact"]) {
    await customer.goto(`${site(subdomain)}${path}`);
    await expect(customer.getByRole("contentinfo")).toHaveText("Powered by ChatNow");
  }

  // On again: all three have it, as their last line.
  await openHere(page, "/settings/email");
  await poweredBy.click();
  await save.click();
  await expect(saved).toBeVisible();
  for (const mail of [await emailed("Good to hear."), ...(await requestOnForm(customer, subdomain, tom, "Late again"))]) {
    expect(mail.text).toMatch(/\n\nPowered by ChatNow: https:\/\/chatnow\.help$/);
    expect(mail.html).toContain('Powered by <a href="https://chatnow.help">ChatNow</a>');
  }

  // The three replies count, and not the form's four emails, a note or the sample customer's reply.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.getByLabel("Your internal note").fill("Called him.");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(ticket.getByText("Called him.", { exact: true })).toBeVisible();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = openTicketOn(page, sampleSubject);
  await sample.send("Any news?");
  await expect(sample.mark("Not emailed")).toBeVisible();
  await openHere(page, "/settings/email");
  await expect(used(3)).toBeVisible();
  await emailed("Goodbye.");
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(4);
  await openHere(page, "/settings/email");
  await expect(used(4)).toBeVisible();
});

test("the Email page fits a narrow window, follows dark mode and works with the keyboard alone", { tag: ["@TC-1436", "@TC-1437", "@TC-1438"] }, async ({ page }) => {
  test.setTimeout(90_000);
  await ownerInEmailSettings(page);
  const { pane, address, senderName, poweredBy, save, saved } = emailPage(page);
  const copy = address.getByRole("button", { name: "Copy" });

  // A small phone: the page by itself, with the way back at the top.
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Email"]);
  await expect(copy).toBeInViewport({ ratio: 1 });
  await senderName.fill("");
  await save.click();
  await expectFieldRefused(senderName, "Enter a sender name");
  expect((await save.boundingBox())!.width).toBe((await senderName.boundingBox())!.width);
  expect((await save.boundingBox())!.height).toBe(44);
  await expectFits(page);
  await pane.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(settingsMenu(page).getByRole("link", { name: "Email" })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  await openHere(page, "/settings/email");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(pane).toHaveCSS("background-color", darkColours.card);
  await expect(address.locator("div.rounded-field")).toHaveCSS("background-color", darkColours.page);
  for (const words of [pane.getByRole("heading", { level: 2, name: "Email", exact: true }), senderName]) await expect(words).toHaveCSS("color", darkColours.ink);
  await expect(copy).toHaveCSS("color", darkColours.violetText);
  // On, it is violet; off, it isn't.
  await expect(poweredBy).toHaveCSS("background-color", "rgb(124, 58, 237)");
  await poweredBy.click();
  await expect(poweredBy).not.toHaveCSS("background-color", "rgb(124, 58, 237)");
  await expectNoLightBox(page);
  await poweredBy.click();
  await save.click();
  await expect(saved).toHaveCSS("color", darkColours.green);

  // Tab goes from one to the next, past the address; Space turns the switch and Enter in the field saves.
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(saved).toHaveCount(0);
  await tabTo(copy);
  await expectOneFocusOutline(page);
  for (const next of [senderName, poweredBy, save]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expectOneFocusOutline(page);
  }
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  await expect(poweredBy).not.toBeChecked();
  await expect(pane.getByText("· Off")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(poweredBy).toBeChecked();
  await page.keyboard.press("Shift+Tab");
  await expect(senderName).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(" Team");
  await page.keyboard.press("Enter");
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(senderName).toHaveValue("Smoke Test Co Support Team");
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
    await expectFieldRefused(field, error);
    // The message goes with the first letter typed and stays away when that is taken out again. The same value sent again is refused again.
    await field.press("End");
    await field.pressSequentially("x");
    await expectNoMessage(field, error);
    await field.press("Backspace");
    await expect(field).toHaveValue(typed);
    await expectNoMessage(field, error);
    await add.click();
    await expectFieldRefused(field, error);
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

  // Refused in place, with the cursor back in the field, the help in the message's place once the field is changed.
  for (const [typed, error] of [
    ["", "Enter a domain, like acme.com"],
    ["https://acme.com", "That isn't a domain. Enter it like acme.com"],
    ["gmail.com", "Free email domains like gmail.com can't be used. Enter a domain your business owns."],
    ["chatnow.help", "Another helpdesk already uses that domain"],
  ]) {
    await field.fill(typed);
    await add.click();
    await expectFieldRefused(field, error);
    // The message goes with the first letter typed and stays away when that is taken out again. The same value sent again is refused again.
    await field.press("End");
    await field.pressSequentially("x");
    await expectNoMessage(field, error);
    await expect(part.getByText("For example acme.com or help.acme.com.")).toBeVisible();
    await field.press("Backspace");
    await expect(field).toHaveValue(typed);
    await expectNoMessage(field, error);
    await add.click();
    await expectFieldRefused(field, error);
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

test("the dialogs that remove an address and a domain fit their window, however long the title's one word is", { tag: "@TC-447-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const now = Date.now();
  // About as long as support@harbourcoffee.co.uk, and new each time: a domain belongs to one helpdesk.
  const domain = `harbour${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}.example`;
  const address = `support@${domain}`;
  const longDomain = `${"n".repeat(50)}${now}.example`; // 63 letters before the dot, the most there can be
  const email = `long-titles-${now}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const context = await browser.newContext();
  const service = await context.newPage();
  await openHere(page, "/settings/email");
  const own = page.getByRole("region", { name: "Send from your own domain" });
  const addDomain = async (added: string) => {
    await own.getByRole("textbox", { name: "Your domain" }).fill(added);
    await own.getByRole("button", { name: "Add domain" }).click();
    await expect(own.getByText("Not verified yet")).toBeVisible();
  };
  /** Opens the dialog at 1280 and 320 px: all of its title is inside it, and nothing scrolls sideways. */
  const expectTitleFits = async (remove: Locator, title: string) => {
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await remove.click();
      const dialog = page.getByRole("dialog", { name: title, exact: true });
      await expect(dialog.getByRole("heading", { name: title, exact: true })).toBeVisible();
      expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toHaveCount(0);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  // Only the reply address asks before it goes: a tested one at a verified domain.
  await addDomain(domain);
  await service.goto("/test-email");
  await service.getByLabel("Own domain").fill(domain);
  await service.getByRole("button", { name: "Verified", exact: true }).click();
  await expect(service.getByRole("status")).toHaveText(`${domain} in Smoke Test Co is verified now.`);
  await addTestedAddress(page, service, `${subdomain}@mail.chatnow.help`, address);
  await context.close();
  const addresses = page.getByRole("region", { name: "Your own support addresses" });
  await expect(addresses.getByText("Reply address", { exact: true })).toBeVisible();
  await expectTitleFits(addresses.getByRole("button", { name: `Remove ${address}` }), `Remove ${address}?`);

  // A helpdesk has one domain, so the long one takes its place.
  const removeDomain = own.getByRole("button", { name: "Remove domain" });
  await removeDomain.click();
  await page.getByRole("dialog", { name: `Remove ${domain}?` }).getByRole("button", { name: "Remove domain" }).click();
  await addDomain(longDomain);
  await expectTitleFits(removeDomain, `Remove ${longDomain}?`);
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

test("a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out", { tag: ["@TC-1467", "@TC-1468", "@TC-1469", "@TC-1473", "@TC-1476", "@TC-1477"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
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
  await emailIn("Before the switch", "Hello?", "Ticket #2 made in Smoke Test Co. Its receipt is being sent.");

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
  const lastLine = "You can't answer by replying to this email. To stop these emails, open Your details.";
  expect(first.text).toBe(`Tom Baker (${tom}) wrote:\n\nIt was due on Monday.\n\n${linkIn(first)}\n\n${lastLine}`);
  expect(first.html).toMatch(/<a href="[^"]+"[^>]*background: rgb\(109, 40, 217\)[^>]*>Open ticket<\/a>/);
  expect(first.from).toBeUndefined();
  await emailIn("Re: Where is my parcel", "Any news?", "Reply added to ticket #3 in Smoke Test Co. A reply gets no receipt.", "3");
  const second = await latest(2);
  expect(second.subject).toBe("Tom Baker replied on #3: Where is my parcel");
  // The new message only.
  expect(second.text).toBe(`Tom Baker (${tom}) wrote:\n\nAny news?\n\n${linkIn(second)}\n\n${lastLine}`);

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
  expect(third.text).toBe(`Your reply on #3, "Where is my parcel", couldn't be delivered to ${tom}. Check the address is right. The ticket is Open again.\n\n${linkIn(third)}\n\n${lastLine}`);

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

test("a staff member is emailed what customers do on any ticket, and never about their own work", {
  tag: ["@TC-1470", "@TC-1471", "@TC-1472", "@TC-1474", "@TC-1475", "@TC-1478", "@TC-1479", "@TC-1480"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { email, subdomain, tom } = await ownerInEmailSettings(page);
  const aboutTickets = async () => (await emailsTo(email)).filter((m) => m.text.includes("open Your details"));
  const latest = async (sent: number) => {
    await expect.poll(async () => (await aboutTickets()).length).toBe(sent);
    return (await aboutTickets()).at(-1)!;
  };
  const turnSwitch = async () => {
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name: "Your details" }).click();
    const sheet = page.getByRole("dialog", { name: "Your details" });
    await sheet.getByRole("switch", { name: "Email me about new tickets and customer replies" }).click();
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(sheet).toHaveCount(0);
  };
  await turnSwitch();
  const mail = await mailServiceOf(browser, subdomain);

  // A web form request, once the customer confirms it and not before.
  await requestOnForm(await otherBrowser(browser), subdomain, tom, "From the form", async () => expect(await aboutTickets()).toEqual([]));
  const form = await latest(1);
  expect(form.subject).toBe("New ticket #2: From the form");
  expect(form.text).toContain(`Tom Baker (${tom}) wrote:\n\nHello there.\n\n`);

  // A reply on a ticket that is theirs.
  await page.goto(linkIn(form));
  const assignee = openTicketOn(page, "From the form").ticket.getByLabel("Assignee");
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), assignee.selectOption("Priya Shah")]);
  await page.reload();
  await expect(assignee.getByRole("option", { selected: true })).toHaveText("Priya Shah");
  await expect(await mail.send(tom, { subject: "Re: From the form", message: "Hello?", inReplyTo: "2" })).toContainText("Reply added to ticket #2");
  const replied = await latest(2);
  expect(replied.subject).toBe("Tom Baker replied on #2: From the form");
  expect(replied.text).toContain(`Tom Baker (${tom}) wrote:\n\nHello?\n\n`);

  // Not the ticket, reply and note they write themselves: the next email is about the reply that bounced. The ticket was Open all along, so it doesn't say "again".
  await openHere(page, "/inbox");
  const own = await typeInTicket(page, { email: tom, nameIfNew: "Tom Baker", subject: "Typed in by me", message: "It was due on Monday." });
  await own.send("Second try", "Open");
  await expect(own.mark(`Emailed to ${tom}`)).toBeVisible();
  await own.composer.getByRole("radio", { name: "Internal note" }).check();
  await own.composer.getByLabel("Your internal note").fill("Called him.");
  await own.composer.getByRole("button", { name: "Add note" }).click();
  await expect(own.ticket.getByText("Called him.", { exact: true })).toBeVisible();
  await expect(await mail.bounce(3)).toContainText("couldn't be delivered");
  const bounced = await latest(3);
  expect(bounced.subject).toBe("Your reply on #3 couldn't be delivered");
  expect(bounced.text).toContain(`Your reply on #3, "Typed in by me", couldn't be delivered to ${tom}. Check the address is right.\n\n`);
  expect(bounced.text).not.toContain("Open again");

  // What a customer typed stays text, with its paragraphs.
  await expect(await mail.send(tom, { subject: '<b>Sale</b> & "more"', message: "First <i>line</i>\n\nSecond line" })).toContainText("Ticket #4 made");
  const symbols = await latest(4);
  expect(symbols.subject).toBe('New ticket #4: <b>Sale</b> & "more"');
  expect(symbols.text).toContain("wrote:\n\nFirst <i>line</i>\n\nSecond line\n\n");
  expect(symbols.html).toMatch(/First &lt;i&gt;line&lt;\/i&gt;(<br>){2}Second line/);

  // Only the one reply counts towards the day's 100.
  await openHere(page, "/settings/email");
  await expect(emailPage(page).used(1)).toBeVisible();

  // Another helpdesk's owner can't open the link.
  const other = await anotherOwner(browser);
  await other.page.goto(linkIn(form));
  await expect(other.page).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(shown(other.page, "From the form")).toHaveCount(0);

  // Off, one comes in and isn't emailed; on again, the next is.
  await turnSwitch();
  await expect(await mail.send(tom, { subject: "After the switch" })).toContainText("Ticket #5 made");
  // Its receipt is out, so what goes after the ticket was made has gone.
  await expect.poll(async () => (await emailsTo(tom)).some((m) => m.subject.includes("After the switch"))).toBe(true);
  await turnSwitch();
  await expect(await mail.send(tom, { subject: "On again" })).toContainText("Ticket #6 made");
  expect((await latest(5)).subject).toBe("New ticket #6: On again");
});
