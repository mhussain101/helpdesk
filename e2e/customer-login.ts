// The driver for a customer's login (#518): what a test that starts from a signed-in customer needs. Where a helper goes: docs/test-scripts/README.md.
import { expect, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { linkIn, site } from "./helpers";

export const phone = { viewport: { width: 390, height: 844 } };
export const customerPassword = "customers-horse-1";

/** The menu of the customer who is signed in, at the top right. */
export const menuOf = (page: Page, name: string) => page.getByRole("button", { name: `Your menu: ${name}` });

/** "Sign in" at the top right of a customer page, where nobody is signed in as a customer. */
export const signInLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Sign in" });

/** Fills in the customer sign-up that is open. */
export async function fillInSignUp(page: Page, { firstName, surname, email, password }: { firstName: string; surname: string; email: string; password: string }) {
  const main = page.getByRole("main");
  await main.getByLabel("First name").fill(firstName);
  await main.getByLabel("Surname").fill(surname);
  await main.getByLabel("Email").fill(email);
  await main.getByLabel("Password").fill(password);
  await main.getByRole("checkbox", { name: "I'm not a robot" }).check();
}

export const submitSignUp = (page: Page) => page.getByRole("main").getByRole("button", { name: "Sign up" }).click();

/** The link in the newest email with this subject to a customer, once there is one. */
async function newestLink(email: string, subject: string): Promise<string> {
  const mails = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === subject);
  await expect.poll(async () => (await mails()).length).toBeGreaterThan(0);
  return linkIn((await mails()).at(-1)!);
}

/** The link in the newest email that confirms a customer's address. */
export const customerLinkFor = (email: string) => newestLink(email, "Confirm your email address for Smoke Test Co Support");

/** The link in a customer's newest email to choose a new password. */
export const customerResetLinkFor = (email: string) => newestLink(email, "Choose a new password for Smoke Test Co Support");

/** Signs up in this browser, with customerPassword, which is then waiting for the link, and returns the link. */
export async function askForLogin(page: Page, subdomain: string, names: { firstName: string; surname: string; email: string }): Promise<string> {
  await page.goto(`${site(subdomain)}/portal/sign-up`);
  await fillInSignUp(page, { ...names, password: customerPassword });
  await submitSignUp(page);
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  return customerLinkFor(names.email);
}
