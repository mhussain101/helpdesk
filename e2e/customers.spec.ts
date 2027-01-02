// Customers: adding, editing and asking them for their details. Suspending one: held-and-spam.spec.ts.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { chmodSync } from "node:fs";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";
import {
  addCustomer, colours, customersList, darkColours, emailsTo, expectBusy, expectCountryShown, expectFieldMessage, expectFits, expectNoLightBox, expectNoMessage, expectOneFocusOutline, linkFor, longCustomerName, openHere, openNewCustomer, otherBrowser, saveChanges, signIn, signOutFromInbox, signUp, site, tabTo, title, verify,
} from "./helpers";
import { inbox } from "./inbox-list";
import { customerPanel, ticketOn, time } from "./open-ticket";
import { askForLogin, customerPassword, customerResetLinkFor, menuOf, phone } from "./customer-login";
import { phoneField } from "./phone-field";

const newCustomerSheet = (page: Page) => page.getByRole("dialog", { name: "New customer" });
const sameEmail = "Another customer has that email. Open customer";

/** Signs up an owner, Priya Shah, and opens Customers at 1280 px, which has the sample customer. */
async function startCustomers(page: Page) {
  const email = `customers-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await expect(customersList(page).getByRole("listitem")).toHaveCount(1);
  return { email, subdomain };
}

/** These are on screen from top to bottom. */
async function expectInOrder(...things: Locator[]) {
  let above = -1;
  for (const thing of things) {
    await expect(thing).toBeVisible();
    const { y } = (await thing.boundingBox())!;
    expect(y).toBeGreaterThan(above);
    above = y;
  }
}

/** A row of the list is the open one: light grey, with a violet bar at its left edge. */
async function expectSelected(row: Locator) {
  await expect(row).toHaveAttribute("aria-current", "page");
  await expect(row).toHaveCSS("background-color", colours.selected);
  await expect(row).toHaveCSS("box-shadow", /rgb\(109, 40, 217\) 3px 0px 0px 0px inset/);
}

test("Customers starts with the sample customer, and leaving New customer saves nothing", { tag: ["@TC-801", "@TC-802", "@TC-803"] }, async ({ page }) => {
  await startCustomers(page);
  const list = customersList(page);
  const icon = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" });
  await expect(page).toHaveURL(/\/customers$/);
  await expect(page).toHaveTitle("Customers · ChatNow");
  await expectSelected(icon);
  await expect(icon).toHaveCSS("color", colours.violet);
  await expect(title(page)).toHaveText("Customers");
  await expect(list.getByRole("listitem")).toHaveText([/^Sample customer\s*sample\.customer@example\.com$/]);
  await expectInOrder(title(page), list.getByPlaceholder("Search tickets and customers"), list.getByText("Sample customer", { exact: true }), list.getByText("sample.customer@example.com"), list.getByText("1–1 of 1"));
  for (const name of ["Previous", "Next"]) await expect(list.getByRole("link", { name })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "No customer open" })).toHaveText("No customer open. Choose one from the list.", { useInnerText: true });
  await expect(list.getByRole("button", { name: "New customer" })).toHaveCSS("background-color", colours.violet);

  // The sheet: 480 px from the right edge, over a dimmed page, with the phone on the country the visitor is in.
  const { sheet, email, name, add } = await openNewCustomer(page);
  expect(await sheet.boundingBox()).toEqual({ x: 800, y: 0, width: 480, height: 860 });
  await expect(sheet).toHaveCSS("background-color", colours.card);
  expect(await sheet.evaluate((e) => getComputedStyle(e, "::backdrop").backgroundColor)).toBe("rgba(28, 21, 48, 0.32)");
  const cancel = sheet.getByRole("button", { name: "Cancel" });
  const close = sheet.getByRole("button", { name: "Close" });
  await expectInOrder(sheet.getByRole("heading", { name: "New customer" }), email, name, phoneField(sheet).number, add);
  await expect(sheet.getByRole("group", { name: /^Phone/ }).getByText("Optional")).toBeVisible();
  await expect(sheet.getByText("Optional")).toHaveCount(1);
  await expectCountryShown(sheet, "GB", "+44");
  await page.mouse.move(0, 0);
  await expect(add).toHaveCSS("background-color", colours.violet);
  await expect(cancel).toHaveCSS("border-top-color", colours.violet);
  await expect(cancel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await close.click();

  // Each way out saves nothing, and the next time every field is empty (openNewCustomer).
  for (const leave of [() => cancel.click(), () => page.keyboard.press("Escape"), () => close.click()]) {
    await openNewCustomer(page);
    await email.fill("nobody@example.com");
    await name.fill("Nobody");
    await leave();
    await expect(sheet).toHaveCount(0);
    await expect(list.getByRole("button", { name: "New customer" })).toBeFocused();
  }
  await openNewCustomer(page);

  // Nobody is in the list, also when it is read again, here from France.
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "FR" });
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveText([/^Sample customer/]);
  await expect(list.getByText("1–1 of 1")).toBeVisible();
  await openNewCustomer(page);
  await expectCountryShown(sheet, "FR", "+33");
});

test("New customer refuses each bad field under itself, with the cursor in the first", { tag: ["@TC-804", "@TC-805", "@TC-806", "@TC-807", "@TC-808", "@TC-809", "@TC-810"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startCustomers(page);
  const { sheet, email, name, number, add } = await openNewCustomer(page);
  /** These fields have these messages, and no other has one. The cursor is in the first. */
  const expectOnly = async (...refused: [Locator, string][]) => {
    for (const [field, message] of refused) await expectFieldMessage(field, message);
    await expect(sheet.locator('[aria-invalid="true"]')).toHaveCount(refused.length);
    await expect(refused[0][0]).toBeFocused();
  };
  await add.click();
  await expectOnly([email, "Enter a valid email address"], [name, "Enter a name"]);
  await page.keyboard.type("p");
  await expect(email).toHaveValue("p");

  await email.fill("priya-at-example.com");
  await name.fill("Priya Shah");
  await add.click();
  await expectOnly([email, "Enter a valid email address"]);
  await expect(email).toHaveValue("priya-at-example.com");
  await expect(name).toHaveValue("Priya Shah");

  await email.fill("priya@example.com");
  await name.fill("   ");
  await add.click();
  await expectOnly([name, "Enter a name"]);
  await expect(email).toHaveValue("priya@example.com");

  expect(longCustomerName).toHaveLength(102);
  await name.fill(longCustomerName);
  await add.click();
  await expectOnly([name, "Use 100 characters or fewer"]);
  await expect(email).toHaveValue("priya@example.com");
  await expect(name).toHaveValue(longCustomerName);

  await name.fill("Priya Shah");
  await number.fill("12345");
  await add.click();
  await expectOnly([number, "Enter a valid phone number"]);
  await expect(email).toHaveValue("priya@example.com");
  await expect(name).toHaveValue("Priya Shah");
  await expect(number).toHaveValue("12345");

  // A field's message goes with the first letter typed in it, and the others stay.
  await email.fill("");
  await name.fill("");
  await add.click();
  await expectOnly([email, "Enter a valid email address"], [name, "Enter a name"], [number, "Enter a valid phone number"]);
  await name.pressSequentially("P");
  await expectNoMessage(name, "Enter a name");
  await expectFieldMessage(email, "Enter a valid email address");
  await expectFieldMessage(number, "Enter a valid phone number");
  await number.pressSequentially("6");
  await expectNoMessage(number, "Enter a valid phone number");
  await expectFieldMessage(email, "Enter a valid email address");
  await email.pressSequentially("p");
  await expectNoMessage(email, "Enter a valid email address");
  // Choosing another country changes the phone too.
  await add.click();
  await expectOnly([email, "Enter a valid email address"], [number, "Enter a valid phone number"]);
  await phoneField(sheet).country.selectOption("FR");
  await expectNoMessage(number, "Enter a valid phone number");
  await expectFieldMessage(email, "Enter a valid email address");

  // None of it was saved.
  await page.reload();
  await expect(customersList(page).getByRole("listitem")).toHaveText([/^Sample customer/]);

  // The country chosen stays after a refusal, so the right number is then saved with it.
  await openNewCustomer(page);
  await expectCountryShown(sheet, "GB", "+44");
  await phoneField(sheet).country.selectOption("DE");
  await number.fill("030 1234567");
  await add.click();
  await expectOnly([email, "Enter a valid email address"], [name, "Enter a name"]);
  await expectCountryShown(sheet, "DE", "+49");
  await expect(phoneField(sheet).country).toHaveValue("DE");
  await expect(number).toHaveValue("030 1234567");
  await email.fill("priya@example.com");
  await name.fill("Priya Shah");
  await add.click();
  await expect(title(page)).toHaveText("Priya Shah");
  const priya = page.getByRole("region", { name: "Priya Shah", exact: true });
  await expectCountryShown(priya, "DE", "+49");
  await expect(phoneField(priya).number).toHaveValue("030 1234567");
});

test("a customer is added once, another with the same email is refused, and the list is in order of name", { tag: ["@TC-811", "@TC-812", "@TC-813", "@TC-814", "@TC-815", "@TC-816", "@TC-817"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startCustomers(page);
  const list = customersList(page);
  const rows = list.getByRole("listitem");
  const { sheet, email, name, number, add } = await openNewCustomer(page);
  await email.fill("Priya@Example.com");
  await name.fill("  Priya Shah");
  await number.fill("+44 20 7946 0000");
  await expectBusy(page, "/customers", () => add.click(), "Adding customer");
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  const priyaUrl = page.url();
  const priya = page.getByRole("region", { name: "Priya Shah", exact: true });
  await expect(title(page)).toHaveText("Priya Shah");
  await expect(title(page)).toHaveCount(1);
  await expect(priya.getByRole("button", { name: "priya@example.com", exact: true })).toBeVisible();
  await expect(phoneField(priya).number).toHaveValue("020 7946 0000");
  await expectCountryShown(priya, "GB", "+44");
  await expect(rows).toHaveText([/^Priya Shah/, /^Sample customer/]);
  await page.mouse.move(0, 0);
  await expectSelected(list.getByRole("link", { name: /^Priya Shah/ }));
  await expect(list.getByText("1–2 of 2")).toBeVisible();

  await openNewCustomer(page);
  await email.fill("sam@example.com");
  await name.fill("Sam Lee");
  await add.dblclick();
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText("Sam Lee");
  await expect(rows).toHaveText([/^Priya Shah/, /^Sam Lee/, /^Sample customer/]);
  await expect(list.getByText("1–3 of 3")).toBeVisible();

  // A used email, in any case, is refused with a link that opens that customer.
  await openNewCustomer(page);
  await email.fill("PRIYA@EXAMPLE.COM");
  await name.fill("Someone Else");
  await add.click();
  await expectFieldMessage(email, sameEmail);
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("PRIYA@EXAMPLE.COM");
  await expect(name).toHaveValue("Someone Else");
  const link = sheet.getByRole("link", { name: "Open customer" });
  await expect(link).toHaveCSS("color", colours.violet);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await link.click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(priyaUrl);
  await expect(title(page)).toHaveText("Priya Shah");
  await expect(list.getByText("1–3 of 3")).toBeVisible();

  // The longest name wraps on the page and is cut off in the list.
  const longest = longCustomerName.slice(0, 101);
  await addCustomer(page, "long@example.com", longest);
  expect(await title(page).evaluate((e) => e.scrollWidth <= e.clientWidth && e.clientHeight > 2 * parseFloat(getComputedStyle(e).fontSize))).toBe(true);
  const inList = list.getByText(longest);
  await expect(inList).toHaveCSS("text-overflow", "ellipsis");
  expect(await inList.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  await expectFits(page);

  // By name, whatever its letters' case.
  await addCustomer(page, "zed@example.com", "aaron cole");
  await expect(rows).toHaveText([/^aaron cole/, /^Maximilian/, /^Priya Shah/, /^Sam Lee/, /^Sample customer/]);
  await expect(list.getByText("1–5 of 5")).toBeVisible();

  await list.getByRole("link", { name: /^Priya Shah/ }).click();
  await expect(title(page)).toHaveText("Priya Shah");
  await page.goBack();
  await expect(title(page)).toHaveText("aaron cole");
  await page.reload();
  await expect(title(page)).toHaveText("aaron cole");
  await expectSelected(list.getByRole("link", { name: /^aaron cole/ }));
});

test("staff see whether a customer has a login, on their page and beside their ticket", { tag: "@TC-866" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startCustomers(page);
  const email = `tom-${Date.now()}@example.com`;
  await addCustomer(page, email, "Tom Baker", "020 7946 0000");
  const details = page.getByRole("region", { name: "Details" });
  const login = details.getByRole("group", { name: "Login" });
  const beside = customerPanel(page);
  const hasLogin = /^Has a login since \d{1,2} [A-Z][a-z]{2,3} \d{4}$/;

  // Under Phone, and nothing to type in or to press.
  await expectInOrder(phoneField(details).number, login, saveChanges(details));
  await expect(login.getByText("No login", { exact: true })).toBeVisible();
  await expect(login.locator("input, select, textarea, button, a")).toHaveCount(0);
  const customerPage = page.url();

  await page.getByRole("region", { name: "Tickets" }).getByRole("button", { name: "New ticket" }).click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await sheet.getByLabel("Subject").fill("Where is my parcel?");
  await sheet.getByLabel("Customer's message").fill("Please help.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(title(page)).toHaveText("Where is my parcel?");
  await expectInOrder(beside.getByText("+44 20 7946 0000", { exact: true }), beside.getByText("Login No login", { exact: true }), beside.getByRole("link", { name: "Open customer" }));
  const ticketPage = page.url();

  // Until they open the link in their email, a sign-up is no login.
  const customer = await otherBrowser(browser);
  const link = await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email });
  await page.reload();
  await expect(beside.getByText("Login No login", { exact: true })).toBeVisible();
  await page.goto(customerPage);
  await expect(login.getByText("No login", { exact: true })).toBeVisible();

  await customer.goto(link);
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  await page.reload();
  await expect(login.getByText(hasLogin)).toBeVisible();
  await page.goto(ticketPage);
  await expect(beside.getByText(/^Login Has a login since \d{1,2} [A-Z][a-z]{2,3} \d{4}$/)).toBeVisible();
  await expect(beside.getByText("No login")).toHaveCount(0);
});

test("changing the email address of a customer who has a login ends it, and staff are told before saving", { tag: "@TC-867" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startCustomers(page);
  const [old, changed] = [`tom-${Date.now()}@example.com`, `tom-new-${Date.now()}@example.com`];
  const names = { firstName: "Tom", surname: "Baker" };
  await addCustomer(page, old, "Tom Baker", "020 7946 0000");
  const details = page.getByRole("region", { name: "Details" });
  const email = details.getByLabel("Email");
  const login = details.getByRole("group", { name: "Login" });
  const save = saveChanges(details);
  const told = details.getByText("Tom Baker has a login for this address. If you change it, that login ends and they sign up again with the new address.", { exact: true });

  // Without a login there is nothing to tell.
  await email.fill(changed);
  await expect(login.getByText("No login", { exact: true })).toBeVisible();
  await expect(told).toHaveCount(0);

  const customer = await otherBrowser(browser);
  await customer.goto(await askForLogin(customer, subdomain, { ...names, email: old }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  const forgetful = await otherBrowser(browser);
  await forgetful.goto(`${site(subdomain)}/portal/forgot-password`);
  await forgetful.getByRole("main").getByLabel("Email").fill(old);
  await forgetful.getByRole("main").getByRole("button").click();
  const resetLink = await customerResetLinkFor(old);

  // The login is newer than the page: the first save changes nothing, and tells of it.
  await save.click();
  await expect(told).toBeVisible();
  await expect(login.getByText(/^Has a login since/)).toBeVisible();
  await expect(email).toHaveValue(changed);
  await expect(details.getByText("Changes saved")).toHaveCount(0);
  await expect(page.getByRole("button", { name: old, exact: true })).toBeVisible();
  await page.reload();
  await expect(login.getByText(/^Has a login since/)).toBeVisible();
  await expect(told).toHaveCount(0);

  // Told once the address differs from the saved one, until it is typed back.
  await email.fill(changed);
  await expectInOrder(email, told, phoneField(details).number);
  await email.fill(old);
  await expect(told).toHaveCount(0);

  await email.fill(changed);
  await save.click();
  await expect(details.getByText("Changes saved")).toBeVisible();
  await expect(login.getByText("No login", { exact: true })).toBeVisible();
  await expect(told).toHaveCount(0);
  await expect(details.getByLabel("Name")).toHaveValue("Tom Baker");
  await expect(phoneField(details).number).toHaveValue("020 7946 0000");

  // Signed out, and neither the old password nor the link works.
  await customer.goto(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Tom Baker")).toHaveCount(0);
  await customer.goto(`${site(subdomain)}/portal/sign-in`);
  const main = customer.getByRole("main");
  await main.getByLabel("Email").fill(old);
  await main.getByLabel("Password").fill(customerPassword);
  await main.getByRole("button", { name: "Sign in" }).click();
  await expect(customer.getByText("Email or password is wrong")).toBeVisible();
  await forgetful.goto(resetLink);
  await expect(title(forgetful)).toHaveText("This link no longer works");

  // The new address gives the same customer a login.
  await customer.goto(await askForLogin(customer, subdomain, { ...names, email: changed }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  await page.reload();
  await expect(login.getByText(/^Has a login since/)).toBeVisible();
  await expect(customersList(page).getByRole("listitem")).toHaveCount(2);
});

test("staff sign a customer out everywhere, and the customer signs in again with the same password", { tag: "@TC-868" }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { subdomain } = await startCustomers(page);
  const email = `tom-${Date.now()}@example.com`;
  await addCustomer(page, email, "Tom Baker", "020 7946 0000");
  const details = page.getByRole("region", { name: "Details" });
  const login = details.getByRole("group", { name: "Login" });
  const signOut = details.getByRole("button", { name: "Sign out everywhere" });
  const signedOut = details.getByRole("status").filter({ hasText: "Tom Baker is signed out everywhere" });

  // Without a login there is nobody to sign out.
  await expect(login.getByText("No login", { exact: true })).toBeVisible();
  await expect(signOut).toHaveCount(0);

  const [laptop, mobile] = [await otherBrowser(browser), await otherBrowser(browser, phone)];
  await laptop.goto(await askForLogin(laptop, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(laptop, "Tom Baker")).toBeVisible();
  await mobile.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(mobile, email, customerPassword);
  await expect(menuOf(mobile, "Tom Baker")).toBeVisible();
  const sent = (await emailsTo(email)).length;

  await page.reload();
  await expectInOrder(login, signOut, saveChanges(details));
  await expect(signOut).toHaveCSS("height", "36px");
  await expect(signedOut).toHaveCount(0);
  const since = await login.getByText(/^Has a login since/).innerText();
  await signOut.click();
  await expectInOrder(signedOut, details.getByLabel("Name"), login, signOut);
  await expect(signedOut.getByText("Tom Baker is signed out everywhere", { exact: true })).toHaveCSS("color", colours.green);
  await expect(login.getByText(since, { exact: true })).toBeVisible();

  for (const customer of [laptop, mobile]) {
    await customer.goto(`${site(subdomain)}/`);
    await expect(customer.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(menuOf(customer, "Tom Baker")).toHaveCount(0);
  }

  // The same when they aren't signed in anywhere. On a phone the message comes into view, from under the fields.
  await page.setViewportSize(phone.viewport);
  await page.reload();
  await expect(signedOut).toHaveCount(0);
  await signOut.click();
  await expect(signedOut).toBeInViewport();
  await expectFits(page);

  await laptop.goto(`${site(subdomain)}/portal/sign-in`);
  await signIn(laptop, email, customerPassword);
  await expect(menuOf(laptop, "Tom Baker")).toBeVisible();
  expect(await emailsTo(email)).toHaveLength(sent);
});

test("a customer's page shows who they are, refuses bad details and saves good ones", { tag: ["@TC-818", "@TC-819", "@TC-820", "@TC-821", "@TC-822", "@TC-823", "@TC-824", "@TC-825", "@TC-865"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startCustomers(page);
  await addCustomer(page, "sam@example.com", "Sam Lee");
  await addCustomer(page, "priya@example.com", "Priya Shah", "020 7946 0000");
  const list = customersList(page);
  const priya = page.getByRole("region", { name: "Priya Shah", exact: true });
  const details = page.getByRole("region", { name: "Details" });
  const [name, email] = ["Name", "Email"].map((label) => details.getByLabel(label));
  const { country, number } = phoneField(details);
  const save = saveChanges(details);
  const saved = details.getByRole("status").filter({ hasText: "Changes saved" });
  const [created, updated] = [details.locator("dd time").first(), details.locator("dd time").last()];

  const since = priya.getByText(/^Customer since \d{1,2} [A-Z][a-z]{2,3}$/);
  const newTicket = priya.getByRole("button", { name: "New ticket" });
  await expectInOrder(since, title(page), priya.getByRole("button", { name: "priya@example.com" }), priya.getByRole("heading", { name: "Details" }), name, email, number, details.getByRole("group", { name: "Login" }), save, details.getByText("Created"), details.getByText("Updated"), priya.getByRole("heading", { name: "Tickets" }), priya.getByText("No tickets yet"));
  await expect(name).toHaveValue("Priya Shah");
  await expect(email).toHaveValue("priya@example.com");
  await expect(country).toHaveValue("GB");
  await expect(number).toHaveValue("020 7946 0000");
  await expect(details.getByText("Optional")).toHaveCount(1);
  for (const shown of [created, updated]) await expect(shown).toHaveText(new RegExp(`^${time}$`));
  await page.mouse.move(0, 0);
  await expect(priya.getByRole("button", { name: "Suspend customer" })).toHaveCSS("border-top-color", colours.red);
  await expect(save).toHaveCSS("background-color", colours.violet);
  await expect(newTicket).toHaveCSS("border-top-color", colours.violet);

  await name.fill("");
  await save.click();
  await expectFieldMessage(name, "Enter a name");
  await expect(name).toBeFocused();
  await expect(title(page)).toHaveText("Priya Shah");
  await expect(list.getByRole("link", { name: /^Priya Shah/ })).toBeVisible();

  // Three at once: each under its own field, and nothing typed is lost, the country too.
  await name.fill(longCustomerName);
  await email.fill("priya-at-example.com");
  await country.selectOption("DE");
  await number.fill("12345");
  await save.click();
  await expectFieldMessage(name, "Use 100 characters or fewer");
  await expectFieldMessage(email, "Enter a valid email address");
  await expectFieldMessage(number, "Enter a valid phone number");
  await expect(name).toBeFocused();
  await expect(name).toHaveValue(longCustomerName);
  await expect(email).toHaveValue("priya-at-example.com");
  await expect(number).toHaveValue("12345");
  await expectCountryShown(details, "DE", "+49");

  // Another customer's email, in any case, is refused with a link to them.
  await page.reload();
  await expect(name).toHaveValue("Priya Shah");
  await email.fill("SAM@example.com");
  await save.click();
  await expectFieldMessage(email, sameEmail);
  await expect(email).toBeFocused();
  const link = details.getByRole("link", { name: "Open customer" });
  await expect(link).toHaveCSS("color", colours.violet);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await link.click();
  await expect(title(page)).toHaveText("Sam Lee");
  await list.getByRole("link", { name: /^Priya Shah/ }).click();
  await expect(title(page)).toHaveText("Priya Shah");
  await page.reload();

  // A field's message goes with the first letter typed in it, or another country for the phone, and the others stay.
  await expect(name).toHaveValue("Priya Shah");
  await name.fill("");
  await email.fill("priya-at-example.com");
  await number.fill("12345");
  await save.click();
  await expectFieldMessage(name, "Enter a name");
  await name.pressSequentially("P");
  await expectNoMessage(name, "Enter a name");
  await expectFieldMessage(email, "Enter a valid email address");
  await expectFieldMessage(number, "Enter a valid phone number");
  await country.selectOption("DE");
  await expectNoMessage(number, "Enter a valid phone number");
  await expectFieldMessage(email, "Enter a valid email address");
  // So does the message with a link in it.
  await email.fill("sam@example.com");
  await expectNoMessage(email, "Enter a valid email address");
  await number.fill("");
  await save.click();
  await expectFieldMessage(email, sameEmail);
  await email.press("End");
  await email.pressSequentially("x");
  await expectNoMessage(email, sameEmail);
  await expect(link).toHaveCount(0);
  await page.reload();

  // Her own email in another case is fine. The page and the list follow, and Updated moves.
  await expect(email).toHaveValue("priya@example.com");
  const [createdBefore, updatedBefore] = [(await created.getAttribute("datetime"))!, (await updated.getAttribute("datetime"))!];
  await name.fill("Priya Patel");
  await email.fill("Priya@EXAMPLE.com");
  await country.selectOption("DE");
  await number.fill("030 1234567");
  await expectBusy(page, new URL(page.url()).pathname, () => save.click(), "Saving");
  await expect(saved).toBeVisible();
  await expect(saved).toHaveCSS("color", colours.grey);
  const expectPatel = async () => {
    await expect(title(page)).toHaveText("Priya Patel");
    await expect(list.getByRole("link", { name: /^Priya Patel\s*priya@example\.com$/ })).toBeVisible();
    await expect(name).toHaveValue("Priya Patel");
    await expect(email).toHaveValue("priya@example.com");
    await expect(number).toHaveValue("030 1234567");
    await expectCountryShown(details, "DE", "+49");
  };
  await expectPatel();
  await expect(updated).not.toHaveAttribute("datetime", updatedBefore);
  await expect(created).toHaveAttribute("datetime", createdBefore);
  await page.reload();
  await expectPatel();
  await expect(saved).toHaveCount(0);

  // A cleared phone is removed. Enter saves, as the button does.
  await number.fill("");
  await number.press("Enter");
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Priya Patel");
  await expect(number).toHaveValue("");
  await expectCountryShown(details, "GB", "+44");

  // Saved as it was typed, the cursor stays in the field.
  await name.press("Enter");
  await expect(saved).toBeVisible();
  await expect(name).toBeFocused();
});

test("the email on a customer's page opens a menu, to write to them or copy it", { tag: ["@TC-826", "@TC-828", "@TC-829"] }, async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await startCustomers(page);
  await addCustomer(page, "priya@example.com", "Priya Shah");
  const priya = page.getByRole("region", { name: "Priya Shah", exact: true });
  const address = priya.getByRole("button", { name: "priya@example.com" });
  const menu = priya.getByRole("menu", { name: "priya@example.com" });
  const send = menu.getByRole("menuitem", { name: "Send email" });
  const copy = menu.getByRole("menuitem", { name: "Copy email address" });
  const copied = priya.getByRole("status").filter({ hasText: "Email address copied" });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  await address.click();
  await expect(menu.getByRole("menuitem")).toHaveText(["Send email", "Copy email address"]);
  await expect(menu).toHaveCSS("background-color", colours.card);
  await expectInOrder(address, send, copy);
  await expect(send).toHaveAttribute("href", "mailto:priya@example.com");
  await priya.getByRole("heading", { name: "Tickets" }).click();
  await expect(menu).toHaveCount(0);
  await address.click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await page.evaluate(() => navigator.clipboard.writeText("something else"));
  await address.click();
  await copy.click();
  await expect(copied).toBeVisible();
  await expect(copied).toHaveCSS("color", colours.grey);
  await expect(menu).toHaveCount(0);
  expect(await clipboard()).toBe("priya@example.com");

  // With the keyboard only.
  await page.evaluate(() => navigator.clipboard.writeText("something else"));
  await page.reload();
  await expect(address).toBeVisible();
  await expect(copied).toHaveCount(0);
  await tabTo(address);
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(send).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("ArrowDown");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(address).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("ArrowUp");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(copied).toBeVisible();
  expect(await clipboard()).toBe("priya@example.com");
});

test("a customer isn't found from another helpdesk, nor shown after signing out", { tag: ["@TC-849", "@TC-850", "@TC-851"] }, async ({ page, browser }) => {
  test.setTimeout(60_000);
  await startCustomers(page);
  await addCustomer(page, "priya@example.com", "Priya Patel");
  const priyaUrl = page.url();
  const notFound = async (on: Page) => {
    await expect(on.getByText("This page could not be found.")).toBeVisible();
    await expect(on.getByText("404")).toBeVisible();
    await expect(on.getByText("Priya Patel")).toHaveCount(0);
  };
  await openHere(page, "/customers/00000000-0000-4000-8000-000000000000");
  await notFound(page);

  // The same path at another helpdesk, whose owner is signed in there.
  const other = await otherBrowser(browser);
  const { subdomain } = await startCustomers(other);
  await expect(customersList(other).getByRole("listitem")).toHaveText([/^Sample customer/]);
  await expect(customersList(other).getByText("1–1 of 1")).toBeVisible();
  await other.goto(`${site(subdomain)}${new URL(priyaUrl).pathname}`);
  await notFound(other);
  await other.context().close();

  await page.goto(priyaUrl);
  await expect(title(page)).toHaveText("Priya Patel");
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto(priyaUrl);
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(title(page)).toHaveText("Sign in");
  await expect(page.getByText("Priya Patel")).toHaveCount(0);
});

test("customers fit a phone and a narrow window, and follow the device's dark mode", { tag: ["@TC-852", "@TC-853"] }, async ({ page }) => {
  test.setTimeout(60_000);
  await startCustomers(page);
  await addCustomer(page, "priya@example.com", "Priya Patel");
  const list = customersList(page);
  const priya = page.getByRole("region", { name: "Priya Patel", exact: true });
  const ticketSheet = page.getByRole("dialog", { name: "New ticket" });
  await priya.getByRole("button", { name: "New ticket" }).click();
  const longSubject = "My order 1042 has not arrived and the tracking page has said out for delivery since Monday";
  await ticketSheet.getByLabel("Subject").fill(longSubject);
  await ticketSheet.getByLabel("Customer's message").fill("Please help.");
  await ticketSheet.getByRole("button", { name: "Create ticket" }).click();
  const { ticket } = ticketOn(page, longSubject);
  await expect(ticket).toBeVisible();
  const ticketUrl = page.url();

  // One thing at a time, as wide as the window: 500 px is as narrow as Chrome goes on a computer, 320 px is DESIGN.md's narrowest.
  for (const width of [500, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    await openHere(page, "/customers");
    const bar = page.getByRole("navigation", { name: "Main" });
    await expect(bar.getByRole("link", { name: "Customers" })).toHaveCSS("color", colours.violet);
    await expect(bar).toHaveText("Inbox Customers More", { useInnerText: true });
    expect((await list.boundingBox())!.width).toBe(width);
    await expectFits(page);
    await list.getByRole("link", { name: /^Priya Patel/ }).click();
    await expect(title(page)).toHaveText("Priya Patel");
    await expect(list).toBeHidden();
    expect((await priya.boundingBox())!.width).toBe(width);
    const tickets = priya.getByRole("region", { name: "Tickets" });
    await expect(tickets.getByRole("table")).toBeHidden();
    await expect(tickets.getByRole("listitem")).toHaveText([new RegExp(`^My order 1042.*#2 · ${time}\\s*New$`)]);
    await expectFits(page);
    await priya.getByRole("link", { name: "Customers" }).click();
    await expect(page).toHaveURL(/\/customers$/);
    const { sheet, add } = await openNewCustomer(page);
    expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width, height: 812 });
    await expectInOrder(add, sheet.getByRole("button", { name: "Cancel" }));
    expect((await add.boundingBox())!.width).toBe(width - 48);
    await expectFits(page);
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
  }

  await page.setViewportSize({ width: 1280, height: 860 });
  await page.emulateMedia({ colorScheme: "dark" });
  await list.getByRole("link", { name: /^Priya Patel/ }).click();
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(title(page)).toHaveCSS("color", darkColours.ink);
  await expect(priya).toHaveCSS("background-color", darkColours.card);
  await expect(priya.getByText(/^Customer since/)).toHaveCSS("color", darkColours.grey);
  await expect(priya.getByLabel("Name")).toHaveCSS("color", darkColours.ink);
  await expect(priya.getByLabel("Name")).toHaveCSS("border-top-color", darkColours.fieldEdge);
  await expect(priya.getByRole("button", { name: "New ticket" })).toHaveCSS("color", darkColours.violetText);
  await expect(list.getByText("Priya Patel", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(list.getByText("priya@example.com")).toHaveCSS("color", darkColours.grey);
  await expectNoLightBox(page);
  const { sheet } = await openNewCustomer(page);
  await expect(sheet).toHaveCSS("background-color", darkColours.card);
  await expect(sheet.getByRole("heading", { name: "New customer" })).toHaveCSS("color", darkColours.ink);
  await expect(sheet.getByRole("button", { name: "Cancel" })).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
  await page.goto(ticketUrl);
  const pane = customerPanel(page);
  await expect(pane).toHaveCSS("background-color", darkColours.card);
  await expect(pane.getByRole("heading", { name: "Priya Patel" })).toHaveCSS("color", darkColours.ink);
  await expect(pane.getByRole("button", { name: "Change customer" })).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
});

