// "Set up your helpdesk" (#77): the three steps between confirming your email and the inbox. The cases: docs/test-scripts/area-03-….md.
import { expect, test, type Page } from "@playwright/test";
import {
  closeSampleSheet, colours, expectCountryShown, expectDark, expectOneFocusOutline, expectPageSays, expectRedMessage, expectWhiteCard, linkFor, openHere, sampleSheet, sampleSubject,
  signIn, signOutFromInbox, signUp, site, verify,
} from "./helpers";

const nextButton = (page: Page) => page.getByRole("button", { name: "Next", exact: true });
const goToInbox = (page: Page) => page.getByRole("button", { name: "Go to your inbox" });
const country = (page: Page) => page.getByRole("combobox", { name: "Country" });
const number = (page: Page) => page.getByRole("textbox", { name: "Number" });
const back = (page: Page) => page.getByRole("link", { name: "Back" });

/** Signs up a new owner, whose emailed link opens the first step. */
async function startSetUp(page: Page) {
  const email = `setup-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(`${site(subdomain)}/onboarding/name`);
  return { email, subdomain };
}

/** Fills in the names and goes on to the phone step. */
async function giveNames(page: Page, firstName = "Priya", surname = "Shah") {
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Surname").fill(surname);
  await nextButton(page).click();
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
}

/** Goes back a step, to this one. */
async function goBackTo(page: Page, step: "name" | "phone") {
  await back(page).click();
  await expect(page).toHaveURL(new RegExp(`/onboarding/${step}$`));
}

const onTeamSize = (page: Page) => expect(page).toHaveURL(/\/onboarding\/team-size$/);

/** A step's look in light mode: a white card, a grey bar filled as far as the step, and the violet links and outlined buttons. */
async function expectStepLook(page: Page, step: 1 | 2 | 3, outlined: string[]) {
  await expect(page).toHaveTitle("Set up your helpdesk · ChatNow");
  await expectWhiteCard(page);
  const main = page.getByRole("main");
  await expect(main.getByText(`Step ${step} of 3`)).toHaveCSS("color", colours.grey);
  const bar = main.getByRole("progressbar");
  await expect(bar).toHaveCSS("background-color", colours.line);
  await expect(bar.locator("div")).toHaveCSS("background-color", colours.grey);
  expect(await bar.evaluate((e) => e.firstElementChild!.getBoundingClientRect().width / e.getBoundingClientRect().width)).toBeCloseTo(step / 3, 2);
  for (const name of outlined) {
    const button = main.getByRole("button", { name }).or(main.getByRole("link", { name }));
    await expect(button).toHaveCSS("color", colours.violet);
    await expect(button).toHaveCSS("border-top-color", colours.violet);
    await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
  const signOut = main.getByRole("button", { name: "Sign out" });
  await expect(signOut).toHaveCSS("color", colours.violet);
  await expect(signOut).toHaveCSS("text-decoration-line", "underline");
}

test("a new owner starts with their name, and nothing else in the helpdesk opens until setup is done", { tag: ["@TC-301", "@TC-302", "@TC-303"] }, async ({ page }) => {
  await startSetUp(page);
  await expectPageSays(page, "ChatNow Set up your helpdesk Step 1 of 3 What's your name? First name Surname Next Sign out");
  await expectStepLook(page, 1, []);
  await expect(nextButton(page)).toHaveCSS("background-color", colours.violet);
  for (const label of ["First name", "Surname"]) await expect(page.getByLabel(label)).toHaveValue("");

  for (const closed of ["/inbox", "/customers", "/settings", "/recent-sign-ins", "/onboarding/phone", "/onboarding/team-size"]) {
    await openHere(page, closed);
    await expect(page).toHaveURL(/\/onboarding\/name$/);
    await expect(page.getByRole("heading", { name: "What's your name?" })).toBeVisible();
  }
});

test("both names are needed, with at most 50 characters each, and lose the spaces around them", { tag: ["@TC-304", "@TC-307", "@TC-308", "@TC-309", "@TC-311"] }, async ({ page }) => {
  await startSetUp(page);
  const first = page.getByLabel("First name");
  const surname = page.getByLabel("Surname");
  await nextButton(page).click();
  await expectRedMessage(page, "First name", "Enter your first name");
  await expectRedMessage(page, "Surname", "Enter your surname");

  // Spaces alone are no name. The other field keeps what was typed, and its message goes.
  await first.fill("   ");
  await surname.fill("Shah");
  await nextButton(page).click();
  await expect(page.getByText("Enter your surname")).toHaveCount(0);
  await expectRedMessage(page, "First name", "Enter your first name");
  await expect(surname).toHaveValue("Shah");

  const tooLong = "Maximilian Alexander Bartholomew Christopher Edward";
  expect(tooLong).toHaveLength(51);
  await first.fill(tooLong);
  await nextButton(page).click();
  await expectRedMessage(page, "First name", "Use 50 characters or fewer");
  await expect(first).toHaveValue(tooLong);
  await expect(surname).toHaveValue("Shah");
  await expect(page).toHaveURL(/\/onboarding\/name$/);

  const longest = tooLong.slice(0, 50);
  await giveNames(page, longest);
  await expect(page.getByRole("heading", { name: `Thanks, ${longest}. What's your phone number?` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await goBackTo(page, "name");
  await expect(first).toHaveValue(longest);
  await giveNames(page, "  Priya ", "  Shah  ");
  await expect(page.getByRole("heading", { name: "Thanks, Priya. What's your phone number?" })).toBeVisible();
  await goBackTo(page, "name");
  await expect(first).toHaveValue("Priya");
  await expect(surname).toHaveValue("Shah");
});

