// Customers' logins at a business's subdomain (#479), drawn at 390 px first.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { askForLogin, customerLinkFor, customerPassword, customerResetLinkFor, fillInSignUp, menuOf, phone, signInLink, submitSignUp } from "./customer-login";
import { startHelpdesk } from "./fresh-helpdesk";
import { colours, emailsTo, expectAboveEmail, expectFits, expectRedMessage, expectRefused, linkIn, otherBrowser, signIn, signOutFromInbox, site } from "./helpers";

test("a customer signs up, is signed in by the emailed link, and signs out", { tag: "@TC-479-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-logins", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  await customer.goto(`${site(subdomain)}/portal/sign-up`);
  await expect(customer).toHaveTitle("Sign up · Smoke Test Co");
  await expect(customer.getByText("Create a login to see your requests to Smoke Test Co Support and reply to them.")).toBeVisible();
  await expect(signInLink(customer)).toHaveCount(0);

  // Every empty field is refused, and then a leaked password, with what was typed kept.
  await submitSignUp(customer);
  await expectRefused(customer, "First name", "Enter your first name");
  await expectRedMessage(customer, "Surname", "Enter your surname");
  await expectRedMessage(customer, "Email", "Enter a valid email address");
  await expectRedMessage(customer, "Password", "Use at least 10 characters");
  await expect(customer.getByText("Tick the box to show you're not a robot")).toBeVisible();
  await expectFits(customer);
  await fillInSignUp(customer, { firstName: "Tom", surname: "Baker", email, password: "password1234" });
  await submitSignUp(customer);
  await expectRefused(customer, "Password", "This password has appeared in a data breach. Choose a different password");
  await expect(customer.getByRole("main").getByLabel("First name")).toHaveValue("Tom");
  await expect(customer.getByRole("main").getByLabel("Email")).toHaveValue(email);

  await customer.getByRole("main").getByLabel("Password").fill(customerPassword);
  await submitSignUp(customer);
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/check-email`);
  await expect(customer.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  await expect(customer.getByText(`We sent a link to ${email}. Open it to finish signing up.`)).toBeVisible();
  await expect(customer.getByText("The link works for 24 hours.")).toBeVisible();
  await expectFits(customer);

  const link = await customerLinkFor(email);
  await customer.goto(link);
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(customer.getByRole("heading", { level: 1, name: "Smoke Test Co" })).toBeVisible();
  await expect(menuOf(customer, "Tom Baker")).toHaveText("TB");
  await expect(signInLink(customer)).toHaveCount(0);

  // On every customer page, until they sign out.
  await customer.getByRole("link", { name: "Contact us" }).click();
  await expect(customer.getByRole("heading", { level: 1, name: "New request" })).toBeVisible();
  await menuOf(customer, "Tom Baker").click();
  await expect(customer.getByRole("banner").getByText(email)).toBeVisible();
  await expectFits(customer);
  await customer.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(signInLink(customer)).toBeVisible();
  await expect(menuOf(customer, "Tom Baker")).toHaveCount(0);

  // Opening the link again signs nobody in: the customers' sign-in page says the address is verified.
  await customer.goto(link);
  await expectVerifiedSignIn(customer, email);
  await expect(signInLink(customer)).toHaveCount(0);

  // A link that never was one.
  await customer.goto(`${site(subdomain)}/portal/confirm?token=nothing`);
  await expect(customer.getByRole("heading", { level: 1, name: "This link no longer works" })).toBeVisible();
  await customer.getByRole("main").getByRole("link", { name: "Sign up" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/sign-up`);
});

/** The customers' sign-in page as the link of a sign-up leads to it in a browser that was not waiting for it. */
async function expectVerifiedSignIn(page: Page, email: string) {
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("status").getByText("Email address verified")).toBeVisible();
  await expect(page.getByRole("main").getByLabel("Email")).toHaveValue(email);
}

