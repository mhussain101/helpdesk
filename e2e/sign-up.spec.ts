// Signing up, from "Check your email" to the inbox: the holding page, verifying and onboarding. The form: sign-up-page.spec.ts.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  closeSampleSheet, colours, expectCountryShown, expectDark, expectInboxOf, expectOneFocusOutline, expectPageSays, expectRefused, expectLightCard, freshIp, linkFor, onboard,
  openHere, password, sampleSubject, shown, signIn, signOutFromInbox, signUp, site, useOwnIp, verify, workspaceDatabases,
} from "./helpers";

const subjectsTo = async (email: string) => (await readCapturedEmails()).filter((m) => m.to.toLowerCase() === email).map((m) => m.subject);
const confirmation = "Confirm your email address";
const sentAgain = "We sent a new link. Links in earlier emails no longer work.";
const noMoreToday =
  "We've sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder.";
const threeChanges = "You've changed the address 3 times. To use another address, sign up again.";

/** "Check your email" says that there are no more emails today, in a grey box where the button was. The rest stays. */
async function expectNoMoreToday(page: Page) {
  const box = page.getByRole("status").filter({ hasText: "3 emails" });
  await expect(box).toHaveText(noMoreToday);
  await expect(box).toHaveCSS("color", colours.ink);
  await expect(box).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(page.getByRole("button", { name: "Send the email again" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Change email address" })).toBeVisible();
  await expect(page.getByText("Need help? Email support@chatnow.help")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

/** Waits for the minute after the last email, which the server counts too, and presses "Send the email again". */
async function sendAgain(page: Page) {
  const button = page.getByRole("button", { name: "Send the email again" });
  await expect(button).toBeEnabled({ timeout: 75_000 });
  await button.click();
  await expectSentAgain(page);
}

/** A green box says that a new link went, and the button waits for its minute again. */
async function expectSentAgain(page: Page) {
  const notice = page.getByRole("status").filter({ hasText: "We sent a new link" });
  await expect(notice).toHaveText(sentAgain);
  await expect(notice).toHaveCSS("color", colours.green);
  await expect(notice).toHaveCSS("border-top-color", colours.green);
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeDisabled();
}

/** While a press is on its way to `path`, slowed down so that it can be seen, the button is grey and says `label`. */
async function expectBusy(page: Page, path: string, press: () => Promise<void>, label: string) {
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

/** "Check your email" is open, and shows this address in bold. */
async function expectSentTo(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, email)).toHaveText(email);
  await expect(shown(page, email)).toHaveCSS("font-weight", "600");
}

/** "Check your email" as anyone who isn't waiting on that sign-up sees it: nothing to send, change or sign out of. */
const expectStrangersPage = (page: Page, email: string) =>
  expectPageSays(page, `ChatNow Check your email We sent a link to ${email} The link works for 24 hours. Need help? Email support@chatnow.help Sign in to continue`);

/** Changes the address on "Check your email", which then shows `shows`. */
async function changeAddress(page: Page, to: string, shows = to) {
  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(to);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expectSentTo(page, shows);
}

test("a new owner can sign up, verify, sign out and sign back in", { tag: ["@TC-0-01", "@TC-75-01", "@TC-221", "@TC-223"] }, async ({ page }) => {
  const email = `owner-${Date.now()}@example.com`;
  const databasesBefore = workspaceDatabases();
  const subdomain = await signUp(page, email);
  await expect(shown(page, email)).toBeVisible();
  await expect(page.getByText("The link works for 24 hours.")).toBeVisible();

  // The inbox is closed until verified, and an unfinished sign-up has no workspace database.
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/check-email/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, email)).toBeVisible();
  expect(workspaceDatabases()).toEqual(databasesBefore);

  // The link signs this browser in at the helpdesk's own address.
  await page.goto(await linkFor(email));
  await expect(page.getByRole("heading", { name: "Set up your helpdesk" })).toBeVisible();
  expect(new URL(page.url()).origin).toBe(site(subdomain));
  await onboard(page);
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

test("the confirmation email says what it is for, and its link verifies in another browser, which still needs the password", { tag: ["@TC-207", "@TC-229", "@TC-230", "@TC-231"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `other-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const link = await linkFor(email);

  // The whole email: no logo, picture or button.
  const [mail] = (await readCapturedEmails()).filter((m) => m.to === email);
  const why =
    "Thanks for signing up to ChatNow, the shared inbox for your team's customer emails. Before we open your helpdesk, we need to know that this email address is yours.";
  const ignore = "The link works for 24 hours. If you didn't sign up, you can ignore this email: nothing will be opened in your name.";
  const help = "Questions? Write to support@chatnow.help and we'll help.";
  expect(mail.html).toBe(`<p>${why}</p><p><a href="${link.replaceAll("&", "&amp;")}">Confirm your email address</a></p><p>${ignore}</p><p>${help}</p>`);
  expect(mail.text).toBe(`${why}\n\nConfirm your email address:\n${link}\n\n${ignore}\n\n${help}`);

  const expectVerified = async (visitor: Page) => {
    // The workspace's own sign-in page (#78).
    await expect(visitor).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
    const confirmed = visitor.getByRole("status").filter({ hasText: "Email address verified" });
    await expect(confirmed).toHaveCSS("color", colours.green);
    await expect(confirmed).toHaveCSS("border-top-color", colours.green);
    await expect(visitor.getByLabel("Email")).toHaveValue(email);
    await expect(visitor.getByLabel("Password")).toHaveValue("");
    await expect(visitor.getByText("That link has expired")).toHaveCount(0);
  };
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expectVerified(other);
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/sign-in$/);
  await other.goBack();
  await signIn(other, email);
  await onboard(other);

  // Opened once more, elsewhere: the same.
  const third = await (await browser.newContext()).newPage();
  await third.goto(link);
  await expectVerified(third);
});

test("before verifying, wrong passwords never lock, the right one opens the holding page, and Forgot password sends nothing", { tag: ["@TC-224", "@TC-225", "@TC-227"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const email = `early-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  // Its own IP address: 20 failed sign-ins from one are refused (#12).
  const other = await (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": freshIp() } })).newPage();
  const main = other.getByRole("main");
  await other.goto(`${site(subdomain)}/sign-in`);
  // One more than locks an account.
  for (let i = 1; i <= 6; i++) {
    await signIn(other, email, "wrong-horse-9");
    // The form empties the password once the attempt is answered.
    await expect(other.getByLabel("Password")).toHaveValue("");
    await expect(other.locator("#password-error")).toHaveText("Email or password is wrong");
    await expect(other.locator("#password-error")).toHaveCSS("color", colours.red);
    await expect(other.locator("#password-error svg")).toBeVisible();
    await expect(other.getByLabel("Password")).toHaveCSS("border-top-color", colours.red);
    await expect(other.getByLabel("Password")).toHaveCSS("border-top-width", "2px");
    await expect(other.getByText("This account is locked")).toHaveCount(0);
  }
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(other, email)).toBeVisible();
  await expect(main.getByText("The link works for 24 hours.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Send the email again" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Change email address" })).toBeVisible();
  // This browser waits on the sign-up now (#216): every protected page leads to the holding page until it is verified.
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/check-email/);
  await expect(shown(other, email)).toBeVisible();

  // Signed out, a password reset gets the usual answer, and no email.
  await main.getByRole("button", { name: "Sign out" }).click();
  await main.getByRole("link", { name: "Forgot password?" }).click();
  await main.getByLabel("Email").fill(email);
  await main.getByRole("button", { name: "Send link" }).click();
  await expectPageSays(other, "ChatNow Check your email If an account exists for that email, we've sent a link. The link works for 60 minutes. Back to sign in");
  // Time for an email to arrive, if there were one.
  await other.waitForTimeout(2_000);
  expect(await subjectsTo(email)).toEqual([confirmation]);

  // Verifying (here in the sign-up browser) ends the wait of a browser that signed in: it signs in again, at onboarding.
  await other.goto(`${site(subdomain)}/sign-in`);
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await openHere(other, "/inbox");
  await expect(other).toHaveURL(/\/sign-in$/);
  await signIn(other, email);
  await onboard(other);
});

test("the owner can send the email again after a minute, up to 3 emails a day, and only the newest link works", { tag: ["@TC-201", "@TC-202", "@TC-203", "@TC-204"] }, async ({ page }) => {
  // The one-minute wait is real: the server enforces it, so the test waits it out, twice.
  test.setTimeout(240_000);
  await useOwnIp(page);
  const email = `resend-${Date.now()}@example.com`;
  await signUp(page, email);
  const firstLink = await linkFor(email);

  const resend = page.getByRole("button", { name: "Send the email again" });
  const countdown = page.getByText(/^You can send it again in \d+ seconds?\.$/);
  const secondsLeft = async () => Number((await countdown.textContent())!.match(/\d+/)![0]);
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveCSS("background-color", colours.busy);
  await expect(countdown).toBeVisible();
  await expect(countdown).toHaveCSS("color", colours.grey);
  await page.getByText("You can send it again in 1 second.", { exact: true }).waitFor({ timeout: 75_000 });
  await expect(resend).toBeEnabled();
  await expect(countdown).toHaveCount(0);
  await expect(resend).toHaveCSS("background-color", colours.violet);
  await expectBusy(page, "/check-email", () => resend.click(), "Sending the email again");
  await expectSentAgain(page);
  await expect.poll(async () => (await subjectsTo(email)).length).toBe(2);

  // Reloading doesn't get round the wait: the countdown carries on.
  await expect(countdown).toBeVisible();
  const before = await secondsLeft();
  await page.reload();
  await expect(resend).toBeDisabled();
  await expect(countdown).toBeVisible();
  const after = await secondsLeft();
  expect(after).toBeLessThanOrEqual(before);
  expect(after).toBeGreaterThan(before - 20);
  await expect(page.getByText(sentAgain)).toHaveCount(0);

  // The third is the last for a day.
  await sendAgain(page);
  await expect.poll(async () => subjectsTo(email)).toEqual([confirmation, confirmation, confirmation]);
  await page.reload();
  await expectNoMoreToday(page);

  // The first email's link is refused; the newest one signs this browser straight in.
  const newestLink = await linkFor(email);
  expect(newestLink).not.toBe(firstLink);
  await page.goto(firstLink);
  await expect(page).toHaveURL(/\/sign-in\?error=invalid-link/);
  await verify(page, newestLink);
  await expectInboxOf(page, "Smoke Test Co");
});

test("a holding page left open after the link was used sends no email, and asks which helpdesk", { tag: "@TC-222" }, async ({ page }) => {
  // The page's clock is moved on, as the server doesn't get to the one-minute wait: there is no sign-up left to email.
  await page.clock.install();
  const email = `left-open-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const tab = await page.context().newPage();
  await tab.goto(await linkFor(email));
  await expect(tab.getByRole("heading", { name: "Set up your helpdesk" })).toBeVisible();
  expect(new URL(tab.url()).origin).toBe(site(subdomain));

  await page.clock.fastForward(61_000);
  await page.getByRole("button", { name: "Send the email again" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(shown(page, "Forgot your subdomain?")).toBeVisible();
  await expect(page.getByRole("main").getByLabel("Subdomain")).toBeVisible();
  await page.waitForTimeout(2_000);
  expect(await subjectsTo(email)).toEqual([confirmation]);
});

test("a new owner who mistyped their email can change it on the holding page and verify from the new address", { tag: ["@TC-208", "@TC-209", "@TC-210", "@TC-211", "@TC-212", "@TC-213", "@TC-215"] }, async ({
  page,
}) => {
  const stamp = Date.now();
  const typo = `owner-${stamp}@exmaple.com`;
  const fixed = `owner-${stamp}@example.com`;
  await useOwnIp(page);
  await signUp(page, typo);
  const firstLink = await linkFor(typo);

  await page.getByRole("link", { name: "Change email address" }).click();
  await expect(page.getByRole("heading", { name: "Change email address" })).toBeVisible();
  await expect(page).toHaveTitle("Change email address · ChatNow");
  await expectPageSays(
    page,
    "ChatNow Change email address We'll send a new link to this address. Links in earlier emails will stop working. Email address Save and send email Back",
  );
  await expectLightCard(page);
  await expect(page.getByText("We'll send a new link to this address.")).toHaveCSS("color", colours.grey);
  // One field, filled with the current address; no password asked.
  const field = page.getByLabel("Email address");
  await expect(field).toHaveValue(typo);
  // Visible only: Next keeps the sign-up page mounted, hidden, after leaving it.
  await expect(page.locator('input[type="password"]:visible')).toHaveCount(0);

  // Refused under the field, and what was typed stays: nothing, no email address, or the one it already has.
  const save = page.getByRole("button", { name: "Save and send email" });
  await field.fill("");
  await save.click();
  await expectRefused(page, "Email address", "Enter a valid email address");
  await field.fill("owner-at-example.com");
  await expect(page.locator("#email-error")).toHaveCount(0);
  await save.click();
  await expectRefused(page, "Email address", "Enter a valid email address");
  await expect(field).toHaveValue("owner-at-example.com");
  await field.fill(typo);
  await save.click();
  await expectRefused(page, "Email address", "This is the address we already have. Change it, or go back and send the email again.");
  // The message and the red edge go with the next letter.
  await field.press("End");
  await field.press("x");
  await expect(page.locator("#email-error")).toHaveCount(0);
  await expect(field).not.toHaveCSS("border-top-color", colours.red);

  // Back returns to the holding page, and changes and sends nothing.
  await field.fill(`wrong-${stamp}@example.com`);
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, typo)).toBeVisible();

  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(fixed);
  await expectBusy(page, "/change-email", () => save.click(), "Saving and sending email");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, fixed)).toHaveText(fixed);
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeDisabled();
  await expect(page.getByText(/^You can send it again in \d+ seconds?\.$/)).toBeVisible();

  // The mistyped address's link no longer works; the new address's link signs this browser in.
  const newLink = await linkFor(fixed);
  expect(await subjectsTo(typo)).toEqual([confirmation]);
  expect(await subjectsTo(`wrong-${stamp}@example.com`)).toEqual([]);
  await page.goto(firstLink);
  await expect(page).toHaveURL(/\/sign-in\?error=invalid-link/);
  await verify(page, newLink);
  await expectInboxOf(page, "Smoke Test Co");
});

test("the address can be changed three times, typed in capitals or with a space after it, and then no more", { tag: ["@TC-216", "@TC-218", "@TC-219"] }, async ({ page }) => {
  await useOwnIp(page);
  const stamp = Date.now();
  const address = (n: number) => `change-${n}-${stamp}@example.com`;
  await signUp(page, address(0));
  await changeAddress(page, address(1));
  await changeAddress(page, `${address(2).toUpperCase()} `, address(2));
  await expect(page.getByText(threeChanges)).toHaveCount(0);
  await changeAddress(page, address(3));

  const expectNoMoreChanges = async () => {
    await expect(page.getByText(threeChanges)).toBeVisible();
    await expect(page.getByText(threeChanges)).toHaveCSS("color", colours.grey);
    await expect(page.getByRole("link", { name: "Change email address" })).toHaveCount(0);
  };
  await expectNoMoreChanges();
  for (const n of [0, 1, 2, 3]) await expect.poll(() => subjectsTo(address(n))).toEqual([confirmation]);

  // Its own address leads back here too.
  await page.goto("/change-email");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, address(3))).toHaveText(address(3));
  await expectNoMoreChanges();
  await expect(page.getByLabel("Email address")).toHaveCount(0);
});

test("a confirmation link that was replaced or cut short is refused in red, and the good one confirms in green", { tag: ["@TC-217", "@TC-232"] }, async ({ page, browser }) => {
  const stamp = Date.now();
  const mistyped = `replaced-${stamp}@example.com`;
  const right = `newest-${stamp}@example.com`;
  await useOwnIp(page);
  const subdomain = await signUp(page, mistyped);
  const replaced = await linkFor(mistyped);
  await page.getByRole("link", { name: "Change email address" }).click();
  await page.getByLabel("Email address").fill(right);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(shown(page, right)).toBeVisible();
  const newest = await linkFor(right);

  // The last address is where a link meant for a workspace's own site ends up.
  const visitor = await (await browser.newContext()).newPage();
  for (const refused of [replaced, newest.slice(0, -5), `${site(subdomain)}/sign-in?error=invalid-link`]) {
    await visitor.goto(refused);
    await expect(visitor).toHaveURL(/\/sign-in\?error=invalid-link$/);
    // Found by its text: Next.js adds its own empty role="alert" route announcer.
    const box = visitor.getByRole("alert").filter({ hasText: "That link" });
    await expect(box).toHaveText("That link has expired or is no longer valid.");
    await expect(box).toHaveCSS("color", colours.red);
    await expect(box).toHaveCSS("border-top-color", colours.red);
    await expect(visitor.getByRole("heading", { name: "Sign in" })).toBeVisible();
    // An emailed link can't say which helpdesk it was for any more, so the main site asks.
    const own = refused.startsWith(site(subdomain));
    expect(new URL(visitor.url()).origin).toBe(own ? site(subdomain) : "http://localhost:3000");
    await expect(visitor.getByLabel("Subdomain")).toHaveCount(own ? 0 : 1);
  }

  await visitor.goto(newest);
  const confirmed = visitor.getByRole("status").filter({ hasText: "Email address verified" });
  await expect(confirmed).toHaveCSS("color", colours.green);
  await expect(confirmed).toHaveCSS("border-top-color", colours.green);
});

test("change email finishes a provider's domain and offers to fix a typo in the address it opens with", { tag: "@TC-214" }, async ({ page }) => {
  const name = `priya-${Date.now()}`;
  const typo = `${name}@gmail.con`;
  const fixed = `${name}@gmail.com`;
  // A typo never blocks a sign-up.
  await signUp(page, typo);
  await expect(shown(page, typo)).toBeVisible();

  await page.getByRole("link", { name: "Change email address" }).click();
  const changeField = page.getByLabel("Email address");
  await expect(changeField).toHaveValue(typo);
  const offer = page.getByText("Did you mean gmail.com?");
  await expect(offer).toHaveCSS("color", colours.grey);
  await expect(page.getByRole("button", { name: "gmail.com" })).toHaveCSS("color", colours.violet);
  await expect(page.getByRole("button", { name: "gmail.com" })).toHaveCSS("text-decoration-line", "underline");
  await expect(changeField).not.toHaveCSS("border-top-color", colours.red);
  await changeField.fill(`${name}@gma`);
  await expect(page.getByText("il.com", { exact: true })).toBeVisible();
  await changeField.fill(typo);
  await page.getByRole("button", { name: "gmail.com" }).click();
  await expect(changeField).toHaveValue(fixed);
  await expect(offer).toHaveCount(0);
  await page.getByRole("button", { name: "Save and send email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(page, fixed)).toBeVisible();
});

test("a sign-up email that bounces says so on the open page, until it is sent again or the address is changed", { tag: ["@TC-274-01", "@TC-235", "@TC-236"] }, async ({ page, browser }) => {
  // The one-minute wait before "Send the email again" is real, so the test waits it out.
  test.setTimeout(180_000);
  await useOwnIp(page);
  const stamp = Date.now();
  const wrong = `bounces-${stamp}@example.com`;
  const right = `arrives-${stamp}@example.com`;
  await signUp(page, wrong);
  await linkFor(wrong);

  // What the mail service does when it can't be delivered.
  const other = await (await browser.newContext()).newPage();
  const bounce = async () => {
    await other.goto("/test-email");
    await other.getByLabel("Email address of the sign-up").fill(wrong);
    await other.getByRole("button", { name: "Bounce the sign-up email" }).click();
    await expect(other.getByText(`The sign-up email to ${wrong} couldn't be delivered.`)).toBeVisible();
  };
  await bounce();

  // By itself, without a reload.
  const notice = page.getByRole("alert").filter({ hasText: `Our email to ${wrong} couldn't be delivered. Check the address is right, or use a different one.` });
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await expect(notice).toHaveCSS("color", colours.red);
  await expect(notice).toHaveCSS("border-top-color", colours.red);
  await expect(shown(page, "The link works for 24 hours.")).toHaveCount(0);
  await expect(shown(page, "We sent a link to")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Change email address" })).toBeVisible();

  // Nobody else is told.
  await other.goto(`/check-email?email=${encodeURIComponent(wrong)}`);
  await expect(other.getByRole("link", { name: "Sign in to continue" })).toBeVisible();
  await expect(other.getByText("couldn't be delivered")).toHaveCount(0);

  // Sent again: the page is as it was, with news of the new email.
  await sendAgain(page);
  await expect(notice).toHaveCount(0);
  await expect(page.getByText("We sent a link to")).toBeVisible();
  await expect(shown(page, wrong)).toHaveText(wrong);
  await expect(page.getByText("The link works for 24 hours.")).toBeVisible();

  // That one bounces too, so the address is changed.
  await bounce();
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await changeAddress(page, right);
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

test("one email signs up for two helpdesks in one browser, confirms one without the other, and shares its 3 emails a day", { tag: ["@TC-237", "@TC-238", "@TC-239"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // The one-minute wait before "Send the email again" is real, so the test waits it out.
  test.setTimeout(150_000);
  await useOwnIp(page);
  const email = `twin-${Date.now()}@example.com`;
  // The whole page, so nothing says that the address is already in use.
  const justSignedUp = new RegExp(
    `^ChatNow\\s+Check your email\\s+We sent a link to\\s+${email}\\s+The link works for 24 hours\\.\\s+Send the email again\\s+(You can send it again in \\d+ seconds?\\.\\s+)?Change email address\\s+Need help\\? Email support@chatnow\\.help\\s+Sign out$`,
  );
  const first = await signUp(page, email);
  await expectPageSays(page, justSignedUp);
  const firstLink = await linkFor(email);
  const second = await signUp(page, email, "second-password-2");
  await expectPageSays(page, justSignedUp);
  await expect.poll(() => subjectsTo(email)).toEqual([confirmation, confirmation]);

  // The older link still works, as the newer one is the other helpdesk's, which goes on waiting for its own.
  const other = await (await browser.newContext()).newPage();
  await other.goto(firstLink);
  await expect(other.getByText("Email address verified")).toBeVisible();
  expect(new URL(other.url()).origin).toBe(site(first));
  await other.goto(`${site(second)}/sign-in`);
  await signIn(other, email, "second-password-2");
  await expectSentTo(other, email);

  // The third email to the address, counting both helpdesks', is the last for a day.
  await sendAgain(page);
  await expect.poll(() => subjectsTo(email)).toEqual([confirmation, confirmation, confirmation]);
  await page.reload();
  await expectNoMoreToday(page);
  await page.goto(await linkFor(email));
  await expect(page.getByRole("heading", { name: "Set up your helpdesk" })).toBeVisible();
  expect(new URL(page.url()).origin).toBe(site(second));
});

test("the holding page only asks a signed-out visitor to sign in, and sends and changes nothing", { tag: "@TC-228" }, async ({ page }) => {
  const email = "someone@example.com";
  await page.goto(`/check-email?email=${encodeURIComponent(email)}`);
  await expectStrangersPage(page, email);
  await page.getByRole("link", { name: "Sign in to continue" }).click();
  // On chatnow.help itself, sign-in first asks which helpdesk (#78).
  await expect(page).toHaveURL(/\/sign-in\?email=/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Subdomain")).toBeVisible();

  // With no email at all, there is nothing to hold or to change: straight to sign-in.
  for (const path of ["/check-email", "/change-email"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("the holding page offers a support email to the person who signed up and to a signed-out visitor", { tag: "@TC-226" }, async ({ page }) => {
  const email = `support-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const support = () => page.getByRole("link", { name: "support@chatnow.help" });

  const subdomain = await signUp(page, email);
  await expect(page.getByText("Need help? Email support@chatnow.help")).toBeVisible();
  await expect(support()).toHaveAttribute("href", "mailto:support@chatnow.help");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto(`/check-email?email=${encodeURIComponent(email)}`);
  await expectStrangersPage(page, email);
  await expect(page.getByText("Need help? Email support@chatnow.help")).toBeVisible();
  await expect(support()).toHaveAttribute("href", "mailto:support@chatnow.help");

  // In a browser that signed in at the helpdesk's own address, "Sign out" leads back to its sign-in page.
  await page.goto(`${site(subdomain)}/sign-in`);
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("main").getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("main").getByLabel("Password")).toHaveValue("");
});

test("from one IP address, the holding page's 6th email-sending press in an hour is refused, but not elsewhere", { tag: ["@TC-45-01", "@TC-220"] }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  // The one-minute wait before "Send the email again" is real, so the test waits it out.
  test.setTimeout(150_000);
  // Browsers posing as one fresh IP address (locally the app reads it from x-forwarded-for), and as another.
  const home = freshIp();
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
  await expect(first.getByText(/^You can send it again in/)).toHaveCount(0);
  await expect(resend).toBeEnabled();
  await first.mouse.move(0, 0);
  await expect(resend).toHaveCSS("background-color", colours.violet);
  await expect(first.getByRole("alert").filter({ hasText: "too many tries" })).toHaveCSS("color", colours.red);
  await expect(first.getByRole("alert").filter({ hasText: "too many tries" })).toHaveCSS("border-top-color", colours.red);
  await expect(first.getByRole("alert").filter({ hasText: "too many tries" })).toHaveText(
    "That's too many tries for now. Try again in an hour.",
  );
  expect((await readCapturedEmails()).length).toBe(sent);

  // Someone at another address changes theirs as usual.
  const elsewhere = await fromIp(freshIp());
  await signUp(elsewhere, `ip-c-${stamp}@example.com`);
  await changeTo(elsewhere, `ip-c1-${stamp}@example.com`);
  await expect(elsewhere.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(shown(elsewhere, `ip-c1-${stamp}@example.com`)).toBeVisible();
});

test("the holding page and Change email address follow the device's dark mode, and work with the keyboard alone", { tag: ["@TC-242", "@TC-243"] }, async ({ page }) => {
  // The page's clock is moved on below, as nothing here is sent.
  await page.clock.install();
  await page.emulateMedia({ colorScheme: "dark" });
  const email = `dark-${Date.now()}@example.com`;
  await signUp(page, email);
  const dark = { ink: "rgb(238, 235, 245)", grey: "rgb(171, 164, 194)" };
  await expect(shown(page, email)).toHaveCSS("color", dark.ink);
  await expect(page.getByText("The link works for 24 hours.")).toHaveCSS("color", dark.grey);
  await expect(page.getByText(/^You can send it again in/)).toHaveCSS("color", dark.grey);
  await expect(page.getByRole("button", { name: "Send the email again" })).toHaveCSS("color", "rgb(255, 255, 255)");
  // The one button that is filled counts down, in grey.
  await expectDark(page, colours.busy);
  await page.getByRole("link", { name: "Change email address" }).click();
  await expect(page.getByRole("heading", { name: "Change email address" })).toBeVisible();
  await expect(page.getByText("Email address", { exact: true })).toHaveCSS("color", dark.ink);
  await expect(page.getByText("We'll send a new link to this address.")).toHaveCSS("color", dark.grey);
  await expectDark(page);

  // From here on with the keyboard only, a minute later, when the first button works.
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/check-email");
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeEnabled();
  const change = page.getByRole("link", { name: "Change email address" });
  for (const next of [
    page.getByRole("button", { name: "Send the email again" }),
    change,
    page.getByRole("link", { name: "support@chatnow.help" }),
    page.getByRole("button", { name: "Sign out" }),
  ]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expectOneFocusOutline(page);
  }
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(change).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Change email address" })).toBeVisible();
  const field = page.getByLabel("Email address");
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(field).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.keyboard.press("Enter");
  await expectRefused(page, "Email address", "This is the address we already have. Change it, or go back and send the email again.");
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