test("the phone step greets the owner by name, with the country they are in already chosen", { tag: ["@TC-310", "@TC-312", "@TC-313"] }, async ({ page, browser }) => {
  const { email, subdomain } = await startSetUp(page);
  await giveNames(page);
  // The list of countries is in the page's text too, though only its flag and code show while it is closed.
  await expectPageSays(
    page,
    /^ChatNow\s+Set up your helpdesk\s+Step 2 of 3\s+Thanks, Priya\. What's your phone number\?\s+Phone number\s+Optional\s+Afghanistan \(\+93\)\s[\s\S]*\sZimbabwe \(\+263\)\s+\+44\s+Back\s+Skip\s+Next\s+Sign out$/,
  );
  await expectStepLook(page, 2, ["Back", "Skip"]);
  await expect(nextButton(page)).toHaveCSS("background-color", colours.violet);
  await expect(page.getByText("Optional")).toHaveCSS("color", colours.grey);
  await expect(number(page)).toHaveValue("");

  // The visitor is in the United Kingdom, as Playwright's config says.
  await expect(country(page)).toHaveValue("GB");
  await expectCountryShown(page, "GB", "+44");
  const names = await country(page).locator("option").allTextContents();
  expect(names).toContain("United Kingdom (+44)");
  expect(names).toContain("Germany (+49)");
  await country(page).selectOption({ label: "Germany (+49)" });
  await expectCountryShown(page, "DE", "+49");
  await expect(country(page).locator("+ div")).toHaveText("+49");

  // Someone in France has theirs.
  const inFrance = await (await browser.newContext({ extraHTTPHeaders: { "x-vercel-ip-country": "FR" } })).newPage();
  await inFrance.goto(`${site(subdomain)}/sign-in`);
  await signIn(inFrance, email);
  await expect(inFrance).toHaveURL(/\/onboarding\/phone$/);
  await expect(country(inFrance)).toHaveValue("FR");
  await expectCountryShown(inFrance, "FR", "+33");
});

test("a phone number has to be valid for its country, and is shown again the way it is written there", { tag: ["@TC-314", "@TC-317", "@TC-318", "@TC-319", "@TC-320", "@TC-321", "@TC-323"] }, async ({ page }) => {
  await startSetUp(page);
  await giveNames(page);
  const refused = "Enter a valid phone number";
  await number(page).fill("12345");
  await nextButton(page).click();
  await expectRedMessage(page, "Number", refused);
  // Off the button, as a field under the pointer has a darker edge.
  await page.mouse.move(0, 0);
  await expect(country(page).locator("+ div")).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(number(page)).toHaveValue("12345");

  // A number valid only in Germany is refused for the United Kingdom, and accepted for Germany.
  await number(page).fill("030 1234567");
  // The message is already showing, so wait for this answer.
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), nextButton(page).click()]);
  await expect(nextButton(page)).toBeVisible();
  await expectRedMessage(page, "Number", refused);
  await expect(number(page)).toHaveValue("030 1234567");
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  await country(page).selectOption("DE");
  await nextButton(page).click();
  await onTeamSize(page);
  await goBackTo(page, "phone");
  await expect(country(page)).toHaveValue("DE");
  await expectCountryShown(page, "DE", "+49");
  await expect(number(page)).toHaveValue("030 1234567");
  await expect(page.getByText(refused)).toHaveCount(0);

  // Skip goes on without a number, whatever was typed, and forgets the saved one.
  await number(page).fill("12345");
  await page.getByRole("button", { name: "Skip" }).click();
  await onTeamSize(page);
  await goBackTo(page, "phone");
  await expect(number(page)).toHaveValue("");
  await expect(country(page)).toHaveValue("GB");
  // So does Next with nothing typed.
  await nextButton(page).click();
  await onTeamSize(page);
  await goBackTo(page, "phone");
  await expect(number(page)).toHaveValue("");

  // The country's code may be typed too.
  await number(page).fill("+44 20 7946 0000");
  await nextButton(page).click();
  await onTeamSize(page);
  await goBackTo(page, "phone");
  await expect(country(page)).toHaveValue("GB");
  await expect(number(page)).toHaveValue("020 7946 0000");
});

