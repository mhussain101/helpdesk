// Signing in and staying signed in: passwords, lockouts, limits, subdomains, reminders and recent sign-ins.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  colours, darkColours, emailsTo, expectAboveEmail, expectBusy, expectDark, expectInboxOf, expectLightCard, expectNoMessage, expectOneFocusOutline, expectPageSays, expectRedMessage, expectRefused, expectReminderAnswer, freshIp, linkFor, linkIn, openAccountMenu, openHere,
  otherBrowser, password, remind, reminderEmails, reminderPage, sampleSubject, signIn, signOutFromInbox, signUp, site, useOwnIp, verify, whileMailIsDown,
} from "./helpers";

const newPassword = "brand-new-horse-2";
const signInPage = "ChatNow Sign in Email Password Sign in Forgot password? New here? Create a helpdesk";
const subdomainPage = /^ChatNow\s+Sign in\s+Subdomain\s+\.\S+\s+Forgot your subdomain\?\s+Continue\s+New here\? Create a helpdesk$/;
const wrongPassword = "wrong-horse-9";
const wrongAnswer = "Email or password is wrong";
const tooManyTries = "That's too many tries for now. Try again in an hour.";
const forgotPasswordPage =
  "ChatNow Forgot password Enter your email and we'll send you a link to choose a new password. Email Send link Back to sign in";
const linkSentPage = "ChatNow Check your email If an account exists for that email, we've sent a link. The link works for 60 minutes. Back to sign in";
const deadLinkPage =
  "ChatNow This link no longer works This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes. Send a new link";

const resetEmails = async (email: string) => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Reset your password");

/** The link in this address's newest reset email, once there are this many. */
async function resetLinkFor(email: string, emails = 1): Promise<string> {
  await expect.poll(async () => (await resetEmails(email)).length).toBe(emails);
  return linkIn((await resetEmails(email)).at(-1)!);
}

/** A helpdesk's sign-in page, with nothing typed and no message. */
async function expectSignInPage(page: Page) {
  await expectPageSays(page, signInPage);
  await expect(page.getByRole("main").getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("main").getByLabel("Password")).toHaveValue("");
}

/** Signs in with what is refused: the answer is in red under Password, which is emptied and has the cursor, and the email is kept. */
async function expectSignInRefused(page: Page, email: string, withPassword = wrongPassword) {
  await signIn(page, email, withPassword);
  // The form empties the password once the attempt is answered.
  const main = page.getByRole("main");
  await expect(main.getByLabel("Password")).toHaveValue("");
  await expectRefused(page, "Password", wrongAnswer);
  await expect(main.getByLabel("Email")).toHaveValue(email);
  await expect(main.getByLabel("Email")).not.toHaveCSS("border-top-color", colours.red);
  await expect(page).toHaveURL(/\/sign-in(\?ticket=.*)?$/);
}

/** The box that says the account is locked. Found by its text: Next.js adds its own empty role="alert" route announcer. */
const lockedBox = (page: Page) => page.getByRole("alert").filter({ hasText: "This account is locked" });

async function expectLocked(page: Page) {
  await expect(page.getByRole("main").getByLabel("Password")).toHaveValue("");
  const locked = lockedBox(page);
  await expect(locked).toHaveText("This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now.");
  await expect(locked).toHaveCSS("color", colours.red);
  await expect(locked).toHaveCSS("border-top-color", colours.red);
  await expect(locked.getByRole("link", { name: "Reset your password" })).toHaveCSS("text-decoration-line", "underline");
  await expect(locked.getByRole("link", { name: "Reset your password" })).toHaveCSS("font-weight", "600");
  await expectAboveEmail(page, locked);
  await expect(page.getByText(wrongAnswer)).toHaveCount(0);
  await expect(page).toHaveURL(/\/sign-in$/);
}

/** Wrong passwords until the fifth in a row locks the account. */
async function lockAccount(page: Page, email: string) {
  for (let i = 1; i <= 4; i++) await expectSignInRefused(page, email);
  await signIn(page, email, wrongPassword);
  await expectLocked(page);
}

/** The lines of "Your recent sign-ins", from the top: these events, each with a date and time, an IP address and a browser. */
async function expectSignInLines(page: Page, events: string[]) {
  const line = (event: string) => new RegExp(`^${event}\\d{1,2} [A-Z][a-z]{2,3} \\d{4}, \\d{2}:\\d{2}\\d+\\.\\d+\\.\\d+\\.\\d+ · Chrome on \\w+$`);
  await expect(page.getByRole("listitem")).toHaveText(events.map(line));
}

