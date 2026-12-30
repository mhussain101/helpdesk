// Signing up, up to the inbox: the form, the holding page, verifying, onboarding, the subdomain and the data region.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { closeSampleSheet, databasesIn, expectCountryShown, expectInboxOf, linkFor, onboard, openAccountMenu, openHere, password, sampleSubject, shown, signIn, signOutFromInbox, signUp, site, style, verify, workspaceDatabases } from "./helpers";

test("a new owner can sign up, verify, sign out and sign back in", { tag: ["@TC-0-01", "@TC-75-01"] }, async ({ page }) => {
  const email = `owner-${Date.now()}@example.com`;
  const databasesBefore = workspaceDatabases();
  await signUp(page, email);
  await expect(shown(page, email)).toBeVisible();
  await expect(page.getByText("The link works for 24 hours.")).toBeVisible();

  // The inbox is closed until verified, and an unfinished sign-up has no workspace database.
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/check-email/);
  expect(workspaceDatabases()).toEqual(databasesBefore);

  await verify(page, await linkFor(email));
  await expectInboxOf(page, "Smoke Test Co");
  // The inbox starts with the sample ticket (#90).
  await expect(page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  // Verifying made exactly one workspace database (TC-75-01).
  const databasesAfter = workspaceDatabases();
  expect(databasesAfter.filter((name) => !databasesBefore.includes(name))).toHaveLength(1);

  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inbox$/);
  await expectInboxOf(page, "Smoke Test Co");
  // Signing in again and opening the inbox uses the same one.
  expect(workspaceDatabases()).toEqual(databasesAfter);
});

test("a new owner sets up their helpdesk in three steps before the inbox opens", { tag: "@TC-77-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `onboard-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await page.goto(await linkFor(email));
  const next = (on: Page) => on.getByRole("button", { name: "Next", exact: true });

  // Step 1, and the app stays closed until all three steps are done.
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await expect(page.getByRole("heading", { name: "Set up your helpdesk" })).toBeVisible();
  await expect(page.getByText("Step 1 of 3")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  for (const closed of ["/inbox", "/recent-sign-ins", "/onboarding/team-size"]) {
    await openHere(page, closed);
    await expect(page).toHaveURL(/\/onboarding\/name$/);
  }

  // Each name rule has its own message, and the names are trimmed.
  await next(page).click();
  await expect(page.getByText("Enter your first name")).toBeVisible();
  await expect(page.getByText("Enter your surname")).toBeVisible();
  await page.getByLabel("First name").fill("x".repeat(51));
  await page.getByLabel("Surname").fill("  Shah  ");
  await next(page).click();
  await expect(page.getByText("Use 50 characters or fewer")).toBeVisible();
  await page.getByLabel("First name").fill("  Priya ");
  await next(page).click();

  // Step 2. On another device, from a French IP address, signing in resumes here, with France pre-selected.
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  const elsewhere = await (await browser.newContext({ extraHTTPHeaders: { "x-vercel-ip-country": "FR" } })).newPage();
  await elsewhere.goto(`${site(subdomain)}/sign-in`);
  await signIn(elsewhere, email);
  await expect(elsewhere).toHaveURL(/\/onboarding\/phone$/);
  await expect(elsewhere.getByRole("combobox", { name: "Country" })).toHaveValue("FR");

  // Here the visitor's country isn't known: the United Kingdom.
  await expect(page.getByRole("heading", { name: "Thanks, Priya. What's your phone number?" })).toBeVisible();
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
  await expect(page.getByText("Optional")).toBeVisible();
  const country = page.getByRole("combobox", { name: "Country" });
  const number = page.getByRole("textbox", { name: "Number" });
  await expect(country).toHaveValue("GB");
  await expectCountryShown(page, "GB", "+44");
  // By keyboard, the focus ring shows round the flag and code: the list over them is invisible.
  await number.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(country).toBeFocused();
  await expect(country.locator("+ div")).toHaveCSS("outline-style", "solid");
  await number.fill("12345");
  await number.press("Enter");
  await expect(page.getByText("Enter a valid phone number")).toBeVisible();
  // A number valid only in Germany is refused for the United Kingdom and accepted for Germany.
  await number.fill("030 1234567");
  // The message is already showing, so wait for this answer before changing the country.
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), next(page).click()]);
  await expect(page.getByText("Enter a valid phone number")).toBeVisible();
  await country.selectOption("DE");
  await expectCountryShown(page, "DE", "+49");
  await next(page).click();

  // Step 3: Go to your inbox waits for a team size.
  await expect(page).toHaveURL(/\/onboarding\/team-size$/);
  await expect(page.getByRole("heading", { name: "How many people will answer customers at Smoke Test Co?" })).toBeVisible();
  const go = page.getByRole("button", { name: "Go to your inbox" });
  await expect(go).toBeDisabled();

  // Back shows the earlier answers: the number in its own country, then the names.
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/onboarding\/phone$/);
  await expect(country).toHaveValue("DE");
  await expect(number).toHaveValue("030 1234567");
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByLabel("First name")).toHaveValue("Priya");
  await expect(page.getByLabel("Surname")).toHaveValue("Shah");
  await next(page).click();
  await next(page).click();

  await page.getByRole("radio", { name: "6–10" }).check();
  await expect(go).toBeEnabled();
  await go.click();
  await expect(page).toHaveURL(/\/inbox$/);
  await closeSampleSheet(page);
  await expectInboxOf(page, "Smoke Test Co");

  // Done once, and never again, on either device.
  await openHere(page, "/onboarding/name");
  await expect(page).toHaveURL(/\/inbox$/);
  await openHere(elsewhere, "/inbox");
  await expect(elsewhere).toHaveURL(/\/inbox$/);
});