test("setup left halfway carries on in another browser at the first unfinished step, with the answers kept", { tag: ["@TC-324", "@TC-325"] }, async ({ page, browser }) => {
  const { email, subdomain } = await startSetUp(page);
  await giveNames(page);
  await number(page).fill("020 7946 0000");
  await nextButton(page).click();
  await onTeamSize(page);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await openHere(page, "/onboarding/phone");
  await expect(page).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto(`${site(subdomain)}/sign-in`);
  await signIn(elsewhere, email);
  await onTeamSize(elsewhere);
  await expect(elsewhere.getByText("Step 3 of 3")).toBeVisible();
  await goBackTo(elsewhere, "phone");
  await expect(country(elsewhere)).toHaveValue("GB");
  await expect(number(elsewhere)).toHaveValue("020 7946 0000");
  await goBackTo(elsewhere, "name");
  await expect(elsewhere.getByLabel("First name")).toHaveValue("Priya");
  await expect(elsewhere.getByLabel("Surname")).toHaveValue("Shah");
});

test("choosing a team size opens the inbox once, with one sample ticket, and setup never comes back", {
  tag: ["@TC-326", "@TC-327", "@TC-328", "@TC-329", "@TC-330", "@TC-331", "@TC-332", "@TC-333"],
}, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { email, subdomain } = await startSetUp(page);
  await giveNames(page);
  await page.getByRole("button", { name: "Skip" }).click();
  await onTeamSize(page);
  // The person is signed in elsewhere too, and stopped at the same step.
  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto(`${site(subdomain)}/sign-in`);
  await signIn(elsewhere, email);
  await onTeamSize(elsewhere);

  // "Team size" is for screen readers only.
  await expectPageSays(
    page,
    "ChatNow Set up your helpdesk Step 3 of 3 How many people will answer customers at Smoke Test Co? Team size 1 2–5 6–10 11–25 26+ Back Go to your inbox Sign out",
  );
  await expectStepLook(page, 3, ["Back"]);
  for (const radio of await page.getByRole("radio").all()) await expect(radio).not.toBeChecked();
  await expect(goToInbox(page)).toBeDisabled();
  await expect(goToInbox(page)).toHaveCSS("background-color", colours.busy);

  // One size at a time: the chosen one has a thick violet edge.
  const size = (label: string) => page.getByRole("radio", { name: label, exact: true });
  const expectChosen = async (label: string, chosen: boolean) => {
    await expect(size(label)).toBeChecked({ checked: chosen });
    await expect(size(label).locator("+ span")).toHaveCSS("border-top-color", chosen ? colours.violet : colours.fieldEdge);
  };
  await size("6–10").check();
  await expectChosen("6–10", true);
  await expect(goToInbox(page)).toBeEnabled();
  await size("2–5").check();
  await page.mouse.move(0, 0);
  await expectChosen("2–5", true);
  await expectChosen("6–10", false);
  await expect(goToInbox(page)).toHaveCSS("background-color", colours.violet);

  await goBackTo(page, "phone");
  await nextButton(page).click();
  await onTeamSize(page);
  await expectChosen("2–5", true);

  // Pressed twice, it opens one inbox, with one sample ticket.
  await goToInbox(page).dblclick();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
  await closeSampleSheet(page);
  const tickets = page.getByRole("listitem").filter({ hasText: "SAMPLE" });
  await expect(tickets).toHaveCount(1);
  await expect(tickets).toContainText(sampleSubject);
  await expect(page.getByText("1–1 of 1")).toBeVisible();
  // It is the new owner's, whose initials are at the foot of the menu.
  await expect(tickets).toContainText("Priya Shah");
  await expect(page.getByRole("button", { name: "Your account: Priya Shah" })).toHaveText("PS");

  // Done once, and never again: with the browser's Back, by address, in the other browser, or after signing in again.
  const expectInboxOnly = async (on: Page) => {
    await expect(on).toHaveURL(/\/inbox$/);
    await expect(on.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await expect(on.getByRole("heading", { name: "Set up your helpdesk" })).toHaveCount(0);
    await expect(sampleSheet(on)).toHaveCount(0);
  };
  await page.goBack();
  await expectInboxOnly(page);
  for (const path of ["/onboarding", "/onboarding/name", "/onboarding/phone", "/onboarding/team-size"]) {
    await openHere(page, path);
    await expectInboxOnly(page);
  }
  await elsewhere.reload();
  await expectInboxOnly(elsewhere);
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expectInboxOnly(page);
});