test("Sign in on a business's pages opens the customers' sign-in page, which leads agents on to theirs", { tag: "@TC-491-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { email, subdomain } = await startHelpdesk(page, { owner: "customer-way-in", width: 1440 });
  const visitor = await otherBrowser(browser, phone);
  for (const path of ["/contact", "/"]) {
    await visitor.goto(`${site(subdomain)}${path}`);
    await signInLink(visitor).click();
    await expect(visitor).toHaveURL(`${site(subdomain)}/portal/sign-in`);
    await expect(visitor).toHaveTitle("Sign in · Smoke Test Co");
  }

  // An agent goes on to their own page from there, and into the inbox as ever.
  await visitor.getByRole("main").getByRole("link", { name: "Sign in here" }).click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await expect(visitor).toHaveTitle("Sign in · ChatNow");
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
});

test("a customer signs in on a sign-in page of their own", { tag: "@TC-480-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-sign-in", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await menuOf(customer, "Tom Baker").click();
  await customer.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(signInLink(customer)).toBeVisible();

  // From sign-up to sign-in.
  await customer.goto(`${site(subdomain)}/portal/sign-up`);
  await customer.getByRole("main").getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/sign-in`);
  await expect(customer).toHaveTitle("Sign in · Smoke Test Co");
  await expect(customer.getByText("See your requests to Smoke Test Co Support and reply to them.", { exact: true })).toBeVisible();
  await expect(customer.getByRole("link", { name: "Sign up" })).toBeVisible();
  await expect(customer.getByRole("link", { name: "Sign in here" })).toHaveAttribute("href", "/sign-in");
  await expectFits(customer);

  await customer.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await expectRefused(customer, "Email", "Enter your email and password");

  // A wrong password and an address with no login are refused alike; the password goes and the email stays.
  for (const [address, password] of [
    [email, "wrong-password-1"],
    ["nobody@example.com", customerPassword],
  ]) {
    await signIn(customer, address, password);
    await expectRefused(customer, "Password", "Email or password is wrong");
    await expect(customer.getByRole("main").getByLabel("Password")).toHaveValue("");
    await expect(customer.getByRole("main").getByLabel("Email")).toHaveValue(address);
  }

  await signIn(customer, ` ${email.toUpperCase()} `, customerPassword);
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // Signed in, the sign-in and sign-up pages have nothing to offer.
  for (const path of ["/portal/sign-in", "/portal/sign-up"]) {
    await customer.goto(`${site(subdomain)}${path}`);
    await expect(customer).toHaveURL(`${site(subdomain)}/`);
  }
});

test("the link of a sign-up opened in another browser makes the login and signs nobody in", { tag: "@TC-480-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-link", width: 1440 });
  const waiting = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  const link = await askForLogin(waiting, subdomain, { firstName: "Tom", surname: "Baker", email });
  await expect(waiting.getByRole("main").getByRole("link", { name: "Back to sign in" })).toBeVisible();

  const other = await otherBrowser(browser, phone);
  await other.goto(link);
  await expectVerifiedSignIn(other, email);
  await expectFits(other);
  await signIn(other, email, customerPassword);
  await expect(other).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(other, "Tom Baker")).toBeVisible();

  // The browser that signed up is not signed in by the link once it has been used.
  await waiting.goto(link);
  await expectVerifiedSignIn(waiting, email);
});

test("a customer sends the email again after a minute, and only the new link signs them in", { tag: "@TC-486-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // The minute is real: the server counts it too, so the test waits it out.
  test.setTimeout(150_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-again", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  const firstLink = await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email });

  const again = customer.getByRole("button", { name: "Send the email again" });
  await expect(customer.getByText("The link works for 24 hours.")).toBeVisible();
  await expect(again).toHaveCount(0);
  await expect(again).toBeVisible({ timeout: 75_000 });
  await expectFits(customer);
  await again.click();
  const sent = customer.getByRole("status").filter({ hasText: "We sent a new link" });
  await expect(sent).toHaveText("We sent a new link. Earlier links no longer work.");
  await expect(sent).toHaveCSS("color", colours.green);
  await expect(again).toHaveCount(0);
  await expectFits(customer);
  // Reloading doesn't get round the minute.
  await customer.reload();
  await expect(customer.getByText(`We sent a link to ${email}. Open it to finish signing up.`)).toBeVisible();
  await expect(again).toHaveCount(0);

  const confirmEmails = async () => (await emailsTo(email)).filter(({ subject }) => subject === "Confirm your email address for Smoke Test Co Support");
  await expect.poll(async () => (await confirmEmails()).length).toBe(2);
  await customer.goto(firstLink);
  await expect(customer.getByRole("heading", { level: 1, name: "This link no longer works" })).toBeVisible();
  await customer.goto(await customerLinkFor(email));
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
});

test("a fourth sign-up for one address in a day sends nothing, and the page says why", { tag: "@TC-486-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-three", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  const most = customer.getByRole("status").filter({ hasText: "3 emails" });
  for (let i = 1; i <= 4; i++) {
    await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email });
    // The third email is the last, and from then on the page says so.
    await expect(most).toHaveCount(i < 3 ? 0 : 1);
    await expect.poll(async () => (await emailsTo(email)).length).toBe(Math.min(i, 3));
  }
  await expect(most).toHaveText("We've sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder.");
  await expect(customer.getByText(`We sent a link to ${email}. Open it to finish signing up.`)).toBeVisible();
  await expect(customer.getByRole("button", { name: "Send the email again" })).toHaveCount(0);
  await expectFits(customer);
  // Time for a fourth to arrive, if there were one.
  await customer.waitForTimeout(2_000);
  expect(await emailsTo(email)).toHaveLength(3);

  // By the page's links, with no page load between, as that keeps the card of the last sign-up in the browser.
  await customer.getByRole("link", { name: "Back to sign in" }).click();
  await customer.getByRole("main").getByRole("link", { name: "Sign up" }).click();
  const other = `ann-${Date.now()}@example.com`;
  await fillInSignUp(customer, { firstName: "Ann", surname: "Cole", email: other, password: customerPassword });
  await submitSignUp(customer);
  await expect(customer.getByText(`We sent a link to ${other}. Open it to finish signing up.`)).toBeVisible();
  await expect(most).toHaveCount(0);
  await expect(customer.getByRole("button", { name: "Send the email again" })).toHaveCount(0);
});

test("signing up with an address that has a login shows the same page, and the email leads to the sign-in page", { tag: "@TC-489-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-exists", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  const other = await otherBrowser(browser, phone);
  await other.goto(`${site(subdomain)}/portal/sign-up`);
  await fillInSignUp(other, { firstName: "Mallory", surname: "Moss", email, password: "another-horse-2" });
  await submitSignUp(other);
  await expect(other).toHaveURL(`${site(subdomain)}/portal/check-email`);
  await expect(other.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  await expect(other.getByText(`We sent a link to ${email}. Open it to finish signing up.`)).toBeVisible();
  await expect(other.getByText("The link works for 24 hours.")).toBeVisible();
  await expectFits(other);

  // One email each time, the second without a link that makes a login.
  await expect.poll(async () => (await emailsTo(email)).map(({ subject }) => subject)).toEqual([
    "Confirm your email address for Smoke Test Co Support",
    "You already have a login for Smoke Test Co Support",
  ]);
  const mail = (await emailsTo(email))[1];
  expect(mail.text).toContain(`\n${site(subdomain)}/portal/forgot-password\n`);
  await other.goto(linkIn(mail));
  await expect(other).toHaveURL(`${site(subdomain)}/portal/sign-in`);
  await expect(other.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();

  // The login is as it was: its own password signs in, the one just typed leads back to "Check your email" (#490), and the first browser still is.
  await signIn(other, email, "another-horse-2");
  await expect(other).toHaveURL(`${site(subdomain)}/portal/check-email`);
  await other.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(other, email, customerPassword);
  await expect(menuOf(other, "Tom Baker")).toBeVisible();
  await customer.reload();
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
});

test("a customer who signs in before opening their sign-up link is brought to Check your email, and the link signs them in there", { tag: "@TC-490-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-unconfirmed", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const laptop = await otherBrowser(browser, phone);
  const link = await askForLogin(laptop, subdomain, { firstName: "Tom", surname: "Baker", email });
  await laptop.close();

  const customer = await otherBrowser(browser, phone);
  await customer.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(customer, email, "wrong-password-1");
  await expectRefused(customer, "Password", "Email or password is wrong");
  await signIn(customer, email, customerPassword);
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/check-email`);
  await expect(customer.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  await expect(customer.getByText(`We sent a link to ${email}. Open it to finish signing up.`)).toBeVisible();
  await expectFits(customer);

  // In this browser the link signs them in, as in the one that signed up.
  await customer.goto(link);
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
});