test("the link opened in another browser verifies but still needs the password", { tag: "@TC-4-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `other-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const link = await linkFor(email);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  // The workspace's own sign-in page (#78).
  await expect(other).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(other.getByText("Email address verified")).toBeVisible();
  await expect(other.getByLabel("Email")).toHaveValue(email);
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/sign-in$/);
  await other.goBack();
  await signIn(other, email);
  await onboard(other);
});

test("signing in before verifying shows the holding page", { tag: "@TC-4-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `early-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${site(subdomain)}/sign-in`);
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  // This browser waits on the sign-up now (#216): every protected page leads to the holding page until it is verified.
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/check-email/);
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(other, email)).toBeVisible();

  // Verifying (here in the sign-up browser) ends that: the second browser signs in, at onboarding.
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/sign-in$/);
  await signIn(other, email);
  await onboard(other);
});

test("the owner can send the email again after a minute, and only the newest link works", { tag: "@TC-5-01" }, async ({ page }) => {
  // The one-minute wait is real: the server enforces it, so the test waits it out.
  test.setTimeout(150_000);
  const email = `resend-${Date.now()}@example.com`;
  await signUp(page, email);
  const firstLink = await linkFor(email);

  const resend = page.getByRole("button", { name: "Send the email again" });
  await expect(resend).toBeDisabled();
  await expect(page.getByText(/You can send it again in \d+ seconds?\./)).toBeVisible();
  await expect(resend).toBeEnabled({ timeout: 75_000 });
  await resend.click();
  await expect(page.getByText("We sent a new link. Links in earlier emails no longer work.")).toBeVisible();
  await expect(resend).toBeDisabled();
  await expect.poll(async () => (await readCapturedEmails()).filter((m) => m.to === email).length).toBe(2);
  const newestLink = await linkFor(email);
  expect(newestLink).not.toBe(firstLink);

  // The first email's link is refused; the newest one signs this browser straight in.
  await page.goto(firstLink);
  await expect(page).toHaveURL(/\/sign-in\?error=invalid-link/);
  await verify(page, newestLink);
  await expectInboxOf(page, "Smoke Test Co");
});

test("a new owner who mistyped their email can change it on the holding page and verify from the new address", { tag: "@TC-42-01" }, async ({
  page,
}) => {
  const stamp = Date.now();
  const typo = `owner-${stamp}@exmaple.com`;
  const fixed = `owner-${stamp}@example.com`;
  await signUp(page, typo);
  const firstLink = await linkFor(typo);

  await page.getByRole("link", { name: "Change email address" }).click();
  await expect(page.getByRole("heading", { name: "Change email address" })).toBeVisible();
  // One field, filled with the current address; no password asked.
  const field = page.getByLabel("Email address");
  await expect(field).toHaveValue(typo);
  // Visible only: Next keeps the sign-up page mounted, hidden, after leaving it.
  await expect(page.locator('input[type="password"]:visible')).toHaveCount(0);

  // An invalid address is refused under the field, and what was typed stays.
  await field.fill("owner-at-example.com");
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(field).toHaveValue("owner-at-example.com");

  // Back returns to the holding page unchanged.
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, typo)).toBeVisible();

  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(fixed);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, fixed)).toBeVisible();

  // The mistyped address's link no longer works; the new address's link signs this browser in.
  const newLink = await linkFor(fixed);
  await page.goto(firstLink);
  await expect(page).toHaveURL(/\/sign-in\?error=invalid-link/);
  await verify(page, newLink);
  await expectInboxOf(page, "Smoke Test Co");
});