test("setup follows the device's dark mode, and works with the keyboard alone", { tag: ["@TC-335", "@TC-336"] }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await startSetUp(page);
  const dark = { ink: "rgb(238, 235, 245)", grey: "rgb(171, 164, 194)", line: "rgb(42, 36, 64)", violetText: "rgb(196, 181, 253)" };
  const expectDarkStep = async (question: string, button?: string) => {
    await expect(page.getByRole("heading", { name: question })).toHaveCSS("color", dark.ink);
    await expect(page.getByText(/^Step \d of 3$/)).toHaveCSS("color", dark.grey);
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCSS("color", dark.violetText);
    await expectDark(page, button, [dark.grey, dark.line]);
  };
  await expectDarkStep("What's your name?");
  await giveNames(page);
  await expectDarkStep("Thanks, Priya. What's your phone number?");
  await expect(number(page)).toHaveCSS("color", dark.ink);
  await page.getByRole("button", { name: "Skip" }).click();
  await onTeamSize(page);
  await expectDarkStep("How many people will answer customers at Smoke Test Co?", colours.busy);

  // From here on with the keyboard only, from the first step.
  await page.emulateMedia({ colorScheme: "light" });
  await openHere(page, "/onboarding/name");
  await expect(page.getByLabel("First name")).toHaveValue("Priya");
  /** Tab goes to each of these in turn, and one thing shows that it has the focus. */
  const tabThrough = async (...stops: ReturnType<Page["locator"]>[]) => {
    for (const stop of stops) {
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      await expectOneFocusOutline(page);
    }
  };
  /** The first stop of a step that has just opened: Tab may still start from where the last step was. */
  const tabTo = (stop: ReturnType<Page["locator"]>) =>
    expect(async () => {
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
  const signOut = page.getByRole("button", { name: "Sign out" });
  await tabThrough(page.getByLabel("First name"), page.getByLabel("Surname"), nextButton(page), signOut);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/onboarding\/phone$/);

  // The list of countries is invisible, over the flag and code: the outline is round those.
  await tabTo(country(page));
  await expect(country(page).locator("+ div")).toHaveCSS("outline-style", "solid");
  await expect(country(page).locator("+ div")).toHaveCSS("outline-color", colours.violet);
  await tabThrough(number(page), back(page), page.getByRole("button", { name: "Skip" }), nextButton(page), signOut);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+Tab");
  await expect(number(page)).toBeFocused();
  await page.keyboard.type("020 7946 0000");
  await page.keyboard.press("Enter");
  await onTeamSize(page);
  // Enter was Next, not Skip or Back: the number was saved.
  await goBackTo(page, "phone");
  await expect(number(page)).toHaveValue("020 7946 0000");
  await number(page).press("Enter");
  await onTeamSize(page);

  await tabTo(page.getByRole("radio", { name: "1", exact: true }));
  await expect(page.getByRole("radio", { name: "1", exact: true }).locator("+ span")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(page.getByRole("radio", { name: "1", exact: true })).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "2–5" })).toBeChecked();
  await tabThrough(back(page), goToInbox(page));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
});

test("a second helpdesk with the same email is set up on its own, from the first step", { tag: "@TC-340" }, async ({ page }) => {
  test.setTimeout(60_000);
  const email = `second-${Date.now()}@example.com`;
  const first = await signUp(page, email);
  await verify(page, await linkFor(email));

  const link = await linkFor(email);
  const second = await signUp(page, email);
  await expect.poll(() => linkFor(email)).not.toBe(link);
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(`${site(second)}/onboarding/name`);
  await expect(page.getByText("Step 1 of 3")).toBeVisible();
  for (const label of ["First name", "Surname"]) await expect(page.getByLabel(label)).toHaveValue("");

  // The first one stays set up.
  await page.goto(`${site(first)}/inbox`);
  await expect(page).toHaveURL(`${site(first)}/inbox`);
});