test("twenty failed customer sign-ins from one IP address refuse the next, but not other addresses", { tag: "@TC-484-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // Twenty sign-ins, one after another.
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-ip-limit", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const first = await otherBrowser(browser, phone);
  await first.goto(await askForLogin(first, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(first, "Tom Baker")).toBeVisible();

  // Each of these browsers has an IP address of its own, so no other test is shut out.
  const attacker = await otherBrowser(browser, phone);
  await attacker.goto(`${site(subdomain)}/portal/sign-in`);
  for (let i = 1; i <= 20; i++) {
    await signIn(attacker, `nobody-${i}@example.com`, "wrong-password-1");
    await expect(attacker.getByRole("main").getByLabel("Password")).toHaveValue("");
    await expectRefused(attacker, "Password", "Email or password is wrong");
  }

  // The 21st, even with the right email and password.
  await signIn(attacker, email, customerPassword);
  const tooMany = attacker.getByRole("alert").filter({ hasText: "too many tries" });
  await expect(tooMany).toHaveText("That's too many tries for now. Try again in 15 minutes.");
  await expect(tooMany).toHaveCSS("color", colours.red);
  await expectAboveEmail(attacker, tooMany);
  await expect(attacker.getByText("Email or password is wrong")).toHaveCount(0);
  await expect(attacker.getByRole("main").getByLabel("Email")).toHaveValue(email);
  await expectFits(attacker);

  const other = await otherBrowser(browser, phone);
  await other.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(other, email, customerPassword);
  await expect(other).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(other, "Tom Baker")).toBeVisible();
});