test("a sign-up email that bounces says so on the open page, until the address is changed", { tag: "@TC-274-01" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const stamp = Date.now();
  const wrong = `bounces-${stamp}@example.com`;
  const right = `arrives-${stamp}@example.com`;
  await signUp(page, wrong);
  await linkFor(wrong);

  // What the mail service does when it can't be delivered.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/test-email");
  await other.getByLabel("Email address of the sign-up").fill(wrong);
  await other.getByRole("button", { name: "Bounce the sign-up email" }).click();
  await expect(other.getByText(`The sign-up email to ${wrong} couldn't be delivered.`)).toBeVisible();

  // By itself, without a reload.
  const notice = page.getByRole("alert").filter({ hasText: `Our email to ${wrong} couldn't be delivered. Check the address is right, or use a different one.` });
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await expect(shown(page, "The link works for 24 hours.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeVisible();

  // Nobody else is told.
  await other.goto(`/check-email?email=${encodeURIComponent(wrong)}`);
  await expect(other.getByRole("link", { name: "Sign in to continue" })).toBeVisible();
  await expect(other.getByText("couldn't be delivered")).toHaveCount(0);

  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(right);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(shown(page, right)).toBeVisible();
  await expect(shown(page, "The link works for 24 hours.")).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("one email signs up for two workspaces before verifying either, and each is its own", { tag: ["@TC-216-01", "@TC-76-02"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `both-${Date.now()}@example.com`;
  const passwords = ["first-password-1", "second-password-2"];
  const first = await signUp(page, email, passwords[0]);
  const firstLink = await linkFor(email);

  // The same email again, in another browser: the usual holding page and its own link, straight away.
  const other = await (await browser.newContext()).newPage();
  const second = await signUp(other, email, passwords[1]);
  await expect(shown(other, email)).toBeVisible();
  await expect(other.getByText("The link works for 24 hours.")).toBeVisible();
  await expect(other.getByRole("button", { name: "Send the email again" })).toBeDisabled();
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  const secondLink = await linkFor(email);
  const mails = (await readCapturedEmails()).filter((m) => m.to === email).map((m) => m.subject);
  expect(mails).toEqual(["Confirm your email address", "Confirm your email address"]);

  // Its subdomain is held, as for any sign-up, and it is offered the usual change of address (TC-76-02).
  const rival = await (await browser.newContext()).newPage();
  await rival.goto("/sign-up");
  await rival.getByLabel("Subdomain").fill(second);
  await expect(rival.getByText("That subdomain is taken")).toBeVisible();
  await expect(rival.getByText("Taken", { exact: true })).toBeVisible();
  await other.getByRole("link", { name: "Change email address" }).click();
  await expect(other.getByLabel("Email address")).toHaveValue(email);

  // Before verifying, each subdomain knows only its own sign-up's password.
  await rival.goto(`${site(second)}/sign-in`);
  await signIn(rival, email, passwords[0]);
  await expect(rival.getByText("Email or password is wrong")).toBeVisible();
  await signIn(rival, email, passwords[1]);
  await expect(rival.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(rival.getByRole("button", { name: "Send the email again" })).toBeVisible();

  // Each link opens its own workspace, in the browser that signed up for it.
  await verify(page, firstLink);
  expect(new URL(page.url()).origin).toBe(site(first));
  await verify(other, secondLink);
  expect(new URL(other.url()).origin).toBe(site(second));

  // And each workspace takes its own password only.
  const again = await (await browser.newContext()).newPage();
  for (const [subdomain, own, theirs] of [[first, passwords[0], passwords[1]], [second, passwords[1], passwords[0]]]) {
    await again.goto(`${site(subdomain)}/sign-in`);
    await signIn(again, email, theirs);
    await expect(again.getByText("Email or password is wrong")).toBeVisible();
    await signIn(again, email, own);
    await expect(again).toHaveURL(`${site(subdomain)}/inbox`);
  }
});

test("the holding page asks a signed-out visitor to sign in to continue", { tag: "@TC-4-03" }, async ({ page }) => {
  const email = "someone@example.com";
  await page.goto(`/check-email?email=${encodeURIComponent(email)}`);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, email)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.getByRole("link", { name: "Sign in to continue" }).click();
  // On chatnow.help itself, sign-in first asks which helpdesk (#78).
  await expect(page).toHaveURL(/\/sign-in\?email=/);
  await expect(page.getByLabel("Subdomain")).toBeVisible();

  // With no email at all, there is nothing to hold: straight to sign-in.
  await page.goto("/check-email");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the owner chooses their subdomain and sees it in the inbox",{ tag: ["@TC-7-01", "@TC-76-01"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `address-${Date.now()}@example.com`;
  const address = `qa-${Date.now()}`;
  await page.goto("/sign-up");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);

  // The address follows the workspace name until the owner edits it.
  const field = page.getByLabel("Subdomain");
  await page.getByLabel("Workspace name").fill("Northwind Help Team");
  await expect(field).toHaveValue("northwind-help-team");
  await field.fill("Support");
  await expect(page.getByText("Use only lowercase letters, numbers and hyphens")).toBeVisible();
  await field.fill("support");
  await expect(page.getByText("That subdomain is reserved")).toBeVisible();
  await field.fill(address);
  await expect(page.getByText(`${address}.localhost is available`)).toBeVisible();
  await page.getByLabel("Workspace name").fill("Northwind Help");
  await expect(field).toHaveValue(address);
  await expect(page.getByText(/workspace address/i)).toHaveCount(0);

  // Someone else takes the address between the check and submit: told so, with everything typed kept.
  const rival = await (await browser.newContext()).newPage();
  await rival.goto("/sign-up");
  await rival.getByLabel("Work email").fill(`rival-${email}`);
  await rival.getByLabel("Password").fill(password);
  await rival.getByLabel("Workspace name").fill("Rival");
  await rival.getByLabel("Subdomain").fill(address);
  await rival.getByRole("button", { name: "Create workspace" }).click();
  await expect(rival.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("That subdomain is taken")).toBeVisible();
  // The red "Taken" pill on the label row too (#50).
  await expect(page.getByText("Taken", { exact: true })).toBeVisible();
  await expect(field).toBeFocused();
  await expect(page.getByLabel("Work email")).toHaveValue(email);
  await expect(page.getByLabel("Password")).toHaveValue(password);
  await expect(page.getByLabel("Workspace name")).toHaveValue("Northwind Help");

  const mine = `${address}-2`;
  await field.fill(mine);
  await expect(page.getByText(`${mine}.localhost is available`)).toBeVisible();
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await verify(page, await linkFor(email));
  await openAccountMenu(page);
  await expect(page.getByText(`${mine}.localhost`, { exact: true })).toBeVisible();
});

test("sign-up pre-selects the browser's timezone and the owner can pick another", { tag: "@TC-8-01" }, async ({ browser }: { browser: Browser }) => {
  const page = await (await browser.newContext({ timezoneId: "Asia/Tokyo" })).newPage();
  const email = `timezone-${Date.now()}@example.com`;
  await page.goto("/sign-up");
  const timezone = page.getByLabel("Timezone");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  // Grouped by region, each place with its offset: Tokyo has no summer time, so it is always UTC+09:00.
  await expect(timezone.locator('optgroup[label="Asia"] option[value="Asia/Tokyo"]')).toHaveText("Tokyo (UTC+09:00)");

  await timezone.selectOption("America/New_York");
  await expect(timezone.locator('optgroup[label="America"] option[value="America/New_York"]')).toHaveText(/^New York \(UTC-0[45]:00\)$/);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Workspace name").fill("Time Zone Co");
  // A refused submit keeps the timezone the owner picked.
  await page.getByLabel("Subdomain").fill("support");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("That subdomain is reserved")).toBeVisible();
  await expect(timezone).toHaveValue("America/New_York");

  await page.getByLabel("Subdomain").fill(`qa-tz-${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("when the browser says only UTC, sign-up pre-selects the internet address's timezone, else leaves Timezone blank", { tag: "@TC-8-03" }, async ({ browser }: { browser: Browser }) => {
  // Vercel sends its guess in this header; here the test plays Vercel's part.
  const guessed = await (await browser.newContext({ timezoneId: "UTC", extraHTTPHeaders: { "x-vercel-ip-timezone": "Europe/Berlin" } })).newPage();
  await guessed.goto("/sign-up");
  await expect(guessed.getByLabel("Timezone")).toHaveValue("Europe/Berlin");

  // No guess either: nothing is chosen, UTC is not on the list, and the owner must pick before signing up.
  const page = await (await browser.newContext({ timezoneId: "UTC" })).newPage();
  await page.goto("/sign-up");
  const timezone = page.getByLabel("Timezone");
  await expect(timezone).toHaveValue("");
  await expect(timezone.locator("option:checked")).toHaveText("Choose a timezone");
  await expect(timezone.locator('option[value="UTC"]')).toHaveCount(0);

  await page.getByLabel("Work email").fill(`blank-tz-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Workspace name").fill("Blank Time Co");
  await page.getByLabel("Subdomain").fill(`qa-blank-tz-${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Choose a timezone from the list")).toBeVisible();

  await timezone.selectOption("Europe/Paris");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("sign-up lists the password rule, ticks it once met, and refuses a short or leaked password", { tag: "@TC-9-01" }, async ({ page }) => {
  await page.goto("/sign-up");
  const rule = page.getByRole("list", { name: "Must have" }).getByRole("listitem");
  await expect(rule).toHaveText("At least 10 characters (not yet)");

  // From the first key: red (danger) until met, then green (success), with the words for screen readers (#49).
  const passwordBox = page.getByLabel("Password");
  await passwordBox.fill("nine-char");
  await expect(rule).toHaveText("At least 10 characters (not yet)");
  expect(await style(rule, "color")).toBe("rgb(185, 28, 28)");
  await passwordBox.fill("ten-chars!");
  await expect(rule).toHaveText("At least 10 characters (done)");
  expect(await style(rule, "color")).toBe("rgb(22, 101, 52)");

  await page.getByLabel("Work email").fill(`rule-${Date.now()}@example.com`);
  await page.getByLabel("Workspace name").fill("Password Rule Co");
  await page.getByLabel("Subdomain").fill(`qa-pw-${Date.now()}`);
  await passwordBox.fill("nine-char");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();

  // On the fixed leaked list that stands in for Have I Been Pwned outside Vercel.
  await passwordBox.fill("password1234");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("This password has appeared in a data breach. Choose a different password")).toBeVisible();

  await passwordBox.fill(password);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed", { tag: "@TC-343-01" }, async ({ page }) => {
  const email = `refused-${Date.now()}@example.com`;
  await page.goto("/sign-up");
  const create = page.getByRole("button", { name: "Create workspace" });
  const field = { email: page.getByLabel("Work email"), password: page.getByLabel("Password"), name: page.getByLabel("Workspace name"), subdomain: page.getByLabel("Subdomain") };
  const message = { email: page.locator("#email-error"), password: page.locator("#password-error"), name: page.locator("#workspaceName-error"), subdomain: page.locator("#workspaceAddress-error") };

  // Empty: every field says what it needs, and the cursor is in the first.
  await create.click();
  await expect(message.email).toHaveText("Enter a valid email address");
  await expect(message.password).toHaveText("Use at least 10 characters");
  await expect(message.name).toHaveText("Enter your workspace name");
  await expect(message.subdomain).toHaveText("Use at least 3 characters");
  await expect(field.email).toBeFocused();

  // Each message goes as its field is filled in, without pressing the button. The address was copied with a space after it.
  await field.email.fill(`${email} `);
  await expect(message.email).toHaveCount(0);
  await field.password.fill("short");
  await expect(message.password).toHaveCount(0);
  await field.name.fill("Ab");
  await expect(message.name).toHaveCount(0);
  await field.subdomain.fill(`qa-refused-${Date.now()}`);
  await expect(message.subdomain).toHaveCount(0);
  await page.getByLabel("Data region").selectOption("eu");

  // The first bad field is now the password: the same message comes back.
  await create.click();
  await expect(message.password).toHaveText("Use at least 10 characters");
  await expect(message.email).toHaveCount(0);
  await expect(message.name).toHaveText("Use at least 3 characters");
  await expect(field.password).toBeFocused();

  await field.password.fill("x".repeat(129));
  await field.name.fill("Abc");
  await create.click();
  await expect(message.password).toHaveText("Use 128 characters or fewer");
  await expect(message.name).toHaveCount(0);
  await expect(field.password).toBeFocused();

  await field.password.fill(password);
  await create.click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, email)).toBeVisible();
});

test("the sign-up page, and no other, warns that this is a demo environment", { tag: "@TC-40-01" }, async ({ page }) => {
  const notice = page.getByRole("note").filter({ hasText: "Demo environment, do not enter real customer data" });

  await page.goto("/");
  await expect(notice).toBeHidden();
  await page.getByRole("link", { name: "Create your helpdesk" }).click();
  await expect(page.getByLabel("Work email")).toBeVisible();
  // A strip across the very top of the page, above the logo.
  await expect(notice).toBeVisible();
  expect((await notice.boundingBox())!.y).toBe(0);

  // Hidden, not just absent: Next keeps the sign-up page mounted, hidden, after leaving it.
  for (const path of ["/sign-in", "/forgot-password"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(notice).toBeHidden();
  }
});

test("the holding page offers a support email to the person who signed up and to a signed-out visitor", { tag: "@TC-41-01" }, async ({ page }) => {
  const email = `support-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const support = () => page.getByRole("link", { name: "support@chatnow.help" });

  await signUp(page, email);
  await expect(page.getByText("Need help? Email support@chatnow.help")).toBeVisible();
  await expect(support()).toHaveAttribute("href", "mailto:support@chatnow.help");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto(`/check-email?email=${encodeURIComponent(email)}`);
  await expect(page.getByRole("link", { name: "Sign in to continue" })).toBeVisible();
  await expect(page.getByText("Need help? Email support@chatnow.help")).toBeVisible();
  await expect(support()).toHaveAttribute("href", "mailto:support@chatnow.help");
});

test("from one IP address, the holding page's 6th email-sending press in an hour is refused, but not elsewhere", { tag: "@TC-45-01" }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  // The one-minute wait before "Send the email again" is real, so the test waits it out.
  test.setTimeout(150_000);
  // Browsers posing as one fresh IP address (locally the app reads it from x-forwarded-for), and as another.
  const randomIp = () => `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const home = randomIp();
  const fromIp = async (ip: string) => (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip, "x-vercel-ip-country": "GB" } })).newPage();
  const stamp = Date.now();
  const changeTo = async (page: Page, email: string) => {
    await page.getByRole("link", { name: "Change email address" }).click();
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Save and send email" }).click();
  };

  // Two sign-ups from the same IP address. Signing up isn't counted.
  const first = await fromIp(home);
  await signUp(first, `ip-a-${stamp}@example.com`);
  const second = await fromIp(home);
  await signUp(second, `ip-b-${stamp}@example.com`);

  // A refused press isn't counted: an invalid address.
  await first.getByRole("link", { name: "Change email address" }).click();
  await first.getByLabel("Email address").fill("not-an-email");
  await first.getByRole("button", { name: "Save and send email" }).click();
  await expect(first.getByText("Enter a valid email address")).toBeVisible();
  await first.getByRole("link", { name: "Back" }).click();

  // Five counted presses: three new addresses in the first browser, two in the second.
  for (let i = 1; i <= 3; i++) {
    await changeTo(first, `ip-a${i}-${stamp}@example.com`);
    await expect(shown(first, `ip-a${i}-${stamp}@example.com`)).toBeVisible();
  }
  for (let i = 1; i <= 2; i++) {
    await changeTo(second, `ip-b${i}-${stamp}@example.com`);
    await expect(shown(second, `ip-b${i}-${stamp}@example.com`)).toBeVisible();
  }
  const sent = (await readCapturedEmails()).length;

  // The 6th, a new address, is refused: the page stays, with what was typed, and nothing changes.
  await changeTo(second, `ip-b3-${stamp}@example.com`);
  // Found by its text: Next.js adds its own empty role="alert" route announcer.
  await expect(second.getByRole("alert").filter({ hasText: "too many tries" })).toHaveText(
    "That's too many tries for now. Try again in an hour.",
  );
  await expect(second.getByLabel("Email address")).toHaveValue(`ip-b3-${stamp}@example.com`);
  await second.getByRole("link", { name: "Back" }).click();
  await expect(shown(second, `ip-b2-${stamp}@example.com`)).toBeVisible();

  // "Send the email again" is refused too, once its minute is up.
  const resend = first.getByRole("button", { name: "Send the email again" });
  await expect(resend).toBeEnabled({ timeout: 75_000 });
  await resend.click();
  await expect(first.getByRole("alert").filter({ hasText: "too many tries" })).toHaveText(
    "That's too many tries for now. Try again in an hour.",
  );
  expect((await readCapturedEmails()).length).toBe(sent);

  // Someone at another address changes theirs as usual.
  const elsewhere = await fromIp(randomIp());
  await signUp(elsewhere, `ip-c-${stamp}@example.com`);
  await changeTo(elsewhere, `ip-c1-${stamp}@example.com`);
  await expect(elsewhere.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(elsewhere, `ip-c1-${stamp}@example.com`)).toBeVisible();
});

test("the email field finishes a provider's domain and offers to fix a typo, on sign-up and change email, without blocking", { tag: "@TC-46-01" }, async ({
  page,
}) => {
  const name = `priya-${Date.now()}`;
  const typo = `${name}@gmial.com`;
  const fixed = `${name}@gmail.com`;

  await page.goto("/sign-up");
  const field = page.getByLabel("Work email");
  // From the third letter after the @, the rest of the provider shows in grey; Tab fills it in.
  await field.fill(`${name}@gm`);
  await expect(page.getByText("il.com", { exact: true })).toHaveCount(0);
  await field.pressSequentially("a");
  await expect(page.getByText("il.com", { exact: true })).toBeVisible();
  await field.press("Tab");
  await expect(field).toHaveValue(fixed);
  await expect(field).toBeFocused();
  // hotmail ends in .com or .co.uk: only "mail" is offered, and the right arrow takes it too.
  await field.fill(`${name}@hot`);
  await expect(page.getByText("mail", { exact: true })).toBeVisible();
  await field.press("ArrowRight");
  await expect(field).toHaveValue(`${name}@hotmail`);

  // A finished domain with a typo gets "Did you mean gmail.com?"; clicking it fixes only the part after the @.
  await field.fill(typo);
  await expect(page.getByText("Did you mean gmail.com?")).toBeVisible();
  await page.getByRole("button", { name: "gmail.com" }).click();
  await expect(field).toHaveValue(fixed);
  await expect(page.getByText("Did you mean")).toHaveCount(0);

  // Ignored, it never blocks: the sign-up goes through with the typo.
  await field.fill(typo);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Workspace name").fill("Smoke Test Co");
  await page.getByLabel("Subdomain").fill(`smoke-${Math.random().toString(36).slice(2, 10)}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, typo)).toBeVisible();

  // Change email offers the same fix for the address it opens with.
  await page.getByRole("link", { name: "Change email address" }).click();
  const changeField = page.getByLabel("Email address");
  await expect(changeField).toHaveValue(typo);
  await page.getByRole("button", { name: "gmail.com" }).click();
  await expect(changeField).toHaveValue(fixed);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, fixed)).toBeVisible();
});