test("a customer can be added and changed with the keyboard alone", { tag: "@TC-854" }, async ({ page }) => {
  await startCustomers(page);
  await page.reload();
  const open = customersList(page).getByRole("button", { name: "New customer" });
  await expect(open).toBeVisible();
  await tabTo(open);
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  const sheet = newCustomerSheet(page);
  await expect(sheet.getByLabel("Email")).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.type("nora@example.com");
  await page.keyboard.press("Tab");
  await expect(sheet.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Nora Quinn");
  // The list of countries is invisible, over the flag and code: the outline is round those.
  await page.keyboard.press("Tab");
  await expect(phoneField(sheet).country).toBeFocused();
  await expect(phoneField(sheet).country.locator("+ div")).toHaveCSS("outline-style", "solid");
  await expect(phoneField(sheet).country.locator("+ div")).toHaveCSS("outline-color", colours.violet);
  await page.keyboard.press("Tab");
  await expect(phoneField(sheet).number).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.type("020 7946 0000");
  await page.keyboard.press("Enter");
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText("Nora Quinn");

  const details = page.getByRole("region", { name: "Details" });
  await expect(phoneField(details).number).toHaveValue("020 7946 0000");
  // Tab selects what is in the field, so typing replaces it.
  await tabTo(details.getByLabel("Name"));
  await expectOneFocusOutline(page);
  await page.keyboard.type("Nora Quinn-Lee");
  await page.keyboard.press("Enter");
  await expect(details.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  await expect(title(page)).toHaveText("Nora Quinn-Lee");
});

test("the list shows 50 customers at a time", { tag: "@TC-862" }, async ({ page }) => {
  // Adding 50 is most of it: with the sample customer they make 51.
  test.setTimeout(150_000);
  await startCustomers(page);
  const list = customersList(page);
  const { sheet, email, name } = await openNewCustomer(page);
  for (let i = 1; i <= 50; i++) {
    const nn = String(i).padStart(2, "0");
    if (i > 1) await list.getByRole("button", { name: "New customer" }).click();
    await email.fill(`c${nn}@example.com`);
    await name.fill(`Customer ${nn}`);
    await name.press("Enter");
    await expect(sheet).toHaveCount(0);
    await expect(title(page)).toHaveText(`Customer ${nn}`);
  }

  await openHere(page, "/customers");
  const next = list.getByRole("link", { name: "Next" });
  const previous = list.getByRole("link", { name: "Previous" });
  const expectFirstPage = async () => {
    // Off "Next", whose colour changes under the pointer.
    await page.mouse.move(0, 0);
    await expect(list.getByText("1–50 of 51")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(50);
    await expect(list.getByRole("listitem").first()).toHaveText(/^Customer 01/);
    await expect(list.getByRole("listitem").last()).toHaveText(/^Customer 50/);
    await expect(next).toHaveCSS("border-top-color", colours.violet);
    await expect(previous).toHaveCount(0);
  };
  const expectSecondPage = async () => {
    await expect(list.getByText("51–51 of 51")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveText([/^Sample customer/]);
    await expect(previous).toBeVisible();
    await expect(next).toHaveCount(0);
  };
  await expectFirstPage();
  await next.click();
  await expectSecondPage();
  await list.getByRole("link", { name: /^Sample customer/ }).click();
  await expect(title(page)).toHaveText("Sample customer");
  await expectSecondPage();
  await previous.click();
  await expectFirstPage();
  await expect(title(page)).toHaveText("Sample customer");
});

// Only a customer we have heard from can be asked (#202): this one writes first, by email, and gives no name.
test("staff ask a customer who wrote by email for their details, and the emailed form saves them once", { tag: "@TC-202-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `asker-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const asks = async () => (await readCapturedEmails()).filter((m) => m.to === tom && m.subject.includes("would like your"));
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  await customer.goto("/test-email");
  await customer.getByLabel("From").fill(tom);
  await customer.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await customer.getByLabel("Subject").fill("Where is my parcel");
  await customer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(customer.getByRole("status")).toContainText("Ticket #2 made in Smoke Test Co.");

  // In the ticket's panel: the button with its help. While email is down it says so, and stays.
  await page.reload();
  await inbox(page).getByRole("link", { name: /^Where is my parcel/ }).click();
  const panel = customerPanel(page);
  const button = panel.getByRole("button", { name: "Ask for details" });
  await expect(panel.getByText(`Emails ${tom} a link to add their name and phone number.`)).toBeVisible();
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(1); // the receipt
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await button.click();
    await expect(panel.getByText("The email couldn't be sent. Try again.")).toBeVisible({ timeout: 15_000 });
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await button.dblclick();
  const asked = /^Asked for details on \d{1,2} \w{3,4} \d{4}$/;
  await expect(panel.getByText(asked)).toBeVisible();
  await expect(button).toHaveCount(0);
  const [mail, ...others] = await asks();
  expect(others).toEqual([]);
  expect(mail.subject).toBe("Smoke Test Co Support would like your details");

  // The customer's page says the same. The sample customer has no button.
  await panel.getByRole("link", { name: "Open customer" }).click();
  const theirPage = page.getByRole("region", { name: tom.split("@")[0], exact: true });
  await expect(theirPage.getByText(asked)).toBeVisible();
  await page.getByRole("region", { name: "Customers", exact: true }).getByRole("link", { name: /Sample customer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample customer" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sample customer", exact: true }).getByRole("button", { name: "Ask for details" })).toHaveCount(0);

  // The form, on a narrow phone. Opening it twice is fine; with the keyboard alone, a refusal goes to the first bad field.
  const link = mail.text.match(/https?:\/\/\S+\/details\?\S+/)![0];
  await customer.goto(link);
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Your details");
  await expect(customer).toHaveTitle("Your details · Smoke Test Co");
  await expect(customer.getByText("Smoke Test Co Support asked for these, so they can reach you about your requests.")).toBeVisible();
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const name = customer.getByLabel("Your name");
  const number = phoneField(customer).number;
  await customer.getByRole("button", { name: "Save details" }).focus();
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter your name")).toBeVisible();
  await expect(customer.getByText("Enter a phone number")).toBeVisible();
  await expect(name).toBeFocused();
  // Each message goes once its own field is changed; for the phone, its country counts.
  await customer.keyboard.type("Tom Baker");
  await expectNoMessage(name, "Enter your name");
  await expect(customer.getByText("Enter a phone number")).toBeVisible();
  await phoneField(customer).country.selectOption("DE");
  await expectNoMessage(number, "Enter a phone number");
  await number.focus();
  await customer.keyboard.type("123");
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter a valid phone number")).toBeVisible();
  await expect(name).toHaveValue("Tom Baker");
  await expect(number).toHaveValue("123");
  await expect(number).toBeFocused();
  await expectCountryShown(customer, "DE", "+49");
  await expect(phoneField(customer).country).toHaveValue("DE");
  await number.fill("020 7946 0000");
  await expectNoMessage(number, "Enter a valid phone number");
  await phoneField(customer).country.selectOption("GB");
  await number.press("Enter");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Details saved");
  await expect(customer.getByText("Thanks. Smoke Test Co Support has your details.")).toBeVisible();

  // The link is used up, and shows nothing that was saved.
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
  await expect(customer.getByText("Your details were saved already, or the link is more than 7 days old.")).toBeVisible();
  await expect(customer.getByText("7946")).toHaveCount(0);
  await context.close();

  // Staff see both, and nothing more to ask for.
  await openHere(page, "/inbox");
  await inbox(page).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(panel.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(panel.getByText("+44 20 7946 0000")).toBeVisible();
  await expect(panel.getByText(asked)).toHaveCount(0);
  await expect(button).toHaveCount(0);
});