test("five wrong passwords lock a customer's login, even against the right password, until they choose a new one", { tag: "@TC-485-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-lock", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const first = await otherBrowser(browser, phone);
  await first.goto(await askForLogin(first, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(first, "Tom Baker")).toBeVisible();

  const customer = await otherBrowser(browser, phone);
  await customer.goto(`${site(subdomain)}/portal/sign-in`);
  for (let i = 1; i <= 4; i++) {
    await signIn(customer, email, "wrong-password-1");
    await expect(customer.getByRole("main").getByLabel("Password")).toHaveValue("");
    await expectRefused(customer, "Password", "Email or password is wrong");
  }

  // The fifth, and then the right password.
  const locked = customer.getByRole("alert").filter({ hasText: "This login is locked" });
  for (const password of ["wrong-password-1", customerPassword]) {
    await signIn(customer, email, password);
    await expect(customer.getByRole("main").getByLabel("Password")).toHaveValue("");
    await expect(locked).toHaveText("Too many wrong passwords. This login is locked for 15 minutes.");
    await expect(locked).toHaveCSS("color", colours.red);
    await expectAboveEmail(customer, locked);
    await expect(customer.getByText("Email or password is wrong")).toHaveCount(0);
    await expect(customer.getByRole("main").getByLabel("Email")).toHaveValue(email);
    await expectFits(customer);
  }
  await customer.goto(`${site(subdomain)}/`);
  await expect(signInLink(customer)).toBeVisible();

  // One email, whose button leads to a new password, which ends the lock.
  const lockEmails = async () => (await emailsTo(email)).filter(({ subject }) => subject === "Your login for Smoke Test Co Support was locked");
  await expect.poll(async () => (await lockEmails()).length).toBe(1);
  await customer.goto(linkIn((await lockEmails())[0]));
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/forgot-password`);
  await askForResetLink(customer, email);
  await customer.goto(await customerResetLinkFor(email));
  await chooseNewPassword(customer, "customers-new-horse-2");
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  const again = await otherBrowser(browser, phone);
  await again.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(again, email, "customers-new-horse-2");
  await expect(menuOf(again, "Tom Baker")).toBeVisible();
  // The reset's email came after the try during the lock, which sent none.
  expect(await lockEmails()).toHaveLength(1);
});

/** Asks for a link to choose a new password, on the page that is open. */
async function askForResetLink(page: Page, email: string) {
  await page.getByRole("main").getByLabel("Email").fill(email);
  await page.getByRole("main").getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("status").getByText("If a login exists for that email, we've sent a link. The link works for 60 minutes.")).toBeVisible();
}

/** Chooses a new password on the page that an emailed link opened. */
async function chooseNewPassword(page: Page, password: string) {
  await page.getByRole("main").getByLabel("New password").fill(password);
  await page.getByRole("main").getByRole("button", { name: "Set new password" }).click();
}

test("a customer who forgot their password chooses a new one and is signed in", { tag: "@TC-483-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-reset", width: 1440 });
  // Their laptop, which stays signed in until the password changes.
  const laptop = await otherBrowser(browser, { viewport: { width: 1440, height: 900 } });
  const email = `tom-${Date.now()}@example.com`;
  await laptop.goto(await askForLogin(laptop, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(laptop, "Tom Baker")).toBeVisible();

  const customer = await otherBrowser(browser, phone);
  await customer.goto(`${site(subdomain)}/portal/sign-in`);
  await customer.getByRole("main").getByRole("link", { name: "Forgot password?" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/forgot-password`);
  await expect(customer).toHaveTitle("Forgot password · Smoke Test Co");
  await expect(customer.getByText("Enter your email and we'll send you a link to choose a new password.")).toBeVisible();
  await expect(customer.getByRole("main").getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/portal/sign-in");
  await customer.getByRole("main").getByRole("button", { name: "Send link" }).click();
  await expectRefused(customer, "Email", "Enter a valid email address");
  // Nobody's address, then theirs: the same answer.
  await askForResetLink(customer, "nobody@example.com");
  await expectFits(customer);
  await customer.reload();
  await askForResetLink(customer, email);

  await customer.goto(await customerResetLinkFor(email));
  await expect(customer).toHaveTitle("Choose a new password · Smoke Test Co");
  await expect(customer.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
  await chooseNewPassword(customer, "short");
  await expectRefused(customer, "New password", "Use at least 10 characters");
  await expectFits(customer);
  await chooseNewPassword(customer, "password1234");
  await expectRefused(customer, "New password", "This password has appeared in a data breach. Choose a different password");
  await chooseNewPassword(customer, "customers-new-horse-2");
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // The laptop is signed out, and only the new password works there.
  await laptop.reload();
  await expect(signInLink(laptop)).toBeVisible();
  await laptop.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(laptop, email, customerPassword);
  await expectRefused(laptop, "Password", "Email or password is wrong");
  await signIn(laptop, email, "customers-new-horse-2");
  await expect(menuOf(laptop, "Tom Baker")).toBeVisible();
});

test("a sixth press of Forgot password in an hour from one IP address is refused, on the customer page and on the staff page apart", { tag: "@TC-555-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // Twelve presses, one after another.
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "forgot-ip-limit", width: 1440 });
  // This browser has an IP address of its own, so no other test is shut out. Nobody at this helpdesk has these emails.
  const visitor = await otherBrowser(browser, phone);
  const main = visitor.getByRole("main");
  const typeAndSend = async (email: string) => {
    await main.getByLabel("Email").fill(email);
    await main.getByRole("button", { name: "Send link" }).click();
  };
  const expectTooMany = async (email: string) => {
    const tooMany = visitor.getByRole("alert").filter({ hasText: "too many tries" });
    await expect(tooMany).toHaveText("That's too many tries for now. Try again in an hour.");
    await expect(tooMany).toHaveCSS("color", colours.red);
    await expectAboveEmail(visitor, tooMany);
    await expect(main.getByLabel("Email")).toHaveValue(email);
    await expect(main.getByText(/we've sent a link/)).toHaveCount(0);
    await expectFits(visitor);
  };

  for (let i = 1; i <= 5; i++) {
    await visitor.goto(`${site(subdomain)}/portal/forgot-password`);
    await askForResetLink(visitor, `nobody-${i}@example.com`);
  }
  await typeAndSend("nobody-6@example.com");
  await expectTooMany("nobody-6@example.com");

  // The staff page has a count of its own.
  for (let i = 1; i <= 5; i++) {
    await visitor.goto(`${site(subdomain)}/forgot-password`);
    await typeAndSend(`nobody-${i}@example.com`);
    await expect(main.getByText("If an account exists for that email, we've sent a link.")).toBeVisible();
  }
  await visitor.goto(`${site(subdomain)}/forgot-password`);
  await typeAndSend("nobody-6@example.com");
  await expectTooMany("nobody-6@example.com");

  // Another address isn't refused.
  const other = await otherBrowser(browser, phone);
  await other.goto(`${site(subdomain)}/portal/forgot-password`);
  await askForResetLink(other, "nobody@example.com");
});

test("a link to choose a new password that no longer works offers a new one", { tag: "@TC-483-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startHelpdesk(page, { owner: "customer-dead-link", width: 1440 });
  const customer = await otherBrowser(browser, phone);
  const email = `tom-${Date.now()}@example.com`;
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  await customer.goto(`${site(subdomain)}/portal/forgot-password`);
  await askForResetLink(customer, email);
  const link = await customerResetLinkFor(email);

  // Open twice, and used in one of them: the other can't set a password any more.
  const other = await otherBrowser(browser, phone);
  for (const opened of [customer, other]) await opened.goto(link);
  await chooseNewPassword(customer, "customers-new-horse-2");
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await chooseNewPassword(other, "customers-new-horse-3");
  await expectDeadLink(other);
  await expectFits(other);

  // Opened again, and one that never was a link.
  for (const address of [link, `${site(subdomain)}/portal/reset-password?token=nothing`]) {
    await other.goto(address);
    await expectDeadLink(other);
  }
  await other.getByRole("main").getByRole("link", { name: "Send a new link" }).click();
  await expect(other).toHaveURL(`${site(subdomain)}/portal/forgot-password`);
});

async function expectDeadLink(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "This link no longer works" })).toBeVisible();
  await expect(page.getByText("This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
}

test("signing out as staff or as a customer leaves the other signed in", { tag: "@TC-480-03" }, async ({ page }: { page: Page }) => {
  test.setTimeout(60_000);
  // The same email for both, with a password for each.
  const { email, subdomain } = await startHelpdesk(page, { owner: "customer-beside", width: 1440 });
  await signOutFromInbox(page);
  const link = await askForLogin(page, subdomain, { firstName: "Priya", surname: "Shah", email });
  await page.goto(link);
  await expect(menuOf(page, "Priya Shah")).toBeVisible();

  // Staff, through their own page, in the same browser.
  await page.getByRole("link", { name: "Contact us" }).click();
  await page.goto(`${site(subdomain)}/sign-in`);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await signOutFromInbox(page);
  await page.goto(`${site(subdomain)}/contact`);
  await expect(menuOf(page, "Priya Shah")).toBeVisible();

  // Both again, the customer through theirs, and then the customer signs out.
  await menuOf(page, "Priya Shah").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.goto(`${site(subdomain)}/sign-in`);
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await page.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(page, email, customerPassword);
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await page.goto(`${site(subdomain)}/contact`);
  await menuOf(page, "Priya Shah").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
});

test("one browser signed in as staff and as a customer stays signed in as staff when the customer signs out", { tag: "@TC-479-02" }, async ({ page }: { page: Page }) => {
  test.setTimeout(60_000);
  // The same email for both, with a password for each.
  const { email, subdomain } = await startHelpdesk(page, { owner: "customer-logins", width: 390 });
  await page.goto(`${site(subdomain)}/portal/sign-up`);
  await fillInSignUp(page, { firstName: "Priya", surname: "Shah", email, password: customerPassword });
  await submitSignUp(page);
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();

  // Staff are sent on from the business's page to their inbox, as always.
  await page.goto(await customerLinkFor(email));
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await page.goto(`${site(subdomain)}/contact`);
  await menuOf(page, "Priya Shah").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();

  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await page.goto(`${site(subdomain)}/contact`);
  await expect(signInLink(page)).toBeVisible();
});