test("the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill", { tag: "@TC-50-01" }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  const box = async (element: Locator) => (await element.boundingBox())!;
  const lines = [
    "Email, web form and live chat in one shared inbox",
    "Connects to your own product with webhooks",
    "Your data stored in the EU or UK",
  ];

  // Desktop, 1280 px: the deep violet panel on the left, the form on the right, the words of baseline §1c.
  const desktop = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await desktop.goto("/sign-up");
  const panel = desktop.getByRole("complementary", { name: "Every customer conversation in one place" });
  await expect(desktop.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" })).toBeVisible();
  await expect(panel.getByRole("listitem")).toHaveText(lines);
  await expect(panel.getByRole("img", { name: "ChatNow" })).toBeVisible();
  expect(await style(panel, "backgroundColor")).toBe("rgb(46, 16, 101)");
  expect((await box(panel)).x).toBe(0);
  expect((await box(panel)).width).toBe(480);
  expect((await box(desktop.locator("form"))).x).toBeGreaterThan(480);
  await expect(desktop.getByText("Already with us? Sign in")).toBeVisible();
  await expect(desktop.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");

  // A free address gets the outlined "Available" pill on the label row, and the full address under the field.
  const address = `qa-50-${Date.now()}`;
  await desktop.getByLabel("Subdomain").fill(address);
  const pill = desktop.getByText("Available", { exact: true });
  await expect(pill).toBeVisible();
  await expect(desktop.getByText(`${address}.localhost is available`)).toBeVisible();
  expect(await style(pill, "color")).toBe("rgb(22, 101, 52)");
  expect(await style(pill, "borderTopColor")).toBe("rgb(22, 101, 52)");
  expect(Math.abs((await box(pill)).y - (await box(desktop.getByText("Subdomain", { exact: true }))).y)).toBeLessThan(6);

  // Phone, 375 px, dark: title, then the panel as a card, then the form; the panel stays deep violet.
  const phone = await (await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: "dark" })).newPage();
  await phone.goto("/sign-up");
  const title = phone.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" });
  const phonePanel = phone.getByRole("complementary", { name: "Every customer conversation in one place" });
  await expect(phonePanel.getByRole("listitem")).toHaveText(lines);
  expect(await style(phonePanel, "backgroundColor")).toBe("rgb(46, 16, 101)");
  const titleBottom = (await box(title)).y + (await box(title)).height;
  expect((await box(phonePanel)).y).toBeGreaterThan(titleBottom);
  expect((await box(phone.locator("form"))).y).toBeGreaterThan((await box(phonePanel)).y + (await box(phonePanel)).height);
  expect((await box(phone.getByRole("img", { name: "ChatNow" }))).y).toBeLessThan((await box(title)).y);

  // A 29-character address is cut off before ".localhost", never under it, and written out in full below.
  const long = `qa-50-${Date.now()}-abcdefghijklmnop`.slice(0, 29);
  const field = phone.getByLabel("Subdomain");
  await field.fill(long);
  await expect(phone.getByText(`${long}.localhost is available`)).toBeVisible();
  const suffix = phone.getByText(".localhost", { exact: true });
  expect((await box(field)).x + (await box(field)).width).toBeLessThanOrEqual((await box(suffix)).x);
  expect((await box(suffix)).y).toBeLessThan((await box(field)).y + (await box(field)).height);

  // The pill's dark colours from docs/DESIGN.md: #86EFAC on #0F2A1A.
  const darkPill = phone.getByText("Available", { exact: true });
  await expect(darkPill).toBeVisible();
  expect(await style(darkPill, "color")).toBe("rgb(134, 239, 172)");
  expect(await style(darkPill, "backgroundColor")).toBe("rgb(15, 42, 26)");
});