/** Asks for a reset link on the Forgot password page, which gives everyone the same answer. */
async function askForReset(page: Page, subdomain: string, email: string) {
  await page.goto(`${site(subdomain)}/forgot-password`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send link" }).click();
  await expectPageSays(page, linkSentPage);
}

test("a forgotten password can be reset by email, which signs out other browsers and opens the inbox", { tag: ["@TC-501", "@TC-502", "@TC-506", "@TC-517", "@TC-521", "@TC-522", "@TC-523", "@TC-524", "@TC-525", "@TC-526", "@TC-527"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(60_000);
  const email = `reset-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // Signed out on this computer, they forgot the password.
  const other = await (await browser.newContext()).newPage();
  const main = other.getByRole("main");
  await other.goto(`${site(subdomain)}/sign-in`);
  await expectSignInPage(other);
  await expectLightCard(other);
  await main.getByRole("link", { name: "Forgot password?" }).click();
  await expectPageSays(other, forgotPasswordPage);
  await expectLightCard(other);
  await expect(main.getByText("Enter your email and we'll send you a link")).toHaveCSS("color", colours.grey);
  await expect(main.getByLabel("Email")).toHaveValue("");
  await main.getByRole("link", { name: "Back to sign in" }).click();
  await expectSignInPage(other);

  await askForReset(other, subdomain, email);
  await expectLightCard(other);
  const link = await resetLinkFor(email);
  // The link opens the person's own subdomain (#78).
  expect(link.startsWith(`${site(subdomain)}/reset-password?token=`)).toBe(true);

  await other.goto(link);
  await other.getByLabel("New password").fill("short");
  await other.getByRole("button", { name: "Set new password" }).click();
  await expectRefused(other, "New password", "Use at least 10 characters");
  await expect(other.getByLabel("New password")).toHaveValue("short");
  await expect(other.getByRole("list", { name: "Must have" }).getByRole("listitem")).toHaveCSS("color", colours.red);
  await other.getByLabel("New password").fill(newPassword);
  await other.getByRole("button", { name: "Set new password" }).click();
  await expect(other).toHaveURL(/\/inbox$/);
  await expectInboxOf(other, "Smoke Test Co");
  const list = other.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("listitem")).toHaveText([new RegExp(`^${sampleSubject}[\\s\\S]*New$`)]);
  await expect(other.getByText("No ticket open.")).toBeVisible();
  await expect(other.getByText("Choose one from the list.")).toBeVisible();

  // The browser that was signed in before the reset is signed out, and isn't told why.
  await openHere(page, "/inbox");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectSignInPage(page);

  // There the old password is refused, with only the password to type again, and the new one opens the inbox.
  await expectSignInRefused(page, email, password);
  await signIn(page, email, newPassword);
  await expect(page).toHaveURL(/\/inbox$/);
  await expectInboxOf(page, "Smoke Test Co");
  await expect(page.getByRole("button", { name: "New ticket" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Your recent sign-ins" }).click();
  await expect(page.getByRole("heading", { name: "Your recent sign-ins" })).toBeVisible();
  await expect(page.getByText("Your last 10 sign-ins, failed sign-ins and sign-outs, newest first. Times are in Europe/London.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to inbox" })).toBeVisible();
  // The last line is the confirmation link's, after the sign-up.
  await expectSignInLines(page, ["Signed in", "Wrong password", "Signed in", "Signed out: password reset", "Signed in"]);

  // The link works once.
  await other.goto(link);
  await expectPageSays(other, deadLinkPage);
  await expectLightCard(other);
  await expect(main.getByText("This link has expired")).toHaveCSS("color", colours.ink);
  await main.getByRole("link", { name: "Send a new link" }).click();
  await expectPageSays(other, forgotPasswordPage);
  await expect(main.getByLabel("Email")).toHaveValue("");
});

test("a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field", { tag: ["@TC-503", "@TC-504", "@TC-505", "@TC-519", "@TC-536", "@TC-537"] }, async ({ page }) => {
  // The one-minute wait is real: the server enforces it, so the test waits it out.
  test.setTimeout(150_000);
  const email = `reset-again-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);

  // Empty, then not an email address: told under the field and nowhere else, with what was typed still there.
  await page.goto(`${site(subdomain)}/forgot-password`);
  const box = page.getByLabel("Email");
  const send = page.getByRole("button", { name: "Send link" });
  const wrongEmail = "Enter a valid email address";
  await send.click();
  await expectRefused(page, "Email", wrongEmail);
  await expect(page.getByText(wrongEmail)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Forgot password" })).toBeVisible();
  await page.keyboard.type("abc");
  await expect(box).toHaveValue("abc");
  await box.fill("not-an-email");
  await expect(page.getByText(wrongEmail)).toHaveCount(0);
  await send.click();
  await expectRefused(page, "Email", wrongEmail);
  await expect(box).toHaveValue("not-an-email");
  await box.fill(email);
  await expect(page.getByText(wrongEmail)).toHaveCount(0);
  await send.click();
  await expectPageSays(page, linkSentPage);
  const sent = Date.now();
  const older = await resetLinkFor(email);

  // Within the minute: the same answer, no second email, and the first one's link still works.
  await askForReset(page, subdomain, email);
  await page.goto(older);
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await page.waitForTimeout(Math.max(0, sent + 65_000 - Date.now()));
  expect(await resetEmails(email)).toHaveLength(1);
  await askForReset(page, subdomain, email);
  const newest = await resetLinkFor(email, 2);

  await page.goto(older);
  await expectPageSays(page, deadLinkPage);

  await page.goto(newest);
  const passwordBox = page.getByLabel("New password");
  const tooLong = [..."abcdefghijklm"].map((letter) => letter.repeat(10)).join("").slice(0, 129);
  await passwordBox.fill(tooLong);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expectRefused(page, "New password", "Use 128 characters or fewer");
  await expect(passwordBox).toHaveValue(tooLong);
  await expect(page.getByRole("list", { name: "Must have" }).getByRole("listitem")).toHaveCSS("color", colours.green);
  await passwordBox.fill(newPassword);
  await expect(page.getByText("Use 128 characters or fewer")).toHaveCount(0);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
});

test("the main site asks which helpdesk before a password can be reset", { tag: "@TC-510" }, async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectPageSays(page, subdomainPage);
  await expectLightCard(page);
  await expect(page.getByRole("link", { name: "Create a helpdesk" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
});

test("a reset email goes once for a double click, says what it is for, and never goes to an address with no account", { tag: ["@TC-507", "@TC-508", "@TC-509", "@TC-512"] }, async ({ page }) => {
  const stamp = Date.now();
  const email = `reset-once-${stamp}@example.com`;
  const stranger = `no-account-${stamp}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);

  // Asked first, so that an email to it would come before the one below.
  await askForReset(page, subdomain, stranger);

  // The account's own address, in capitals. Slowed down, so that the busy button can be seen.
  await page.goto(`${site(subdomain)}/forgot-password`);
  await page.getByLabel("Email").fill(email.toUpperCase());
  let presses = 0;
  await page.route("**/forgot-password", async (route) => {
    if (route.request().method() === "POST") presses++;
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  });
  await page.getByRole("button", { name: "Send link" }).dblclick();
  const busy = page.getByRole("button", { name: "Sending link" });
  await expect(busy).toHaveAttribute("aria-disabled", "true");
  await expect(busy).toHaveCSS("background-color", colours.busy);
  await expectPageSays(page, linkSentPage);
  await page.unrouteAll({ behavior: "wait" });
  // The server allows one email a minute, so the second press is counted here.
  expect(presses).toBe(1);

  const link = await resetLinkFor(email);
  // Time for another one to arrive, if there were one.
  await page.waitForTimeout(2_000);
  const mails = await readCapturedEmails();
  expect(mails.filter((m) => m.to.toLowerCase() === email).map((m) => m.subject)).toEqual(["Confirm your email address", "Reset your password"]);
  expect(mails.filter((m) => m.to.toLowerCase() === stranger)).toEqual([]);

  // The whole email: no logo, picture or button.
  const [mail] = await resetEmails(email);
  const rest = "The link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same.";
  expect(mail.html).toBe(`<p>Choose a new password with this link:</p><p><a href="${link}">Reset your password</a></p><p>${rest}</p>`);
  expect(mail.text).toBe(`Choose a new password with this link:\n\n${link}\n\n${rest}`);
});

test("choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working", { tag: ["@TC-514", "@TC-515", "@TC-516", "@TC-518", "@TC-520", "@TC-528"] }, async ({ page }) => {
  const email = `reset-rule-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  await page.goto(`${site(subdomain)}/reset-password?token=made-up`);
  await expectPageSays(page, deadLinkPage);
  await expectLightCard(page);
  await expect(page.getByLabel("New password")).toHaveCount(0);

  await askForReset(page, subdomain, email);
  const link = await resetLinkFor(email);
  await page.goto(link);
  const box = page.getByLabel("New password");
  const rule = page.getByRole("list", { name: "Must have" }).getByRole("listitem");
  const set = page.getByRole("button", { name: "Set new password" });
  const expectFresh = async () => {
    await expectPageSays(page, "ChatNow Choose a new password New password At least 10 characters (not yet) Set new password");
    await expect(box).toHaveValue("");
    await expect(rule).toHaveCSS("color", colours.grey);
    await expectLightCard(page);
  };
  await expectFresh();

  // Red from the first letter, green from the 10th, and dots throughout.
  await box.pressSequentially("n");
  await expect(rule).toHaveCSS("color", colours.red);
  await box.fill("nine-char");
  await expect(rule).toHaveText("At least 10 characters (not yet)");
  await expect(rule).toHaveCSS("color", colours.red);
  await box.press("!");
  await expect(rule).toHaveText("At least 10 characters (done)");
  await expect(rule).toHaveCSS("color", colours.green);
  await expect(box).toHaveAttribute("type", "password");

  await box.fill("");
  await set.click();
  await expectRefused(page, "New password", "Use at least 10 characters");
  await expect(rule).toHaveCSS("color", colours.grey);

  // On the fixed leaked list that stands in for Have I Been Pwned outside Vercel. The rule itself is met.
  await box.fill("password1234");
  await set.click();
  await expectRefused(page, "New password", "This password has appeared in a data breach. Choose a different password");
  await expect(rule).toHaveCSS("color", colours.green);
  await expect(box).toHaveValue("password1234");

  await page.reload();
  await expectFresh();
});

test("the keyboard alone asks for a reset link, and both pages follow the device's dark mode", { tag: ["@TC-533", "@TC-534"] }, async ({ page }) => {
  const email = `reset-keys-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goto(`${site(subdomain)}/forgot-password`);
  await expectPageSays(page, forgotPasswordPage);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email")).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.type(email);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Send link" })).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expectPageSays(page, linkSentPage);

  await page.emulateMedia({ colorScheme: "dark" });
  for (const [address, label, small] of [
    [`${site(subdomain)}/forgot-password`, "Email", "Enter your email and we'll send you a link"],
    [await resetLinkFor(email), "New password", "At least 10 characters"],
  ]) {
    await page.goto(address);
    await expect(page.getByText(label, { exact: true })).toHaveCSS("color", darkColours.ink);
    await expect(page.getByText(small)).toHaveCSS("color", darkColours.grey);
    await expect(page.getByLabel(label)).toHaveCSS("border-top-color", darkColours.fieldEdge);
    await expect(page.getByRole("button")).toHaveCSS("color", "rgb(255, 255, 255)");
    await expectDark(page);
  }
});

test("five wrong passwords lock the account, even against the right password, until a password reset", { tag: ["@TC-433", "@TC-434", "@TC-435", "@TC-436", "@TC-437", "@TC-439", "@TC-443", "@TC-444", "@TC-530", "@TC-531"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `locked-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // Four wrong passwords don't lock it, and signing in starts the count again: the four after that don't either.
  const other = await otherBrowser(browser);
  await other.goto(`${site(subdomain)}/sign-in`);
  for (let i = 1; i <= 4; i++) await expectSignInRefused(other, email);
  await signIn(other, email);
  await expect(other).toHaveURL(/\/inbox$/);
  await signOutFromInbox(other);
  await expectSignInPage(other);
  await lockAccount(other, email);
  await expect(other.getByLabel("Email")).toHaveValue(email);

  // Even the right password is refused while locked, and so is another wrong one.
  const locked = lockedBox(other);
  for (const tried of [password, wrongPassword]) {
    await signIn(other, email, tried);
    await expectLocked(other);
  }

  // The browser that was signed in still is, and shows what was tried: the last 10 events only, so not the first ones.
  await page.reload();
  await expectInboxOf(page, "Smoke Test Co");
  await openHere(page, "/recent-sign-ins");
  const refused = "Sign-in refused: account locked";
  await expectSignInLines(page, [refused, refused, ...Array<string>(5).fill("Wrong password"), "Signed out", "Signed in", "Wrong password"]);

  // The email leads to this helpdesk's own Forgot password page.
  const lockEmails = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Your account was locked");
  await expect.poll(async () => (await lockEmails()).length).toBe(1);
  const [mail] = await lockEmails();
  const link = `${site(subdomain)}/forgot-password`;
  const words = "Someone entered the wrong password for your account 5 times, so we locked it for 15 minutes. If this wasn't you, reset your password:";
  expect(mail.html).toBe(`<p>${words}</p><p><a href="${link}">Reset your password</a></p>`);
  expect(mail.text).toBe(`${words}\n\n${link}`);
  const reader = await otherBrowser(browser);
  await reader.goto(link);
  await expectPageSays(reader, forgotPasswordPage);

  // A reset ends the lock at once.
  await locked.getByRole("link", { name: "Reset your password" }).click();
  await expectPageSays(other, forgotPasswordPage);
  const main = other.getByRole("main");
  await expect(main.getByLabel("Email")).toHaveValue("");
  await main.getByLabel("Email").fill(email);
  await main.getByRole("button", { name: "Send link" }).click();
  await expectPageSays(other, linkSentPage);
  await other.goto(await resetLinkFor(email));
  // The reset's email came after the tries during the lock: none of those sent one.
  expect(await lockEmails()).toHaveLength(1);
  await other.getByLabel("New password").fill(newPassword);
  await other.getByRole("button", { name: "Set new password" }).click();
  await expect(other).toHaveURL(/\/inbox$/);
  await expectInboxOf(other, "Smoke Test Co");
});

test("the fifth wrong password says the account is locked even while no email can be sent", { tag: "@TC-470" }, async ({ page }) => {
  const email = `locked-no-mail-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await signOutFromInbox(page);
  await expectSignInPage(page);

  for (let i = 1; i <= 4; i++) await expectSignInRefused(page, email);
  await whileMailIsDown(async () => {
    await signIn(page, email, wrongPassword);
    // The answer waits for the three tries at the email, which take two seconds.
    await expect(lockedBox(page)).toBeVisible({ timeout: 15_000 });
  });
  await expectLocked(page);
  expect((await emailsTo(email)).map(({ subject }) => subject)).not.toContain("Your account was locked");

  // The lock is real, and the way out of it is there.
  await signIn(page, email);
  await expectLocked(page);
  await lockedBox(page).getByRole("link", { name: "Reset your password" }).click();
  await expect(page).toHaveURL(`${site(subdomain)}/forgot-password`);
  await expectPageSays(page, forgotPasswordPage);
});

test("twenty failed sign-ins from one IP address refuse the next, but not other addresses", { tag: ["@TC-460", "@TC-461"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  // Twenty sign-ins, one after another.
  test.setTimeout(90_000);
  const email = `ip-limit-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  const attacker = await otherBrowser(browser);
  await attacker.goto(`${site(subdomain)}/sign-in`);
  // Addresses with no account, so the per-account lock never comes into it.
  await attacker.getByLabel("Email").fill(`nobody-${Date.now()}@example.com`);
  for (let i = 1; i <= 20; i++) {
    await attacker.getByLabel("Password").fill(wrongPassword);
    await attacker.getByRole("button", { name: "Sign in" }).click();
    await expect(attacker.getByLabel("Password")).toHaveValue("");
    await expect(attacker.getByText(wrongAnswer)).toBeVisible();
  }

  // The 21st, even with a real account's right password, is refused.
  await signIn(attacker, email);
  // Found by its text: Next.js adds its own empty role="alert" route announcer.
  const tooMany = attacker.getByRole("alert").filter({ hasText: "too many tries" });
  await expect(tooMany).toHaveText("That's too many tries for now. Try again in 15 minutes.");
  await expect(tooMany).toHaveCSS("color", colours.red);
  await expect(tooMany).toHaveCSS("border-top-color", colours.red);
  await expectAboveEmail(attacker, tooMany);
  await expect(attacker).toHaveURL(/\/sign-in$/);

  // Someone at another address signs in as usual.
  const colleague = await otherBrowser(browser);
  await colleague.goto(`${site(subdomain)}/sign-in`);
  await signIn(colleague, email);
  await expect(colleague).toHaveURL(/\/inbox$/);
});

test("signed-out visitors are sent to sign in, and a ticket's address leads on to that ticket", { tag: ["@TC-426", "@TC-427"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `sent-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  await expect(page).toHaveURL(/\/inbox\/[^/]+$/);
  const ticket = page.url();

  const visitor = await otherBrowser(browser);
  for (const closed of ["/inbox", "/customers", "/settings", "/recent-sign-ins"]) {
    await visitor.goto(`${site(subdomain)}${closed}`);
    await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
    await expectSignInPage(visitor);
  }
  // The main site has no inbox: it asks which helpdesk.
  await visitor.goto("/inbox");
  await expect(visitor).toHaveURL(/\/sign-in$/);
  await expectPageSays(visitor, subdomainPage);

  await visitor.goto(ticket);
  await expectSignInPage(visitor);
  await expectSignInRefused(visitor, email);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(ticket);
  await expect(visitor.getByRole("region", { name: sampleSubject })).toBeVisible();
});

test("signing out closes the helpdesk in every tab, but not in another browser", { tag: ["@TC-428", "@TC-429", "@TC-430", "@TC-431", "@TC-432"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `out-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const other = await otherBrowser(browser);
  await other.goto(`${site(subdomain)}/sign-in`);
  await signIn(other, email);
  await expect(other).toHaveURL(/\/inbox$/);
  const secondTab = await page.context().newPage();
  await secondTab.goto(`${site(subdomain)}/inbox`);
  await expectInboxOf(secondTab, "Smoke Test Co");

  await signOutFromInbox(page);
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expectSignInPage(page);

  // Back doesn't bring the inbox back, nor does loading the page it leads to.
  await page.goBack();
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expectSignInPage(page);
  await page.reload();
  await expectSignInPage(page);

  await secondTab.reload();
  await expect(secondTab).toHaveURL(`${site(subdomain)}/sign-in`);
  await expectSignInPage(secondTab);

  await other.reload();
  await expectInboxOf(other, "Smoke Test Co");

  // Opening the sign-in page while signed in doesn't sign out.
  await other.goto(`${site(subdomain)}/sign-in`);
  await expectSignInPage(other);
  await other.goto(`${site(subdomain)}/inbox`);
  await expectInboxOf(other, "Smoke Test Co");
});

test("the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page", { tag: ["@TC-401", "@TC-402", "@TC-403", "@TC-404", "@TC-405", "@TC-406", "@TC-407", "@TC-408", "@TC-409", "@TC-410", "@TC-411", "@TC-468"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const stamp = Date.now();
  const email = `find-${stamp}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  const visitor = await otherBrowser(browser);
  await visitor.goto("/");
  await visitor.getByRole("link", { name: "Sign in" }).first().click();
  await expectPageSays(visitor, subdomainPage);
  await expect(visitor).toHaveTitle("Sign in · ChatNow");
  await expectLightCard(visitor);
  const field = visitor.getByLabel("Subdomain");
  const next = visitor.getByRole("button", { name: "Continue" });
  await expect(field).toHaveValue("");
  await expect(field.locator("+ span")).toHaveCSS("color", colours.grey);
  await expect(visitor.getByText("New here?")).toHaveCSS("color", colours.grey);

  // Empty, one nobody has, and a reserved one: the same answer, and what was typed is kept.
  for (const name of ["", `nobody-${stamp}`, "admin", ` Nobody-${stamp} `]) {
    await field.fill(name);
    await expectBusy(visitor, "/sign-in", () => next.click(), "Continuing");
    const message = visitor.locator("#subdomain-error");
    await expect(message).toHaveText("There's no helpdesk at this address");
    await expect(message).toHaveCSS("color", colours.red);
    await expect(message.locator("svg")).toBeVisible();
    // The edge is on the box round the field and ".chatnow.help".
    await expect(field.locator("..")).toHaveCSS("border-top-color", colours.red);
    await expect(field.locator("..")).toHaveCSS("border-top-width", "2px");
    await expect(field).toHaveValue(name);
    await expect(field).toBeFocused();
    await expect(visitor).toHaveURL("http://localhost:3000/sign-in");
    // Typing goes into the field without a click, and takes the message away.
    await visitor.keyboard.press("End");
    await visitor.keyboard.type("q");
    await expect(field).toHaveValue(`${name}q`);
    await expect(message).toHaveCount(0);
    await expect(field.locator("..")).not.toHaveCSS("border-top-color", colours.red);
  }

  await field.fill(subdomain);
  await expectBusy(visitor, "/sign-in", () => next.click(), "Continuing");
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await visitor.goto("/sign-in");
  await field.fill(`  ${subdomain.toUpperCase()} `);
  await next.click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await expectSignInPage(visitor);
  await expect(visitor).toHaveTitle("Sign in · ChatNow");
  await expectLightCard(visitor);
  await expect(visitor.getByRole("main").getByText("New here?")).toHaveCSS("color", colours.grey);

  // Sign-up is on the main site, even when opened from a helpdesk's sign-in page.
  await visitor.getByRole("link", { name: "Create a helpdesk" }).click();
  await expect(visitor).toHaveURL("http://localhost:3000/sign-up");
  await expect(visitor.getByRole("heading", { name: "Let's set up your helpdesk" })).toBeVisible();

  // A subdomain that no helpdesk has is a page saying so.
  await visitor.goto(`${site(`nobody-${stamp}`)}/inbox`);
  await expectPageSays(visitor, "ChatNow There's no helpdesk at this address Go to localhost:3000");
  await expect(visitor).toHaveTitle("No helpdesk here · ChatNow");
  await expectLightCard(visitor);
  await visitor.getByRole("link", { name: "Go to localhost:3000" }).click();
  await expect(visitor).toHaveURL("http://localhost:3000/");
  await expect(visitor.getByRole("link", { name: "Create your helpdesk" })).toBeVisible();
});

test("signing in needs the right email and password, however the email is typed, and a double click signs in once", { tag: ["@TC-412", "@TC-413", "@TC-414", "@TC-415", "@TC-416", "@TC-417", "@TC-418", "@TC-419", "@TC-420", "@TC-422", "@TC-423", "@TC-466", "@TC-467", "@TC-469"] }, async ({ page }) => {
  await useOwnIp(page);
  const email = `right-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await signOutFromInbox(page);
  await expectSignInPage(page);
  const main = page.getByRole("main");
  const button = main.getByRole("button", { name: "Sign in" });

  // Nothing, then only a password: the email is what is missing first.
  const missing = "Enter your email and password";
  for (const typed of ["", password]) {
    await main.getByLabel("Password").fill(typed);
    await button.click();
    await expectRefused(page, "Email", missing);
    await expect(main.getByText(missing)).toHaveCount(1);
    await expect(main.getByLabel("Password")).not.toHaveCSS("border-top-color", colours.red);
    await main.getByLabel("Email").fill(email);
    await expect(main.getByText(missing)).toHaveCount(0);
    await expect(main.getByLabel("Email")).not.toHaveCSS("border-top-color", colours.red);
    await main.getByLabel("Email").fill("");
  }

  // It asks for both, so it goes with a letter in either.
  await main.getByLabel("Password").fill("");
  await button.click();
  await expectRefused(page, "Email", missing);
  await main.getByLabel("Password").pressSequentially("x");
  await expectNoMessage(main.getByLabel("Email"), missing);
  await main.getByLabel("Password").fill("");

  // No password: the email is kept.
  await main.getByLabel("Email").fill(email);
  await button.click();
  await expectRefused(page, "Password", missing);
  await expect(main.getByLabel("Email")).toHaveValue(email);
  await expect(main.getByLabel("Email")).not.toHaveCSS("border-top-color", colours.red);

  // A wrong password, an email with no account and something that isn't an email: one answer.
  await expectSignInRefused(page, email);
  // Typing goes into Password without a click, and takes the message away.
  await page.keyboard.type("x");
  await expect(main.getByLabel("Password")).toHaveValue("x");
  await expect(main.getByText(wrongAnswer)).toHaveCount(0);
  await expect(main.getByLabel("Password")).not.toHaveCSS("border-top-color", colours.red);
  await expect(main.getByLabel("Email")).toHaveValue(email);
  await expectSignInRefused(page, `nobody-${email}`);
  // It stays as it was typed, capitals too.
  await expectSignInRefused(page, `Nobody-${email.toUpperCase()}`);
  // The same password again, all at once as a password manager fills it in, takes it away too.
  await main.getByLabel("Password").fill(wrongPassword);
  await expect(main.getByText(wrongAnswer)).toHaveCount(0);
  await expectSignInRefused(page, "not-an-email");
  // The email may be what was wrong: changing it takes the message away as well.
  await main.getByLabel("Email").press("End");
  await main.getByLabel("Email").pressSequentially("x");
  await expectNoMessage(main.getByLabel("Password"), wrongAnswer);

  await main.getByLabel("Email").fill(`  ${email.toUpperCase()}`);
  await main.getByLabel("Password").fill(password);
  await button.click();
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await signOutFromInbox(page);
  await expectSignInPage(page);

  await main.getByLabel("Email").fill(email);
  await main.getByLabel("Password").fill(password);
  await expectBusy(page, "/sign-in", () => button.dblclick(), "Signing in");
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await expect(page.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  await openAccountMenu(page);
  for (const words of ["Priya Shah", email, "Smoke Test Co", `${subdomain}.localhost`]) await expect(page.getByText(words, { exact: true })).toBeVisible();
  await page.getByRole("menuitem", { name: "Your recent sign-ins" }).click();
  await expect(page.getByRole("heading", { name: "Your recent sign-ins" })).toBeVisible();
  await expectSignInLines(page, ["Signed in", "Signed out", "Signed in", "Wrong password", "Signed out", "Signed in"]);
});

test("a helpdesk's sign-in and session are for its own staff only", { tag: ["@TC-421", "@TC-450"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(60_000);
  const stamp = Date.now();
  const email = `own-a-${stamp}@example.com`;
  const otherEmail = `own-b-${stamp}@example.com`;

  // Confirming in the browser that signed up lands it, signed in, at its own subdomain. The one-time hand-over link
  // it passed through is refused anywhere else (#78).
  const subdomain = await signUp(page, email);
  const handovers: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/verify-email/handover")) handovers.push(request.url());
  });
  await verify(page, await linkFor(email));
  expect(new URL(page.url()).origin).toBe(site(subdomain));
  expect(handovers).toHaveLength(1);
  const copied = await otherBrowser(browser);
  await copied.goto(handovers[0]);
  await expect(copied).toHaveURL(/\/sign-in\?error=invalid-link$/);
  await expect(copied.getByText("That link has expired or is no longer valid.")).toBeVisible();

  const second = await otherBrowser(browser);
  const otherSubdomain = await signUp(second, otherEmail);
  await verify(second, await linkFor(otherEmail));

  // The first owner's right password at the second helpdesk gets the wrong-password answer.
  const visitor = await otherBrowser(browser);
  await visitor.goto(`${site(otherSubdomain)}/sign-in`);
  await expectSignInRefused(visitor, email, password);
  // It is the right one, at their own.
  await visitor.goto(`${site(subdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);

  // And their session belongs to their own subdomain only.
  for (const closed of ["/inbox", "/recent-sign-ins"]) {
    await page.goto(`${site(otherSubdomain)}${closed}`);
    await expect(page).toHaveURL(`${site(otherSubdomain)}/sign-in`);
    await expectSignInPage(page);
  }
  await page.goto(`${site(subdomain)}/inbox`);
  await expectInboxOf(page, "Smoke Test Co");
});

test("a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour", { tag: ["@TC-601", "@TC-602", "@TC-604", "@TC-605", "@TC-608", "@TC-609", "@TC-610", "@TC-611", "@TC-616", "@TC-617", "@TC-624", "@TC-626", "@TC-627"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(60_000);
  const stamp = Date.now();
  const email = `remind-${stamp}@example.com`;
  const stranger = `nobody-${stamp}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // From the landing page to "Send reminder", back to "Sign in", and there again with the browser's Back button.
  const visitor = await otherBrowser(browser);
  const main = visitor.getByRole("main");
  const field = main.getByLabel("Work email");
  await visitor.goto("/");
  await main.getByRole("link", { name: "Sign in" }).click();
  await expectPageSays(visitor, subdomainPage);
  await expectLightCard(visitor);
  await main.getByRole("link", { name: "Forgot your subdomain?" }).click();
  await expectPageSays(visitor, reminderPage());
  await expect(visitor).toHaveTitle("Send reminder · ChatNow");
  await expectLightCard(visitor);
  await expect(main.getByText("Fill in your email below")).toHaveCSS("color", colours.grey);
  await expect(field).toHaveValue("");
  await main.getByRole("link", { name: "Back to sign in" }).click();
  await expectPageSays(visitor, subdomainPage);
  await expect(main.getByLabel("Subdomain")).toHaveValue("");
  await visitor.goBack();
  await expectPageSays(visitor, reminderPage());
  await expect(field).toHaveValue("");

  // Not an email address, 6 times: refused under the field each time, and none of them counts as a try.
  const wrongEmail = "Enter a valid email address";
  for (let i = 1; i <= 6; i++) {
    await remind(visitor, "not-an-email");
    await expectRedMessage(visitor, "Work email", wrongEmail);
    await expect(main.getByText(wrongEmail)).toHaveCount(1);
    await expect(main.getByRole("heading", { name: "Send reminder" })).toBeVisible();
    await expect(field).toHaveValue("not-an-email");
  }
  // One more letter takes the message away, without a press of the button: a grey edge again, and the cursor's violet ring.
  await field.press("End");
  await visitor.keyboard.type("x");
  await expect(field).toHaveValue("not-an-emailx");
  await expectNoMessage(field, wrongEmail);
  await expect(field).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(field).toHaveCSS("outline-style", "solid");
  await expect(field).toHaveCSS("outline-color", colours.violet);

  // 1: the owner's email is sent its subdomain. A refusal after it takes the answer away.
  await remind(visitor, email);
  await expectReminderAnswer(visitor, email);
  await expect.poll(async () => (await reminderEmails(email)).length).toBe(1);
  await remind(visitor, "not-an-email");
  await expectRedMessage(visitor, "Work email", wrongEmail);
  await expect(main.getByRole("status")).toHaveCount(0);

  // 2: an email with no account gets the same answer. Reloading starts again, and asks for nothing.
  await remind(visitor, stranger);
  await expectReminderAnswer(visitor, stranger);
  await visitor.reload();
  await expectPageSays(visitor, reminderPage());
  await expect(field).toHaveValue("");

  // 3, 4 and 5, then the 6th try from this IP address is refused, known email or not.
  for (let i = 3; i <= 5; i++) {
    await remind(visitor, stranger);
    await expectReminderAnswer(visitor, stranger);
  }
  for (const address of [stranger, email]) {
    await remind(visitor, address);
    await expectPageSays(visitor, reminderPage(tooManyTries));
    const refused = main.getByRole("alert");
    await expect(refused).toHaveText(tooManyTries);
    await expect(refused).toHaveCSS("color", colours.red);
    await expect(refused).toHaveCSS("border-top-color", colours.red);
    await expect(field).toHaveValue(address);
    await expectLightCard(visitor); // "Remind me" is still violet
  }

  // Someone at another IP address is still answered.
  const elsewhere = await otherBrowser(browser);
  await elsewhere.goto("/forgot-subdomain");
  await remind(elsewhere, stranger);
  await expectReminderAnswer(elsewhere, stranger);

  // Time for another email to arrive, if there were one.
  await visitor.waitForTimeout(2_000);
  expect((await readCapturedEmails()).filter((m) => m.to === stranger)).toEqual([]);
  const mails = await reminderEmails(email);
  expect(mails.map((m) => m.subject)).toEqual(["Your helpdesk's address"]);

  // The whole email: no logo, picture or button.
  const link = `${site(subdomain)}/sign-in?email=${encodeURIComponent(email)}`;
  const at = `so your helpdesk is at ${new URL(link).host}.`;
  const ignore = "If this wasn't you, you can ignore this email. Nothing has changed.";
  expect(mails[0].html).toBe(
    `<p>You asked for a reminder of your helpdesk's address.</p><p>Your subdomain is <strong>${subdomain}</strong>, ${at}</p>` +
      `<p><a href="${link}">Sign in</a></p><p>${ignore}</p>`,
  );
  expect(mails[0].text).toBe(`You asked for a reminder of your helpdesk's address.\n\nYour subdomain is ${subdomain}, ${at}\n\nSign in:\n${link}\n\n${ignore}`);

  // Its link opens the subdomain's sign-in page with the email filled in; the password is still needed.
  const reader = await (await browser.newContext()).newPage();
  await reader.goto(link);
  await expectPageSays(reader, signInPage);
  await expect(reader.getByLabel("Email")).toHaveValue(email);
  await expect(reader.getByLabel("Password")).toHaveValue("");
  await reader.getByLabel("Password").fill(password);
  await reader.getByRole("button", { name: "Sign in" }).click();
  await expect(reader).toHaveURL(`${site(subdomain)}/inbox`);
  await expect(reader.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
});

test("a reminder goes once for a double click, at most once a minute and 3 times a day, whatever the email's capitals", { tag: ["@TC-613", "@TC-614", "@TC-623", "@TC-625"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // The one-minute waits are real: the server enforces them, so the test waits out three.
  test.setTimeout(300_000);
  const email = `remind-again-${Date.now()}@example.com`;
  await signUp(page, email);
  await verify(page, await linkFor(email));
  const visitor = await otherBrowser(browser);
  await visitor.goto("/forgot-subdomain");
  let asked = 0;
  const minuteLater = () => visitor.waitForTimeout(Math.max(0, asked + 65_000 - Date.now()));
  const expectReminders = (count: number) => expect.poll(async () => (await reminderEmails(email)).length).toBe(count);

  // In capitals, with a space at each end, as a copied address may have: the browser takes the spaces off.
  await remind(visitor, ` ${email.toUpperCase()} `);
  await expectReminderAnswer(visitor, email.toUpperCase());
  asked = Date.now();
  await expectReminders(1);

  // Within the minute: the same answer, and nothing is sent.
  await remind(visitor, email);
  await expectReminderAnswer(visitor, email);
  await minuteLater();
  expect(await reminderEmails(email)).toHaveLength(1);

  // After it: one more, even for a double click. Slowed down, so that the busy button can be seen.
  let presses = 0;
  await visitor.route("**/forgot-subdomain", async (route) => {
    if (route.request().method() === "POST") presses++;
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  });
  await visitor.getByRole("button", { name: "Remind me" }).dblclick();
  const busy = visitor.getByRole("button", { name: "Sending reminder" });
  await expect(busy).toHaveAttribute("aria-disabled", "true");
  await expect(busy).toHaveCSS("background-color", colours.busy);
  await expect(busy).toHaveCount(0);
  await expectReminderAnswer(visitor, email);
  await expectLightCard(visitor); // "Remind me" is violet again
  await visitor.unrouteAll({ behavior: "wait" });
  asked = Date.now();
  // The server allows one email a minute, so the second press is counted here.
  expect(presses).toBe(1);
  await expectReminders(2);

  // The third is the last of the day: the fourth press gets the usual answer, and no email.
  await minuteLater();
  await remind(visitor, email);
  asked = Date.now();
  await expectReminders(3);
  await minuteLater();
  await remind(visitor, email);
  await expectReminderAnswer(visitor, email);
  await visitor.waitForTimeout(2_000);
  expect(await reminderEmails(email)).toHaveLength(3);
});

test("an email with two workspaces asks for a reminder and one email names both", { tag: ["@TC-612", "@TC-619", "@TC-620"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const email = `remind-both-${stamp}@example.com`;
  const otherPassword = "correct-horse-2";
  const first = await signUp(page, email);
  const firstLink = await linkFor(email);
  await verify(page, firstLink);
  const second = await signUp(page, email, otherPassword);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(page, await linkFor(email));

  // Someone who signed up and never confirmed: asked for first, so that a reminder to them would come before the one below.
  const unconfirmed = `remind-early-${stamp}@example.com`;
  await signUp(page, unconfirmed);
  const visitor = await otherBrowser(browser);
  await visitor.goto("/forgot-subdomain");
  await remind(visitor, unconfirmed);
  await expectReminderAnswer(visitor, unconfirmed);
  await remind(visitor, email);
  await expectReminderAnswer(visitor, email);

  // One email, naming both from A to Z, each with its own sign-in link.
  await expect.poll(async () => (await reminderEmails(email)).length).toBe(1);
  await visitor.waitForTimeout(2_000);
  expect((await readCapturedEmails()).filter((m) => m.to === unconfirmed).map((m) => m.subject)).toEqual(["Confirm your email address"]);
  const mails = await reminderEmails(email);
  expect(mails.map((m) => m.subject)).toEqual(["Your helpdesks' addresses"]);
  const helpdesks = [{ subdomain: first, itsPassword: password }, { subdomain: second, itsPassword: otherPassword }]
    .sort((a, b) => (a.subdomain < b.subdomain ? -1 : 1))
    .map((h) => ({ ...h, link: `${site(h.subdomain)}/sign-in?email=${encodeURIComponent(email)}` }));
  const intro = "You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks.";
  const ignore = "If this wasn't you, you can ignore this email. Nothing has changed.";
  expect(mails[0].html).toBe(
    `<p>${intro}</p>${helpdesks.map(({ link }) => `<p><strong>${new URL(link).host}</strong><br><a href="${link}">Sign in</a></p>`).join("")}<p>${ignore}</p>`,
  );
  expect(mails[0].text).toBe([intro, ...helpdesks.map(({ link }) => `${new URL(link).host}\nSign in:\n${link}`), ignore].join("\n\n"));

  // Each link opens its own helpdesk's sign-in page with the email filled in, and its own password signs in there.
  for (const { subdomain, link, itsPassword } of helpdesks) {
    await visitor.goto(link);
    await expectPageSays(visitor, signInPage);
    await expect(visitor.getByLabel("Email")).toHaveValue(email);
    await visitor.getByLabel("Password").fill(itsPassword);
    await visitor.getByRole("button", { name: "Sign in" }).click();
    await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
    await expect(visitor.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  }
});

test("after a change of subdomain, a reminder names the new one", { tag: "@TC-621" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `remind-moved-${Date.now()}@example.com`;
  const first = await signUp(page, email);
  const firstLink = await linkFor(email);
  await verify(page, firstLink);
  const second = await signUp(page, email);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(page, await linkFor(email));

  // The first from A to Z becomes the last.
  const [old, other] = [first, second].sort();
  const moved = `z-${old}`;
  await page.goto(`${site(old)}/settings/workspace`);
  await page.getByRole("region", { name: "Workspace" }).getByRole("button", { name: "Change subdomain" }).click();
  const dialog = page.getByRole("dialog", { name: "Change subdomain" });
  await dialog.getByRole("textbox", { name: "New subdomain" }).fill(moved);
  await dialog.getByLabel("Your password").fill(password);
  await dialog.getByRole("button", { name: "Change subdomain" }).click();
  await expect(page).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));

  const visitor = await otherBrowser(browser);
  await visitor.goto("/forgot-subdomain");
  await remind(visitor, email);
  await expectReminderAnswer(visitor, email);
  await expect.poll(async () => (await reminderEmails(email)).length).toBe(1);
  const [mail] = await reminderEmails(email);
  expect(mail.subject).toBe("Your helpdesks' addresses");
  const linkTo = (subdomain: string) => `${site(subdomain)}/sign-in?email=${encodeURIComponent(email)}`;
  expect(mail.text).toContain([other, moved].map((s) => `${new URL(site(s)).host}\nSign in:\n${linkTo(s)}`).join("\n\n"));
  // The old one is part of the new one's name, so what is left without that must not name it.
  expect(mail.text.replaceAll(moved, "")).not.toContain(old);

  await visitor.goto(linkTo(moved));
  await expectPageSays(visitor, signInPage);
  await expect(visitor.getByLabel("Email")).toHaveValue(email);
});

test("the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode", { tag: ["@TC-603", "@TC-606", "@TC-607", "@TC-630", "@TC-631", "@TC-632"] }, async ({ browser }) => {
  const visitor = await otherBrowser(browser);
  const main = visitor.getByRole("main");
  const field = main.getByLabel("Work email");
  const email = `remind-keys-${Date.now()}@example.com`;

  // An email that "Sign in" was opened with goes along.
  await visitor.goto(`/sign-in?email=${encodeURIComponent(email)}`);
  await main.getByRole("link", { name: "Forgot your subdomain?" }).click();
  await expectPageSays(visitor, reminderPage());
  await expect(field).toHaveValue(email);

  await visitor.goto("/forgot-subdomain");
  await remind(visitor, "");
  await expectRefused(visitor, "Work email", "Enter a valid email address");
  await expect(main.getByText("Enter a valid email address")).toHaveCount(1);
  await expect(main.getByRole("heading", { name: "Send reminder" })).toBeVisible();
  await expect(main.getByRole("status").or(main.getByRole("alert"))).toHaveCount(0);
  // Typing goes into the field without a click.
  await visitor.keyboard.type("abc");
  await expect(field).toHaveValue("abc");

  await visitor.goto("/forgot-subdomain");
  await expectPageSays(visitor, reminderPage());
  await visitor.keyboard.press("Tab");
  await expect(field).toBeFocused();
  await expectOneFocusOutline(visitor);
  await visitor.keyboard.type(email);
  await visitor.keyboard.press("Tab");
  await expect(main.getByRole("button", { name: "Remind me" })).toBeFocused();
  await expectOneFocusOutline(visitor);
  await visitor.keyboard.press("Enter");
  await expectReminderAnswer(visitor, email);

  // 320 px wide: nothing sticks out of the card, and the page doesn't move sideways.
  await visitor.setViewportSize({ width: 320, height: 700 });
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const card = (await main.locator("> div").last().boundingBox())!;
  for (const inside of [main.getByRole("status"), field, main.getByRole("button", { name: "Remind me" }), main.getByRole("link", { name: "Back to sign in" })]) {
    const box = (await inside.boundingBox())!;
    expect(box.x).toBeGreaterThan(card.x);
    expect(box.x + box.width).toBeLessThan(card.x + card.width);
  }

  await visitor.emulateMedia({ colorScheme: "dark" });
  await expectDark(visitor);
  await expect(main.getByRole("status")).toHaveCSS("color", darkColours.green);
  await expect(main.getByRole("status")).toHaveCSS("border-top-color", darkColours.green);
  await expect(main.getByText("Work email", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(main.getByText("Fill in your email below")).toHaveCSS("color", darkColours.grey);
  await expect(field).toHaveCSS("border-top-color", darkColours.fieldEdge);
  await expect(main.getByRole("button")).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("staff stay signed in after closing the browser", { tag: "@TC-425" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `restart-${Date.now()}@example.com`;
  await signUp(page, email);
  await verify(page, await linkFor(email));

  // A cookie that only lasts the browser session would have no expiry (-1). This one lasts 12 hours (#13).
  const state = await page.context().storageState();
  const cookie = state.cookies.find((c) => c.name.endsWith("better-auth.session_token"));
  const hoursLeft = (cookie!.expires - Date.now() / 1000) / 3600;
  expect(hoursLeft).toBeGreaterThan(11.9);
  expect(hoursLeft).toBeLessThanOrEqual(12);

  // "Restart" the browser: a new one with only what the old one kept.
  const inbox = page.url();
  await page.context().close();
  const restarted = await (await browser.newContext({ storageState: state })).newPage();
  await restarted.goto(inbox);
  await expect(restarted).toHaveURL(/\/inbox$/);
  await expectInboxOf(restarted, "Smoke Test Co");
});

test("the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first", { tag: ["@TC-441", "@TC-442", "@TC-445"] }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  // A browser with a known address and user-agent (locally the app reads the address from x-forwarded-for).
  const ip = freshIp();
  const page = await (
    await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": ip, "x-vercel-ip-country": "GB" },
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    })
  ).newPage();
  const email = `audit-${Date.now()}@example.com`;
  await signUp(page, email);
  // The verification link signs this browser in.
  await verify(page, await linkFor(email));

  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectSignInRefused(page, email);
  // Someone with no login here: not one of this person's lines.
  await expectSignInRefused(page, `nobody-${email}`);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inbox$/);

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Your recent sign-ins" }).click();
  await expect(page).toHaveURL(/\/recent-sign-ins$/);
  await expect(page.getByRole("heading", { name: "Your recent sign-ins" })).toBeVisible();
  await expect(page).toHaveTitle("Your recent sign-ins · ChatNow");
  const small = page.getByText("Your last 10 sign-ins, failed sign-ins and sign-outs, newest first. Times are in Europe/London.");
  await expect(small).toHaveCSS("color", colours.grey);
  const back = page.getByRole("link", { name: "Back to inbox" });
  await expect(back).toHaveCSS("color", colours.violet);
  await expect(back).toHaveCSS("text-decoration-line", "underline");
  const rows = page.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  const events = ["Signed in", "Wrong password", "Signed out", "Signed in"];
  for (const [i, event] of events.entries()) {
    await expect(rows.nth(i).getByText(event, { exact: true })).toHaveCSS("font-weight", "600");
    await expect(rows.nth(i)).toContainText(`${ip} · Chrome on macOS`);
    // The London time it happened, in the last few minutes, at the far right of the line.
    const time = rows.nth(i).locator("time");
    const at = new Date((await time.getAttribute("datetime"))!);
    expect(Date.now() - at.getTime()).toBeLessThan(5 * 60_000);
    const inLondon = { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
    await expect(time).toHaveText(new Intl.DateTimeFormat("en-GB", inLondon).format(at));
    const [row, right] = await Promise.all([rows.nth(i).boundingBox(), time.boundingBox()]);
    expect(row!.x + row!.width - (right!.x + right!.width)).toBeLessThan(30);
  }
  await expect(page.getByRole("list")).toHaveCSS("background-color", "rgb(255, 255, 255)");

  await back.click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expectInboxOf(page, "Smoke Test Co");
});

test("one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins", { tag: ["@TC-447", "@TC-448", "@TC-449", "@TC-451", "@TC-452", "@TC-453", "@TC-454"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(120_000);
  await useOwnIp(page);
  const email = `twice-${Date.now()}@example.com`;
  const passwords = ["first-password-1", "second-password-2"];
  const first = await signUp(page, email, passwords[0]);
  const firstLink = await linkFor(email);
  await verify(page, firstLink);
  expect(new URL(page.url()).origin).toBe(site(first));

  // The same email again, now that its login is verified, in a browser in New York: a sign-up like any other.
  const newYork = await otherBrowser(browser, { timezoneId: "America/New_York" });
  const second = await signUp(newYork, email, passwords[1]);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(newYork, await linkFor(email));
  expect(new URL(newYork.url()).origin).toBe(site(second));
  const mails = (await readCapturedEmails()).filter((m) => m.to === email).map((m) => m.subject);
  expect(mails).toEqual(["Confirm your email address", "Confirm your email address"]);

  // Each helpdesk takes its own password and refuses the other's.
  const visitor = await otherBrowser(browser);
  for (const [subdomain, own, other] of [[first, passwords[0], passwords[1]], [second, passwords[1], passwords[0]]]) {
    await visitor.goto(`${site(subdomain)}/sign-in`);
    await expectSignInRefused(visitor, email, other);
    await signIn(visitor, email, own);
    await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
  }

  // Signed in at both, signing out of the second leaves the first signed in.
  await signOutFromInbox(visitor);
  await expect(visitor).toHaveURL(`${site(second)}/sign-in`);
  await visitor.goto(`${site(first)}/inbox`);
  await expectInboxOf(visitor, "Smoke Test Co");

  // Each lists only its own sign-ins, in its own timezone.
  for (const [at, subdomain, events, timezone] of [
    [page, first, ["Signed in", "Wrong password", "Signed in"], "Europe/London"],
    [newYork, second, ["Signed out", "Signed in", "Wrong password", "Signed in"], "America/New_York"],
  ] as [Page, string, string[], string][]) {
    await at.goto(`${site(subdomain)}/recent-sign-ins`);
    await expectSignInLines(at, events);
    await expect(at.getByText(`Times are in ${timezone}.`)).toBeVisible();
    const newest = at.locator("time").first();
    const clock = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    await expect(newest).toHaveText(new RegExp(`, ${clock.format(new Date((await newest.getAttribute("datetime"))!))}$`));
  }

  // A lock at the second leaves the first open.
  const later = await otherBrowser(browser);
  await later.goto(`${site(second)}/sign-in`);
  await lockAccount(later, email);
  await later.goto(`${site(first)}/sign-in`);
  await signIn(later, email, passwords[0]);
  await expect(later).toHaveURL(`${site(first)}/inbox`);

  // So does a reset there: the first keeps its password, and the browsers signed in at it.
  await askForReset(later, second, email);
  await later.goto(await resetLinkFor(email));
  await later.getByLabel("New password").fill(newPassword);
  await later.getByRole("button", { name: "Set new password" }).click();
  await expect(later).toHaveURL(`${site(second)}/inbox`);
  await later.goto(`${site(first)}/inbox`);
  await expectInboxOf(later, "Smoke Test Co");
  await signOutFromInbox(later);
  await expect(later).toHaveURL(`${site(first)}/sign-in`);
  await signIn(later, email, passwords[0]);
  await expect(later).toHaveURL(`${site(first)}/inbox`);
});

test("the sign-in pages and your recent sign-ins follow the device's dark mode, and the keyboard alone signs in and out", { tag: ["@TC-457", "@TC-458"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const email = `keys-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  await page.emulateMedia({ colorScheme: "dark" });
  const main = page.getByRole("main");
  await page.goto("/sign-in");
  await expect(main.getByLabel("Subdomain").locator("..")).toHaveCSS("border-top-color", darkColours.fieldEdge);
  await expect(main.getByText("Subdomain", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(main.getByText("New here?")).toHaveCSS("color", darkColours.grey);
  await expect(main.getByRole("button")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expectDark(page);
  await page.goto(`${site(subdomain)}/sign-in`);
  for (const label of ["Email", "Password"]) {
    await expect(main.getByLabel(label)).toHaveCSS("border-top-color", darkColours.fieldEdge);
    await expect(main.getByText(label, { exact: true })).toHaveCSS("color", darkColours.ink);
  }
  await expect(main.getByText("New here?")).toHaveCSS("color", darkColours.grey);
  await expect(main.getByRole("button")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expectDark(page);
  await page.goto(`${site(`nobody-${Date.now()}`)}/inbox`);
  // The address leads on to this page: wait for it, as nothing can be measured on the way.
  await expect(main.getByRole("heading", { name: "There's no helpdesk at this address" })).toBeVisible();
  await expectDark(page, null);
  await page.goto(`${site(subdomain)}/recent-sign-ins`);
  await expect(page.getByRole("heading", { name: "Your recent sign-ins" })).toHaveCSS("color", darkColours.ink);
  await expect(page.getByRole("list")).toHaveCSS("background-color", darkColours.card);
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(page.getByText("Signed in", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(page.locator("time")).toHaveCSS("color", darkColours.grey);
  await expect(page.getByRole("link", { name: "Back to inbox" })).toHaveCSS("color", darkColours.violetText);

  // From here on with the keyboard only, signed out.
  await page.emulateMedia({ colorScheme: "light" });
  await openHere(page, "/inbox");
  await signOutFromInbox(page);
  await expectSignInPage(page);
  /** Tab goes to each of these in turn, and one thing shows that it has the focus. */
  const tabThrough = async (...stops: Locator[]) => {
    for (const stop of stops) {
      await page.keyboard.press("Tab");
      await expect(stop).toBeFocused();
      await expectOneFocusOutline(page);
    }
  };
  const back = async (stops: number) => {
    for (let i = 0; i < stops; i++) await page.keyboard.press("Shift+Tab");
  };
  const create = main.getByRole("link", { name: "Create a helpdesk" });

  await page.goto("/sign-in");
  // On screen, not only sent: until React shows the form, Tab has nowhere to go.
  await expect(main.getByLabel("Subdomain")).toBeVisible();
  await tabThrough(main.getByLabel("Subdomain"), main.getByRole("link", { name: "Forgot your subdomain?" }), main.getByRole("button", { name: "Continue" }), create);
  await back(3);
  await expect(main.getByLabel("Subdomain")).toBeFocused();
  await page.keyboard.type(subdomain);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(main.getByLabel("Email")).toBeVisible();
  await tabThrough(
    main.getByLabel("Email"),
    main.getByLabel("Password"),
    main.getByRole("button", { name: "Sign in" }),
    main.getByRole("link", { name: "Forgot password?" }),
    create,
  );
  await back(4);
  await expect(main.getByLabel("Email")).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(password);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();

  const avatar = page.getByRole("button", { name: /^Your account: / });
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(avatar).toBeFocused({ timeout: 200 });
  }).toPass({ timeout: 20_000, intervals: [0] });
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
  const signOut = page.getByRole("menuitem", { name: "Sign out" });
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(signOut).toBeFocused({ timeout: 200 });
  }).toPass({ timeout: 10_000, intervals: [0] });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${site(subdomain)}/sign-in`);
  await expectSignInPage(page);
});
