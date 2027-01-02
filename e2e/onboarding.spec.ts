// "Set up your helpdesk" (#77): the three steps between confirming your email and the inbox. The cases: docs/test-scripts/area-03-….md.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import {
  closeSampleSheet, colours, darkColours, expectBusy, expectCountryShown, expectDark, expectInboxOf, expectNoMessage, expectOneFocusOutline, expectPageSays, expectRedMessage, expectRefused, expectWhiteCard, linkFor, openHere, sampleSheet, sampleSubject,
  signIn, signOutFromInbox, signUp, site, tabTo, verify,
} from "./helpers";
import { rows } from "./inbox-list";
import { phoneField } from "./phone-field";

const nextButton = (page: Page) => page.getByRole("button", { name: "Next", exact: true });
const goToInbox = (page: Page) => page.getByRole("button", { name: "Go to your inbox" });
const back = (page: Page) => page.getByRole("link", { name: "Back" });

/** Signs up a new owner, whose emailed link opens the first step. */
async function startSetUp(page: Page) {
  const email = `setup-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(`${site(subdomain)}/onboarding/name`);
  return { email, subdomain };
}

/** Signs the owner in at their helpdesk in another browser. headers: what it sends, such as its country. */
async function signInElsewhere(browser: Browser, subdomain: string, email: string, headers?: Record<string, string>) {
  const elsewhere = await (await browser.newContext(headers && { extraHTTPHeaders: headers })).newPage();
  await elsewhere.goto(`${site(subdomain)}/sign-in`);
  await signIn(elsewhere, email);
  return elsewhere;
}

/** The inbox's one ticket: the sample, in this new owner's name. */
const expectOneSampleTicket = (page: Page) =>
  expect(rows(page)).toHaveText([
    new RegExp(`^${sampleSubject}[\\s\\S]*#1 · Sample customer · Priya Shah[\\s\\S]*New$`),
  ]);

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

const expectTeamSize = (page: Page) => expect(page).toHaveURL(/\/onboarding\/team-size$/);