test("sign-up pre-selects the data region from the visitor's country, else asks for one, and the one chosen is where the workspace's database is made", { tag: "@TC-94-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const stamp = Date.now();
  // Vercel sends the country in this header; here the test plays Vercel's part. The browser says Berlin throughout,
  // which changes nothing.
  const from = async (headers: Record<string, string>) => {
    const visitor = await (await browser.newContext({ timezoneId: "Europe/Berlin", extraHTTPHeaders: headers })).newPage();
    await visitor.goto("/sign-up");
    return visitor.getByLabel("Data region").locator("option:checked");
  };
  await expect(await from({ "x-vercel-ip-country": "IM" })).toHaveText("UK (London)");
  await expect(await from({ "x-vercel-ip-country": "NO" })).toHaveText("EU (Frankfurt)");
  await expect(await from({})).toHaveText("Choose a data region");

  // From a country no region is suggested for, the owner must pick.
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "US" });
  await page.goto("/sign-up");
  const region = page.getByLabel("Data region");
  await expect(region).toHaveValue("");
  await expect(region.getByRole("option")).toHaveText(["Choose a data region", "EU (Frankfurt)", "UK (London)"]);
  await expect(region).toHaveAccessibleDescription(
    "Where your customers' conversations and your team's sign-in details are stored. You can't change this later.",
  );
  await page.getByLabel("Work email").fill(`regoin-${stamp}@example.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Workspace name").fill("Region Co");
  await page.getByLabel("Subdomain").fill(`qa-region-${stamp}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Choose a data region from the list")).toBeVisible();

  // A refused submit keeps the region the owner picked.
  await region.selectOption("UK (London)");
  await expect(page.getByText("Choose a data region from the list")).toHaveCount(0);
  await page.getByLabel("Subdomain").fill("support");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("That subdomain is reserved")).toBeVisible();
  await expect(region).toHaveValue("uk");
  await page.getByLabel("Subdomain").fill(`qa-region-${stamp}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // So does changing the email address. Verifying it makes one database in UK and none in EU.
  const email = `region-${stamp}@example.com`;
  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(shown(page, email)).toBeVisible();
  const before = { eu: databasesIn("eu"), uk: databasesIn("uk") };
  await verify(page, await linkFor(email));
  await expectInboxOf(page, "Region Co");
  expect(databasesIn("uk").filter((name) => !before.uk.includes(name))).toHaveLength(1);
  expect(databasesIn("eu")).toEqual(before.eu);
});

test("one email signs up in the UK and in the EU, each verified through its own link, and a reminder comes from each region", { tag: "@TC-219-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `regions-${Date.now()}@example.com`;
  const uk = await signUp(page, email, password, "UK (London)");
  const ukLink = await linkFor(email);
  const other = await (await browser.newContext()).newPage();
  const eu = await signUp(other, email, password, "EU (Frankfurt)");
  await expect.poll(() => linkFor(email)).not.toBe(ukLink);
  const euLink = await linkFor(email);
  expect([ukLink, euLink].map((link) => new URL(link).searchParams.get("region"))).toEqual(["uk", "eu"]);

  // A link with its region changed or removed is a bad link, and verifies nothing.
  const visitor = await (await browser.newContext()).newPage();
  for (const bad of [ukLink.replace("region=uk", "region=eu"), ukLink.replace("region=uk&", "")]) {
    expect(bad).not.toBe(ukLink);
    await visitor.goto(bad);
    await expect(visitor.getByText("That link has expired or is no longer valid.")).toBeVisible();
  }
  // Signing in before verifying opens "Check your email", whichever region the sign-up is in.
  for (const subdomain of [uk, eu]) {
    await visitor.goto(`${site(subdomain)}/sign-in`);
    await signIn(visitor, email);
    await expect(visitor.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(visitor.getByRole("button", { name: "Send the email again" })).toBeVisible();
  }

  // Each link opens its own workspace, in the browser that signed up for it.
  await verify(page, ukLink);
  expect(new URL(page.url()).origin).toBe(site(uk));
  await verify(other, euLink);
  expect(new URL(other.url()).origin).toBe(site(eu));

  // One press of "Remind me": an email from each region, naming the helpdesk there.
  await visitor.goto("/forgot-subdomain");
  await visitor.getByLabel("Work email").fill(email);
  await visitor.getByRole("button", { name: "Remind me" }).click();
  await expect(visitor.getByRole("status").filter({ hasText: "we've sent a reminder" })).toHaveText(
    "If that email has a workspace, we've sent a reminder",
  );
  const reminders = async () => (await readCapturedEmails()).filter((m) => m.to === email && /^Your helpdesk/.test(m.subject));
  await expect.poll(async () => (await reminders()).map((m) => m.subject)).toEqual(["Your helpdesk's address", "Your helpdesk's address"]);
  const texts = (await reminders()).map((m) => m.text);
  for (const subdomain of [uk, eu]) expect(texts.filter((text) => text.includes(`Your subdomain is ${subdomain}`))).toHaveLength(1);
});
