// Customers' logins at a business's subdomain (#479), drawn at 390 px first.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { expectFits, expectRedMessage, expectRefused, linkFor, linkIn, otherBrowser, signUp, site, verify } from "./helpers";

const phone = { viewport: { width: 390, height: 844 } };
const customerPassword = "customers-horse-1";

/** The menu of the customer who is signed in, at the top right. */
const menuOf = (page: Page, name: string) => page.getByRole("button", { name: `Your menu: ${name}` });
const signInLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Sign in" });

/** Signs up a business, whose owner is left at the inbox. */
async function business(page: Page) {
  const email = `owner-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, subdomain };
}

/** Fills in the customer sign-up that is open. */
async function fillIn(page: Page, { firstName, surname, email, password = customerPassword }: { firstName: string; surname: string; email: string; password?: string }) {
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
  const { subdomain } = await business(page);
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
  await fillIn(customer, { firstName: "Tom", surname: "Baker", email, password: "password1234" });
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

  // The link made the login, so it is used up.
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1, name: "This link no longer works" })).toBeVisible();
  await customer.getByRole("main").getByRole("link", { name: "Sign up" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/sign-up`);
});

test("one browser signed in as staff and as a customer stays signed in as staff when the customer signs out", { tag: "@TC-479-02" }, async ({ page }: { page: Page }) => {
  test.setTimeout(60_000);
  // The same email for both, with a password for each.
  const { email, subdomain } = await business(page);
  await page.goto(`${site(subdomain)}/portal/sign-up`);
  await fillIn(page, { firstName: "Priya", surname: "Shah", email });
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
