// Customers' logins at a business's subdomain (#479), drawn at 390 px first.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { startHelpdesk } from "./fresh-helpdesk";
import { expectFits, expectRedMessage, expectRefused, linkIn, otherBrowser, signIn, signOutFromInbox, site } from "./helpers";

const phone = { viewport: { width: 390, height: 844 } };
const customerPassword = "customers-horse-1";

/** The menu of the customer who is signed in, at the top right. */
const menuOf = (page: Page, name: string) => page.getByRole("button", { name: `Your menu: ${name}` });
const signInLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Sign in" });

/** Fills in the customer sign-up that is open. */
async function fillInSignUp(page: Page, { firstName, surname, email, password = customerPassword }: { firstName: string; surname: string; email: string; password?: string }) {
  const main = page.getByRole("main");
  await main.getByLabel("First name").fill(firstName);
  await main.getByLabel("Surname").fill(surname);
  await main.getByLabel("Email").fill(email);
  await main.getByLabel("Password").fill(password);
  await main.getByRole("checkbox", { name: "I'm not a robot" }).check();
}

const submit = (page: Page) => page.getByRole("main").getByRole("button", { name: "Sign up" }).click();

/** The link in the newest email that confirms a customer's address. */
async function customerLinkFor(email: string): Promise<string> {
  const mails = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Confirm your email address for Smoke Test Co Support");
  await expect.poll(async () => (await mails()).length).toBeGreaterThan(0);
  return linkIn((await mails()).at(-1)!);
}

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
  await submit(customer);
  await expectRefused(customer, "First name", "Enter your first name");
  await expectRedMessage(customer, "Surname", "Enter your surname");
  await expectRedMessage(customer, "Email", "Enter a valid email address");
  await expectRedMessage(customer, "Password", "Use at least 10 characters");
  await expect(customer.getByText("Tick the box to show you're not a robot")).toBeVisible();
  await expectFits(customer);
  await fillInSignUp(customer, { firstName: "Tom", surname: "Baker", email, password: "password1234" });
  await submit(customer);
  await expectRefused(customer, "Password", "This password has appeared in a data breach. Choose a different password");
  await expect(customer.getByRole("main").getByLabel("First name")).toHaveValue("Tom");
  await expect(customer.getByRole("main").getByLabel("Email")).toHaveValue(email);

  await customer.getByRole("main").getByLabel("Password").fill(customerPassword);
  await submit(customer);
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
  await expect(customer.getByRole("heading", { level: 1, name: "Contact Smoke Test Co" })).toBeVisible();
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

/** Signs up in this browser, which is then waiting for the link, and returns the link. */
async function askForLogin(page: Page, subdomain: string, names: { firstName: string; surname: string; email: string }): Promise<string> {
  await page.goto(`${site(subdomain)}/portal/sign-up`);
  await fillInSignUp(page, names);
  await submit(page);
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  return customerLinkFor(names.email);
}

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
  await fillInSignUp(page, { firstName: "Priya", surname: "Shah", email });
  await submit(page);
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