/** A step's look in light mode: a white card, a grey bar filled as far as the step, and the violet links and outlined buttons. */
async function expectStepLook(page: Page, step: 1 | 2 | 3, outlined: string[]) {
  await expect(page).toHaveTitle("Set up your helpdesk · ChatNow");
  await expectWhiteCard(page);
  const main = page.getByRole("main");
  await expect(main.getByText(`Step ${step} of 3`)).toHaveCSS("color", colours.grey);
  await expect(main.getByRole("heading", { level: 2 })).toHaveCSS("font-weight", "700");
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

test("both names are needed, with at most 50 characters each, and lose the spaces around them", { tag: ["@TC-304", "@TC-305", "@TC-306", "@TC-307", "@TC-308", "@TC-309", "@TC-311"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startSetUp(page);
  const first = page.getByLabel("First name");
  const surname = page.getByLabel("Surname");
  await nextButton(page).click();
  await expectRefused(page, "First name", "Enter your first name");
  await expectRedMessage(page, "Surname", "Enter your surname");

  // The cursor is in the first of them: a letter lands there, and only that field's message goes.
  await page.keyboard.type("P");
  await expect(first).toHaveValue("P");
  await expectNoMessage(first, "Enter your first name");
  await expectRedMessage(page, "Surname", "Enter your surname");
  // With only the surname missing, the cursor goes there.
  await nextButton(page).click();
  await expectRefused(page, "Surname", "Enter your surname");

  // Spaces alone are no name. The other field keeps what was typed.
  await first.fill("   ");
  await surname.fill("Shah");
  await expectNoMessage(surname, "Enter your surname");
  await nextButton(page).click();
  await expectRefused(page, "First name", "Enter your first name");
  await expectNoMessage(surname, "Enter your surname");
  await expect(surname).toHaveValue("Shah");

  const tooLong = "Maximilian Alexander Bartholomew Christopher Edward";
  expect(tooLong).toHaveLength(51);
  await first.fill(tooLong);
  await nextButton(page).click();
  await expectRedMessage(page, "First name", "Use 50 characters or fewer");
  await expect(first).toHaveValue(tooLong);
  await expect(surname).toHaveValue("Shah");
  await expect(page).toHaveURL(/\/onboarding\/name$/);

  // 50 are fine, and stay inside the card, also without a space to break the line at.
  const longest = tooLong.slice(0, 50);
  await first.fill(longest);
  await expectBusy(page, "/onboarding/name", () => nextButton(page).click(), "Saving");
  for (const name of [longest, "W".repeat(50)]) {
    const question = page.getByRole("heading", { name: `Thanks, ${name}. What's your phone number?` });
    await expect(question).toBeVisible();
    expect(await question.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await goBackTo(page, "name");
    await expect(first).toHaveValue(name);
    if (name === longest) await giveNames(page, "W".repeat(50));
  }

  await giveNames(page, "  Priya ", "  Shah  ");
  await expect(page.getByRole("heading", { name: "Thanks, Priya. What's your phone number?" })).toBeVisible();
  await goBackTo(page, "name");
  await expect(first).toHaveValue("Priya");
  await expect(surname).toHaveValue("Shah");
  await nextButton(page).click();
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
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
  await expect(phoneField(page).number).toHaveValue("");
  const rightEdge = async (of: Locator) => Math.round(await of.evaluate((e) => e.getBoundingClientRect().right));
  expect(await rightEdge(page.getByText("Optional"))).toBe(await rightEdge(phoneField(page).number));

  // The visitor is in the United Kingdom, as Playwright's config says.
  await expect(phoneField(page).country).toHaveValue("GB");
  await expectCountryShown(page, "GB", "+44");
  const names = await phoneField(page).country.locator("option").allTextContents();
  expect(names.filter((name) => !/^\S.* \(\+\d+\)$/.test(name))).toEqual([]);
  expect(names).toEqual([...names].sort(new Intl.Collator("en-GB").compare));
  await phoneField(page).country.selectOption({ label: "Germany (+49)" });
  await expectCountryShown(page, "DE", "+49");
  await expect(phoneField(page).country.locator("+ div")).toHaveText("+49");
  await phoneField(page).country.selectOption({ label: "United Kingdom (+44)" });
  await expectCountryShown(page, "GB", "+44");

  // Someone in France has theirs.
  const inFrance = await signInElsewhere(browser, subdomain, email, { "x-vercel-ip-country": "FR" });
  await expect(inFrance).toHaveURL(/\/onboarding\/phone$/);
  await expect(phoneField(inFrance).country).toHaveValue("FR");
  await expectCountryShown(inFrance, "FR", "+33");
});

test("a phone number has to be valid for its country, and is shown again the way it is written there", { tag: ["@TC-314", "@TC-315", "@TC-316", "@TC-317", "@TC-318", "@TC-319", "@TC-320", "@TC-321", "@TC-323", "@TC-343"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startSetUp(page);
  await giveNames(page);
  const refused = "Enter a valid phone number";
  await phoneField(page).number.fill("12345");
  await nextButton(page).click();
  await expectRefused(page, "Number", refused);
  // Off the button, as a field under the pointer has a darker edge.
  await page.mouse.move(0, 0);
  await expect(phoneField(page).country.locator("+ div")).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(phoneField(page).number).toHaveValue("12345");

  // The cursor is in the number: a digit lands there, and the message goes.
  await page.keyboard.type("6");
  await expect(phoneField(page).number).toHaveValue(/6/);
  await expectNoMessage(phoneField(page).number, refused);
  // It goes when another country is chosen too, and stays away when the first one is chosen again.
  await nextButton(page).click();
  await expectRefused(page, "Number", refused);
  for (const chosen of ["DE", "GB"]) {
    await phoneField(page).country.selectOption(chosen);
    await expectNoMessage(phoneField(page).number, refused);
  }

  // A number valid only in Germany is refused for the United Kingdom, and accepted for Germany.
  await phoneField(page).number.fill("030 1234567");
  await nextButton(page).click();
  await expectRefused(page, "Number", refused);
  await expect(phoneField(page).number).toHaveValue("030 1234567");
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  // Left and opened again, it still has the number and its message, but the cursor is moved only as an answer comes.
  await goBackTo(page, "name");
  await nextButton(page).click();
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  await expectRedMessage(page, "Number", refused);
  await expect(phoneField(page).number).toHaveValue("030 1234567");
  await expect(phoneField(page).number).not.toBeFocused();
  await phoneField(page).country.selectOption("DE");
  await nextButton(page).click();
  await expectTeamSize(page);
  await goBackTo(page, "phone");
  await expect(phoneField(page).country).toHaveValue("DE");
  await expectCountryShown(page, "DE", "+49");
  await expect(phoneField(page).number).toHaveValue("030 1234567");
  await expect(page.getByText(refused)).toHaveCount(0);

  // Skip goes on without a number, whatever was typed, and forgets the saved one.
  await phoneField(page).number.fill("12345");
  await page.getByRole("button", { name: "Skip" }).click();
  await expectTeamSize(page);
  await goBackTo(page, "phone");
  await expect(phoneField(page).number).toHaveValue("");
  await expect(phoneField(page).country).toHaveValue("GB");
  // So does Next with nothing typed.
  await nextButton(page).click();
  await expectTeamSize(page);
  await goBackTo(page, "phone");
  await expect(phoneField(page).number).toHaveValue("");

  // The country's code may be typed too.
  await phoneField(page).number.fill("+44 20 7946 0000");
  await nextButton(page).click();
  await expectTeamSize(page);
  await goBackTo(page, "phone");
  await expect(phoneField(page).country).toHaveValue("GB");
  await expect(phoneField(page).number).toHaveValue("020 7946 0000");
});

test("setup left halfway carries on in another browser at the first unfinished step, with the answers kept", { tag: ["@TC-324", "@TC-325"] }, async ({ page, browser }) => {
  const { email, subdomain } = await startSetUp(page);
  await giveNames(page);
  await phoneField(page).number.fill("020 7946 0000");
  await nextButton(page).click();
  await expectTeamSize(page);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await openHere(page, "/onboarding/phone");
  await expect(page).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(/Priya|Shah|7946/)).toHaveCount(0);
  await expect(phoneField(page).number).toHaveCount(0);

  const elsewhere = await signInElsewhere(browser, subdomain, email);
  await expectTeamSize(elsewhere);
  await expect(elsewhere.getByText("Step 3 of 3")).toBeVisible();
  await goBackTo(elsewhere, "phone");
  await expect(phoneField(elsewhere).country).toHaveValue("GB");
  await expect(phoneField(elsewhere).number).toHaveValue("020 7946 0000");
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
  await expectTeamSize(page);
  // The person is signed in elsewhere too, and went back to the first step there.
  const elsewhere = await signInElsewhere(browser, subdomain, email);
  await expectTeamSize(elsewhere);
  await goBackTo(elsewhere, "phone");
  await goBackTo(elsewhere, "name");

  // "Team size" is for screen readers only.
  await expectPageSays(
    page,
    "ChatNow Set up your helpdesk Step 3 of 3 How many people will answer customers at Smoke Test Co? Team size 1 2–5 6–10 11–25 26+ Back Go to your inbox Sign out",
  );
  await expectStepLook(page, 3, ["Back"]);
  for (const radio of await page.getByRole("radio").all()) await expect(radio).not.toBeChecked();
  await expect(goToInbox(page)).toBeDisabled();
  await expect(goToInbox(page)).toHaveCSS("background-color", colours.busy);

  // One size at a time: the chosen one has a thicker, violet edge.
  const size = (label: string) => page.getByRole("radio", { name: label, exact: true });
  const expectChosen = async (label: string, chosen: boolean) => {
    await expect(size(label)).toBeChecked({ checked: chosen });
    const pill = size(label).locator("+ span");
    await expect(pill).toHaveCSS("border-top-color", chosen ? colours.violet : colours.fieldEdge);
    // The others' 1.5 px is rounded to the screen's own dots.
    await (chosen ? expect(pill) : expect(pill).not).toHaveCSS("border-top-width", "2px");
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
  await expectTeamSize(page);
  await page.mouse.move(0, 0);
  await expectChosen("2–5", true);
  await expect(goToInbox(page)).toHaveCSS("background-color", colours.violet);

  // Pressed twice, it opens one inbox, with one sample ticket.
  await expectBusy(page, "/onboarding/team-size", () => goToInbox(page).dblclick(), "Opening your inbox");
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
  await closeSampleSheet(page);
  await expectOneSampleTicket(page);
  await expect(page.getByText("1–1 of 1")).toBeVisible();
  // The owner's initials are at the foot of the menu.
  await expect(page.getByRole("button", { name: "Your account: Priya Shah" })).toHaveText("PS");

  // Done once, and never again: with the browser's Back, by address, in the other browser, or after signing in again.
  const expectInboxOnly = async (on: Page) => {
    await expect(on).toHaveURL(/\/inbox$/);
    // It opens the avatar menu too, which works once the page's scripts do: only then could the sheet open.
    await expectInboxOf(on, "Smoke Test Co");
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
  await expectOneSampleTicket(elsewhere);
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expectInboxOnly(page);
});

test("every step of setup fits a narrow window", { tag: "@TC-334" }, async ({ page }) => {
  test.setTimeout(60_000);
  /** Nothing on the step is outside the card's padding, and the page doesn't move sideways. */
  const expectToFit = async (question: string | RegExp) => {
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: question })).toBeVisible();
    const outside = await main.locator("> div").last().evaluate((card) => {
      const { left, right } = card.getBoundingClientRect();
      const { paddingLeft, paddingRight } = getComputedStyle(card);
      return [...card.querySelectorAll("*:not(option)")]
        .filter((e) => e.checkVisibility())
        .filter((e) => {
          const box = e.getBoundingClientRect();
          // Up to 1 px more for the card's edge.
          return box.left < left + parseFloat(paddingLeft) - 1 || box.right > right - parseFloat(paddingRight) + 1;
        })
        .map((e) => `${e.tagName} ${e.textContent}`);
    });
    expect(outside).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  };
  // 320 px is what every page must work at (docs/DESIGN.md); 360 px is a small phone.
  const expectToFitBoth = async (question: string | RegExp) => {
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 700 });
      await expectToFit(question);
    }
  };
  await startSetUp(page);
  await expectToFitBoth("What's your name?");
  await giveNames(page);
  await expectToFitBoth(/What's your phone number\?$/);
  // "Next" has a line of its own, with as much space to its right as there is to the left of "Back".
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 700 });
    const [backBox, nextBox, card] = await Promise.all(
      [back(page), nextButton(page), page.getByRole("main").locator("> div").last()].map(async (e) => (await e.boundingBox())!),
    );
    expect(nextBox.y).toBeGreaterThanOrEqual(backBox.y + backBox.height);
    expect(card.x + card.width - (nextBox.x + nextBox.width)).toBeCloseTo(backBox.x - card.x, 0);
  }
  await nextButton(page).click();
  await expectTeamSize(page);
  await expectToFitBoth(/^How many people/);

  // Its longest words are those it says while the inbox opens: they fit too. The press waits until they are measured.
  let send = () => {};
  const measured = new Promise<void>((done) => (send = done));
  await page.route("**/onboarding/team-size*", async (route) => {
    await measured;
    await route.continue();
  });
  await page.getByRole("radio", { name: "1", exact: true }).check();
  await goToInbox(page).click();
  await expect(page.getByRole("button", { name: "Opening your inbox" })).toBeVisible();
  await expectToFitBoth(/^How many people/);
  send();
  await expect(page).toHaveURL(/\/inbox$/);
});

test("setup follows the device's dark mode, and works with the keyboard alone", { tag: ["@TC-335", "@TC-336"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ colorScheme: "dark" });
  await startSetUp(page);
  const expectDarkStep = async (question: string, button?: string) => {
    await expect(page.getByRole("heading", { name: question })).toHaveCSS("color", darkColours.ink);
    // On the page itself: Next.js keeps the earlier steps, hidden.
    await expect(page.getByRole("main").getByText(/^Step \d of 3$/)).toHaveCSS("color", darkColours.grey);
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCSS("color", darkColours.violetText);
    await expectDark(page, button, [darkColours.grey, darkColours.line]);
  };
  const expectDarkOutline = async (button: Locator) => {
    await expect(button).toHaveCSS("color", darkColours.violetText);
    await expect(button).toHaveCSS("border-top-color", darkColours.violetText);
  };
  await expectDarkStep("What's your name?");
  await giveNames(page);
  await expectDarkStep("Thanks, Priya. What's your phone number?");
  await expect(phoneField(page).number).toHaveCSS("color", darkColours.ink);
  await expectDarkOutline(back(page));
  await expectDarkOutline(page.getByRole("button", { name: "Skip" }));
  await page.getByRole("button", { name: "Skip" }).click();
  await expectTeamSize(page);
  await expectDarkStep("How many people will answer customers at Smoke Test Co?", colours.busy);
  await expectDarkOutline(back(page));
  await expect(goToInbox(page)).toHaveCSS("color", "rgb(255, 255, 255)");

  // From here on with the keyboard only, from the first step.
  await page.emulateMedia({ colorScheme: "light" });
  await openHere(page, "/onboarding/name");
  // On screen, not only sent: until React shows the step, Tab has nowhere to go.
  await expect(page.getByLabel("First name")).toBeVisible();
  /** Tab goes to each of these in turn, and one thing shows that it has the focus. */
  const tabThrough = async (...stops: Locator[]) => {
    for (const stop of stops) {
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      await expectOneFocusOutline(page);
    }
  };
  const signOut = page.getByRole("button", { name: "Sign out" });
  await tabThrough(page.getByLabel("First name"), page.getByLabel("Surname"), nextButton(page), signOut);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/onboarding\/phone$/);

  // The list of countries is invisible, over the flag and code: the outline is round those.
  await tabTo(phoneField(page).country);
  await expect(phoneField(page).country.locator("+ div")).toHaveCSS("outline-style", "solid");
  await expect(phoneField(page).country.locator("+ div")).toHaveCSS("outline-color", colours.violet);
  await tabThrough(phoneField(page).number, back(page), page.getByRole("button", { name: "Skip" }), nextButton(page), signOut);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+Tab");
  await expect(phoneField(page).number).toBeFocused();
  await page.keyboard.type("020 7946 0000");
  await page.keyboard.press("Enter");
  await expectTeamSize(page);
  // Enter was Next, not Skip or Back: the number was saved.
  await back(page).press("Enter");
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  await expect(phoneField(page).number).toHaveValue("020 7946 0000");
  await phoneField(page).number.press("Enter");
  await expectTeamSize(page);

  await tabTo(page.getByRole("radio", { name: "1", exact: true }));
  await expect(page.getByRole("radio", { name: "1", exact: true }).locator("+ span")).toHaveCSS("outline-style", "solid");
  await expect(page.getByRole("radio", { name: "1", exact: true }).locator("+ span")).toHaveCSS("outline-color", colours.violet);
  await page.keyboard.press("Space");
  await expect(page.getByRole("radio", { name: "1", exact: true })).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "2–5" })).toBeChecked();
  await tabThrough(back(page), goToInbox(page));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
});

test("a second helpdesk with the same email is set up on its own, from the first step", { tag: "@TC-340" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const email = `second-${Date.now()}@example.com`;
  const first = await signUp(page, email);
  const firstLink = await linkFor(email);
  const other = await (await browser.newContext()).newPage();
  const second = await signUp(other, email);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await other.goto(await linkFor(email));
  await expect(other).toHaveURL(`${site(second)}/onboarding/name`);

  // Both are confirmed, and the first one is set up.
  await verify(page, firstLink);
  await page.goto(`${site(second)}/sign-in`);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(second)}/onboarding/name`);
  await expect(page.getByText("Step 1 of 3")).toBeVisible();
  for (const label of ["First name", "Surname"]) await expect(page.getByLabel(label)).toHaveValue("");

  // The first one stays set up.
  await page.goto(`${site(first)}/inbox`);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
});
