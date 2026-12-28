// The sign-up promise, clicked through in a real browser:
// sign up → check your email (send it again if needed) → verify → inbox → sign out → sign in → inbox again.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { chmodSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { EMAIL_DIR } from "../src/lib/mailer";

const password = "correct-horse-1";

/** A workspace's own address (#78): each works at its subdomain, locally <subdomain>.localhost:3000. */
const site = (subdomain: string) => `http://${subdomain}.localhost:3000`;

/** Opens a path on the site the page is on now: page.goto("/…") would open the root site (Playwright's baseURL). */
const openHere = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);

/** Signs up a new owner with a fresh subdomain, and returns the subdomain. region: a line of the "Data region" menu, else the one selected (UK). */
async function signUp(page: Page, email: string, withPassword = password, region?: "EU (Frankfurt)" | "UK (London)"): Promise<string> {
  // A fresh address each time: the app and its database outlive a single run.
  const subdomain = `smoke-${Math.random().toString(36).slice(2, 10)}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Create your helpdesk" }).click();
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByLabel("Workspace name").fill("Smoke Test Co");
  await page.getByLabel("Subdomain").fill(subdomain);
  if (region) await page.getByLabel("Data region").selectOption(region);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  return subdomain;
}

/**
 * Text the person can see. Next keeps a page mounted, hidden, after leaving it, and an email field there can still hold
 * the address the new page shows, so a plain getByText may find it twice.
 */
const shown = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

/** The verification link from the email captured for this address. */
async function linkFor(email: string): Promise<string> {
  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email)).toBe(true);
  const mail = (await readCapturedEmails()).filter((m) => m.to === email).at(-1)!;
  return mail.text.match(/https?:\/\/\S+/)![0];
}

/** One region's workspace databases: locally each is a PGlite folder in .data/workspaces (#75), UK's in workspaces-uk (#94). */
function databasesIn(region: "eu" | "uk"): string[] {
  const dir = path.join(process.cwd(), ".data", region === "uk" ? "workspaces-uk" : "workspaces");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

/** Every region's workspace databases. */
const workspaceDatabases = () => [...databasesIn("eu"), ...databasesIn("uk")];

/** A computed style of the element, e.g. "rgb(18, 16, 25)" for a colour. */
const style = (element: Locator, property: "color" | "backgroundColor" | "borderTopColor" | "boxShadow" | "fontFamily") =>
  element.evaluate((e, p) => getComputedStyle(e)[p], property);

/** Opens the avatar menu (#80), where the workspace, "Your details", "Your recent sign-ins" and "Sign out" are: More on a phone. */
async function openAccountMenu(page: Page) {
  // Only one of the two is on screen at a time; the other is hidden from the page.
  await page.getByRole("button", { name: /^Your account: / }).or(page.getByRole("button", { name: "More" })).click();
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
}

/** Signs out from the inbox, through the avatar menu. */
async function signOutFromInbox(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}

/** The inbox is open, in this workspace: its name is in the avatar menu. */
async function expectInboxOf(page: Page, workspace: string) {
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByText(workspace, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
}

async function signIn(page: Page, email: string, withPassword = password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The sample ticket every new workspace starts with (#90): #1, from "Sample customer". */
const sampleSubject = "SAMPLE: Unable to sign in after a password reset";

/** "Reply to a sample ticket" (#90): the sheet the inbox opens once, straight after the owner's onboarding. */
const sampleSheet = (page: Page) => page.getByRole("dialog", { name: "Reply to a sample ticket" });

/** Shuts that sheet with Close at its foot, which changes nothing. */
async function closeSampleSheet(page: Page) {
  await sampleSheet(page).getByRole("button", { name: "Close" }).last().click();
  await expect(sampleSheet(page)).toHaveCount(0);
}

/**
 * Onboarding (#77): the steps a newly verified owner goes through, from the first one, to the inbox. It opens with
 * "Reply to a sample ticket" (#90), which is shut here unless `sample` is "open".
 */
async function onboard(page: Page, sample: "close" | "open" = "close") {
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await page.getByLabel("First name").fill("Priya");
  await page.getByLabel("Surname").fill("Shah");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("radio", { name: "2–5" }).check();
  await page.getByRole("button", { name: "Go to your inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
  if (sample === "close") await closeSampleSheet(page);
}

/** Opens the verification link in the browser that signed up, which signs it in at its subdomain, then onboards. */
async function verify(page: Page, link: string, sample: "close" | "open" = "close") {
  await page.goto(link);
  await onboard(page, sample);
}

/** The phone field shows the country as its flag, really drawn, and its code. */
async function expectCountryShown(on: Page | Locator, country: string, code: string) {
  await expect(on.getByText(code, { exact: true })).toBeVisible();
  const flag = on.locator(`img[src="/flags/${country}.svg"]`);
  await expect(flag).toBeVisible();
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
}

/** The open ticket's toasts (#250), empty when there are none; by role too, which leaves out a page that Next keeps hidden. */
const toastsOn = (page: Page) => page.getByRole("status").and(page.locator("[data-toasts]"));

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

test("a forgotten password can be reset by email, which signs out other browsers and opens the inbox", { tag: "@TC-10-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `reset-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // Signed out on this computer, they forgot the password.
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${site(subdomain)}/sign-in`);
  await other.getByRole("link", { name: "Forgot password?" }).click();
  await expect(other.getByRole("heading", { name: "Forgot password" })).toBeVisible();
  await other.getByLabel("Email").fill(email);
  await other.getByRole("button", { name: "Send link" }).click();
  await expect(other.getByText("If an account exists for that email, we've sent a link.")).toBeVisible();

  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email && m.subject === "Reset your password")).toBe(true);
  const mail = (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Reset your password").at(-1)!;
  const link = mail.text.match(/https?:\/\/\S+/)![0];
  // The link opens the person's own subdomain (#78).
  expect(link.startsWith(`${site(subdomain)}/reset-password?token=`)).toBe(true);

  await other.goto(link);
  await other.getByLabel("New password").fill("short");
  await other.getByRole("button", { name: "Set new password" }).click();
  await expect(other.getByText("Use at least 10 characters")).toBeVisible();
  await other.getByLabel("New password").fill("brand-new-horse-2");
  await other.getByRole("button", { name: "Set new password" }).click();
  await expect(other).toHaveURL(/\/inbox$/);
  await expectInboxOf(other, "Smoke Test Co");

  // The browser that was signed in before the reset is signed out.
  await openHere(page, "/inbox");
  await expect(page).toHaveURL(/\/sign-in$/);

  // The link works once.
  await other.goto(link);
  await expect(other.getByText("This link has expired or has already been used.")).toBeVisible();
  await expect(other.getByRole("link", { name: "Send a new link" })).toHaveAttribute("href", "/forgot-password");
});

test("five wrong passwords lock the account, even against the right password, and offer a reset", { tag: "@TC-11-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `locked-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  const other = await (await browser.newContext()).newPage();
  await other.goto(`${site(subdomain)}/sign-in`);
  await other.getByLabel("Email").fill(email);
  for (let i = 1; i <= 4; i++) {
    await other.getByLabel("Password").fill("wrong-horse-9");
    await other.getByRole("button", { name: "Sign in" }).click();
    // The form empties the password once the attempt is answered; wait for that before the next try.
    await expect(other.getByLabel("Password")).toHaveValue("");
    await expect(other.getByText("Email or password is wrong")).toBeVisible();
  }
  await other.getByLabel("Password").fill("wrong-horse-9");
  await other.getByRole("button", { name: "Sign in" }).click();
  // Found by its text: Next.js adds its own empty role="alert" route announcer.
  const locked = other.getByRole("alert").filter({ hasText: "This account is locked" });
  await expect(locked).toContainText("This account is locked for 15 minutes after too many wrong passwords.");
  await expect(locked.getByRole("link", { name: "Reset your password" })).toHaveAttribute("href", "/forgot-password");

  // Even the right password is refused while locked.
  await signIn(other, email);
  await expect(other.getByLabel("Password")).toHaveValue("");
  await expect(locked).toBeVisible();
  await expect(other).toHaveURL(/\/sign-in$/);

  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email && m.subject === "Your account was locked")).toBe(true);
});

test("twenty failed sign-ins from one IP address refuse the next, but not other addresses", { tag: "@TC-12-01" }, async ({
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

  // Locally the app reads the client's address from x-forwarded-for, so each browser can pose as its own IP.
  // A fresh one each run (in the 198.18.0.0/15 benchmarking range), so earlier runs don't count.
  const randomIp = () => `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const fromIp = async (ip: string) => (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } })).newPage();

  const attacker = await fromIp(randomIp());
  await attacker.goto(`${site(subdomain)}/sign-in`);
  // Addresses with no account, so the per-account lock never comes into it.
  await attacker.getByLabel("Email").fill(`nobody-${Date.now()}@example.com`);
  for (let i = 1; i <= 20; i++) {
    await attacker.getByLabel("Password").fill("wrong-horse-9");
    await attacker.getByRole("button", { name: "Sign in" }).click();
    await expect(attacker.getByLabel("Password")).toHaveValue("");
    await expect(attacker.getByText("Email or password is wrong")).toBeVisible();
  }

  // The 21st, even with a real account's right password, is refused.
  await signIn(attacker, email);
  // Found by its text: Next.js adds its own empty role="alert" route announcer.
  await expect(attacker.getByRole("alert").filter({ hasText: "too many tries" })).toHaveText(
    "That's too many tries for now. Try again in 15 minutes.",
  );
  await expect(attacker).toHaveURL(/\/sign-in$/);

  // Someone at another address signs in as usual.
  const colleague = await fromIp(randomIp());
  await colleague.goto(`${site(subdomain)}/sign-in`);
  await signIn(colleague, email);
  await expect(colleague).toHaveURL(/\/inbox$/);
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

test("the inbox sends signed-out visitors to sign in", { tag: "@TC-0-02" }, async ({ page }) => {
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("each workspace works at its own subdomain, and sign-in on the main site asks which one", { tag: "@TC-78-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const stamp = Date.now();
  const email = `sub-a-${stamp}@example.com`;
  const otherEmail = `sub-b-${stamp}@example.com`;

  // Verifying in the browser that signed up lands it, signed in, at its own subdomain. The one-time hand-over link
  // it passed through is refused anywhere else.
  const subdomain = await signUp(page, email);
  const handovers: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/verify-email/handover")) handovers.push(request.url());
  });
  await verify(page, await linkFor(email));
  expect(new URL(page.url()).origin).toBe(site(subdomain));
  expect(handovers).toHaveLength(1);
  const copied = await (await browser.newContext()).newPage();
  await copied.goto(handovers[0]);
  await expect(copied).toHaveURL(/\/sign-in\?error=invalid-link$/);
  await expect(copied.getByText("That link has expired or is no longer valid.")).toBeVisible();

  // A second workspace, not verified yet: signing in at its subdomain leads to the holding page.
  const second = await (await browser.newContext()).newPage();
  const otherSubdomain = await signUp(second, otherEmail);
  const early = await (await browser.newContext()).newPage();
  await early.goto(`${site(otherSubdomain)}/sign-in`);
  await signIn(early, otherEmail);
  await expect(early.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // The first owner's right password at the second workspace's subdomain gets the wrong-password answer.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`${site(otherSubdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor.getByText("Email or password is wrong")).toBeVisible();
  // And the first owner's session belongs to their own subdomain only.
  await page.goto(`${site(otherSubdomain)}/inbox`);
  await expect(page).toHaveURL(`${site(otherSubdomain)}/sign-in`);

  // Sign in on the main site asks for the subdomain, refusing an unknown or reserved one, then opens its sign-in.
  await visitor.goto("/sign-in");
  const field = visitor.getByLabel("Subdomain");
  for (const name of [`nobody-${stamp}`, "admin"]) {
    await field.fill(name);
    // The message may already show from the last try: wait for this one's answer.
    await Promise.all([
      visitor.waitForResponse((r) => r.request().method() === "POST"),
      visitor.getByRole("button", { name: "Continue" }).click(),
    ]);
    await expect(visitor.getByText("There's no helpdesk at this address")).toBeVisible();
    await expect(field).toHaveValue(name);
  }
  await field.fill(subdomain);
  await visitor.getByRole("button", { name: "Continue" }).click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);

  // Sign-up is on the main site, even when opened from a workspace's sign-in page.
  await visitor.goto(`${site(subdomain)}/sign-up`);
  await expect(visitor).toHaveURL("http://localhost:3000/sign-up");

  // A subdomain no workspace has is a page saying so.
  await visitor.goto(`${site(`nobody-${stamp}`)}/inbox`);
  await expect(visitor.getByRole("heading", { name: "There's no helpdesk at this address" })).toBeVisible();
});

test("a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour", { tag: "@TC-79-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const stamp = Date.now();
  const email = `remind-${stamp}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // A visitor at one fresh IP address (locally the app reads it from x-forwarded-for).
  const ip = `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const visitor = await (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } })).newPage();
  await visitor.goto("/sign-in");
  await visitor.getByRole("link", { name: "Forgot your subdomain?" }).click();
  await expect(visitor.getByRole("heading", { name: "Send reminder" })).toBeVisible();
  const field = visitor.getByLabel("Work email");
  const answer = visitor.getByRole("status").filter({ hasText: "we've sent a reminder" });
  const remind = async (address: string) => {
    await field.fill(address);
    // The answer may already show from the last press: wait for this one's.
    await Promise.all([
      visitor.waitForResponse((r) => r.request().method() === "POST"),
      visitor.getByRole("button", { name: "Remind me" }).click(),
    ]);
  };
  const remindersTo = async (to: string) =>
    (await readCapturedEmails()).filter((m) => m.to === to && m.subject === "Your helpdesk's address");

  // A badly formed email is refused, and isn't counted.
  await remind("not-an-email");
  await expect(visitor.getByText("Enter a valid email address")).toBeVisible();

  // 1: the owner's email is sent its subdomain.
  await remind(email);
  await expect(answer).toHaveText("If that email has a workspace, we've sent a reminder");
  await expect.poll(async () => (await remindersTo(email)).length).toBe(1);
  const [reminder] = await remindersTo(email);
  expect(reminder.text).toContain(`Your subdomain is ${subdomain}`);

  // 2: again within the minute, and 3: an email with no account. The same answer, and nothing is sent.
  const sent = (await readCapturedEmails()).length;
  await remind(email);
  await expect(answer).toBeVisible();
  await remind(`nobody-${stamp}@example.com`);
  await expect(answer).toBeVisible();

  // 4 and 5, then the 6th press from this IP address is refused, known email or not.
  await remind(`nobody-${stamp}-4@example.com`);
  await remind(`nobody-${stamp}-5@example.com`);
  await remind(email);
  await expect(visitor.getByRole("alert").filter({ hasText: "too many tries" })).toHaveText(
    "That's too many tries for now. Try again in an hour.",
  );
  expect((await readCapturedEmails()).length).toBe(sent);

  // The reminder's link opens the subdomain's sign-in page with the email filled in.
  const reader = await (await browser.newContext()).newPage();
  await reader.goto(reminder.text.match(/https?:\/\/\S+/)![0]);
  await expect(reader).toHaveURL(new RegExp(`^${site(subdomain)}/sign-in`));
  await expect(reader.getByLabel("Email")).toHaveValue(email);
  await reader.getByLabel("Password").fill(password);
  await reader.getByRole("button", { name: "Sign in" }).click();
  await expect(reader).toHaveURL(`${site(subdomain)}/inbox`);
});

test("an email with two workspaces asks for a reminder and one email names both", { tag: "@TC-79-03" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `remind-both-${Date.now()}@example.com`;
  const first = await signUp(page, email);
  const firstLink = await linkFor(email);
  await verify(page, firstLink);
  const second = await signUp(page, email);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(page, await linkFor(email));

  // A visitor at one fresh IP address (locally the app reads it from x-forwarded-for).
  const ip = `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const visitor = await (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } })).newPage();
  await visitor.goto("/forgot-subdomain");
  await visitor.getByLabel("Work email").fill(email);
  await visitor.getByRole("button", { name: "Remind me" }).click();
  await expect(visitor.getByRole("status").filter({ hasText: "we've sent a reminder" })).toHaveText(
    "If that email has a workspace, we've sent a reminder",
  );

  // One email, naming both from A to Z, each with its own sign-in link.
  const reminders = async () => (await readCapturedEmails()).filter((m) => m.to === email && /^Your helpdesk/.test(m.subject));
  await expect.poll(async () => (await reminders()).map((m) => m.subject)).toEqual(["Your helpdesks' addresses"]);
  const [reminder] = await reminders();
  expect(reminder.text).toContain("This email address signs in at 2 helpdesks.");
  const inOrder = [first, second].sort();
  const links = reminder.text.match(/https?:\/\/\S+/g)!;
  expect(links.map((link) => new URL(link).origin)).toEqual(inOrder.map(site));
  for (const subdomain of inOrder) expect(reminder.text).toContain(`\n\n${new URL(site(subdomain)).host}\nSign in:\n`);

  // Each link opens its own helpdesk's sign-in page with the email filled in, and signs in there.
  for (const [i, subdomain] of inOrder.entries()) {
    await visitor.goto(links[i]);
    await expect(visitor.getByLabel("Email")).toHaveValue(email);
    await visitor.getByLabel("Password").fill(password);
    await visitor.getByRole("button", { name: "Sign in" }).click();
    await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);
  }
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

test("staff stay signed in after closing the browser", { tag: "@TC-13-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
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

test("the landing page and sign-in show the new look in dark mode, with fonts from our own domain", { tag: "@TC-49-01" }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  const page = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));

  await page.goto("/");
  await expect(page.getByRole("img", { name: "ChatNow" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "ChatNow" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  // The pointer is still where the landing page's "Sign in" link was, which can be over the sign-in button:
  // move it off every control so the colours read are the resting ones, not the hover ones.
  await page.mouse.move(0, 0);
  // The dark values from docs/DESIGN.md: page #121019, card #1C1829 with a #2A2440 edge, button #7C3AED, links #C4B5FD.
  expect(await style(page.locator("body"), "backgroundColor")).toBe("rgb(18, 16, 25)");
  const card = page.locator("form").locator("xpath=..");
  expect(await style(card, "backgroundColor")).toBe("rgb(28, 24, 41)");
  expect(await style(card, "borderTopColor")).toBe("rgb(42, 36, 64)");
  expect(await style(card, "boxShadow")).toBe("none");
  // toHaveCSS retries, so it waits out the button's background-color transition back from hover.
  // On chatnow.help, sign-in asks for the subdomain first (#78).
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCSS("background-color", "rgb(124, 58, 237)");
  expect(await style(page.getByRole("link", { name: "Create a helpdesk" }), "color")).toBe("rgb(196, 181, 253)");

  // Space Grotesk for the page title only, Inter for the rest, both served by the app itself.
  // (next/font may name the families with a hash, e.g. "__Space_Grotesk_1a2b3c".)
  expect(await style(page.getByRole("heading", { level: 1 }), "fontFamily")).toMatch(/^['"]?_*Space[ _]Grotesk/);
  expect(await style(page.getByLabel("Subdomain"), "fontFamily")).toMatch(/^['"]?_*Inter/);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family);
  });
  expect(loaded.join()).toMatch(/Space[ _]Grotesk/);
  expect(loaded.join()).toMatch(/Inter/);
  expect([...hosts]).toEqual(["localhost:3000"]);
});

test("each field on sign-up shows the violet focus ring when reached with Tab, light and dark", { tag: "@TC-49-05" }, async ({ page }) => {
  // docs/DESIGN.md: a 2 px accent-text outline, #6D28D9 in light and #C4B5FD in dark.
  for (const [colorScheme, violet] of [["light", "rgb(109, 40, 217)"], ["dark", "rgb(196, 181, 253)"]] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/sign-up");
    await page.getByRole("heading", { level: 1 }).click();
    for (const name of ["Work email", "Password", "Workspace name", "Subdomain", "Timezone", "Data region"]) {
      const field = page.getByLabel(name, { exact: true });
      // Links and buttons, such as Show password, can come between two fields.
      await expect(async () => {
        await page.keyboard.press("Tab");
        await expect(field).toBeFocused({ timeout: 100 });
      }).toPass();
      // Subdomain's ring is on the box round both the field and ".chatnow.help".
      const ringed = name === "Subdomain" ? field.locator("xpath=..") : field;
      await expect(ringed).toHaveCSS("outline-style", "solid");
      await expect(ringed).toHaveCSS("outline-width", "2px");
      await expect(ringed).toHaveCSS("outline-color", violet);
    }
  }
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

test("the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first", { tag: "@TC-43-01" }, async ({
  browser,
}: {
  browser: Browser;
}) => {
  // A browser with a known address and user-agent (locally the app reads the address from x-forwarded-for).
  const ip = `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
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
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-horse-9");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is wrong")).toBeVisible();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/inbox$/);

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Your recent sign-ins" }).click();
  await expect(page).toHaveURL(/\/recent-sign-ins$/);
  await expect(page.getByRole("heading", { name: "Your recent sign-ins" })).toBeVisible();
  await expect(page.getByText("Times are in Europe/London.")).toBeVisible();
  const rows = page.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  const events = ["Signed in", "Wrong password", "Signed out", "Signed in"];
  for (const [i, event] of events.entries()) {
    await expect(rows.nth(i)).toContainText(event);
    await expect(rows.nth(i)).toContainText(`${ip} · Chrome on macOS`);
    await expect(rows.nth(i).locator("time")).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/);
  }

  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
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

test("the inbox is the app's frame: a rail and avatar menu on a computer, a bottom bar with More on a phone", { tag: "@TC-80-01" }, async ({
  page,
}) => {
  const email = `frame-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  // Onboarding names the owner Priya Shah.
  await verify(page, await linkFor(email));

  // 1280 px: the rail, then the list pane and the main pane side by side.
  const rail = page.getByRole("navigation", { name: "Main" });
  await expect(rail.getByRole("img", { name: "ChatNow" })).toBeVisible();
  // Inbox and Customers, then the owner's Settings (#140).
  await expect(rail.getByRole("link")).toHaveCount(3);
  await expect(rail.getByRole("link", { name: "Customers" })).not.toHaveAttribute("aria-current");
  const inboxLink = rail.getByRole("link", { name: "Inbox" });
  await expect(inboxLink).toHaveAttribute("aria-current", "page");
  await inboxLink.hover();
  await expect(rail.locator("span", { hasText: /^Inbox$/ })).toBeVisible();
  const list = page.getByRole("region", { name: "Inbox" });
  const main = page.getByRole("region", { name: "No ticket open" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(list.getByRole("heading", { level: 1 })).toHaveText("Inbox");
  // The list has the sample ticket (#90), and nothing is open.
  await expect(list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  await expect(main.getByText("No ticket open.")).toBeVisible();
  await expect(main.getByText("Choose one from the list.")).toBeVisible();
  expect((await rail.boundingBox())!.width).toBe(72);
  expect((await list.boundingBox())!.width).toBe(380);
  expect((await main.boundingBox())!.width).toBeGreaterThanOrEqual(460);

  // The avatar shows the initials; its menu opens, moves and closes by keyboard, and focus returns to it.
  const avatar = page.getByRole("button", { name: "Your account: Priya Shah" });
  await expect(avatar).toHaveText("PS");
  await avatar.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Your account" });
  const details = menu.getByRole("menuitem", { name: "Your details" });
  const recent = menu.getByRole("menuitem", { name: "Your recent sign-ins" });
  const signOut = menu.getByRole("menuitem", { name: "Sign out" });
  await expect(details).toBeFocused();
  for (const text of ["Priya Shah", email, "Smoke Test Co", `${subdomain}.localhost`]) {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  await page.keyboard.press("ArrowUp");
  await expect(signOut).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(details).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(avatar).toBeFocused();
  await expect(avatar).toHaveCSS("outline-style", "solid");
  await expect(avatar).toHaveCSS("outline-width", "2px");

  // Your recent sign-ins opens from the menu.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(recent).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/recent-sign-ins$/);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  // Dark mode comes from the tokens: the panes take the dark surface.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(list).toHaveCSS("background-color", "rgb(28, 24, 41)");
  await page.emulateMedia({ colorScheme: "light" });

  // 800 px: one pane beside the rail.
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(rail).toBeVisible();
  await expect(list).toBeVisible();
  await expect(main).toBeHidden();

  // 375 px: no rail, a 64 px bottom bar with Inbox, Customers and More, and More holds the avatar menu's items.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(avatar).toBeHidden();
  const bar = page.getByRole("navigation", { name: "Main" });
  expect((await bar.boundingBox())!.height).toBe(64);
  await expect(bar.getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  await expect(bar.getByRole("link", { name: "Customers" })).toBeVisible();
  await expect(list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  await bar.getByRole("button", { name: "More" }).click();
  for (const text of ["Priya Shah", email, "Smoke Test Co", `${subdomain}.localhost`]) {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(menu.getByRole("menuitem", { name: "Your details" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Your recent sign-ins" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a staff member changes their name and phone in Your details, and the avatar shows them at once", { tag: "@TC-81-01" }, async ({
  page,
}) => {
  const email = `details-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  await signUp(page, email);
  // Onboarding names the owner Priya Shah and skips the phone.
  await verify(page, await linkFor(email));

  // The sheet opens from the avatar menu with the names, no phone, and no email or team size to change.
  const avatar = page.getByRole("button", { name: "Your account: Priya Shah" });
  await avatar.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  const sheet = page.getByRole("dialog", { name: "Your details" });
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(480);
  const firstName = sheet.getByLabel("First name");
  const surname = sheet.getByLabel("Surname");
  const country = sheet.getByLabel("Country");
  const number = sheet.getByLabel("Number");
  await expect(firstName).toBeFocused();
  await expect(firstName).toHaveValue("Priya");
  await expect(surname).toHaveValue("Shah");
  await expect(country).toHaveValue("GB");
  await expect(number).toHaveValue("");
  await expect(sheet.getByRole("textbox")).toHaveCount(3);
  await expect(sheet.getByText(email)).toHaveCount(0);
  await expect(sheet.getByText(/team/i)).toHaveCount(0);

  // Onboarding's rules and words: every bad field is refused, nothing typed is lost, focus goes to the first.
  await firstName.fill("  ");
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Enter your first name")).toBeVisible();
  await expect(sheet.getByText("Enter a valid phone number")).toBeVisible();
  await expect(firstName).toBeFocused();
  await expect(number).toHaveValue("030 1234567");
  await firstName.fill("a".repeat(51));
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Use 50 characters or fewer")).toBeVisible();

  // A good save shuts the sheet, and the avatar and its menu show the new name at once.
  await firstName.fill("Aisha");
  await surname.fill("Khan");
  await number.fill("020 7946 0000");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  const renamed = page.getByRole("button", { name: "Your account: Aisha Khan" });
  await expect(renamed).toHaveText("AK");
  await expect(renamed).toBeFocused();
  await renamed.click();
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
  await expect(page.getByText("Aisha Khan", { exact: true })).toBeVisible();

  // The saved phone opens with its own country; another country's number is saved for that country.
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(number).toHaveValue("020 7946 0000");
  await expect(country).toHaveValue("GB");
  await country.selectOption("DE");
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(country).toHaveValue("DE");
  await expect(number).toHaveValue("030 1234567");
  await expectCountryShown(sheet, "DE", "+49");

  // Cancel and Escape change nothing.
  await surname.fill("Changed");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(renamed).toBeFocused();
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(surname).toHaveValue("Khan");
  await surname.fill("Changed");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(renamed).toHaveText("AK");

  // Clearing the phone removes it; it stays gone after a reload.
  await renamed.click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await number.fill("");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Your account: Aisha Khan" }).click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(number).toHaveValue("");
  await sheet.getByRole("button", { name: "Close" }).click();

  // On a phone it opens from More, full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await expect(firstName).toHaveValue("Aisha");
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "More" })).toBeFocused();
});

test("an owner adds a customer, finds them in the list and opens their page", { tag: "@TC-82-01" }, async ({ page }) => {
  const email = `customers-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  // Customers joins the rail; the list starts with the sample ticket's customer (#90).
  const rail = page.getByRole("navigation", { name: "Main" });
  await rail.getByRole("link", { name: "Customers" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(rail.getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
  const list = page.getByRole("region", { name: "Customers", exact: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Customers");
  await expect(list.getByRole("listitem")).toHaveText([/^Sample customer\s*sample\.customer@example\.com$/]);
  await expect(page.getByRole("region", { name: "No customer open" }).getByText("No customer open.")).toBeVisible();

  // The sheet: 480 px from the right, Email first, the phone on United Kingdom here. Cancel and Escape save nothing.
  const newCustomer = list.getByRole("button", { name: "New customer" });
  await newCustomer.first().click();
  const sheet = page.getByRole("dialog", { name: "New customer" });
  await expect(sheet).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBe(480);
  const emailField = sheet.getByLabel("Email");
  const nameField = sheet.getByLabel("Name");
  const country = sheet.getByLabel("Country");
  const number = sheet.getByLabel("Number");
  await expect(emailField).toBeFocused();
  await expect(country).toHaveValue("GB");
  await expect(sheet.getByText("Optional")).toHaveCount(1); // only the phone
  await emailField.fill("nobody@example.com");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await newCustomer.first().click();
  await expect(emailField).toHaveValue("");
  await emailField.fill("nobody@example.com");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Each bad field is refused under itself, nothing typed is lost, and focus goes to the first.
  await newCustomer.first().click();
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Enter a name")).toBeVisible();
  await nameField.fill("a".repeat(102));
  await number.fill("030 1234567");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Use 100 characters or fewer")).toBeVisible();
  await expect(sheet.getByText("Enter a valid phone number")).toBeVisible();
  await expect(emailField).toBeFocused();
  await expect(nameField).toHaveValue("a".repeat(102));
  await expect(number).toHaveValue("030 1234567");
  await emailField.fill("priya-at-example.com");
  await nameField.fill("Priya Shah");
  await number.fill("020 7946 0000");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Use 100 characters or fewer")).toHaveCount(0);
  await expect(sheet.getByText("Enter a valid phone number")).toHaveCount(0);
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();

  // Added: the sheet shuts, the customer is selected in the list and their page opens.
  await emailField.fill("Priya@Example.com");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  const priyaUrl = page.url();
  const priya = page.getByRole("region", { name: "Priya Shah" });
  await expect(priya.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(priya.getByText(/^Customer since \d{1,2} [A-Z][a-z]{2,3}$/)).toBeVisible();
  await expect(priya.getByText("priya@example.com")).toBeVisible();
  await expect(priya.getByLabel("Country")).toHaveValue("GB");
  await expect(priya.getByLabel("Number")).toHaveValue("020 7946 0000");
  await expect(priya.getByText("No tickets yet")).toBeVisible();
  await expect(list.getByRole("link", { name: /^Priya Shah/ })).toHaveAttribute("aria-current", "page");
  await expect(list.getByText("1–2 of 2")).toBeVisible();
  await expect(list.getByRole("link", { name: "Next" })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Previous" })).toHaveCount(0);

  // The list is sorted by name.
  await list.getByRole("button", { name: "New customer" }).click();
  await emailField.fill("zed@example.com");
  await nameField.fill("Aaron Cole");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aaron Cole");
  await expect(list.getByRole("listitem")).toHaveText([/^Aaron Cole/, /^Priya Shah/, /^Sample customer/]);
  await expect(list.getByText("1–3 of 3")).toBeVisible();

  // A used email, in any case, is refused with a link that opens that customer.
  await list.getByRole("button", { name: "New customer" }).click();
  await emailField.fill("PRIYA@example.com");
  await nameField.fill("Priya Shah");
  await sheet.getByRole("button", { name: "Add customer" }).click();
  await expect(sheet.getByText("Another customer has that email.")).toBeVisible();
  await expect(emailField).toHaveValue("PRIYA@example.com");
  await sheet.getByRole("link", { name: "Open customer" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(priyaUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");

  // A customer this workspace hasn't got isn't found.
  await openHere(page, "/customers/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByText("Priya Shah")).toHaveCount(0);

  // The phone's country starts on the visitor's, from their IP address.
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "FR" });
  await page.goto(priyaUrl);
  await list.getByRole("button", { name: "New customer" }).click();
  await expect(country).toHaveValue("FR");
  await sheet.getByRole("button", { name: "Close" }).click();

  // On a phone the customer's page fills the screen with a "Customers" back link, then the list does; the sheet
  // is full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  const bar = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
  await expect(list).toBeHidden();
  expect((await priya.boundingBox())!.width).toBe(375);
  await priya.getByRole("link", { name: "Customers" }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(list).toBeVisible();
  expect((await list.boundingBox())!.width).toBe(375);
  await list.getByRole("link", { name: /^Priya Shah/ }).click();
  await expect(priya.getByRole("heading", { level: 1 })).toHaveText("Priya Shah");
  await priya.getByRole("link", { name: "Customers" }).click();
  await list.getByRole("button", { name: "New customer" }).click();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
});

test("an owner edits a customer, then emails or copies their address", { tag: "@TC-83-01" }, async ({ page, context }) => {
  const email = `edit-customer-${Date.now()}@example.com`;
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  // Two customers: Sam, then Priya, whose page stays open.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  const list = page.getByRole("region", { name: "Customers", exact: true });
  const sheet = page.getByRole("dialog", { name: "New customer" });
  for (const [address, name, number] of [
    ["sam@example.com", "Sam Lee", ""],
    ["priya@example.com", "Priya Shah", "020 7946 0000"],
  ]) {
    await list.getByRole("button", { name: "New customer" }).first().click();
    await sheet.getByLabel("Email").fill(address);
    await sheet.getByLabel("Name").fill(name);
    await sheet.getByLabel("Number").fill(number);
    await sheet.getByRole("button", { name: "Add customer" }).click();
    await expect(sheet).toHaveCount(0);
    // Their page is open: before that, the next click could find the button on the page being left.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  }
  const priyaUrl = page.url();

  // The form opens with what was saved; a saved phone with its own country. Created and Updated are shown.
  const main = page.getByRole("region", { name: "Priya Shah" });
  const details = main.getByRole("region", { name: "Details" });
  await expect(details.getByLabel("Name")).toHaveValue("Priya Shah");
  await expect(details.getByLabel("Email")).toHaveValue("priya@example.com");
  await expect(details.getByLabel("Country")).toHaveValue("GB");
  await expect(details.getByLabel("Number")).toHaveValue("020 7946 0000");
  await expectCountryShown(details, "GB", "+44");
  await expect(details.getByText("Created")).toBeVisible();
  const updated = details.locator("dd time").last();
  await expect(updated).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/);
  const updatedBefore = await updated.getAttribute("datetime");

  // Another customer's email, in any case, is refused with a link to them.
  await details.getByLabel("Email").fill("SAM@example.com");
  await details.getByRole("button", { name: "Save changes" }).click();
  await expect(details.getByText("Another customer has that email.")).toBeVisible();
  await expect(details.getByLabel("Email")).toBeFocused();
  await expect(details.getByRole("link", { name: "Open customer" })).toHaveAttribute("href", /\/customers\/[0-9a-f-]{36}$/);

  // Their own email in another case is fine. A new name and phone update the page and the list, and move Updated.
  await details.getByLabel("Email").fill("Priya@EXAMPLE.com");
  await details.getByLabel("Name").fill("Priya Patel");
  await details.getByLabel("Country").selectOption("DE");
  await details.getByLabel("Number").fill("030 1234567");
  await details.getByRole("button", { name: "Save changes" }).click();
  const patel = page.getByRole("region", { name: "Priya Patel" });
  await expect(patel.getByRole("heading", { level: 1 })).toHaveText("Priya Patel");
  await expect(patel.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  await expect(patel.getByLabel("Email")).toHaveValue("priya@example.com");
  await expect(list.getByRole("link", { name: /^Priya Patel/ })).toHaveAttribute("aria-current", "page");
  await expect(patel.locator("dd time").last()).not.toHaveAttribute("datetime", updatedBefore!);

  // Opened again, the phone has its own country.
  await page.goto(priyaUrl);
  await expect(patel.getByLabel("Country")).toHaveValue("DE");
  await expect(patel.getByLabel("Number")).toHaveValue("030 1234567");
  await expectCountryShown(patel, "DE", "+49");

  // A cleared name is refused and nothing is saved; a cleared phone is removed.
  await patel.getByLabel("Name").fill("");
  await patel.getByLabel("Number").fill("");
  await patel.getByRole("button", { name: "Save changes" }).click();
  await expect(patel.getByText("Enter a name")).toBeVisible();
  await expect(patel.getByLabel("Name")).toBeFocused();
  await expect(patel.getByRole("heading", { level: 1 })).toHaveText("Priya Patel");
  await patel.getByLabel("Name").fill("Priya Patel");
  await patel.getByRole("button", { name: "Save changes" }).click();
  await expect(patel.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
  await page.reload();
  await expect(patel.getByLabel("Number")).toHaveValue("");
  await expect(list.getByRole("listitem")).toHaveText([/^Priya Patel/, /^Sam Lee/, /^Sample customer/]);

  // The email under the name: Send email is a mailto: link, Copy puts the address on the clipboard and says so.
  const emailButton = patel.getByRole("button", { name: "priya@example.com" });
  await emailButton.click();
  const menu = patel.getByRole("menu", { name: "priya@example.com" });
  await expect(menu.getByRole("menuitem", { name: "Send email" })).toHaveAttribute("href", "mailto:priya@example.com");
  await expect(menu.getByRole("menuitem", { name: "Send email" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(emailButton).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Copy email address" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(patel.getByRole("status").filter({ hasText: "Email address copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("priya@example.com");
});

test("an owner creates tickets for a new and a known customer, and opens them from the inbox", { tag: "@TC-84-01" }, async ({ page }) => {
  const email = `tickets-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  // The inbox starts with the sample ticket, #1 (#90), and offers New ticket in its header.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sampleRow = new RegExp(`^${sampleSubject}[\\s\\S]*#1 · Sample customer · Priya Shah[\\s\\S]*New$`);
  await expect(list.getByRole("listitem")).toHaveText([sampleRow]);
  const newTicket = list.getByRole("button", { name: "New ticket" });
  await expect(page.getByRole("region", { name: "No ticket open" }).getByText("No ticket open.")).toBeVisible();

  // The sheet: 480 px, Customer email first, Normal and you by default. Cancel and Escape save nothing.
  await newTicket.last().click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  expect((await sheet.boundingBox())!.width).toBe(480);
  const emailField = sheet.getByLabel("Customer email");
  const subject = sheet.getByLabel("Subject");
  const body = sheet.getByLabel("Customer's message");
  await expect(emailField).toBeFocused();
  await expect(sheet.getByLabel("Priority")).toHaveValue("normal");
  await expect(sheet.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(sheet.getByText('In their words. It shows as their message, marked "Added by Priya Shah".')).toBeVisible();
  await subject.fill("Nothing saved");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await newTicket.first().click();
  await expect(subject).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Each rule's error under its field; nothing typed is lost; focus goes to the first bad field.
  await newTicket.first().click();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Enter a valid email address")).toBeVisible();
  await expect(sheet.getByText("Enter a subject")).toBeVisible();
  await expect(sheet.getByText("Enter the customer's message")).toBeVisible();
  await expect(emailField).toBeFocused();
  await emailField.fill("Sam@Example.com");
  await expect(sheet.getByText("New customer: they're added when you create the ticket.")).toBeVisible();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Enter the customer's name")).toBeVisible();
  await expect(sheet.getByLabel("Customer name")).toBeFocused();
  await sheet.getByLabel("Customer name").fill("Sam Lee");
  await subject.fill("s".repeat(251));
  await body.fill("m".repeat(20_001));
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(sheet.getByText("Keep it under 20,000 characters")).toBeVisible();
  await expect(subject).toBeFocused();
  await expect(emailField).toHaveValue("Sam@Example.com");
  await expect(sheet.getByLabel("Customer name")).toHaveValue("Sam Lee");

  // A new customer's ticket: markup shows as text, line breaks stay, a web address is a link to a new tab.
  await subject.fill("<script>alert(1)</script> Can't sign in");
  await body.fill("Hello,\nThe reset link on https://example.com/help. doesn't work.");
  await sheet.getByLabel("Priority").selectOption("High");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  const firstUrl = page.url();
  const ticket = page.getByRole("region", { name: "<script>alert(1)</script> Can't sign in" });
  await expect(ticket.getByRole("heading", { level: 1 })).toHaveText("<script>alert(1)</script> Can't sign in");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  // The sample ticket is #1, so the owner's first is #2.
  await expect(ticket.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("high");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  const thread = ticket.getByRole("list", { name: "Conversation" });
  await expect(thread.getByRole("listitem")).toHaveText([/^Sam Lee[\s\S]*Hello,\s*The reset link on[\s\S]*Added by Priya Shah$/, /^Priya Shah created the ticket · \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$/]);
  const link = thread.getByRole("link", { name: "https://example.com/help" });
  await expect(link).toHaveAttribute("href", "https://example.com/help");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  const firstRow = list.getByRole("link", { name: /Can't sign in/ });
  await expect(firstRow).toHaveAttribute("aria-current", "page");
  await expect(firstRow).toContainText("#2 · Sam Lee · Priya Shah");
  await expect(firstRow.locator("time")).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$/);
  await expect(firstRow).toContainText("High");
  await expect(firstRow).toContainText("New");

  // A known email, in any case, picks that customer: no name field. Unassigned shows in the row.
  await list.getByRole("button", { name: "New ticket" }).click();
  await emailField.fill("SAM@example.com");
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await expect(sheet.getByLabel("Customer name")).toHaveCount(0);
  await subject.fill("Refund for order 1042");
  await body.fill("Please refund my order.");
  await sheet.getByLabel("Assignee").selectOption("Unassigned");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Refund for order 1042");
  await expect(page.getByText(/^#3 · created/)).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveText([
    /^Refund for order 1042[\s\S]*#3 · Sam Lee · Unassigned[\s\S]*New$/,
    /Can't sign in[\s\S]*#2 · Sam Lee · Priya Shah/,
    sampleRow,
  ]);
  await list.getByRole("link", { name: /Can't sign in/ }).click();
  await expect(page).toHaveURL(firstUrl);

  // Sam is one customer, not two, beside the sample ticket's; and a ticket this workspace hasn't got isn't found.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await expect(page.getByRole("region", { name: "Customers", exact: true }).getByText("1–2 of 2")).toBeVisible();
  await openHere(page, "/inbox/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  // On a phone the ticket fills the screen with "Back to inbox", and the sheet is full screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(firstUrl);
  await expect(list).toBeHidden();
  expect((await ticket.boundingBox())!.width).toBe(375);
  await ticket.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(list).toBeVisible();
  await list.getByRole("button", { name: "New ticket" }).click();
  expect((await sheet.boundingBox())!.width).toBe(375);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
});

test("an owner sees a customer's tickets on their page and creates one for them there", { tag: "@TC-85-01" }, async ({ page }) => {
  const email = `customer-tickets-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  // Someone else's ticket, #2 (the sample ticket is #1), which must never show on Sam's page.
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("alex@example.com");
  await sheet.getByLabel("Customer name").fill("Alex Kim");
  await sheet.getByLabel("Subject").fill("Alex's question");
  await sheet.getByLabel("Customer's message").fill("Hello.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alex's question");

  // A new customer has no tickets.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await page.getByRole("button", { name: "New customer" }).first().click();
  const newCustomer = page.getByRole("dialog", { name: "New customer" });
  await newCustomer.getByLabel("Email").fill("sam@example.com");
  await newCustomer.getByLabel("Name").fill("Sam Lee");
  await newCustomer.getByRole("button", { name: "Add customer" }).click();
  const sam = page.getByRole("region", { name: "Sam Lee" });
  const tickets = sam.getByRole("region", { name: "Tickets" });
  await expect(tickets.getByText("No tickets yet")).toBeVisible();
  await expect(tickets.getByRole("table")).toHaveCount(0);
  const samUrl = page.url();

  // New ticket there knows who it is for. Each ticket opens once made, and Back shows it on their page.
  for (const subject of ["Where is my order?", "Change my address", "Refund for order 1042"]) {
    await tickets.getByRole("button", { name: "New ticket" }).click();
    await expect(sheet.getByLabel("Customer email")).toHaveValue("sam@example.com");
    await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
    await expect(sheet.getByLabel("Customer name")).toHaveCount(0);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
    await page.goBack();
    await expect(page).toHaveURL(samUrl);
    await expect(tickets.getByRole("link", { name: subject })).toBeVisible();
  }

  // Newest first, with each one's number, status and time; none of Alex's.
  const table = tickets.getByRole("table", { name: "Tickets" });
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;
  await expect(table.getByRole("columnheader")).toHaveText(["#", "Subject", "Status", "Updated"]);
  await expect(table.getByRole("row")).toHaveText([
    /^#SubjectStatusUpdated$/,
    new RegExp(`^#5Refund for order 1042New${time}$`),
    new RegExp(`^#4Change my addressNew${time}$`),
    new RegExp(`^#3Where is my order\\?New${time}$`),
  ]);
  await expect(sam.getByText("Alex's question")).toHaveCount(0);

  // The table is under the form here, and beside it on a wide screen.
  const form = sam.getByRole("region", { name: "Details" });
  const under = async () => (await tickets.boundingBox())!.y >= (await form.boundingBox())!.y + (await form.boundingBox())!.height;
  expect(await under()).toBe(true);
  await page.setViewportSize({ width: 1760, height: 900 });
  expect(await under()).toBe(false);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Choosing one opens it. Solving the oldest changes its status there, not its place.
  await table.getByRole("link", { name: "Where is my order?" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Where is my order?");
  await page.getByRole("region", { name: "Where is my order?" }).getByLabel("Status", { exact: true }).selectOption("solved");
  await expect(page.getByRole("list", { name: "Conversation" }).getByText(/changed status from New to Solved/)).toBeVisible();
  await page.getByRole("region", { name: "Customer", exact: true }).getByRole("link", { name: "Open customer" }).click();
  await expect(page).toHaveURL(samUrl);
  await expect(table.getByRole("row").last()).toHaveText(new RegExp(`^#3Where is my order\\?Solved${time}$`));

  // On a phone they are a list, in the same order.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(table).toBeHidden();
  await expect(tickets.getByRole("listitem")).toHaveText([/^Refund for order 1042#5 · .*New$/, /^Change my address#4 · .*New$/, /^Where is my order\?#3 · .*Solved$/]);
  await tickets.getByRole("button", { name: "New ticket" }).click();
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await tickets.getByRole("link", { name: "Change my address" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change my address");
});

test("an owner changes a ticket's status, priority, assignee and subject, each a line in its history", { tag: "@TC-86-01" }, async ({ page }) => {
  const email = `ticket-changes-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  /** Makes a ticket for Sam Lee from the New ticket sheet. */
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string) => {
    await list.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill("sam@example.com");
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    if (await sheet.getByLabel("Customer name").count()) await sheet.getByLabel("Customer name").fill("Sam Lee");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("I reset my password and now I can't sign in.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
  };
  await newTicket("Refund for order 1042");
  await newTicket("Can't sign in");

  const ticket = page.getByRole("region", { name: "Can't sign in" });
  const status = ticket.getByLabel("Status", { exact: true });
  const priority = ticket.getByLabel("Priority");
  const assignee = ticket.getByLabel("Assignee");
  const thread = ticket.getByRole("list", { name: "Conversation" });
  const lines = thread.getByRole("listitem");
  const at = String.raw` · \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$`;
  const row = (subject: string) => list.getByRole("link", { name: new RegExp(subject) });

  // The menus show the ticket as it is; New is offered while it is New, Closed never.
  await expect(status).toHaveValue("new");
  await expect(status.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(priority.locator("option")).toHaveText(["Low", "Normal", "High", "Urgent"]);
  await expect(priority).toHaveValue("normal");
  await expect(assignee.locator("option")).toHaveText(["Unassigned", "Priya Shah"]);
  await expect(assignee.locator("option:checked")).toHaveText("Priya Shah");
  await expect(lines).toHaveCount(2);
  for (const menu of [status, priority, assignee]) expect((await menu.boundingBox())!.height).toBe(36);

  // Each change saves at once, shows in the inbox row and adds one line with before and after.
  await status.selectOption("Pending");
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah changed status from New to Pending${at}`));
  await expect(row("Can't sign in")).toContainText("Pending");
  await expect(status.locator("option")).toHaveText(["Open", "Pending", "On-hold", "Solved"]);
  await priority.selectOption("Urgent");
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed priority from Normal to Urgent${at}`));
  await expect(row("Can't sign in")).toContainText("Urgent");
  await assignee.selectOption("Unassigned");
  await expect(lines.nth(4)).toHaveText(new RegExp(`^Priya Shah changed assignee from Priya Shah to Unassigned${at}`));
  await expect(row("Can't sign in")).toContainText("#3 · Sam Lee · Unassigned");

  // Choosing the value it already has adds nothing.
  await priority.selectOption("Urgent");
  await page.reload();
  await expect(lines).toHaveCount(5);
  await expect(status).toHaveValue("pending");

  // Edit: the subject becomes a field. Empty or over 250 is refused in place; Escape leaves it as it was.
  const edit = ticket.getByRole("button", { name: "Edit" });
  await edit.click();
  const subject = ticket.getByLabel("Subject");
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue("Can't sign in");
  await subject.fill("");
  await ticket.getByRole("button", { name: "Save subject" }).click();
  await expect(ticket.getByText("Enter a subject")).toBeVisible();
  await expect(subject).toHaveAttribute("aria-invalid", "true");
  await subject.fill("s".repeat(251));
  await subject.press("Enter");
  await expect(ticket.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(subject).toBeFocused();
  await subject.press("Escape");
  await expect(subject).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Can't sign in");
  await expect(edit).toBeFocused();
  await expect(lines).toHaveCount(5);
  await edit.click();
  await subject.fill("Can't sign in after a reset");
  await subject.press("Enter");
  const renamed = page.getByRole("region", { name: "Can't sign in after a reset" });
  await expect(renamed.getByRole("heading", { level: 1 })).toHaveText("Can't sign in after a reset");
  await expect(renamed.getByRole("listitem").nth(5)).toHaveText(
    new RegExp(`^Priya Shah changed subject from Can't sign in to Can't sign in after a reset${at}`),
  );
  await expect(row("Can't sign in after a reset")).toBeVisible();

  // Every change moves the ticket's updated time: the older ticket rises to the top of the inbox.
  await row("Refund for order 1042").click();
  await expect(list.getByRole("listitem").first()).toContainText("Can't sign in after a reset");
  await page.getByRole("region", { name: "Refund for order 1042" }).getByLabel("Status", { exact: true }).selectOption("On-hold");
  await expect(list.getByRole("listitem").first()).toContainText("Refund for order 1042");
  await expect(list.getByRole("listitem").first()).toContainText("On-hold");

  // On a phone the menus are full width and 44 px high.
  await page.setViewportSize({ width: 375, height: 812 });
  const onHold = page.getByRole("region", { name: "Refund for order 1042" });
  for (const label of ["Status", "Priority", "Assignee"]) {
    const box = (await onHold.getByLabel(label, { exact: true }).boundingBox())!;
    expect(box.height).toBe(44);
    expect(box.width).toBe(375 - 32);
  }
});

test("an owner replies to a ticket and adds an internal note, and the two can't be confused", { tag: "@TC-87-01" }, async ({ page }) => {
  const email = `replies-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("sam@example.com");
  await sheet.getByLabel("Customer name").fill("Sam Lee");
  await sheet.getByLabel("Subject").fill("Can't sign in");
  await sheet.getByLabel("Customer's message").fill("I reset my password and now I can't sign in.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Can't sign in" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const asReply = composer.getByRole("radio", { name: "Reply" });
  const asNote = composer.getByRole("radio", { name: "Internal note" });
  const reply = composer.getByLabel("Your reply");
  const note = composer.getByLabel("Your internal note");
  const setTo = composer.getByLabel("Then set status to");
  const status = ticket.getByLabel("Status", { exact: true });
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;

  // It starts as a reply, with Pending chosen; an empty one is refused.
  await expect(asReply).toBeChecked();
  await expect(setTo.locator("option:checked")).toHaveText("Pending");
  await expect(setTo.locator("option")).toHaveText(["New", "Open", "Pending", "On-hold", "Solved"]);
  await expect(composer.getByText("Emailed to")).toHaveCount(0);
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(composer.getByText("Enter a reply")).toBeVisible();
  await expect(reply).toBeFocused();
  await expect(reply).toHaveCSS("outline-style", "solid");

  // Switching keeps the text; a note has its own colour, words and button, and no status menu.
  await reply.fill("Try the newest link.");
  const replyColour = await reply.evaluate((box) => getComputedStyle(box).backgroundColor);
  await asNote.check();
  await expect(note).toHaveValue("Try the newest link.");
  await note.focus();
  await expect(note).toHaveCSS("outline-style", "solid");
  expect(await note.evaluate((box) => getComputedStyle(box).backgroundColor)).not.toBe(replyColour);
  await expect(setTo).toHaveCount(0);
  await expect(composer.getByRole("button", { name: "Add note" })).toBeVisible();
  await asReply.check();
  await expect(reply).toHaveValue("Try the newest link.");

  // Enter adds a line; pressing the button twice adds one reply, with its status line.
  await reply.press("End");
  await reply.press("Enter");
  await reply.pressSequentially("It lasts an hour.");
  await expect(lines).toHaveCount(2);
  await composer.getByRole("button", { name: "Send reply" }).dblclick();
  await expect(lines.nth(3)).toHaveText(new RegExp(`^Priya Shah changed status from New to Pending · ${time}$`));
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah\\s*${time}\\s*Emailed to sam@example\\.com\\s*Try the newest link\\.\\s*It lasts an hour\\.$`));
  await expect(reply).toHaveValue("");
  await expect(status).toHaveValue("pending");
  await expect(list.getByRole("link", { name: /Can't sign in/ })).toContainText("Pending");
  await page.reload();
  await expect(lines).toHaveCount(4);

  // A note says so and leaves the status alone; too long a text is refused and kept.
  await asNote.check();
  await note.fill("n".repeat(20_001));
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(composer.getByText("Keep it under 20,000 characters")).toBeVisible();
  await expect(note).toHaveValue("n".repeat(20_001));
  await note.fill("Known bug, fix on Friday.");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(lines).toHaveCount(5);
  await expect(lines.nth(4)).toHaveText(new RegExp(`^Internal note\\s*Priya Shah\\s*${time}\\s*Known bug, fix on Friday\\.$`));
  await expect(lines.nth(4)).toBeInViewport();
  await expect(status).toHaveValue("pending");

  // On a phone the composer stays at the bottom, above the bottom bar, while the thread scrolls.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(composer.getByRole("button", { name: "Add note" })).toBeInViewport({ ratio: 1 });
  const box = (await composer.boundingBox())!;
  expect(box.width).toBe(375);
  expect(Math.round(box.y + box.height)).toBe(812 - 64);
  await asReply.check();
  await expect(composer.getByRole("button", { name: "Send reply" })).toBeInViewport({ ratio: 1 });
});

test("an owner sees who is asking and their other tickets, and moves a ticket to another customer", { tag: "@TC-88-01" }, async ({ page }) => {
  const email = `customer-panel-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const newTicketSheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string) => {
    await list.getByRole("button", { name: "New ticket" }).first().click();
    await newTicketSheet.getByLabel("Customer email").fill("sam@example.com");
    await expect(newTicketSheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    if (await newTicketSheet.getByLabel("Customer name").count()) await newTicketSheet.getByLabel("Customer name").fill("Sam Lee");
    await newTicketSheet.getByLabel("Subject").fill(subject);
    await newTicketSheet.getByLabel("Customer's message").fill("Please help.");
    await newTicketSheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(newTicketSheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
  };
  await newTicket("Refund for order 1042");
  await newTicket("Can't sign in");

  const ticket = page.getByRole("region", { name: "Can't sign in" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const customerButton = ticket.getByRole("button", { name: /^Customer/ });
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  const row = list.getByRole("link", { name: /Can't sign in/ });
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;

  // At 1280 px it is a 300 px pane: who they are, and their other tickets without the open one.
  await expect(customerButton).toBeHidden();
  expect((await pane.boundingBox())!.width).toBe(300);
  await expect(pane.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(pane.getByText("sam@example.com", { exact: true })).toBeVisible();
  await expect(pane.getByRole("listitem")).toHaveText([new RegExp(`^Refund for order 1042\\s*#2 · ${time}\\s*New$`)]);

  // Change customer: a bad email is refused in place; the same customer changes nothing.
  const change = pane.getByRole("button", { name: "Change customer" });
  const customerEmail = pane.getByLabel("Customer email");
  await change.click();
  await expect(customerEmail).toBeFocused();
  await change.click();
  await expect(pane.getByText("Enter a valid email address")).toBeVisible();
  await expect(customerEmail).toBeFocused();
  await customerEmail.fill("SAM@example.com");
  await expect(pane.getByText("Known customer: Sam Lee")).toBeVisible();
  await change.click();
  await expect(customerEmail).toHaveCount(0);
  await expect(change).toBeFocused();
  await expect(lines).toHaveCount(2);

  // A new email: the panel, the message, the inbox row and one history line show the new customer.
  await change.click();
  await customerEmail.fill("alex@example.com");
  await expect(pane.getByText("New customer: they're added when you change the customer.")).toBeVisible();
  await change.click();
  await expect(pane.getByText("Enter the customer's name")).toBeVisible();
  await pane.getByLabel("Customer name").fill("Alex Kim");
  await pane.getByLabel("Keep Sam Lee copied in as a CC").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Alex Kim" })).toBeVisible();
  await expect(pane.getByText("No other tickets")).toBeVisible();
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText("Alex Kim");
  await expect(lines.nth(2)).toHaveText(new RegExp(`^Priya Shah changed customer from Sam Lee to Alex Kim · ${time}$`));
  await expect(row).toContainText("#3 · Alex Kim · Priya Shah");

  // At 1024 px and 768 px it is a side sheet; Escape leaves the form first, then shuts the sheet, back on its button.
  const sheet = page.getByRole("dialog", { name: "Customer", exact: true });
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(pane).toBeHidden();
    await expect(customerButton).toHaveText("Customer", { useInnerText: true });
    await customerButton.click();
    expect((await sheet.boundingBox())!.width).toBe(480);
    await sheet.getByRole("button", { name: "Change customer" }).click();
    await page.keyboard.press("Escape");
    await expect(sheet.getByRole("button", { name: "Change customer" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(customerButton).toBeFocused();
  }

  // On a phone, a full-width button names the customer and opens the panel full screen. Back to a known customer there.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(customerButton).toHaveText("Customer: Alex Kim", { useInnerText: true });
  const box = (await customerButton.boundingBox())!;
  expect(box.width).toBe(375 - 32);
  expect(box.height).toBe(44);
  await customerButton.click();
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await sheet.getByLabel("Customer email").fill("sam@example.com");
  await expect(sheet.getByText("Known customer: Sam Lee")).toBeVisible();
  await sheet.getByRole("button", { name: "Change customer" }).click();
  await expect(sheet.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(sheet.getByRole("link", { name: /Refund for order 1042/ })).toBeVisible();

  // An other ticket opens it; Open customer opens their page.
  await sheet.getByRole("link", { name: /Refund for order 1042/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Refund for order 1042");
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Customer: Sam Lee" }).click();
  await expect(sheet.getByRole("link", { name: /Can't sign in/ })).toBeVisible();
  await sheet.getByRole("link", { name: "Open customer" }).click();
  await expect(page).toHaveURL(/\/customers\//);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sam Lee");
});

test("an owner filters the inbox by status and sorts it, and a reload or a copied link shows the same list", { tag: "@TC-89-01" }, async ({ page }) => {
  const email = `inbox-list-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = list.getByRole("button", { name: /^Status: / });
  const sortButton = list.getByRole("button", { name: /^Sort: / });
  const statusMenu = page.getByRole("menu", { name: "Status" });
  const sortMenu = page.getByRole("menu", { name: "Sort" });
  const rows = list.getByRole("listitem");
  const title = page.getByRole("heading", { level: 1 });
  /** The list shows exactly these tickets, in this order. */
  const shows = (...subjects: string[]) => expect(rows).toHaveText(subjects.map((subject) => new RegExp(`^${subject}`)));
  const chooseStatus = async (status: string) => {
    await statusButton.click();
    await statusMenu.getByRole("menuitemradio", { name: status, exact: true }).click();
    await expect(statusButton).toHaveText(`Status: ${status === "All statuses" ? "All" : status}`);
  };
  const chooseSort = async (item: string) => {
    await sortButton.click();
    await sortMenu.getByRole("menuitemradio", { name: item, exact: true }).click();
    await expect(sortButton).toHaveText(`Sort: ${item.split(",")[0]}`);
  };

  // The inbox starts with the sample ticket (#90): the oldest, #1, Normal, New and the owner's, so it is last in
  // every list here but Requester's. The menus are 36 px, and the status is in the URL.
  await expect(statusButton).toHaveText("Status: All");
  await expect(sortButton).toHaveText("Sort: Updated");
  for (const button of [statusButton, sortButton]) expect((await button.boundingBox())!.height).toBe(36);
  await shows(sampleSubject);
  await chooseStatus("On-hold");
  await expect(page).toHaveURL(/\/inbox\?status=on-hold$/);
  await expect(list.getByText("No On-hold tickets.")).toBeVisible();
  await chooseStatus("All statuses");
  await expect(page).toHaveURL(/\/inbox$/);

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string, customer: { email: string; name: string }, priority: string) => {
    await list.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(customer.email);
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    await sheet.getByLabel("Customer name").fill(customer.name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
    await sheet.getByLabel("Priority").selectOption(priority);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(title).toHaveText(subject);
  };
  await newTicket("Refund for order 1042", { email: "sam@example.com", name: "Sam Lee" }, "Normal");
  await newTicket("Can't sign in", { email: "zoe@example.com", name: "Zoe Adams" }, "Urgent");
  await newTicket("Where is my parcel", { email: "ana@example.com", name: "Ana Diaz" }, "High");
  const parcel = page.getByRole("region", { name: "Where is my parcel" });

  // The default: every status but Solved, most recently updated first, with the count and no Previous or Next.
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(list.getByText("1–4 of 4")).toBeVisible();
  await expect(list.getByRole("link", { name: "Previous" })).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Next" })).toHaveCount(0);

  // The Status menu: the chosen one is ticked, Escape shuts it.
  await statusButton.click();
  await expect(statusMenu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(statusMenu.getByRole("menuitemradio", { name: "All statuses" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(statusMenu).toHaveCount(0);
  await expect(statusButton).toBeFocused();

  // A status with no tickets says so and offers the way back; the open ticket stays open.
  await chooseStatus("On-hold");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]+\?status=on-hold$/);
  await expect(list.getByText("No On-hold tickets.")).toBeVisible();
  await expect(rows).toHaveCount(0);
  await expect(title).toHaveText("Where is my parcel");
  await list.getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton).toHaveText("Status: All");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);

  // Each sort has its one direction; the choice is in the URL and on the button.
  await sortButton.click();
  await expect(sortMenu.getByRole("menuitemradio")).toHaveText([
    "Updated, newest first",
    "Priority, Urgent first",
    "Requester, A to Z",
    "Status, New to Solved",
    "Assignee, A to Z",
    "Number, newest first",
  ]);
  await expect(sortMenu.getByRole("menuitemradio", { name: "Updated, newest first" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await chooseSort("Priority, Urgent first");
  await expect(page).toHaveURL(/\?sort=priority$/);
  await shows("Can't sign in", "Where is my parcel", "Refund for order 1042", sampleSubject);
  await chooseSort("Requester, A to Z");
  await shows("Where is my parcel", "Refund for order 1042", sampleSubject, "Can't sign in");
  await parcel.getByLabel("Assignee").selectOption("Unassigned");
  await parcel.getByLabel("Status", { exact: true }).selectOption("Pending");
  await chooseSort("Status, New to Solved");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject, "Where is my parcel");
  await chooseSort("Assignee, A to Z");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await chooseSort("Number, newest first");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);

  // Opening another ticket keeps the status and sort, and a reload (or the copied link) shows the same list and ticket.
  await chooseSort("Priority, Urgent first");
  await chooseStatus("New");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await rows.nth(1).getByRole("link").click();
  await expect(title).toHaveText("Refund for order 1042");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]+\?status=new&sort=priority$/);
  await page.reload();
  await expect(statusButton).toHaveText("Status: New");
  await expect(sortButton).toHaveText("Sort: Priority");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(title).toHaveText("Refund for order 1042");
  await expect(rows.nth(1).getByRole("link")).toHaveAttribute("aria-current", "page");

  // A status, sort or page the inbox hasn't got is the default, not an error.
  // The workspace's own address, wherever the test's sign-in left the browser.
  const at = (address: string) => new URL(address, page.url()).href;
  await page.goto(at("/inbox?status=closed&sort=subject&page=two"));
  await expect(statusButton).toHaveText("Status: All");
  await expect(sortButton).toHaveText("Sort: Updated");
  await shows("Where is my parcel", "Can't sign in", "Refund for order 1042", sampleSubject);
  await page.goto(at("/inbox?page=9"));
  await expect(list.getByText("1–4 of 4")).toBeVisible();

  // A Solved ticket leaves "All statuses" and is found under Solved.
  await rows.first().getByRole("link").click();
  await parcel.getByLabel("Status", { exact: true }).selectOption("Solved");
  await shows("Can't sign in", "Refund for order 1042", sampleSubject);
  await expect(list.getByText("1–3 of 3")).toBeVisible();
  await expect(title).toHaveText("Where is my parcel");
  await chooseStatus("Solved");
  await shows("Where is my parcel");
  await expect(list.getByText("1–1 of 1")).toBeVisible();

  // With every ticket solved, "All statuses" says so.
  for (const subject of ["Can't sign in", "Refund for order 1042", sampleSubject]) {
    await chooseStatus("All statuses");
    await list.getByRole("link", { name: new RegExp(`^${subject}`) }).click();
    await page.getByRole("region", { name: subject }).getByLabel("Status", { exact: true }).selectOption("Solved");
    await expect(list.getByRole("link", { name: new RegExp(`^${subject}`) })).toHaveCount(0);
  }
  await expect(list.getByText("Every ticket is solved.")).toBeVisible();
  await expect(list.getByText("Choose Solved in Status to see them.")).toBeVisible();
  await chooseStatus("Solved");
  await expect(rows).toHaveCount(4);

  // On a phone the list fills the screen and its menus are 44 px.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(at("/inbox?status=solved"));
  for (const button of [statusButton, sortButton]) expect((await button.boundingBox())!.height).toBe(44);
});

test("a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2", { tag: "@TC-90-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `sample-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email), "open"); // the owner is Priya Shah

  // Finishing onboarding opens the inbox with the sheet over it: 480 px, the sample message and a reply box, and
  // none of the ticket page's extras.
  const sheet = sampleSheet(page);
  const reply = sheet.getByLabel("Reply");
  expect((await sheet.boundingBox())!.width).toBe(480);
  await expect(
    sheet.getByText("See how answering a customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket."),
  ).toBeVisible();
  await expect(sheet.getByText("Sample customer")).toBeVisible();
  await expect(sheet.getByText(/^Hi, this is a sample message so you can try replying\.\s*I reset my password this morning/)).toBeVisible();
  await expect(sheet.getByText("Added by ChatNow")).toBeVisible();
  await expect(reply).toBeFocused();
  await expect(sheet.getByRole("combobox")).toHaveCount(0);
  await expect(sheet.getByText("Replies to the sample customer aren't emailed.")).toHaveCount(0);
  await expect(sheet.getByRole("link", { name: "Open ticket" })).toBeVisible();

  // An empty reply is refused in place. Close adds nothing: the ticket is #1, still New, and the owner's.
  await sheet.getByRole("button", { name: "Add reply" }).click();
  await expect(sheet.getByText("Enter a reply")).toBeVisible();
  await expect(reply).toBeFocused();
  await reply.fill("Never added");
  await closeSampleSheet(page);
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("listitem")).toHaveText([new RegExp(`^${sampleSubject}[\\s\\S]*#1 · Sample customer · Priya Shah[\\s\\S]*New$`)]);

  // The sheet appears once: not after a refresh, nor after signing in again.
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(sheet).toHaveCount(0);
  await signOutFromInbox(page);
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, email);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(sheet).toHaveCount(0);

  // It is a real ticket, made and added by ChatNow, with nothing from the closed sheet on it.
  const time = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d`;
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const ticket = page.getByRole("region", { name: sampleSubject });
  await expect(ticket.getByText(/^#1 · created \d{1,2} [A-Z][a-z]{2,3} by ChatNow$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /^Sample customer[\s\S]*Hi, this is a sample message so you can try replying\.[\s\S]*Thanks\s*Added by ChatNow$/,
    new RegExp(`^ChatNow created the ticket · ${time}$`),
  ]);
  const customer = page.getByRole("region", { name: "Customer", exact: true });
  await expect(customer.getByRole("heading", { name: "Sample customer" })).toBeVisible();
  await expect(customer.getByText("sample.customer@example.com", { exact: true })).toBeVisible();

  // The owner's own first ticket is #2.
  const newTicket = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).click();
  await newTicket.getByLabel("Customer email").fill("sam@example.com");
  await newTicket.getByLabel("Customer name").fill("Sam Lee");
  await newTicket.getByLabel("Subject").fill("Refund for order 1042");
  await newTicket.getByLabel("Customer's message").fill("Please refund my order.");
  await newTicket.getByRole("button", { name: "Create ticket" }).click();
  await expect(page.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by Priya Shah$/)).toBeVisible();

  // Another new owner chooses Open ticket: the ticket opens as it was, with no reply.
  const second = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const secondEmail = `sample-open-${Date.now()}@example.com`;
  await signUp(second, secondEmail);
  await verify(second, await linkFor(secondEmail), "open");
  await sampleSheet(second).getByRole("link", { name: "Open ticket" }).click();
  await expect(second).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(sampleSheet(second)).toHaveCount(0);
  const opened = second.getByRole("region", { name: sampleSubject });
  await expect(opened.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(opened.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveCount(2);
  await second.goBack();
  await expect(second).toHaveURL(/\/inbox$/);
  await expect(second.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await expect(sampleSheet(second)).toHaveCount(0);

  // A third, on a phone: the sheet fills the screen. Add reply, pressed twice, adds one ordinary public reply, sets
  // the ticket Pending and opens it.
  const phone = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  const phoneEmail = `sample-phone-${Date.now()}@example.com`;
  await signUp(phone, phoneEmail);
  await verify(phone, await linkFor(phoneEmail), "open");
  const phoneSheet = sampleSheet(phone);
  expect(await phoneSheet.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 812 });
  await phoneSheet.getByLabel("Reply").fill("Thanks for getting in touch.\nTry the newest reset link.");
  await phoneSheet.getByRole("button", { name: "Add reply" }).dblclick();
  await expect(phone).toHaveURL(/\/inbox\/[0-9a-f-]{36}$/);
  await expect(phoneSheet).toHaveCount(0);
  const replied = phone.getByRole("region", { name: sampleSubject });
  await expect(replied.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await expect(replied.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /^Sample customer[\s\S]*Added by ChatNow$/,
    /^ChatNow created the ticket/,
    new RegExp(`^Priya Shah\\s*${time}\\s*Not emailed\\s*Thanks for getting in touch\\.\\s*Try the newest reset link\\.$`),
    new RegExp(`^Priya Shah changed status from New to Pending · ${time}$`),
  ]);
});

test("an owner finds tickets and customers from the search box, and gets the list back as it was", { tag: "@TC-91-01" }, async ({ page }) => {
  const email = `search-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const customers = page.getByRole("region", { name: "Customers", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string, message: string, customer: { email: string; name: string }) => {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(customer.email);
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    await sheet.getByLabel("Customer name").fill(customer.name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill(message);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(subject);
  };
  await newTicket("Broken lamp", "It arrived in pieces and I would like a refund.", { email: "sam@example.com", name: "Sam Lee" });
  await newTicket("Where is my parcel", "It never came.", { email: "ana@refunds.example", name: "Ana Diaz" });
  const parcel = page.getByRole("region", { name: "Where is my parcel" });
  await parcel.getByText("Internal note", { exact: true }).click();
  await parcel.getByLabel("Your internal note").fill("Check the lighthouse depot");
  await parcel.getByRole("button", { name: "Add note" }).click();
  await expect(parcel.getByText("Check the lighthouse depot")).toBeVisible();

  // The list as it will be put back: New tickets by number, with nothing open.
  await openHere(page, "/inbox?status=new&sort=number");
  const box = inbox.getByRole("searchbox", { name: "Search tickets and customers" });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const tickets = inbox.getByRole("region", { name: /^Tickets · / });
  const people = inbox.getByRole("region", { name: /^Customers · / });
  await expect(statusButton).toHaveText("Status: New");
  expect((await box.locator("..").boundingBox())!.height).toBe(40);
  await expect(inbox.getByText("Ctrl K").or(inbox.getByText("⌘K"))).toBeVisible();

  // Ctrl K goes to the box. Typed a letter at a time, the results take the list's place and the box keeps what is
  // typed and the cursor.
  await page.keyboard.press("Control+k");
  await expect(box).toBeFocused();
  await box.pressSequentially("refund", { delay: 120 });
  await expect(inbox.getByRole("heading", { name: "Tickets · 1" })).toBeVisible();
  await expect(tickets.getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · …would like a refund\.New$/]);
  await expect(tickets.locator("strong")).toHaveText("refund");
  await expect(people.getByRole("listitem")).toHaveText(["Ana Diazana@refunds.example"]);
  await expect(inbox.getByRole("status")).toHaveText("1 ticket and 1 customer found");
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("refund");
  await expect(page).toHaveURL(/\/inbox\?status=new&sort=number&q=refund$/);
  await expect(statusButton).toHaveCount(0);

  // A ticket opens beside the results; so does a customer, on their page, with the rail still on Inbox.
  await tickets.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Broken lamp");
  await expect(tickets.getByRole("link")).toHaveAttribute("aria-current", "page");
  await people.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana Diaz");
  await expect(page).toHaveURL(/\/inbox\/customers\/[0-9a-f-]{36}\?status=new&sort=number&q=refund$/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Ana Diaz" }).getByRole("link", { name: "Where is my parcel" }).first()).toBeVisible();
  // The results are in the address, so a reload or a copied link shows them.
  await page.reload();
  await expect(box).toHaveValue("refund");
  await expect(tickets.getByRole("listitem")).toHaveCount(1);

  // An internal note is searched too; a number finds its ticket, with or without #; symbols are only text.
  const searchFor = async (query: string, heard: string) => {
    await box.fill(query);
    await box.press("Enter");
    await expect(inbox.getByRole("status")).toHaveText(heard);
  };
  await searchFor("light depot", "1 ticket found");
  await expect(tickets.getByRole("listitem")).toHaveText([/^Where is my parcel.*#3 · Check the lighthouse depotNew$/]);
  for (const query of ["2", "#2"]) {
    await searchFor(query, "1 ticket found");
    await expect(tickets.getByRole("listitem")).toHaveText([/^Broken lamp.*#2 · Sam Lee · Priya ShahNew$/]);
    await searchFor("lee", "1 customer found");
  }
  await searchFor(`100% "off" _'\\`, "No tickets or customers found");
  await expect(inbox.getByText(`No tickets or customers match "100% "off" _'\\".`)).toBeVisible();

  // Clear search, in the box, brings back the list as it was, with the cursor in the box.
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(statusButton).toHaveText("Status: New");
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveText("Sort: Number");
  await expect(inbox.getByRole("listitem")).toHaveText([/^Where is my parcel/, /^Broken lamp/, new RegExp(`^${sampleSubject}`)]);
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page).toHaveURL(/\/inbox\/customers\/[0-9a-f-]{36}\?status=new&sort=number$/);

  // Back shows the search again, in the box too; and so does the button under "No tickets or customers match".
  await page.goBack();
  await expect(box).toHaveValue(`100% "off" _'\\`);
  await inbox.getByRole("link", { name: "Clear search" }).click();
  await expect(box).toHaveValue("");
  await expect(statusButton).toHaveText("Status: New");

  // The same box on Customers: a customer opens there; a ticket opens in the inbox, with the results.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await customers.getByRole("searchbox", { name: "Search tickets and customers" }).fill("LAMP");
  await expect(customers.getByRole("status")).toHaveText("1 ticket found");
  await customers.getByRole("searchbox").fill("sam@example");
  await expect(customers.getByRole("status")).toHaveText("1 customer found");
  await customers.getByRole("link", { name: /^Sam Lee/ }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}\?q=sam%40example$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sam Lee");
  await customers.getByRole("searchbox").fill("lamp");
  await customers.getByRole("link", { name: /^Broken lamp/ }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?q=lamp$/);
  await expect(box).toHaveValue("lamp");

  // On a phone the box is 44 px, and "Back to inbox" goes back to the results.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(tickets.getByRole("listitem")).toHaveCount(1);
  expect((await box.locator("..").boundingBox())!.height).toBe(44);
});

test("an owner deletes a ticket, undoes it, and restores one from Deleted tickets", { tag: "@TC-92-01" }, async ({ page, context }) => {
  const email = `delete-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const rows = inbox.getByRole("listitem");
  const title = page.getByRole("heading", { level: 1 });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const newTicket = async (subject: string) => {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill("sam@example.com");
    await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
    if (await sheet.getByLabel("Customer name").isVisible()) await sheet.getByLabel("Customer name").fill("Sam Lee");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill(`About: ${subject}`);
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(title).toHaveText(subject);
  };
  await newTicket("Broken lamp");
  await newTicket("Where is my parcel");
  await rows.filter({ hasText: "Broken lamp" }).getByRole("link").click();
  await expect(title).toHaveText("Broken lamp");
  const lampAddress = page.url();
  const lamp = page.getByRole("region", { name: "Broken lamp" });
  await lamp.getByLabel("Priority").selectOption("High");
  await expect(lamp.getByText(/changed priority from Normal to High/)).toBeVisible();

  // The same ticket in another tab, with a reply being written.
  const otherTab = await context.newPage();
  await otherTab.goto(lampAddress);
  await otherTab.getByLabel("Your reply").fill("A new lamp is on its way.");

  // Delete has no dialog: the ticket goes at once, the bar says so, and the list and the customer panel lose it.
  const nothingOpen = page.getByRole("region", { name: "No ticket open" });
  const bar = nothingOpen.getByRole("status");
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText(/Ticket #2 deleted\. It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./);
  await expect(nothingOpen.getByText("No ticket open.")).toBeVisible();
  await expect(title).toHaveText("Inbox");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveText([/^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);

  // The other tab's reply is refused, and stays typed.
  await otherTab.getByRole("button", { name: "Send reply" }).click();
  await expect(otherTab.getByText("This ticket was deleted. Restore it to add this.")).toBeVisible();
  await expect(otherTab.getByLabel("Your reply")).toHaveValue("A new lamp is on its way.");

  // Undo is one Tab away, and puts the ticket back as it was, with both lines.
  await expect(bar).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(bar.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Broken lamp");
  await expect(lamp.getByRole("button", { name: "Delete" })).toBeFocused();
  await expect(lamp.getByLabel("Priority")).toHaveValue("high");
  await expect(lamp.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveText([
    /About: Broken lamp/,
    /^Priya Shah created the ticket · /,
    /^Priya Shah changed priority from Normal to High · /,
    /^Priya Shah deleted the ticket · \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/,
    /^Priya Shah restored the ticket · \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/,
  ]);
  await expect(rows).toHaveCount(3);
  // Now the other tab's reply is taken.
  await otherTab.getByRole("button", { name: "Send reply" }).click();
  await expect(otherTab.getByRole("list", { name: "Conversation" }).getByText("A new lamp is on its way.")).toBeVisible();
  await otherTab.close();

  // Deleted again: its address still says so after a reload, and neither search, the other ticket's customer panel nor
  // the customer's page has it.
  await page.reload();
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText("Ticket #2 deleted.");
  await page.reload();
  await expect(bar).toContainText(/Ticket #2 deleted\. It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./);
  const box = inbox.getByRole("searchbox", { name: "Search tickets and customers" });
  for (const query of ["lamp", "#2"]) {
    await box.fill(query);
    await box.press("Enter");
    await expect(inbox.getByText(`No tickets or customers match "${query}".`)).toBeVisible();
  }
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await rows.filter({ hasText: "Where is my parcel" }).getByRole("link").click();
  await expect(title).toHaveText("Where is my parcel");
  await expect(page.getByRole("region", { name: "Customer", exact: true }).getByText("No other tickets")).toBeVisible();
  await page.getByRole("link", { name: "Open customer" }).click();
  await expect(title).toHaveText("Sam Lee");
  await expect(page.getByRole("table", { name: "Tickets" }).getByRole("row")).toHaveCount(2);

  // Deleted tickets is near the end of Status, after a separator, with only Held (#147) under it. It has no Sort, and Restore opens the ticket.
  await openHere(page, "/inbox?sort=number");
  await statusButton.click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(menu.getByRole("separator")).toHaveCount(1);
  await menu.getByRole("menuitemradio", { name: "Deleted tickets" }).click();
  await expect(statusButton).toHaveText("Status: Deleted");
  await expect(page).toHaveURL(/\/inbox\?status=deleted&sort=number$/);
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveCount(0);
  await expect(rows).toHaveText([/^Broken lamp#2 · Sam LeeDeleted for good on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}Restore$/]);
  // The date and time are on a line of their own, under the number and the name.
  const [who, when] = [rows.getByText("#2 · Sam Lee"), rows.getByText(/^Deleted for good on/)];
  expect((await when.boundingBox())!.y).toBeGreaterThan((await who.boundingBox())!.y);
  expect((await when.boundingBox())!.height).toBeLessThan(24);
  await expect(inbox.getByText("Deleted tickets stay 30 days, then they're gone for good.")).toBeVisible();
  const restore = rows.getByRole("button", { name: "Restore" });
  expect((await restore.boundingBox())!.height).toBe(32);
  await restore.click();
  await expect(title).toHaveText("Broken lamp");
  await expect(lamp.getByText(/restored the ticket/)).toHaveCount(2);
  await expect(inbox.getByText("No deleted tickets.")).toBeVisible();
  await inbox.getByRole("link", { name: "Show all statuses" }).click();
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveText("Sort: Number");
  await expect(rows).toHaveCount(3);

  // On a phone the bar fills the screen, with the way back to the list.
  await page.setViewportSize({ width: 375, height: 812 });
  await lamp.getByRole("button", { name: "Delete" }).click();
  await expect(bar).toContainText("Ticket #2 deleted.");
  expect((await bar.getByRole("button", { name: "Undo" }).boundingBox())!.height).toBe(44);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(rows).toHaveText([/^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);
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

test("the owner changes the workspace's name and timezone in Settings, and the avatar menu shows the name at once", { tag: "@TC-140-01" }, async ({
  page,
}) => {
  const email = `settings-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 860 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The cog, at the bottom of the rail above the avatar, opens Settings on the Workspace page, with no tickets.
  const rail = page.getByRole("navigation", { name: "Main" });
  const cog = rail.getByRole("link", { name: "Settings" });
  const avatar = page.getByRole("button", { name: "Your account: Priya Shah" });
  const [cogBox, avatarBox, customersBox] = [
    (await cog.boundingBox())!,
    (await avatar.boundingBox())!,
    (await rail.getByRole("link", { name: "Customers" }).boundingBox())!,
  ];
  expect(cogBox.y).toBeGreaterThan(customersBox.y + customersBox.height);
  expect(cogBox.y + cogBox.height).toBeLessThanOrEqual(avatarBox.y);
  await cog.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle("Settings · ChatNow");
  await expect(cog).toHaveAttribute("aria-current", "page");
  const menuPane = page.getByRole("region", { name: "Settings" });
  const workspacePane = page.getByRole("region", { name: "Workspace" });
  const menu = page.getByRole("navigation", { name: "Settings" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Settings"]);
  await expect(workspacePane.getByRole("heading", { level: 2, name: "Workspace" })).toBeVisible();
  await expect(menu.getByRole("link")).toHaveText(["Workspace", "Email"]);
  await expect(menu.getByRole("link", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Email" })).not.toHaveAttribute("aria-current");
  expect((await menuPane.boundingBox())!.width).toBe(260);

  // The subdomain and the data region are shown, never fields.
  // By role, which passes over the copy of the form Next keeps hidden.
  const name = page.getByRole("textbox", { name: "Workspace name" });
  const timezone = page.getByRole("combobox", { name: "Timezone" });
  await expect(name).toHaveValue("Smoke Test Co");
  await expect(page.getByRole("group", { name: "Subdomain" })).toContainText(`${subdomain}.localhost`);
  await expect(page.getByRole("group", { name: "Data region" })).toHaveText(/(EU \(Frankfurt\)|UK \(London\))Can't be changed$/);
  await expect(workspacePane.getByRole("textbox")).toHaveCount(1);
  await expect(workspacePane.getByRole("combobox")).toHaveCount(1);
  expect((await name.boundingBox())!.height).toBe(40);

  // A bad name is refused under its field, which takes focus, and nothing typed is lost.
  const save = page.getByRole("button", { name: "Save changes" });
  await timezone.selectOption("Asia/Tokyo");
  await name.fill(" x ");
  await save.click();
  await expect(page.getByText("Enter your workspace name")).toBeVisible();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue(" x ");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  await name.fill("x".repeat(61));
  await save.click();
  await expect(page.getByText("Use 60 characters or fewer")).toBeVisible();
  await expect(name).toHaveValue("x".repeat(61));

  // A good one changes the sender name too, so it asks first (#153). Escape and Cancel save nothing and keep what is typed.
  const dialog = page.getByRole("dialog", { name: "Change the sender name too?" });
  const proceed = dialog.getByRole("button", { name: "Proceed" });
  await name.fill("  Acme Help ");
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("The name customers see on your emails will also change, from Smoke Test Co Support to Acme Help Support.");
  await expect(proceed).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(save).toBeFocused();
  await save.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(save).toBeFocused();
  await expect(name).toHaveValue("  Acme Help ");
  await expect(page.getByText("Changes saved")).toHaveCount(0);

  // Proceed saves it, and the avatar menu shows it without a reload.
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(name).toHaveValue("Acme Help");
  await expect(save).toBeFocused();
  await avatar.click();
  await expect(page.getByText("Acme Help", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  // The page kept from the first visit comes back with what is stored now, never the old name, and no old message.
  await menu.getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(name).toHaveValue("Acme Help");
  await name.fill("Acme Support");
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await cog.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(name).toHaveValue("Acme Support");
  await expect(page.getByRole("status").getByText("Changes saved")).toHaveCount(0);
  await name.fill("Acme Help");
  await save.click();
  await proceed.click();
  await expect(page.getByRole("status").getByText("Changes saved")).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Acme Help");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  await expect(page.getByText("Changes saved")).toHaveCount(0);

  // Dark mode comes from the tokens.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(workspacePane).toHaveCSS("background-color", "rgb(28, 24, 41)");
  await page.emulateMedia({ colorScheme: "light" });

  // Under 1024 px, one pane at a time: the menu, then the page with "Settings" to go back.
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(menuPane).toBeVisible();
  await expect(workspacePane).toBeHidden();

  // A phone: Settings is the first item under More, and nothing scrolls sideways at 320 px.
  await page.setViewportSize({ width: 320, height: 700 });
  await menuPane.getByRole("link", { name: "Back to inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await page.getByRole("button", { name: "More" }).click();
  const items = page.getByRole("menu", { name: "Your account" }).getByRole("menuitem");
  await expect(items).toHaveText(["Settings", "Your details", "Your recent sign-ins", "Sign out"]);
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Settings"]);
  await menu.getByRole("link", { name: "Workspace" }).click();
  await expect(page).toHaveURL(/\/settings\/workspace$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Workspace"]);
  await expect(menuPane).toBeHidden();
  const saveBox = (await save.boundingBox())!;
  expect(saveBox.height).toBe(44);
  expect(saveBox.width).toBe((await name.boundingBox())!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "More" }).click();
  await expect(items.first()).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await workspacePane.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menuPane).toBeVisible();
});

test("a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff", { tag: "@TC-141-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const email = `page-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  const visitor = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  const noHelpdesk = visitor.getByRole("heading", { level: 1, name: "There's no helpdesk at this address" });

  // Until the sign-up is verified there is nothing at its subdomain, as at one nobody has.
  for (const name of [subdomain, `nobody-${Date.now()}`]) {
    await visitor.goto(site(name));
    await expect(noHelpdesk).toBeVisible();
  }

  // Its signed-in owner still gets the inbox.
  await verify(page, await linkFor(email));
  await page.goto(site(subdomain));
  await expect(page).toHaveURL(`${site(subdomain)}/inbox`);

  // A signed-out visitor gets the business's page, with the business and not ChatNow in the browser tab.
  await visitor.goto(site(subdomain));
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Smoke Test Co");
  await expect(visitor).toHaveTitle("Smoke Test Co");
  await expect(visitor.getByText("How can we help?", { exact: true })).toBeVisible();
  const contact = visitor.getByRole("link", { name: "Contact us" });
  await expect(contact).toHaveAttribute("href", "/contact");
  await expect(visitor.getByRole("contentinfo")).toHaveText("Powered by ChatNow");
  await expect(visitor.getByRole("contentinfo").getByRole("link", { name: "ChatNow" })).toHaveAttribute("href", "http://localhost:3000");

  // Dark mode, and 320 px wide (what 200% zoom leaves of a 640 px window): everything fits, nothing scrolls sideways.
  await expect(visitor.locator("body")).toHaveCSS("background-color", "rgb(18, 16, 25)");
  await visitor.setViewportSize({ width: 320, height: 640 });
  const signInLink = visitor.getByRole("link", { name: "Sign in" });
  for (const control of [signInLink, contact]) await expect(control).toBeInViewport({ ratio: 1 });
  expect((await signInLink.boundingBox())!.height).toBe(44);
  const chatNow = visitor.getByRole("contentinfo").getByRole("link", { name: "ChatNow" });
  expect((await chatNow.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // "Sign in" is the staff sign-in page, which leads to the inbox.
  await signInLink.click();
  await expect(visitor).toHaveURL(`${site(subdomain)}/sign-in`);
  await signIn(visitor, email);
  await expect(visitor).toHaveURL(`${site(subdomain)}/inbox`);

  // ChatNow's own address still opens its landing page.
  await visitor.goto("/");
  await expect(visitor.getByRole("link", { name: "Create your helpdesk" })).toBeVisible();
  await expect(visitor).toHaveTitle("ChatNow");
});

test("a public reply is emailed to the customer, and its mark says so, or its line offers Send again when it couldn't be sent", { tag: "@TC-142-01" }, async ({ page }) => {
  const email = `emailed-${Date.now()}@example.com`;
  const customer = `tom-${Date.now()}@example.com`;
  const emailsToCustomer = async () => (await readCapturedEmails()).filter((m) => m.to === customer);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const reply = composer.getByLabel("Your reply");

  // Nothing under the button; sent, the reply's mark says it went, without a reload, and the draft being typed stays.
  await expect(composer.getByText("Emailed to")).toHaveCount(0);
  await reply.fill("It's on its way.\nIt should arrive today.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(reply).toHaveValue("");
  await reply.fill("A draft");
  await expect(lines.nth(2)).toContainText(`Emailed to ${customer}`);
  await expect(reply).toHaveValue("A draft");
  const [mail, ...others] = await emailsToCustomer();
  expect(others).toEqual([]);
  expect(mail).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Re: Where is my parcel [#2]",
    text: "It's on its way.\nIt should arrive today.\n\nPriya\nSmoke Test Co Support\n\nPowered by ChatNow: https://chatnow.help",
  });
  // ChatNow's own emails name no sender of their own: they come from EMAIL_FROM.
  expect((await readCapturedEmails()).find((m) => m.to === email)!.from).toBeUndefined();

  // An internal note is not emailed.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.getByLabel("Your internal note").fill("The courier lost it once.");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(lines).toHaveCount(5);
  await expect(lines.nth(4)).not.toContainText(/email/i);

  // The mail service is down: here, the folder that takes the emails is locked. The reply and its status are kept, and
  // Send again sends the same words once it is back.
  await composer.getByRole("radio", { name: "Reply" }).check();
  await reply.fill("It has arrived.");
  await composer.getByLabel("Then set status to").selectOption("Solved");
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(lines.nth(5).getByRole("button", { name: "Send again" })).toBeVisible({ timeout: 15_000 });
    await expect(lines.nth(5).getByRole("paragraph").filter({ hasText: "Not sent" })).toBeVisible();
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await expect(lines.nth(6)).toContainText("changed status from Pending to Solved");
  expect(await emailsToCustomer()).toHaveLength(1);
  await lines.nth(5).getByRole("button", { name: "Send again" }).dblclick();
  await expect(lines.nth(5)).toContainText(`Emailed to ${customer}`);
  await expect(lines.nth(5).getByRole("button", { name: "Send again" })).toHaveCount(0);
  expect((await emailsToCustomer()).map((m) => m.text.split("\n")[0])).toEqual(["It's on its way.", "It has arrived."]);
  await expect(lines).toHaveCount(7);

  // The sample customer is never emailed, and the ticket says so.
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = page.getByRole("region", { name: sampleSubject });
  await expect(sample.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await sample.getByLabel("Your reply").fill("Try the newest link.");
  await sample.getByRole("button", { name: "Send reply" }).click();
  await expect(sample.getByRole("list", { name: "Conversation" }).getByRole("listitem").nth(2)).toContainText("Not emailed");
  expect((await readCapturedEmails()).filter((m) => m.to === "sample.customer@example.com")).toEqual([]);
});

test("the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box", { tag: "@TC-143-01" }, async ({ page }) => {
  // It really sends 100 replies, one after another.
  test.setTimeout(240_000);
  const email = `limit-${Date.now()}@example.com`;
  const customer = `tom-limit-${Date.now()}@example.com`;
  const emailsToCustomer = async () => (await readCapturedEmails()).filter((m) => m.to === customer);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const box = composer.getByLabel("Your reply");
  const warning = composer.getByText("Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow.");
  const send = async (text: string) => {
    await box.fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(box).toHaveValue("");
  };

  // The first 99 leave no warning; the 100th is emailed too, and then the warning shows.
  for (let n = 1; n <= 99; n++) await send(`Reply ${n}`);
  await expect(warning).toHaveCount(0);
  await send("Reply 100");
  await expect(lines.last()).toContainText("Reply 100");
  await expect(lines.last()).toContainText(`Emailed to ${customer}`);
  await expect(warning).toBeVisible();
  await expect.poll(async () => (await emailsToCustomer()).length).toBe(100);

  // The 101st is saved, not sent, and Send again says the same until tomorrow.
  const limitLine = "Not sent: today's limit of 100 emails is used up";
  await send("Reply 101");
  await expect(lines.last()).toContainText("Reply 101");
  await expect(lines.last()).toContainText(limitLine);
  await expect(toastsOn(page)).toHaveText("", { timeout: 10_000 });
  const answered = page.waitForResponse((response) => response.request().method() === "POST");
  await lines.last().getByRole("button", { name: "Send again" }).click();
  await answered;
  await expect(toastsOn(page)).toHaveText(limitLine);
  await expect(lines.last()).toContainText(limitLine);
  await expect(lines.last().getByRole("button", { name: "Send again" })).toBeVisible();
  await page.reload();
  await expect(lines.last()).toContainText(limitLine);
  await expect(warning).toBeVisible();
  expect(await emailsToCustomer()).toHaveLength(100);

  // An internal note isn't emailed, so it has no warning; nor has the sample ticket, which says why.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(warning).toHaveCount(0);
  await list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = page.getByRole("region", { name: sampleSubject });
  await expect(sample.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await expect(sample.getByText(/Today's limit/)).toHaveCount(0);
});

test("a customer sends a request on the web form, confirms it by email, and it arrives as a ticket with a receipt", { tag: "@TC-144-01" }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(90_000);
  const email = `form-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The customer: 320 px wide, in dark mode.
  const context = await browser.newContext({ colorScheme: "dark", viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  const heading = customer.getByRole("heading", { level: 1 });
  const fits = async () => expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await customer.goto(site(subdomain));
  await customer.getByRole("link", { name: "Contact us" }).click();
  await expect(heading).toHaveText("Contact Smoke Test Co");
  await expect(customer).toHaveTitle("Contact Smoke Test Co");
  await expect(customer.locator("body")).toHaveCSS("background-color", "rgb(18, 16, 25)");
  await fits();

  // Every missing field says so under itself, with focus on the first; what is typed stays.
  const field = (label: string) => customer.getByLabel(label, { exact: true });
  const send = customer.getByRole("button", { name: "Send request" });
  await send.click();
  for (const error of [
    "Enter your first name",
    "Enter your surname",
    "Enter a valid email address",
    "Enter a subject",
    "Enter a message",
    "Tick the box to show you're not a robot",
  ]) {
    await expect(customer.getByText(error, { exact: true })).toBeVisible();
  }
  await expect(field("First name")).toBeFocused();
  await field("First name").fill("Tom");
  await field("Surname").fill("B".repeat(51));
  await field("Email").fill(tom);
  await field("Subject").fill("s".repeat(251));
  await field("Message").fill("It was due on Monday.\nIs it lost?");
  await send.click();
  await expect(customer.getByText("Use 50 characters or fewer")).toBeVisible();
  await expect(customer.getByText("Use 250 characters or fewer")).toBeVisible();
  await expect(field("Surname")).toBeFocused();
  await expect(field("Message")).toHaveValue("It was due on Monday.\nIs it lost?");
  await field("Surname").fill("Baker");
  await field("Subject").fill("Where is my parcel");

  // A reload keeps it all; another tab doesn't have it.
  await customer.reload();
  await expect(field("Surname")).toHaveValue("Baker");
  await expect(field("Message")).toHaveValue("It was due on Monday.\nIs it lost?");
  const otherTab = await context.newPage();
  await otherTab.goto(`${site(subdomain)}/contact`);
  await expect(otherTab.getByLabel("First name")).toHaveValue("");
  await otherTab.close();

  // Sent: one confirm email and no ticket yet, and the form is empty again.
  await customer.getByLabel("I'm not a robot").check();
  await send.click();
  await expect(heading).toHaveText("Check your email to send your request");
  await expect(customer).toHaveTitle("Check your email · Smoke Test Co");
  await expect(customer.getByText(`We sent a link to ${tom}. Your request is sent when you open it. The link works for 7 days.`)).toBeVisible();
  await fits();
  expect((await emailsToTom()).map((m) => m.subject)).toEqual(["Confirm your request to Smoke Test Co Support"]);
  await customer.goBack();
  await expect(send).toBeVisible();
  await expect(field("First name")).toHaveValue("");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await page.reload();
  await expect(list.getByRole("link", { name: new RegExp(`^${sampleSubject}`) })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toHaveCount(0);

  // The link sends it, once; opened again it says so, and a made-up one doesn't work.
  const link = await linkFor(tom);
  await customer.goto(link);
  await expect(heading).toHaveText("Request sent");
  await expect(customer).toHaveTitle("Request sent · Smoke Test Co");
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  await fits();
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await customer.goto(`${site(subdomain)}/contact/confirm?token=made-up`);
  await expect(heading).toHaveText("This link no longer works");
  await expect(customer).toHaveTitle("This link no longer works · Smoke Test Co");
  await customer.getByRole("link", { name: "Contact us" }).click();
  await expect(heading).toHaveText("Contact Smoke Test Co");
  await expect.poll(async () => (await emailsToTom()).length).toBe(2);
  expect((await emailsToTom())[1]).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Where is my parcel [#2]",
  });

  // The ticket says how it came, and its customer is Tom Baker.
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await expect(ticket.getByText(/^#2 · created .+ from the web form$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Assignee")).toHaveValue("");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Tom Baker");
  await expect(lines.nth(0)).toContainText("From the web form");
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket from the web form");
  await context.close();
});

test("a web form request made while email is down is kept, and its sender is told the link comes later", { tag: "@TC-144-04" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const email = `form-down-${Date.now()}@example.com`;
  const tom = `tom-down-${Date.now()}@example.com`;
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto(`${site(subdomain)}/contact`);
  await customer.getByLabel("First name").fill("Tom");
  await customer.getByLabel("Surname").fill("Baker");
  await customer.getByLabel("Email").fill(tom);
  await customer.getByLabel("Subject").fill("Where is my parcel");
  await customer.getByLabel("Message").fill("It was due on Monday.");
  await customer.getByLabel("I'm not a robot").check();
  // Here, the mail service is the folder that takes the emails: locked, it is down.
  chmodSync(EMAIL_DIR, 0o555);
  try {
    await customer.getByRole("button", { name: "Send request" }).click();
    await expect(
      customer.getByText(
        `Our email isn't working right now, so your link to ${tom} may take a day or so to arrive. We've kept your request: you don't need to send it again.`,
      ),
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    chmodSync(EMAIL_DIR, 0o755);
  }
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  expect((await readCapturedEmails()).filter((m) => m.to === tom)).toEqual([]);
  await context.close();
});

test("a customer who confirms a request is asked once for a phone number, which staff then see", { tag: "@TC-146-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-phone-${Date.now()}@example.com`;
  const tom = `tom-phone-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The customer, on a narrow phone, sends a request and opens its link.
  const context = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const customer = await context.newPage();
  await customer.goto(`${site(subdomain)}/contact`);
  for (const [label, value] of Object.entries({
    "First name": "Tom",
    Surname: "Baker",
    Email: tom,
    Subject: "Where is my parcel",
    Message: "It was due on Monday.",
  })) {
    await customer.getByLabel(label, { exact: true }).fill(value);
  }
  await customer.getByLabel("I'm not a robot").check();
  await customer.getByRole("button", { name: "Send request" }).click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Check your email to send your request");
  const link = await linkFor(tom);
  await customer.goto(link);
  await expect(customer.getByText(`Your reference is #2. We'll reply by email to ${tom}.`)).toBeVisible();
  const card = customer.getByRole("heading", { level: 2, name: "One more thing" });
  const number = customer.getByLabel("Number", { exact: true });
  const save = customer.getByRole("button", { name: "Save number" });
  await expect(card).toBeVisible();
  await expect(customer.getByText("In case our emails don't reach you, we'll call or message you instead.")).toBeVisible();
  await expectCountryShown(customer, "GB", "+44");
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // No thanks takes it away, until the link is opened again.
  await customer.getByRole("button", { name: "No thanks" }).click();
  await expect(card).toHaveCount(0);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Request sent");
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toBeVisible();

  // Nothing typed, then a bad number: refused under the field, which keeps it.
  const error = customer.getByText("Enter a valid phone number");
  await save.click();
  await expect(error).toBeVisible();
  await number.fill("123");
  await save.click();
  await expect(number).toHaveValue("123");
  await expect(error).toBeVisible();

  // The same when pressed before the page's scripts have loaded, as on a slow phone: the browser posts the form itself.
  const scripts = /\/_next\/static\/.*\.js/;
  await customer.route(scripts, (route) => route.abort());
  await customer.goto(link);
  await number.fill("456");
  await save.click();
  await expect(error).toBeVisible();
  await expect(number).toHaveValue("456");
  await customer.unroute(scripts);
  await customer.goto(link);

  // A good one is saved, and the page never asks again nor shows it.
  await number.fill("020 7946 0000");
  await save.click();
  await expect(customer.getByRole("status").getByText("Thanks, we've saved your number.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await customer.goto(link);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(customer.getByText("7946")).toHaveCount(0);

  // Staff see it beside the ticket and on the customer's page.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(page.getByText("+44 20 7946 0000")).toBeVisible();
  await page.getByRole("link", { name: "Open customer" }).click();
  await expect(page.getByLabel("Number", { exact: true })).toHaveValue("020 7946 0000");
  await context.close();
});

test("the web form turns away bots and floods, and keeps what was typed", { tag: "@TC-145-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `form-limits-${Date.now()}@example.com`;
  const tom = `tom-limits-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  // Its own internet address: the other tests' sends don't count towards its 10 a minute.
  const ip = `198.19.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const customer = await context.newPage();
  const toCloudflare: string[] = [];
  customer.on("request", (request) => {
    if (request.url().includes("cloudflare")) toCloudflare.push(request.url());
  });
  const heading = customer.getByRole("heading", { level: 1 });
  const box = customer.getByLabel("I'm not a robot");
  const send = customer.getByRole("button", { name: "Send request" });
  const alert = customer.getByRole("main").getByRole("alert");
  const field = (label: string) => customer.getByLabel(label, { exact: true });
  const typed = { "First name": "Tom", Surname: "Baker", Email: tom, Subject: "Where is my parcel", Message: "It was due on Monday." };
  async function fillIn() {
    await customer.goto(`${site(subdomain)}/contact`);
    for (const [label, value] of Object.entries(typed)) await field(label).fill(value);
  }
  async function keptAsTyped() {
    for (const [label, value] of Object.entries(typed)) await expect(field(label)).toHaveValue(value);
  }
  /** Ticks the box, then gives it another token. In that order: on a click React puts the box's own token back. */
  async function tickWith(token: string) {
    await box.check();
    await box.evaluate((input: HTMLInputElement, value) => (input.value = value), token);
  }
  /** Presses Send request, and waits for the server's answer. */
  async function press() {
    const answered = customer.waitForResponse((response) => response.request().method() === "POST");
    await send.click();
    await answered;
  }

  // Not ticked: said under the box, with nothing lost and no reload.
  await fillIn();
  await send.click();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await expect(box).toBeFocused();
  await keptAsTyped();

  // The page's own check bypassed: a made-up token is refused by the server.
  await tickWith("made-up");
  await press(); // the 1st send that counts
  await expect(box).not.toBeChecked();
  await expect(customer.getByText("Tick the box to show you're not a robot", { exact: true })).toBeVisible();
  await keptAsTyped();

  // The check out of reach, as the form reports it when Cloudflare's box can't load: said at the top. Then it works in place.
  await tickWith("box-unreachable");
  await press(); // 2nd
  await expect(alert).toHaveText("We couldn't check you're not a robot. Try again in a moment.");
  await expect(alert).toBeInViewport();
  await keptAsTyped();
  await box.check();
  await press(); // 3rd
  await expect(heading).toHaveText("Check your email to send your request");
  await expect.poll(async () => (await emailsToTom()).length).toBe(1);

  // A bot fills in the trap field: it sees the same page, and nothing is sent.
  await fillIn();
  await customer.locator('input[name="topic"]').evaluate((input: HTMLInputElement) => (input.value = "Cheap pills"));
  await box.check();
  await send.click(); // doesn't count
  await expect(heading).toHaveText("Check your email to send your request");
  expect(await emailsToTom()).toHaveLength(1);

  // The 4th request to one address looks the same, with no email.
  for (const emails of [2, 3, 3]) {
    await fillIn();
    await box.check();
    await send.click(); // 4th to 6th
    await expect(heading).toHaveText("Check your email to send your request");
    await expect(customer.getByText(`We sent a link to ${tom}. Your request is sent when you open it. The link works for 7 days.`)).toBeVisible();
    expect(await emailsToTom()).toHaveLength(emails);
  }

  // The 11th send in a minute from one internet address is refused, whatever the box says.
  await fillIn();
  for (let n = 7; n <= 11; n++) {
    await tickWith("made-up");
    await press();
    await expect(box).not.toBeChecked();
  }
  await expect(alert).toHaveText("There are too many people trying to send us a message from your location. Try again in a minute.");
  await keptAsTyped();
  expect(await emailsToTom()).toHaveLength(3);
  expect(toCloudflare).toEqual([]);
  await context.close();
});

test("the owner reads held messages, makes a ticket of one and deletes another", { tag: "@TC-147-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `held-${Date.now()}@example.com`;
  const tom = `tom-held-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // Nothing is held yet: Held is the last choice in Status, and has no Sort.
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const statusButton = inbox.getByRole("button", { name: /^Status: / });
  const title = page.getByRole("heading", { level: 1 });
  await statusButton.click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio").last()).toHaveText("Held");
  await menu.getByRole("menuitemradio", { name: "Held" }).click();
  await expect(page).toHaveURL(/\/inbox\?status=held$/);
  await expect(statusButton).toHaveText("Status: Held");
  await expect(inbox.getByRole("button", { name: /^Sort: / })).toHaveCount(0);
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await expect(page.getByRole("region", { name: "No message open" })).toContainText("No message open.Choose one from the list.");

  // Tom sends three requests and opens none of the links.
  const context = await browser.newContext();
  const customer = await context.newPage();
  const heading = customer.getByRole("heading", { level: 1 });
  const links: string[] = [];
  for (const subject of ["Cheap watches", "Where is my parcel", "Refund for order 1042"]) {
    await customer.goto(`${site(subdomain)}/contact`);
    await customer.getByLabel("First name").fill("Tom");
    await customer.getByLabel("Surname").fill("Baker");
    await customer.getByLabel("Email").fill(tom);
    await customer.getByLabel("Subject").fill(subject);
    await customer.getByLabel("Message").fill(`About: ${subject}\nPlease help.`);
    await customer.getByLabel("I'm not a robot").check();
    await customer.getByRole("button", { name: "Send request" }).click();
    await expect(heading).toHaveText("Check your email to send your request");
    await expect.poll(async () => (await emailsToTom()).length).toBe(links.length + 1);
    links.push(await linkFor(tom));
  }

  // The newest first, each with who sent it, why it is held, its days left and its two buttons.
  await page.reload();
  const rows = inbox.getByRole("listitem");
  const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
  const row = (subject: string) =>
    new RegExp(`^${subject}${time}Tom Baker · ${tom}Waiting for the sender to confirmDeleted for good in 7 daysMake a ticketDelete$`);
  await expect(rows).toHaveText([row("Refund for order 1042"), row("Where is my parcel"), row("Cheap watches")]);
  expect((await rows.first().getByRole("button", { name: "Delete" }).boundingBox())!.height).toBe(32);

  // Choosing one opens the whole message.
  await rows.filter({ hasText: "Where is my parcel" }).getByRole("link").click();
  await expect(title).toHaveText("Where is my parcel");
  await expect(rows.nth(1).getByRole("link")).toHaveAttribute("aria-current", "page");
  const message = page.getByRole("region", { name: "Where is my parcel" });
  await expect(message.getByText(new RegExp(`^Held · ${time}$`))).toBeVisible();
  await expect(message.getByText(`Tom Baker · ${tom}`)).toBeVisible();
  await expect(message.getByText("Waiting for the sender to confirm · Deleted for good in 7 days")).toBeVisible();
  await expect(message.getByText("About: Where is my parcel\nPlease help.")).toBeVisible();
  await expect(message.getByText("From the web form")).toBeVisible();

  // Make a ticket opens the ticket, beside the list without the message, and sends Tom his receipt. A search stays.
  await inbox.getByRole("searchbox", { name: "Search tickets and customers" }).fill("parcel");
  await expect(page).toHaveURL(/\/inbox\/held\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await message.getByRole("button", { name: "Make a ticket" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await inbox.getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held$/);
  await expect(message.getByText(/^#2 · created .+ from the web form$/)).toBeVisible();
  const lines = message.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket from the web form");
  await expect(lines.nth(2)).toContainText("Priya Shah made the ticket from a held message");
  await expect(rows).toHaveText([row("Refund for order 1042"), row("Cheap watches")]);
  await expect.poll(async () => (await emailsToTom()).map((m) => m.subject).at(-1)).toBe("Where is my parcel [#2]");
  await customer.goto(links[1]);
  await expect(customer.getByText("This request was already sent. Its reference is #2.")).toBeVisible();

  // Delete, from the row: gone at once with no dialog, the open ticket stays, and Tom's link no longer works.
  await rows.filter({ hasText: "Cheap watches" }).getByRole("button", { name: "Delete" }).click();
  await expect(rows).toHaveText([row("Refund for order 1042")]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(title).toHaveText("Where is my parcel");
  await expect(inbox.getByRole("group", { name: "Held" })).toBeFocused();
  await customer.goto(links[0]);
  await expect(heading).toHaveText("This link no longer works");

  // On a phone in dark mode the open message fills the screen; one Tom confirms meanwhile opens its ticket instead.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(statusButton).toHaveText("Status: Held");
  await rows.getByRole("link").click();
  await expect(title).toHaveText("Refund for order 1042");
  const refund = page.getByRole("region", { name: "Refund for order 1042" });
  const make = (await refund.getByRole("button", { name: "Make a ticket" }).boundingBox())!;
  expect(make.height).toBe(44);
  expect(make.width).toBeGreaterThan(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await customer.goto(links[2]);
  await expect(customer.getByText(/^Your reference is #3\./)).toBeVisible();
  await refund.getByRole("button", { name: "Delete" }).click();
  await expect(refund.getByText(/^#3 · created .+ from the web form$/)).toBeVisible();
  await expect(refund.getByRole("list", { name: "Conversation" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await inbox.getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton).toHaveText("Status: All");
  await expect(rows).toHaveCount(3);
  await context.close();
});

test("an email to the built-in address becomes a ticket, and its sender gets one receipt", { tag: "@TC-148-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `mail-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The test page stands in for the mail service: what it sends is handled as a real email.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const outcome = mail.getByRole("status");
  const send = mail.getByRole("button", { name: "Send" });
  await mail.goto("/test-email");
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Subject").fill("Where is my parcel");
  await mail.getByLabel("Message", { exact: true }).fill("It was due on Monday.\nIs it lost?");
  await send.click();
  await expect(outcome).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");

  // The ticket says how it came, and its customer is Tom Baker.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await expect(ticket.getByText(/^#2 · created .+ by email$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee")).toHaveValue("");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Tom Baker");
  await expect(lines.nth(0).getByText("It was due on Monday.\nIs it lost?")).toBeVisible();
  await expect(lines.nth(0).getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.nth(1)).toContainText("Tom Baker created the ticket by email");

  // The same email again makes nothing, and one to an address no workspace has is dropped: Tom has one receipt.
  await send.click();
  await expect(outcome).toHaveText("Ticket #2 in Smoke Test Co was already made from this email. Nothing new was made or sent.");
  await mail.getByRole("link", { name: "Start a new email" }).click();
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(`${subdomain}-x@mail.chatnow.help`);
  await send.click();
  await expect(outcome).toContainText("Dropped");
  await page.reload();
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toHaveCount(1);
  await expect.poll(async () => (await emailsToTom()).length).toBe(1);
  expect((await emailsToTom())[0]).toMatchObject({
    from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`,
    replyTo: `${subdomain}@mail.chatnow.help`,
    subject: "Re: Where is my parcel [#2]",
  });
  await context.close();
});

test("a reply by email joins its ticket and reopens it, and someone else's makes their own", { tag: "@TC-149-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `reply-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const sam = `sam-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  /** Sends an email in from the test page, which stands in for the mail service, and gives what became of it. */
  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; subject: string; message: string; inReplyTo?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(values.subject);
    await mail.getByLabel("Message", { exact: true }).fill(values.message);
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByRole("button", { name: "Send" }).click();
    return mail.getByRole("status");
  };
  const quoted = "\n\nOn Thu, 24 Dec 2026 at 10:02, Smoke Test Co Support <smoke@mail.chatnow.help> wrote:\n\n> Is this the right address?";

  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday." })).toContainText("Ticket #2 made");

  // Priya replies, which leaves the ticket Pending.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(status).toHaveValue("pending");

  // Tom's answer joins it, whatever its subject: only what is new, and the ticket is Open again.
  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Hello again", message: `Yes, it is.${quoted}`, inReplyTo: "2" })).toHaveText(
    "Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.",
  );
  await page.reload();
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(4)).toContainText("Tom Baker");
  await expect(lines.nth(4).getByText("Yes, it is.", { exact: true })).toBeVisible();
  await expect(lines.nth(4).getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.nth(5)).toContainText("Tom Baker replied, so status changed from Pending to Open");
  await expect(status).toHaveValue("open");
  await expect(list.getByRole("listitem").first()).toContainText("#2 · Tom Baker");

  // Sam's answer to the same email is a ticket of Sam's own, which leads to the first.
  await expect(await sendIn({ from: `Sam Lee <${sam}>`, subject: "Re: Where is my parcel [#2]", message: `I can answer that.${quoted}`, inReplyTo: "2" })).toContainText(
    "Ticket #3 made in Smoke Test Co.",
  );
  await page.reload();
  await expect(lines).toHaveCount(6);
  await list.getByRole("listitem").filter({ hasText: "#3 · Sam Lee" }).getByRole("link").click();
  await expect(ticket.getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0).getByText("I can answer that.", { exact: true })).toBeVisible();
  await expect(lines.nth(2)).toContainText("Sam Lee sent this in reply to ticket #2");
  await lines.nth(2).getByRole("link", { name: "#2" }).click();
  await expect(ticket.getByText(/^#2 · created .+ by email$/)).toBeVisible();
  await expect(lines).toHaveCount(6);
  await context.close();
});

// Held emails (#150): what a machine or the business itself sends waits in Held, and nothing is sent back.
test("automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket", { tag: "@TC-150-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `held-mail-${Date.now()}@example.com`;
  const tom = `tom-away-${Date.now()}@example.com`;
  const loop = `loop-${Date.now()}@example.com`;
  const emailsTo = async (to: string) => (await readCapturedEmails()).filter((m) => m.to === to).length;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  /** Sends an email in from the test page, which stands in for the mail service, and gives what became of it. */
  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; subject: string; message?: string; inReplyTo?: string; kind?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(values.subject);
    await mail.getByLabel("Message", { exact: true }).fill(values.message ?? "Hello.");
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByLabel("Kind of email").selectOption({ label: values.kind ?? "Ordinary email" });
    await mail.getByRole("button", { name: "Send" }).click();
    return mail.getByRole("status");
  };

  await expect(await sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(() => emailsTo(tom)).toBe(1);

  // Priya replies, which leaves the ticket Pending.
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const rows = inbox.getByRole("listitem");
  const parcel = page.getByRole("region", { name: "Where is my parcel" });
  const lines = parcel.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await page.reload();
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = parcel.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(lines).toHaveCount(4);
  const [sentToTom, sentToPriya] = [await emailsTo(tom), await emailsTo(email)];

  // An out-of-office answer, delivered twice, a failure notice and Priya's own email are held.
  const away = { from: `Tom Baker <${tom}>`, subject: "Out of office", message: "I am away until Monday.", inReplyTo: "2", kind: "Automatic reply" };
  await expect(await sendIn(away)).toHaveText("Held in Smoke Test Co: Automatic reply. Nothing was sent.");
  await mail.getByRole("button", { name: "Send" }).click();
  await expect(mail.getByRole("status")).toHaveText("Already held in Smoke Test Co from this email: Automatic reply. Nothing new was held or sent.");
  await expect(await sendIn({ from: "Mail Delivery <mailer-daemon@example.com>", subject: "Undelivered mail", kind: "Delivery failure notice" })).toHaveText(
    "Held in Smoke Test Co: Delivery failure notice. Nothing was sent.",
  );
  await expect(await sendIn({ from: email, subject: "A note to myself" })).toHaveText("Held in Smoke Test Co: From a staff member. Nothing was sent.");

  // The ticket has nothing new; the three wait in Held, the newest first.
  await page.reload();
  await expect(lines).toHaveCount(4);
  await expect(parcel.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await inbox.getByRole("button", { name: /^Status: / }).click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: "Held" }).click();
  const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
  const row = (subject: string, sender: string, reason: string) =>
    new RegExp(`^${subject}${time}${sender}${reason}Deleted for good in 14 daysMake a ticketDelete$`);
  await expect(rows).toHaveText([
    row("A note to myself", email, "From a staff member"),
    row("Undelivered mail", "Mail Delivery · mailer-daemon@example.com", "Delivery failure notice"),
    row("Out of office", `Tom Baker · ${tom}`, "Automatic reply"),
  ]);

  // Let through, Tom's joins the ticket it answers and reopens it.
  await rows.filter({ hasText: "Out of office" }).getByRole("link").click();
  const message = page.getByRole("region", { name: "Out of office" });
  await expect(message.getByText("Automatic reply · Deleted for good in 14 days")).toBeVisible();
  await expect(message.getByText("I am away until Monday.")).toBeVisible();
  await expect(message.getByText("By email", { exact: true })).toBeVisible();
  await message.getByRole("button", { name: "Make a ticket" }).click();
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(4)).toContainText("I am away until Monday.");
  await expect(lines.nth(5)).toContainText("Tom Baker replied, so status changed from Pending to Open");

  // Priya's own becomes a ticket of its own, which says who made it.
  await rows.filter({ hasText: "A note to myself" }).getByRole("button", { name: "Make a ticket" }).click();
  const note = page.getByRole("region", { name: "A note to myself" });
  await expect(note.getByText(/^#3 · created .+ by email$/)).toBeVisible();
  const noteLines = note.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(noteLines).toHaveCount(3);
  await expect(noteLines.nth(2)).toContainText("Priya Shah made the ticket from a held message");
  await expect(rows).toHaveCount(1);

  // The 21st email from one sender within the hour is held.
  for (let number = 4; number <= 23; number++) {
    await expect(await sendIn({ from: `Loop <${loop}>`, subject: "Loop" })).toContainText(`Ticket #${number} made`);
  }
  await expect(await sendIn({ from: `Loop <${loop}>`, subject: "Loop" })).toHaveText("Held in Smoke Test Co: Too many emails from this sender. Nothing was sent.");
  // The 20 receipts are the last emails: nothing went to anyone whose email was held.
  await expect.poll(() => emailsTo(loop)).toBe(20);
  expect([await emailsTo(tom), await emailsTo(email), await emailsTo("mailer-daemon@example.com")]).toEqual([sentToTom, sentToPriya, 0]);
  await context.close();
});

// A bounce (#151): staff see it on the reply, and the ticket comes back, with the ticket left open on screen.
test("a reply that couldn't be delivered says so and reopens the ticket, without a reload", { tag: "@TC-151-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `bounce-${Date.now()}@example.com`;
  const tom = `tom-bounce-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  const bounceLastReply = async (number: string) => {
    await mail.goto("/test-email");
    await mail.getByLabel("Workspace's address").fill(address);
    await mail.getByLabel("Bounce the last reply on ticket #").fill(number);
    await mail.getByRole("button", { name: "Bounce" }).click();
    return mail.getByRole("status");
  };
  await mail.goto("/test-email");
  await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await mail.getByLabel("To", { exact: true }).fill(address);
  await mail.getByLabel("Subject").fill("Where is my parcel");
  await mail.getByRole("button", { name: "Send" }).click();
  await expect(mail.getByRole("status")).toContainText("Ticket #2 made");
  await expect(await bounceLastReply("2")).toHaveText("Nothing bounced: that workspace has no such ticket, or no reply on it was emailed.");

  // Two replies; the ticket is left Pending.
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await page.reload();
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  for (const [text, line] of [["Is this the right address?", 2], ["Are you there?", 4]] as const) {
    await composer.getByLabel("Your reply").fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
    await expect(lines.nth(line)).toContainText(text);
    await expect(lines.nth(line)).toContainText(`Emailed to ${tom}`);
  }
  await expect(lines).toHaveCount(5);
  await expect(status).toHaveValue("pending");
  // What is being typed stays when the news comes.
  await composer.getByLabel("Your reply").fill("One more thing");

  // The second bounces: its mark, the status and the history change by themselves, and a screen reader hears it.
  const words = "A reply couldn't be delivered, so status changed from Pending to Open";
  await expect(await bounceLastReply("2")).toHaveText(`The last reply on ticket #2 in Smoke Test Co couldn't be delivered to ${tom}.`);
  await expect(lines.nth(4)).toContainText(`Couldn't be delivered to ${tom}`, { timeout: 75_000 });
  await expect(lines).toHaveCount(6);
  await expect(lines.nth(5)).toContainText(words);
  await expect(ticket.getByRole("status").filter({ hasText: words })).toHaveCount(1);
  await expect(status).toHaveValue("open");
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  await expect(composer.getByLabel("Your reply")).toHaveValue("One more thing");
  await expect(list.getByRole("listitem").filter({ hasText: "#2 · Tom Baker" })).toContainText("Open");

  // The same bounce again changes nothing.
  await expect(await bounceLastReply("2")).toHaveText("The last reply on ticket #2 in Smoke Test Co had already bounced. Nothing changed.");
  await page.reload();
  await expect(lines).toHaveCount(6);
  await context.close();
});

test("the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there", { tag: "@TC-152-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `move-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const old = await signUp(page, email);
  const moved = `${old}-b`;
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  // The same owner, signed in on a second computer.
  const second = await browser.newContext();
  const elsewhere = await second.newPage();
  await elsewhere.goto(`${site(old)}/sign-in`);
  await signIn(elsewhere, email);
  await expect(elsewhere).toHaveURL(`${site(old)}/inbox`);

  // Escape and Cancel shut the dialog, change nothing and give focus back to the button.
  await openHere(page, "/settings/workspace");
  const open = page.getByRole("region", { name: "Workspace" }).getByRole("button", { name: "Change subdomain" });
  const dialog = page.getByRole("dialog", { name: "Change subdomain" });
  const subdomain = dialog.getByRole("textbox", { name: "New subdomain" });
  const passwordBox = dialog.getByLabel("Your password");
  const change = dialog.getByRole("button", { name: "Change subdomain" });
  await open.click();
  await expect(subdomain).toBeFocused();
  expect((await dialog.boundingBox())!.width).toBe(480);
  await subdomain.fill(moved);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(subdomain).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();

  // It needs another subdomain that is free, and the owner's password; a refusal keeps what was typed.
  await open.click();
  await subdomain.fill(old);
  await expect(dialog.getByText("That's already your subdomain")).toBeVisible();
  await expect(dialog.getByText("Taken", { exact: true })).toHaveCount(0);
  await subdomain.fill(moved);
  await expect(dialog.getByText("Available", { exact: true })).toBeVisible();
  await expect(dialog.getByText(`${moved}.localhost is available`)).toBeVisible();
  await change.click();
  await expect(dialog.getByText("Enter your password")).toBeVisible();
  await expect(passwordBox).toBeFocused();
  await passwordBox.fill("not-the-password-1");
  await change.click();
  await expect(dialog.getByText("That password is wrong")).toBeVisible();
  await expect(passwordBox).toBeFocused();
  await expect(subdomain).toHaveValue(moved);

  // The right one moves the helpdesk: the owner is at the new address's sign-in page.
  await passwordBox.fill(password);
  await change.click();
  await expect(page).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await expect(page.getByText(`Your subdomain is now ${moved}. Sign in to carry on.`)).toBeVisible();

  // The second computer is signed out too: the old address leads to the same page at the new one, which asks to sign in.
  await elsewhere.goto(`${site(old)}/inbox`);
  await expect(elsewhere).toHaveURL(new RegExp(`^${site(moved)}/sign-in`));
  await elsewhere.goto(`${site(old)}/contact?from=old`);
  await expect(elsewhere).toHaveURL(`${site(moved)}/contact?from=old`);

  // The owner is told by email, and nobody else can take the old subdomain.
  const news = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.subject === "Smoke Test Co's helpdesk has a new address");
  await expect.poll(async () => (await news()).length).toBe(1);
  const { text } = (await news())[0];
  expect(text).toContain(`Priya Shah changed the subdomain from ${old} to ${moved}.`);
  expect(text).toContain(`Your helpdesk's email address is now ${moved}@mail.chatnow.help.`);
  await elsewhere.goto("/sign-up");
  await elsewhere.getByLabel("Subdomain").fill(old);
  await expect(elsewhere.getByText("That subdomain is taken")).toBeVisible();

  // An email to the old address still becomes a ticket, answered from the new one.
  await elsewhere.goto("/test-email");
  await elsewhere.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await elsewhere.getByLabel("To", { exact: true }).fill(`${old}@mail.chatnow.help`);
  await elsewhere.getByLabel("Subject").fill("Where is my parcel");
  await elsewhere.getByRole("button", { name: "Send" }).click();
  await expect(elsewhere.getByRole("status")).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
  await expect.poll(async () => (await readCapturedEmails()).find((m) => m.to === tom)?.from).toBe(
    `Smoke Test Co Support <${moved}@mail.chatnow.help>`,
  );
  await second.close();

  // The owner signs in at the new address. Switching back is allowed, and is the second change of the 30 days.
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(moved)}/inbox`);
  await openHere(page, "/recent-sign-ins");
  await expect(page.getByText("Signed out: subdomain changed").first()).toBeVisible();
  await openHere(page, "/settings/workspace");
  await open.click();
  await subdomain.fill(old);
  await passwordBox.fill(password);
  await change.click();
  await expect(page).toHaveURL(new RegExp(`^${site(old)}/sign-in`));
  await signIn(page, email);
  await expect(page).toHaveURL(`${site(old)}/inbox`);

  // A third is refused until the first of the two is 30 days old.
  await openHere(page, "/settings/workspace");
  await open.click();
  await expect(dialog.getByText(/^You've changed the subdomain twice in 30 days\. You can change it again on \d{1,2} [A-Z][a-z]{2} \d{4}\.$/)).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(open).toBeFocused();
});

test("the owner copies the helpdesk's address, and changes the sender name and the switch that emails to customers use", { tag: "@TC-153-01" }, async ({ page, context }) => {
  test.setTimeout(90_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const email = `sender-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const menu = page.getByRole("navigation", { name: "Settings" });
  const pane = page.getByRole("region", { name: "Email", exact: true });
  const senderName = pane.getByRole("textbox", { name: "Sender name" });
  const poweredBy = pane.getByRole("switch", { name: 'Show "Powered by ChatNow" on emails' });
  const save = pane.getByRole("button", { name: "Save changes" });
  const saved = pane.getByRole("status").getByText("Changes saved");
  await openHere(page, "/settings");
  await menu.getByRole("link", { name: "Email" }).click();
  await expect(page).toHaveURL(/\/settings\/email$/);
  await expect(menu.getByRole("link", { name: "Email" })).toHaveAttribute("aria-current", "page");
  await expect(pane.getByRole("heading", { level: 2, name: "Email" })).toBeVisible();

  // The address, which Copy puts on the clipboard, saying so for 2 seconds.
  const address = pane.getByRole("group", { name: "Your helpdesk's email address" });
  await expect(address).toContainText(`${subdomain}@mail.chatnow.help`);
  await expect(address).toContainText("Email sent to this address becomes a ticket, and your replies come from it.");
  await address.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(address.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${subdomain}@mail.chatnow.help`);
  await expect(address.getByRole("button", { name: "Copy", exact: true })).toBeVisible();

  // What a workspace starts with.
  await expect(senderName).toHaveValue("Smoke Test Co Support");
  await expect(pane.getByText("The name customers see on your emails.")).toBeVisible();
  await expect(poweredBy).toBeChecked();
  await expect(pane.getByText("· On")).toBeVisible();
  expect(await poweredBy.boundingBox()).toMatchObject({ width: 48, height: 28 });
  await expect(pane.getByText("You can email customers 100 times a day. 0 used today.")).toBeVisible();

  // The switch turns by keyboard, and only Save changes saves it.
  await poweredBy.focus();
  await page.keyboard.press("Space");
  await expect(poweredBy).not.toBeChecked();
  await expect(pane.getByText("· Off")).toBeVisible();
  await page.reload();
  await expect(poweredBy).toBeChecked();

  // A bad sender name is refused under its field, which takes focus, and the switch stays as it was turned.
  await poweredBy.click();
  await senderName.fill(" ");
  await save.click();
  await expect(pane.getByText("Enter a sender name")).toBeVisible();
  await expect(senderName).toBeFocused();
  await expect(poweredBy).not.toBeChecked();
  await senderName.fill("x".repeat(61));
  await save.click();
  await expect(pane.getByText("Use 60 characters or fewer")).toBeVisible();

  // A good one is saved together with the switch.
  await senderName.fill("  Smoke Customer Care ");
  await save.click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(senderName).toHaveValue("Smoke Customer Care");
  await expect(poweredBy).not.toBeChecked();
  await expect(saved).toHaveCount(0);

  // The next reply comes from that name and is signed with it, without "Powered by ChatNow", and counts as used.
  await openHere(page, "/inbox");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await list.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
  expect((await readCapturedEmails()).find((m) => m.to === tom)).toMatchObject({
    from: `Smoke Customer Care <${subdomain}@mail.chatnow.help>`,
    text: "It's on its way.\n\nPriya\nSmoke Customer Care",
  });

  // The customer pages keep the line. A name the owner typed stays when the workspace is renamed, with no question.
  await openHere(page, "/contact");
  await expect(page.getByRole("contentinfo")).toHaveText("Powered by ChatNow");
  await openHere(page, "/settings/workspace");
  const workspacePane = page.getByRole("region", { name: "Workspace" });
  await workspacePane.getByRole("textbox", { name: "Workspace name" }).fill("Renamed Co");
  await workspacePane.getByRole("button", { name: "Save changes" }).click();
  await expect(workspacePane.getByRole("status").getByText("Changes saved")).toBeVisible();
  await menu.getByRole("link", { name: "Email" }).click();
  await expect(senderName).toHaveValue("Smoke Customer Care");
  await expect(pane.getByText("You can email customers 100 times a day. 1 used today.")).toBeVisible();

  // Dark mode comes from the tokens. A phone shows the page by itself, and nothing scrolls sideways at 320 px.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(pane).toHaveCSS("background-color", "rgb(28, 24, 41)");
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(["Email"]);
  expect((await save.boundingBox())!.height).toBe(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await pane.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menu.getByRole("link", { name: "Email" })).toBeVisible();
});

test("a staff member switches on emails about tickets, and Open ticket leads to the ticket even when signed out", { tag: "@TC-154-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `staff-mail-${Date.now()}@example.com`;
  const tom = `tom-staff-mail-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const aboutTickets = async () => (await readCapturedEmails()).filter((m) => m.to === email && m.text.includes("open Your details"));
  const latest = async (sent: number) => {
    await expect.poll(async () => (await aboutTickets()).length).toBe(sent);
    return (await aboutTickets()).at(-1)!;
  };

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const emailIn = async (subject: string, message: string, outcome: string, inReplyTo = "") => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Message", { exact: true }).fill(message);
    await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
    await mail.getByRole("button", { name: "Send" }).click();
    await expect(mail.getByRole("status")).toContainText(outcome);
  };

  // Off until they turn it on: this ticket is never emailed, as the count of emails below shows.
  await emailIn("Before the switch", "Hello?", "Ticket #2 made");

  // The switch works by keyboard, says its state in words, and is saved by Save changes only.
  const sheet = page.getByRole("dialog", { name: "Your details" });
  const toggle = sheet.getByRole("switch", { name: "Email me about new tickets and customer replies" });
  const openDetails = async () => {
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name: "Your details" }).click();
  };
  await openDetails();
  await expect(toggle).not.toBeChecked();
  await expect(sheet.getByText("· Off")).toBeVisible();
  await toggle.press("Space");
  await expect(sheet.getByText("· On")).toBeVisible();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await openDetails();
  await expect(toggle).not.toBeChecked();
  await toggle.press("Space");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await openDetails();
  await expect(toggle).toBeChecked();
  await expect(sheet.getByText("· On")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();

  // A new ticket, then a reply on it: each one email, from ChatNow itself, with the customer's message.
  await emailIn("Where is my parcel", "It was due on Monday.", "Ticket #3 made");
  const first = await latest(1);
  expect(first.subject).toBe("New ticket #3: Where is my parcel");
  expect(first.text).toContain(`Tom Baker (${tom}) wrote:\n\nIt was due on Monday.`);
  expect(first.from).toBeUndefined();
  await emailIn("Re: Where is my parcel", "Any news?", "Reply added to ticket #3", "3");
  const second = await latest(2);
  expect(second.subject).toBe("Tom Baker replied on #3: Where is my parcel");
  expect(second.text).toContain("Any news?");

  // The owner's own reply isn't emailed to them, but its bounce is.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("3");
  await mail.getByRole("button", { name: "Bounce" }).click();
  const third = await latest(3);
  expect(third.subject).toBe("Your reply on #3 couldn't be delivered");
  expect(third.text).toContain(`couldn't be delivered to ${tom}. Check the address is right. The ticket is Open again.`);

  // "Open ticket", in a browser that isn't signed in: signing in leads on to the ticket.
  const link = third.html.match(/<a href="([^"]+)"[^>]*>Open ticket<\/a>/)![1];
  expect(new URL(link).origin).toBe(site(subdomain));
  await mail.goto(link);
  await expect(mail).toHaveURL(/\/sign-in\?ticket=/);
  await signIn(mail, email);
  await expect(mail).toHaveURL(link);
  await expect(mail.getByRole("region", { name: "Where is my parcel" })).toBeVisible();
  // Signed in there already, it opens at once.
  await page.goto(link);
  await expect(ticket).toBeVisible();
  await context.close();
});

test("the owner suspends a customer, whose replies are then saved but not emailed, and lifts it", { tag: "@TC-185-01" }, async ({ page }) => {
  const email = `suspender-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const emailsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
  await page.setViewportSize({ width: 1360, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await inbox.getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  await expect(panel.getByText("Suspended")).toHaveCount(0);

  // Suspending: no dialog, the pill beside the name and in the list, the box, and no more Suspend customer.
  await panel.getByRole("link", { name: "Open customer" }).click();
  const customer = page.getByRole("region", { name: "Tom Baker", exact: true });
  const suspend = customer.getByRole("button", { name: "Suspend customer" });
  const box = customer.getByRole("status").filter({ hasText: /suspen/i });
  await suspend.click();
  await expect(box).toContainText("Tom Baker is suspended. Anything new they send is held, and they are emailed nothing.");
  await expect(box).toBeFocused();
  await expect(suspend).toHaveCount(0);
  await expect(customer.getByText("Suspended", { exact: true })).toBeVisible();
  const list = page.getByRole("region", { name: "Customers", exact: true });
  await expect(list.getByRole("link", { name: /Tom Baker/ }).getByText("Suspended", { exact: true })).toBeVisible();
  await expect(list.getByText("Suspended", { exact: true })).toHaveCount(1);

  // The sample customer can't be suspended.
  await list.getByRole("link", { name: /Sample customer/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample customer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suspend customer" })).toHaveCount(0);

  // Their ticket is as it was. A reply is saved with its status, with the warning before and the line after, and no email.
  await openHere(page, "/inbox");
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(panel.getByText("Suspended", { exact: true })).toBeVisible();
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(ticket.getByText("Tom Baker is suspended, so this reply won't be emailed.")).toBeVisible();
  await expect(ticket.getByText(`Emailed to ${tom}`)).toHaveCount(0);
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByLabel("Then set status to").selectOption("Solved");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(lines.nth(2)).toContainText("Not emailed: the customer was suspended");
  await expect(lines.nth(3)).toContainText("changed status from New to Solved");
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  expect(await emailsToTom()).toEqual([]);

  // Lifted: the pill and the box go, and the page says so.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await box.getByRole("button", { name: "Lift suspension" }).click();
  await expect(box).toHaveText("Suspension lifted.");
  await expect(suspend).toBeVisible();
  // Not looked for on the whole page: the browser keeps the ticket just left, hidden, with its pill.
  await expect(customer.getByText("Suspended", { exact: true })).toHaveCount(0);
  await expect(list.getByText("Suspended", { exact: true })).toHaveCount(0);

  // The reply can now be sent.
  await customer.getByRole("link", { name: /Where is my parcel/ }).first().click();
  await expect(ticket.getByText("so this reply won't be emailed.")).toHaveCount(0);
  await expect(lines.nth(2)).toContainText("Not emailed: the customer was suspended");
  await lines.nth(2).getByRole("button", { name: "Send again" }).click();
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  expect((await emailsToTom()).map((m) => m.text.split("\n")[0])).toEqual(["It's on its way."]);

  // Back on the customer's page, it doesn't say "Suspension lifted." again.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await expect(suspend).toBeVisible();
  await expect(customer.getByText("Suspension lifted.")).toHaveCount(0);
});

// What a suspended customer sends (#186) waits in Held, and nothing tells them.
test("a suspended customer's email, reply and form request are held, and lifting the suspension lets them through", { tag: "@TC-186-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `holder-${Date.now()}@example.com`;
  const tom = `tom-held-back-${Date.now()}@example.com`;
  const subjectsToTom = async () => (await readCapturedEmails()).filter((m) => m.to === tom).map((m) => m.subject);
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext();
  const outside = await context.newPage();
  const heading = outside.getByRole("heading", { level: 1 });
  const sendIn = async (values: { subject: string; message?: string; inReplyTo?: string }) => {
    await outside.goto("/test-email");
    await outside.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await outside.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await outside.getByLabel("Subject").fill(values.subject);
    await outside.getByLabel("Message", { exact: true }).fill(values.message ?? "Hello.");
    await outside.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await outside.getByRole("button", { name: "Send" }).click();
    return outside.getByRole("status");
  };
  const sendForm = async (subject: string) => {
    await outside.goto(`${site(subdomain)}/contact`);
    await outside.getByLabel("First name").fill("Tom");
    await outside.getByLabel("Surname").fill("Baker");
    await outside.getByLabel("Email").fill(tom);
    await outside.getByLabel("Subject").fill(subject);
    await outside.getByLabel("Message").fill("Please help.");
    await outside.getByLabel("I'm not a robot").check();
    await outside.getByRole("button", { name: "Send request" }).click();
    await expect(heading).toHaveText("Check your email to send your request");
  };

  // Tom's ticket, and a request whose link he hasn't opened when he is suspended.
  await expect(await sendIn({ subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(subjectsToTom).toEqual(["Where is my parcel [#2]"].map((subject) => `Re: ${subject}`));
  await sendForm("Before");
  await expect.poll(async () => (await subjectsToTom()).length).toBe(2);
  const link = await linkFor(tom);
  await page.reload();
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  await panel.getByRole("link", { name: "Open customer" }).click();
  const customer = page.getByRole("region", { name: "Tom Baker", exact: true });
  const box = customer.getByRole("status").filter({ hasText: /suspen/i });
  await customer.getByRole("button", { name: "Suspend customer" }).click();
  await expect(box).toContainText("Tom Baker is suspended.");

  // Everything he sends looks sent to him.
  for (let opening = 1; opening <= 2; opening++) {
    await outside.goto(link);
    await expect(heading).toHaveText("Request sent");
    await expect(outside.getByText(`We'll reply by email to ${tom}.`)).toBeVisible();
    await expect(outside.getByText("reference")).toHaveCount(0);
    await expect(outside.getByRole("heading", { name: "One more thing" })).toHaveCount(0);
  }
  const heldNow = "Held in Smoke Test Co: From a suspended customer. Nothing was sent.";
  await expect(await sendIn({ subject: "Cheap watches" })).toHaveText(heldNow);
  await expect(await sendIn({ subject: "Any news", message: "Any news on my parcel?", inReplyTo: "2" })).toHaveText(heldNow);
  await sendForm("Refund");

  // All four wait in Held.
  await openHere(page, "/inbox?status=held");
  const rows = inbox.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  for (const subject of ["Before", "Cheap watches", "Any news", "Refund"]) {
    await expect(rows.filter({ hasText: subject })).toContainText("From a suspended customerDeleted for good in 14 days");
  }

  // Make a ticket lets one through, and he stays suspended.
  await rows.filter({ hasText: "Cheap watches" }).getByRole("button", { name: "Make a ticket" }).click();
  await expect(page.getByRole("region", { name: "Cheap watches" }).getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(rows).toHaveCount(3);
  await expect(panel.getByText("Suspended", { exact: true })).toBeVisible();
  expect(await subjectsToTom()).toHaveLength(2);

  // Lifting lets the rest through: the requests' receipts go, and the reply is on its ticket.
  await panel.getByRole("link", { name: "Open customer" }).click();
  await box.getByRole("button", { name: "Lift suspension" }).click();
  await expect(box).toHaveText("Suspension lifted. 3 held messages from Tom Baker are now tickets.");
  await expect.poll(async () => (await subjectsToTom()).slice(2)).toEqual(["Before [#4]", "Refund [#5]"]);
  await openHere(page, "/inbox?status=held");
  await expect(inbox.getByText("Nothing is held.")).toBeVisible();
  await openHere(page, "/inbox");
  await inbox.getByRole("link", { name: /^Where is my parcel/ }).click();
  const lines = page.getByRole("region", { name: "Where is my parcel" }).getByRole("list", { name: "Conversation" }).getByRole("listitem");
  await expect(lines.last()).toContainText("Any news on my parcel?");
  await context.close();
});

test("an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets", { tag: "@TC-187-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const email = `spammed-${Date.now()}@example.com`;
  const tom = `tom-spam-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  const suspended = panel.getByText("Suspended", { exact: true });
  const spam = page.getByRole("button", { name: "Mark as spam" });

  // Not on the sample ticket.
  await inbox.getByRole("link", { name: /^SAMPLE/ }).click();
  await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  await expect(spam).toHaveCount(0);

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  for (const subject of ["Where is my parcel", "Cheap watches"]) {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(tom);
    if (subject === "Where is my parcel") await sheet.getByLabel("Customer name").fill("Tom Baker");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Hello.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  }
  const ticket = page.getByRole("region", { name: "Cheap watches" });
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const bar = page.getByRole("status").filter({ hasText: "Ticket #3" });
  const goneAt = /It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./;

  // One click, no dialog: the ticket goes and its customer is suspended, so what they send next is held.
  await expect(ticket).toBeVisible();
  await spam.click();
  await expect(bar).toContainText("Ticket #3 marked as spam and deleted, and Tom Baker is suspended. It's deleted");
  await expect(bar).toContainText(goneAt);
  await expect(bar).toBeFocused();
  await expect(inbox.getByRole("link", { name: /^Cheap watches/ })).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: /^Where is my parcel/ })).toBeVisible();
  const context = await browser.newContext();
  const outside = await context.newPage();
  await outside.goto("/test-email");
  await outside.getByLabel("From").fill(`Tom Baker <${tom}>`);
  await outside.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
  await outside.getByLabel("Subject").fill("Refund");
  await outside.getByLabel("Message", { exact: true }).fill("Hello.");
  await outside.getByRole("button", { name: "Send" }).click();
  await expect(outside.getByRole("status")).toHaveText("Held in Smoke Test Co: From a suspended customer. Nothing was sent.");
  await context.close();

  // Undo takes both back, and what was held is a ticket.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(ticket).toBeVisible();
  await expect(lines.nth(-2)).toContainText("Priya Shah marked the ticket as spam");
  await expect(lines.last()).toContainText("Priya Shah restored the ticket");
  await expect(spam).toBeFocused();
  await expect(suspended).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: /^Refund/ })).toBeVisible();

  // Restoring it from Deleted tickets leaves the customer suspended.
  await spam.click();
  await expect(bar).toContainText("and Tom Baker is suspended.");
  await openHere(page, "/inbox?status=deleted");
  const row = inbox.getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("#3 · Tom Baker · Marked as spam");
  await row.getByRole("button", { name: "Restore" }).click();
  await expect(ticket).toBeVisible();
  await expect(suspended).toBeVisible();

  // Suspended already: the bar doesn't say so, and Undo leaves them suspended.
  await spam.click();
  await expect(bar).toContainText("Ticket #3 marked as spam and deleted. It's deleted for good");
  await bar.getByRole("button", { name: "Undo" }).click();
  await expect(ticket).toBeVisible();
  await expect(suspended).toBeVisible();
});

test("one email signs up at two workspaces, and each has its own password and its own sign-ins", { tag: "@TC-215-01" }, async ({ page }) => {
  test.setTimeout(90_000);
  const email = `twice-${Date.now()}@example.com`;
  const passwords = ["first-password-1", "second-password-2"];
  const first = await signUp(page, email, passwords[0]);
  await verify(page, await linkFor(email));
  expect(new URL(page.url()).origin).toBe(site(first));

  // The same email again, now that its login is verified: a sign-up like any other.
  const firstLink = await linkFor(email);
  const second = await signUp(page, email, passwords[1]);
  await expect.poll(() => linkFor(email)).not.toBe(firstLink);
  await verify(page, await linkFor(email));
  expect(new URL(page.url()).origin).toBe(site(second));
  const mails = (await readCapturedEmails()).filter((m) => m.to === email).map((m) => m.subject);
  expect(mails).toEqual(["Confirm your email address", "Confirm your email address"]);

  // Signing out of the second leaves the first signed in.
  await signOutFromInbox(page);
  await expect(page).toHaveURL(`${site(second)}/sign-in`);
  await page.goto(`${site(first)}/inbox`);
  await expectInboxOf(page, "Smoke Test Co");
  await signOutFromInbox(page);
  await expect(page).toHaveURL(`${site(first)}/sign-in`);

  // Each workspace takes its own password and refuses the other's.
  for (const [subdomain, own, other] of [[first, passwords[0], passwords[1]], [second, passwords[1], passwords[0]]]) {
    await page.goto(`${site(subdomain)}/sign-in`);
    await signIn(page, email, other);
    await expect(page.getByText("Email or password is wrong")).toBeVisible();
    await signIn(page, email, own);
    await expect(page).toHaveURL(`${site(subdomain)}/inbox`);
  }

  // Each lists only its own sign-ins.
  for (const subdomain of [first, second]) {
    await page.goto(`${site(subdomain)}/recent-sign-ins`);
    const rows = page.getByRole("listitem");
    await expect(rows).toHaveCount(4);
    for (const [i, event] of ["Signed in", "Wrong password", "Signed out", "Signed in"].entries()) await expect(rows.nth(i)).toContainText(event);
  }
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

test("the components page shows every form field in each of its states, without signing in", { tag: "@TC-223-01" }, async ({ page }) => {
  const modes = [
    { colorScheme: "light", muted: "rgb(75, 67, 99)", edge: "rgb(139, 132, 163)", danger: "rgb(185, 28, 28)", fill: "rgb(246, 245, 251)", violet: "rgb(109, 40, 217)" },
    { colorScheme: "dark", muted: "rgb(171, 164, 194)", edge: "rgb(119, 112, 143)", danger: "rgb(252, 165, 165)", fill: "rgb(18, 16, 25)", violet: "rgb(196, 181, 253)" },
  ] as const;
  const components = ["Field", "TextAreaField", "SelectField", "PhoneField", "DateField", "CheckboxField", "Switch", "EmailField", "PasswordField", "SubdomainField", "TimezoneField"];
  /** One field in one state: its control (the phone field's is the number), and the box that has the edge and focus ring. */
  const sample = (component: string, state: string | RegExp) => {
    const control = page
      .getByRole("region", { name: component, exact: true })
      .getByRole("group", { name: state, exact: true })
      .locator("input, select, textarea")
      .last();
    return { control, box: component === "SubdomainField" ? control.locator("xpath=..") : control };
  };

  for (const { colorScheme, muted, edge, danger, fill, violet } of modes) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/components");
    await expect(page.getByRole("heading", { level: 1, name: "Components" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Fields" })).toBeVisible();
    // The keyboard was used last, so focus shows its ring.
    await page.keyboard.press("Tab");
    for (const component of components) {
      const normal = sample(component, /^Normal/);
      await normal.control.hover();
      await expect(normal.box).toHaveCSS("border-top-color", muted);
      await normal.control.focus();
      await expect(normal.box).toHaveCSS("outline-style", "solid");
      await expect(normal.box).toHaveCSS("outline-color", violet);

      const error = sample(component, "Error");
      await expect(error.control).toHaveAttribute("aria-invalid", "true");
      await expect(error.control).toHaveAccessibleDescription(/This is an error message\.$/);
      await error.control.hover();
      await expect(error.box).toHaveCSS("border-top-color", danger);
      await expect(error.box).toHaveCSS("border-top-width", "2px");

      await expect(sample(component, "Help text").control).toHaveAccessibleDescription(/This is help text\.$/);

      const unavailable = sample(component, "Unavailable");
      await expect(unavailable.control).toBeDisabled();
      await unavailable.box.hover();
      await expect(unavailable.box).toHaveCSS("background-color", fill);
      await expect(unavailable.box).toHaveCSS("border-top-color", edge);
      await expect(unavailable.control).toHaveCSS("color", muted);
    }
  }

  // The date by keyboard, in the order this browser (US English) shows it: the form gets YYYY-MM-DD.
  const date = sample("DateField", /^Normal/).control;
  await date.focus();
  await page.keyboard.type("07042027");
  await expect(date).toHaveValue("2027-07-04");

  // The checkbox: Space, and a press on its label.
  const checkbox = sample("CheckboxField", /^Normal/).control;
  await expect(checkbox).toBeChecked();
  await checkbox.press("Space");
  await expect(checkbox).not.toBeChecked();
  await page.getByRole("region", { name: "CheckboxField", exact: true }).getByText("Checkbox", { exact: true }).first().click();
  await expect(checkbox).toBeChecked();

  // On a phone nothing scrolls sideways.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("the components page shows every shared component, and each button look in each of its states", { tag: "@TC-224-01" }, async ({ page }) => {
  const parts = {
    Fields: ["Field", "TimezoneField"],
    Buttons: ['Button look="primary"', 'Button look="outline"', 'Button look="danger"', 'Button look="text"', "SubmitButton", "ButtonLink"],
    "Badges and icons": ["StatusBadge", "PriorityMark", "DeliveryMark", "Pill", "Icon", "Logo"],
    Messages: ["Notice", "ToastCard", "PageBanner"],
    "Dialogs and sheets": ["Dialog", "SideSheet"],
    Layout: ["ListMenu", "Card", "EmptyState", "ReadOnlyValue", "CopyButton"],
  };
  const grey = "rgb(107, 114, 128)";
  const clear = "rgba(0, 0, 0, 0)";
  const modes = [
    { colorScheme: "light", ring: "rgb(109, 40, 217)", muted: "rgb(75, 67, 99)", primary: "rgb(76, 29, 149)", violet: "rgb(76, 29, 149)", danger: "rgb(153, 27, 27)" },
    { colorScheme: "dark", ring: "rgb(196, 181, 253)", muted: "rgb(171, 164, 194)", primary: "rgb(106, 38, 211)", violet: "rgb(221, 214, 254)", danger: "rgb(252, 165, 165)" },
  ] as const;
  const component = (name: string) => page.getByRole("region", { name, exact: true });

  for (const { colorScheme, ring, muted, primary, violet, danger } of modes) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/components");
    for (const [part, names] of Object.entries(parts)) {
      const section = page.getByRole("region", { name: part, exact: true });
      await expect(section.getByRole("heading", { level: 2, name: part, exact: true })).toBeVisible();
      for (const name of names) await expect(section.getByRole("heading", { level: 3, name, exact: true })).toBeVisible();
    }

    const looks = [
      { look: "primary", label: "Save changes", busyLabel: "Saving", over: ["background-color", primary], sizes: 4 },
      { look: "outline", label: "Restore", busyLabel: "Restoring", over: ["color", violet], sizes: 4 },
      { look: "danger", label: "Delete", busyLabel: "Deleting", over: ["color", danger], sizes: 4 },
      { look: "text", label: "Cancel", busyLabel: "Cancelling", over: ["color", violet], sizes: 1 },
    ] as const;
    for (const { look, label, busyLabel, over, sizes } of looks) {
      const samples = component(`Button look="${look}"`);
      const normal = samples.getByRole("group", { name: /^Normal/ }).getByRole("button", { name: label, exact: true });
      await expect(normal).toHaveCount(sizes);
      // The keyboard was used last, so focus shows its ring.
      await page.keyboard.press("Tab");
      await normal.first().focus();
      await expect(normal.first()).toHaveCSS("outline-style", "solid");
      await expect(normal.first()).toHaveCSS("outline-color", ring);
      await normal.first().hover();
      await expect(normal.first()).toHaveCSS(over[0], over[1]);
      await page.mouse.down();
      await expect(normal.first()).toHaveCSS("translate", "0px 1px");
      await page.mouse.up();

      const busy = samples.getByRole("group", { name: "Busy", exact: true }).getByRole("button", { name: busyLabel, exact: true });
      await expect(busy).toHaveCount(sizes);
      await expect(busy.first()).toHaveAttribute("aria-disabled", "true");
      const unavailable = samples.getByRole("group", { name: "Unavailable", exact: true }).getByRole("button", { name: label, exact: true });
      await expect(unavailable).toHaveCount(sizes);
      await expect(unavailable.first()).toBeDisabled();
      for (const off of [busy.first(), unavailable.first()]) {
        await expect(off).toHaveCSS("background-color", look === "text" ? clear : grey);
        await expect(off).toHaveCSS("color", look === "text" ? muted : "rgb(255, 255, 255)");
      }
    }
  }

  // Busy: the dialog's own buttons do nothing by mouse or keyboard, and Escape doesn't shut it; then it shuts by itself.
  const openDialog = page.getByRole("button", { name: "Open dialog" });
  await openDialog.click();
  const dialog = page.getByRole("dialog", { name: "Dialog" });
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("button", { name: "Saving" })).toHaveAttribute("aria-disabled", "true");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(openDialog).toBeFocused();
  await page.getByRole("button", { name: "Open side sheet" }).click();
  await page.getByRole("dialog", { name: "Side sheet" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Status: All" }).click();
  await expect(page.getByRole("menuitemradio", { name: "All statuses" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // On a phone nothing scrolls sideways.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("a UK and an EU workspace's emails are each sent from their own data region, and nothing else about them changes", { tag: "@TC-188-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const customer = await (await browser.newContext()).newPage();
  for (const [region, label] of [["uk", "UK (London)"], ["eu", "EU (Frankfurt)"]] as const) {
    const email = `from-${region}-${Date.now()}@example.com`;
    const tom = `tom-${region}-${Date.now()}@example.com`;
    const sentTo = async (address: string) => (await readCapturedEmails()).filter((m) => m.to === address);

    // ChatNow's own email goes from the region picked at sign-up.
    const subdomain = await signUp(page, email, password, label);
    await verify(page, await linkFor(email));
    expect(await sentTo(email)).toMatchObject([{ subject: "Confirm your email address", region }]);

    const address = `${subdomain}@mail.chatnow.help`;
    await openHere(page, "/settings/email");
    await expect(page.getByRole("group", { name: "Your helpdesk's email address" })).toContainText(address);

    // A customer's request on the web form gets its confirm email, its receipt, then a reply, all from the workspace's region.
    await customer.goto(`${site(subdomain)}/contact`);
    await customer.getByLabel("First name").fill("Tom");
    await customer.getByLabel("Surname").fill("Baker");
    await customer.getByLabel("Email").fill(tom);
    await customer.getByLabel("Subject").fill("Where is my parcel");
    await customer.getByLabel("Message").fill("It was due on Monday.");
    await customer.getByLabel("I'm not a robot").check();
    await customer.getByRole("button", { name: "Send request" }).click();
    const heading = customer.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Check your email to send your request");
    await customer.goto(await linkFor(tom));
    await expect(heading).toHaveText("Request sent");
    await expect.poll(async () => (await sentTo(tom)).length).toBe(2);

    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
    const ticket = page.getByRole("region", { name: "Where is my parcel" });
    await ticket.getByLabel("Your reply").fill("It's on its way.");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
    const from = `Smoke Test Co Support <${address}>`;
    expect(await sentTo(tom)).toMatchObject([
      { region, from, replyTo: address, subject: "Confirm your request to Smoke Test Co Support" },
      { region, from, replyTo: address, subject: "Where is my parcel [#2]", text: expect.stringContaining("Your reference is #2.") },
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("It's on its way.") },
    ]);
  }
});

// The mail service's verdicts (#189): an email with a virus, or that looks like spam, waits in Held until the owner lets it through.
test("an email that may contain a virus and one that looks like spam are held, and each can be made a ticket", { tag: "@TC-189-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `verdicts-${Date.now()}@example.com`;
  const tom = `tom-verdicts-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const context = await browser.newContext();
  const mail = await context.newPage();
  for (const [subject, kind] of [["Your invoice", "May contain a virus"], ["Cheap watches", "Looks like spam"]]) {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
    await mail.getByLabel("To", { exact: true }).fill(`${subdomain}@mail.chatnow.help`);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByLabel("Message", { exact: true }).fill("Please have a look.");
    await mail.getByLabel("Kind of email").selectOption({ label: kind });
    await mail.getByRole("button", { name: "Send" }).click();
    await expect(mail.getByRole("status")).toHaveText(`Held in Smoke Test Co: ${kind}. Nothing was sent.`);
  }
  await context.close();

  // Both wait in Held with their reasons, the newest first.
  await openHere(page, "/inbox?status=held");
  const rows = page.getByRole("region", { name: "Inbox", exact: true }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(/^Cheap watches.*Looks like spamDeleted for good in 14 days/);
  await expect(rows.nth(1)).toContainText(/^Your invoice.*May contain a virusDeleted for good in 14 days/);

  // Make a ticket recovers each, and its sender is sent nothing.
  for (const [subject, number] of [["Your invoice", 2], ["Cheap watches", 3]] as const) {
    await rows.filter({ hasText: subject }).getByRole("button", { name: "Make a ticket" }).click();
    await expect(page.getByRole("region", { name: subject }).getByText(new RegExp(`^#${number} · created .+ by email$`))).toBeVisible();
  }
  await expect(rows).toHaveCount(0);
  expect((await readCapturedEmails()).filter((m) => m.to === tom)).toHaveLength(0);
});

// A bounce (#190) of the last reply on a solved ticket of a UK workspace: only that ticket comes back.
test("a reply on a solved ticket that bounces brings that ticket back to Open and names the address, and no other ticket changes", { tag: "@TC-190-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `failed-${Date.now()}@example.com`;
  const customerOf = (name: string) => `${name}-failed-${Date.now()}@example.com`;
  const [tom, ana] = [customerOf("tom"), customerOf("ana")];
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email, password, "UK (London)");
  await verify(page, await linkFor(email));

  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  for (const [from, subject, number] of [[tom, "Where is my parcel", 2], [ana, "Wrong size", 3]] as const) {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(from);
    await mail.getByLabel("To", { exact: true }).fill(address);
    await mail.getByLabel("Subject").fill(subject);
    await mail.getByRole("button", { name: "Send" }).click();
    await expect(mail.getByRole("status")).toContainText(`Ticket #${number} made`);
  }

  // A reply on each leaves it Solved.
  for (const [subject, to] of [["Where is my parcel", tom], ["Wrong size", ana]]) {
    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
    const ticket = page.getByRole("region", { name: subject });
    await ticket.getByLabel("Your reply").fill("It's sorted.");
    await ticket.getByLabel("Then set status to").selectOption("Solved");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${to}`);
    await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("solved");
  }

  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(address);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Bounce" }).click();
  await expect(mail.getByRole("status")).toHaveText(`The last reply on ticket #2 in Smoke Test Co couldn't be delivered to ${tom}.`);
  await context.close();

  // Only the first is back in the inbox, which shows no solved ticket.
  await openHere(page, "/inbox");
  const list = page.getByRole("region", { name: "Inbox", exact: true });
  await expect(list.getByRole("link", { name: /^Where is my parcel/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Wrong size/ })).toHaveCount(0);
  await list.getByRole("link", { name: /^Where is my parcel/ }).click();
  const back = page.getByRole("region", { name: "Where is my parcel" });
  await expect(back.getByLabel("Status", { exact: true })).toHaveValue("open");
  const conversation = back.getByRole("list", { name: "Conversation" });
  await expect(conversation).toContainText(`Couldn't be delivered to ${tom}`);
  await expect(conversation).toContainText("A reply couldn't be delivered, so status changed from Solved to Open");
});

// Amazon is tried out on previews only (#191): with MAIL_SERVICE empty, as on the live site and here, email comes in and
// goes out at the one address, and Amazon's regional addresses reach nobody.
test("while Resend is in use, a UK and an EU workspace each receive and answer at their one address, and not at Amazon's regional one", { tag: "@TC-191-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const context = await browser.newContext();
  const mail = await context.newPage();
  for (const [region, label] of [["uk", "UK (London)"], ["eu", "EU (Frankfurt)"]] as const) {
    const email = `one-address-${region}-${Date.now()}@example.com`;
    const tom = `tom-one-address-${region}-${Date.now()}@example.com`;
    const subdomain = await signUp(page, email, password, label);
    await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co
    const address = `${subdomain}@mail.chatnow.help`;
    const send = async (to: string, message: string, inReplyTo = "") => {
      await mail.goto("/test-email");
      await mail.getByLabel("From").fill(`Tom Baker <${tom}>`);
      await mail.getByLabel("To", { exact: true }).fill(to);
      await mail.getByLabel("Subject").fill("Where is my parcel");
      await mail.getByLabel("Message", { exact: true }).fill(message);
      await mail.getByLabel("In reply to ticket #").fill(inReplyTo);
      await mail.getByRole("button", { name: "Send" }).click();
    };
    const outcome = mail.getByRole("status");

    // Amazon's address for the workspace is nobody's; its own makes a ticket.
    await send(`${subdomain}@${region}.mail.chatnow.help`, "It was due on Monday.");
    await expect(outcome).toHaveText("Dropped: no workspace has that address, or From has no email address. Nothing was made or sent.");
    await send(address, "It was due on Monday.");
    await expect(outcome).toHaveText("Ticket #2 made in Smoke Test Co. Its receipt is being sent.");
    const sent = async () => (await readCapturedEmails()).filter((m) => m.to === tom);
    await expect.poll(async () => (await sent()).length).toBe(1);

    // The reply goes out from the same address, and the customer's answer to it joins the ticket.
    await openHere(page, "/inbox");
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
    const ticket = page.getByRole("region", { name: "Where is my parcel" });
    await ticket.getByLabel("Your reply").fill("It's on its way.");
    await ticket.getByRole("button", { name: "Send reply" }).click();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText(`Emailed to ${tom}`);
    const from = `Smoke Test Co Support <${address}>`;
    expect(await sent()).toMatchObject([
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("Your reference is #2.") },
      { region, from, replyTo: address, subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("It's on its way.") },
    ]);
    await send(address, "Thank you, it came.", "2");
    await expect(outcome).toHaveText("Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.");
    await page.reload();
    await expect(ticket.getByRole("list", { name: "Conversation" })).toContainText("Thank you, it came.");
  }
  await context.close();
});

// The mark by a reply's time (#250): what became of its email, without a reload, with its words in its details and in toasts.
test("a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go", { tag: "@TC-250-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const email = `marks-${Date.now()}@example.com`;
  const tom = `tom-marks-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const reply = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem").nth(2);
  const toasts = toastsOn(page);
  const mark = (words: string) => reply.getByRole("button", { name: words, exact: true });
  // Its details repeat the mark's own words, for the eyes only.
  const details = (words: string) => reply.locator('[aria-hidden="true"]').getByText(words, { exact: true });
  const colour = async (words: string) => style(mark(words).locator("svg"), "color");

  // Emailed: a toast that goes by itself, a grey tick, and no line.
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  expect(await colour(`Emailed to ${tom}`)).toBe("rgb(75, 67, 99)");
  await expect(toasts).toHaveText("", { timeout: 10_000 });
  await expect(reply.getByRole("paragraph")).toHaveCount(1);

  // The details, by mouse and shut with Escape.
  await mark(`Emailed to ${tom}`).hover();
  await expect(details(`Emailed to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(`Emailed to ${tom}`)).toHaveCount(0);

  // The test page stands in for the mail service.
  const context = await browser.newContext();
  const mail = await context.newPage();
  const address = `${subdomain}@mail.chatnow.help`;
  await mail.goto("/test-email");
  await mail.getByLabel("Address of the workspace").fill(address);
  await mail.getByLabel("Deliver the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Deliver" }).click();
  await expect(mail.getByRole("status")).toHaveText(`The last reply on ticket #2 in Smoke Test Co was delivered to ${tom}.`);

  // Delivered: green, with no toast. By keyboard the details open too.
  await expect(mark(`Delivered to ${tom}`)).toBeVisible({ timeout: 75_000 });
  expect(await colour(`Delivered to ${tom}`)).toBe("rgb(22, 101, 52)");
  await expect(toasts).toHaveText("");
  await page.keyboard.press("Tab");
  await mark(`Delivered to ${tom}`).focus();
  await expect(details(`Delivered to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");

  // Bounced after all: red, with a toast, no Send again, and the ticket is Open.
  await mail.getByLabel("Workspace's address").fill(address);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("2");
  await mail.getByRole("button", { name: "Bounce" }).click();
  await expect(mail.getByRole("status")).toContainText("couldn't be delivered");
  await context.close();
  await expect(toasts).toHaveText(`Couldn't be delivered to ${tom}`, { timeout: 75_000 });
  await expect(mark(`Couldn't be delivered to ${tom}`)).toBeVisible();
  expect(await colour(`Couldn't be delivered to ${tom}`)).toBe("rgb(185, 28, 28)");
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("open");

  // On a phone the details stay inside the screen.
  await page.setViewportSize({ width: 375, height: 812 });
  await mark(`Couldn't be delivered to ${tom}`).evaluate((element) => element.scrollIntoView({ block: "center" }));
  await mark(`Couldn't be delivered to ${tom}`).click();
  await expect(details(`Couldn't be delivered to ${tom}`)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

// CCs (#192): the reply box's To / CC row, one email to everyone, and a CC's own bounce.
test("people are copied in on a ticket and taken off, a reply goes to everyone, and a CC's bounce names their address", { tag: "@TC-192-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const now = Date.now();
  const email = `ccs-${now}@example.com`;
  const [tom, sam, ana, lee] = ["tom", "sam", "ana", "lee"].map((name) => `${name}-ccs-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  for (const [address, name, subject] of [[sam, "Sam Lee", "Broken lid"], [tom, "Tom Baker", "Where is my parcel"]]) {
    await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill(address);
    await sheet.getByLabel("Customer name").fill(name);
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
    await sheet.getByRole("button", { name: "Create ticket" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("region", { name: subject })).toBeVisible();
  }

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const field = composer.getByLabel("CC's email");
  const addCc = composer.getByRole("button", { name: "Add CC", exact: true });

  // No CCs yet, so no word "CC".
  await expect(composer.getByText("Tom Baker", { exact: true })).toBeVisible();
  await expect(composer.getByText("CC", { exact: true })).toHaveCount(0);

  // A known customer, with Enter, which doesn't send the reply; the cursor goes back to Add CC.
  await addCc.click();
  await field.fill(sam);
  await expect(composer.getByText("Known customer: Sam Lee")).toBeVisible();
  await field.press("Enter");
  await expect(chips).toHaveText(["Sam Lee"]);
  await expect(addCc).toBeFocused();
  await expect(conversation).toContainText("Priya Shah added Sam Lee as a CC");

  // Once only; then someone new.
  await addCc.click();
  await field.fill(sam);
  await addCc.click();
  await expect(composer.getByText("Sam Lee is already a CC")).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill(ana);
  await expect(composer.getByText("New customer: they're added when you add the CC.")).toBeVisible();
  await addCc.click();
  await expect(chips).toHaveText(["Sam Lee", ana]);

  // Added and taken off again.
  await addCc.click();
  await field.fill(lee);
  await field.press("Enter");
  await expect(chips).toHaveCount(3);
  await composer.getByRole("button", { name: `Remove ${lee} from the CCs` }).click();
  await expect(chips).toHaveText(["Sam Lee", ana]);
  await expect(addCc).toBeFocused();
  await expect(conversation).toContainText(`Priya Shah removed ${lee} from the CCs`);

  // Not on an internal note.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(addCc).toHaveCount(0);
  await composer.getByRole("radio", { name: "Reply" }).check();

  // One email, to everyone.
  const toasts = toastsOn(page);
  await composer.getByLabel("Your reply").fill("It's on its way.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 2 CCs`);
  await expect(conversation.getByRole("button", { name: `Emailed to ${tom}, Emailed to ${sam}, Emailed to ${ana}` })).toBeVisible();
  const replies = async () => (await readCapturedEmails()).filter((mail) => mail.to === tom);
  expect(await replies()).toMatchObject([{ cc: [sam, ana], text: expect.stringContaining("It's on its way.") }]);

  // Sam's address fails: the mark and the toast name it, and the ticket is Open again.
  const context = await browser.newContext();
  const mail = await context.newPage();
  await mail.goto("/test-email");
  await mail.getByLabel("Workspace's address").fill(`${subdomain}@mail.chatnow.help`);
  await mail.getByLabel("Bounce the last reply on ticket #").fill("3");
  await mail.getByLabel("Address it can't be delivered to").fill(sam);
  await mail.getByRole("button", { name: "Bounce" }).click();
  await expect(mail.getByRole("status")).toContainText(`couldn't be delivered to ${sam}.`);
  await context.close();
  await expect(toasts).toHaveText(`Couldn't be delivered to ${sam}`, { timeout: 75_000 });
  await expect(conversation.getByRole("button", { name: `Emailed to ${tom}, Couldn't be delivered to ${sam}, Emailed to ${ana}` })).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("open");

  // Sam's page has both tickets, and says which one they are only copied in on.
  await openHere(page, "/customers");
  await page.getByRole("link", { name: /^Sam Lee/ }).click();
  const tickets = page.getByRole("table", { name: "Tickets" });
  await expect(tickets.getByRole("row", { name: /Where is my parcel/ }).getByText("CC", { exact: true })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ }).getByText("CC", { exact: true })).toHaveCount(0);

  // Suspended, Sam stays a CC and is left off the next reply.
  await page.getByRole("button", { name: "Suspend customer" }).click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();
  await tickets.getByRole("link", { name: "Where is my parcel" }).click();
  await expect(chips).toHaveText(["Sam LeeSuspended", ana]);
  await composer.getByLabel("Your reply").fill("It arrives today.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 1 CC`);
  expect((await replies()).at(-1)).toMatchObject({ cc: [ana], text: expect.stringContaining("It arrives today.") });
});

// Change customer (#194): the old customer stays as a CC while the box is ticked.
test("a ticket moves to another customer, and the old one stays as a CC only while the box is ticked", { tag: "@TC-194-01" }, async ({ page }) => {
  test.setTimeout(120_000);
  const now = Date.now();
  const email = `keep-cc-${now}@example.com`;
  const [tom, ana] = ["tom", "ana"].map((name) => `${name}-keep-cc-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my parcel");
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  const firstMessage = conversation.getByRole("listitem").first();
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  const change = pane.getByRole("button", { name: "Change customer" });
  const toasts = toastsOn(page);
  const reply = async (text: string) => {
    await composer.getByLabel("Your reply").fill(text);
    await composer.getByRole("button", { name: "Send reply" }).click();
  };
  const emailWith = async (text: string) => (await readCapturedEmails()).filter((mail) => mail.text.includes(text));

  // Ticked to start with: Tom is a CC, his message stays his, and the reply goes to both.
  await change.click();
  await expect(pane.getByLabel("Keep Tom Baker copied in as a CC")).toBeChecked();
  await pane.getByLabel("Customer email").fill(ana);
  await pane.getByLabel("Customer name").fill("Ana Diaz");
  await change.click();
  await expect(pane.getByRole("heading", { name: "Ana Diaz" })).toBeVisible();
  await expect(conversation).toContainText("Priya Shah changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC");
  await expect(chips).toHaveText(["Tom Baker"]);
  await expect(firstMessage).toContainText("Tom Baker");
  await expect(firstMessage.getByText("CC", { exact: true })).toBeVisible();
  await reply("It's on its way.");
  await expect(toasts).toHaveText(`Emailed to ${ana} and 1 CC`);
  expect((await emailWith("It's on its way.")).map(({ to, cc }) => ({ to, cc }))).toEqual([{ to: ana, cc: [tom] }]);

  // Back to Tom, a CC, and unticked: Tom is the customer only, and Ana is off the ticket.
  await change.click();
  await pane.getByLabel("Customer email").fill(tom);
  await expect(pane.getByText("Known customer: Tom Baker")).toBeVisible();
  await pane.getByLabel("Keep Ana Diaz copied in as a CC").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(conversation.getByRole("listitem").last()).toHaveText(/^Priya Shah changed customer from Ana Diaz to Tom Baker · /);
  await expect(chips).toHaveCount(0);
  await expect(firstMessage.getByText("CC", { exact: true })).toHaveCount(0);
  await reply("It arrives today.");
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  expect((await emailWith("It arrives today.")).map(({ to, cc }) => ({ to, cc: cc ?? [] }))).toEqual([{ to: tom, cc: [] }]);

  // Suspended, Tom can't become a CC: no box.
  await pane.getByRole("link", { name: "Open customer" }).click();
  await page.getByRole("button", { name: "Suspend customer" }).click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();
  await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: "Where is my parcel" }).click();
  await change.click();
  await expect(pane.getByLabel("Customer email")).toBeFocused();
  await expect(pane.getByRole("checkbox")).toHaveCount(0);
});

// CCs by email (#193): who an email copies in, and what they write back.
test("people copied in on an email become CCs, and a CC's reply joins the ticket with their tag and reopens it", { tag: "@TC-193-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const now = Date.now();
  const email = `cc-mail-${now}@example.com`;
  const [tom, sam, ana, lee] = ["tom", "sam", "ana", "lee"].map((name) => `${name}-cc-mail-${now}@example.com`);
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah

  const context = await browser.newContext();
  const mail = await context.newPage();
  const sendIn = async (values: { from: string; to?: string; cc?: string; message: string; inReplyTo?: string }) => {
    await mail.goto("/test-email");
    await mail.getByLabel("From").fill(values.from);
    await mail.getByLabel("To", { exact: true }).fill([`${subdomain}@mail.chatnow.help`, ...(values.to ? [values.to] : [])].join(", "));
    await mail.getByLabel("Cc", { exact: true }).fill(values.cc ?? "");
    await mail.getByLabel("Subject").fill("Where is my parcel");
    await mail.getByLabel("Message", { exact: true }).fill(values.message);
    await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
    await mail.getByRole("button", { name: "Send" }).click();
    return mail.getByRole("status");
  };

  // Sam and Ana become CCs; the helpdesk's own address and Priya, who is staff, don't.
  await expect(
    await sendIn({ from: `Tom Baker <${tom}>`, cc: `Sam Lee <${sam}>, Ana Diaz <${ana}>, Priya Shah <${email}>`, message: "It was due on Monday." }),
  ).toContainText("Ticket #2 made");
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const ticket = page.getByRole("region", { name: "Where is my parcel" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const chips = composer.getByRole("list", { name: "CCs" }).getByRole("listitem");
  const lines = ticket.getByRole("list", { name: "Conversation" }).getByRole("listitem");
  const status = ticket.getByLabel("Status", { exact: true });
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz"]);
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(2)).toContainText("Tom Baker copied in Sam Lee and Ana Diaz");
  await expect(lines.nth(0).getByText("CC", { exact: true })).toHaveCount(0);

  // The reply goes to all three, and leaves the ticket Pending.
  const toasts = toastsOn(page);
  await composer.getByLabel("Your reply").fill("Is this the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(toasts).toHaveText(`Emailed to ${tom} and 2 CCs`);
  await expect(status).toHaveValue("pending");

  // Sam answers, and copies in Lee.
  const before = (await readCapturedEmails()).length;
  await expect(await sendIn({ from: `Sam Lee <${sam}>`, to: tom, cc: `Lee Wong <${lee}>`, message: "I can answer that.", inReplyTo: "2" })).toHaveText(
    "Reply added to ticket #2 in Smoke Test Co. A reply gets no receipt.",
  );
  await page.reload();
  await expect(status).toHaveValue("open");
  const samsMessage = lines.filter({ hasText: "I can answer that." });
  await expect(samsMessage.getByText("Sam Lee", { exact: true })).toBeVisible();
  await expect(samsMessage.getByText("CC", { exact: true })).toBeVisible();
  await expect(samsMessage.getByText("By email", { exact: true })).toBeVisible();
  await expect(lines.filter({ hasText: "Sam Lee replied, so status changed from Pending to Open" })).toBeVisible();
  await expect(lines.filter({ hasText: "Sam Lee copied in Lee Wong" })).toBeVisible();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz", "Lee Wong"]);
  expect((await readCapturedEmails()).length).toBe(before);

  // Taken off by Priya, Lee isn't brought back by an email.
  await composer.getByRole("button", { name: "Remove Lee Wong from the CCs" }).click();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz"]);
  // Ten more people: 8 fit, and the history names the other two.
  const others = Array.from({ length: 10 }, (_, i) => `Person ${i + 1} <p${i + 1}-${now}@example.com>`);
  await expect(await sendIn({ from: `Tom Baker <${tom}>`, cc: [`Lee Wong <${lee}>`, ...others].join(", "), message: "Adding everyone.", inReplyTo: "2" })).toContainText("Reply added");
  await page.reload();
  await expect(chips).toHaveText(["Sam Lee", "Ana Diaz", ...Array.from({ length: 8 }, (_, i) => `Person ${i + 1}`)]);
  for (const name of ["Person 9", "Person 10"]) {
    await expect(lines.filter({ hasText: `${name} wasn't added as a CC: a ticket can have at most 10` })).toBeVisible();
  }
  await context.close();
});

// Attaching files (#195): on an internal note and on a new ticket, uploaded straight to the file store, and opened from the ticket.
test("files go on a new ticket and an internal note, and open for signed-in staff only", { tag: "@TC-195-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `files-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah
  // A real picture of one pixel, so that the browser can draw it.
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const photo = { name: "lid-photo.png", mimeType: "image/png", buffer: pixel };
  const invoice = { name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${"x".repeat(300 * 1024)}`) };
  const zip = { name: "order.zip", mimeType: "application/zip", buffer: Buffer.from("PK\x03\x04 order") };
  const text = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from("It was due on Monday.") });
  const chooser = 'input[type="file"]';

  // On a new ticket: two files, under the customer's first message.
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("tom@example.com");
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my lid");
  await sheet.getByLabel("Customer's message").fill("The lid came broken.");
  await expect(sheet.getByRole("button", { name: "Attach files" })).toBeVisible();
  await sheet.locator(chooser).setInputFiles([photo, invoice]);
  await expect(sheet.getByRole("button", { name: "Remove lid-photo.png" })).toBeVisible();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Where is my lid" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const messages = ticket.getByRole("list", { name: "Conversation" }).locator(":scope > li");
  const first = messages.first();
  await expect(first).toContainText("The lid came broken.");
  await expect(first.getByRole("img", { name: "lid-photo.png" })).toBeVisible();
  await expect(first.getByRole("link", { name: "invoice.pdf" })).toBeVisible();
  await expect(first.getByText("300 KB")).toBeVisible();

  // A reply takes no files yet; a note does, and keeps them while Reply is chosen.
  await expect(composer.getByRole("button", { name: "Attach files" })).toHaveCount(0);
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.locator(chooser).setInputFiles([zip, text("order.txt"), text("spare.txt")]);
  await expect(composer.getByText("order.zip wasn't attached: that type of file isn't allowed.")).toBeVisible();
  await expect(composer.getByRole("status").filter({ hasText: "attached" })).toHaveCount(1);
  await composer.getByRole("radio", { name: "Reply" }).check();
  await expect(composer.getByRole("list", { name: "Files" })).toHaveCount(0);
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.getByRole("button", { name: "Remove spare.txt" }).click();
  await expect(composer.getByRole("button", { name: "Attach files" })).toBeFocused();

  // Added while a file uploads: the note waits for it.
  let letThrough = () => {};
  const held = new Promise<void>((resolve) => (letThrough = resolve));
  await page.route("**/api/file-store", async (route) => {
    await held;
    await route.continue();
  });
  await composer.getByLabel("Your internal note").fill("See the lid.");
  await composer.locator(chooser).setInputFiles(photo);
  await expect(composer.getByRole("list", { name: "Files" }).getByRole("listitem").last()).toContainText("Uploading lid-photo.png");
  await composer.getByRole("button", { name: "Add note" }).click();
  await expect(composer.getByRole("button", { name: "Adding note" })).toBeVisible();
  await expect(messages.filter({ hasText: "See the lid." })).toHaveCount(0);
  letThrough();
  const note = messages.filter({ hasText: "See the lid." });
  await expect(note.getByRole("listitem")).toHaveCount(2);
  await expect(note.getByRole("link", { name: "order.txt" })).toBeVisible();
  await expect(composer.getByRole("list", { name: "Files" })).toHaveCount(0);

  // The picture opens in a new tab, the other file downloads.
  const opening = page.waitForEvent("popup");
  await note.getByRole("link", { name: "lid-photo.png" }).click();
  const opened = await opening;
  await opened.waitForURL(/\/api\/file-store\?/);
  await opened.close();
  const downloading = page.waitForEvent("download");
  await first.getByRole("link", { name: "invoice.pdf" }).click();
  expect((await downloading).suggestedFilename()).toBe("invoice.pdf");

  // Its address opens nothing for someone who isn't signed in.
  const address = new URL((await first.getByRole("link", { name: "invoice.pdf" }).getAttribute("href"))!, page.url()).href;
  const stranger = await browser.newContext();
  const visit = await stranger.newPage();
  await visit.goto(address);
  await expect(visit).toHaveURL(/\/sign-in/);
  await stranger.close();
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
  await customer.getByRole("button", { name: "Send" }).click();
  await expect(customer.getByRole("status")).toContainText("Ticket #2 made in Smoke Test Co.");

  // In the ticket's panel: the button with its help. While email is down it says so, and stays.
  await page.reload();
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  const panel = page.getByRole("region", { name: "Customer", exact: true });
  const button = panel.getByRole("button", { name: "Ask for details" });
  await expect(panel.getByText(`Emails ${tom} a link to add their name and phone number.`)).toBeVisible();
  await expect.poll(async () => (await readCapturedEmails()).filter((m) => m.to === tom).length).toBe(1); // the receipt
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
  const number = customer.getByLabel("Number", { exact: true });
  await customer.getByRole("button", { name: "Save details" }).focus();
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter your name")).toBeVisible();
  await expect(customer.getByText("Enter a phone number")).toBeVisible();
  await expect(name).toBeFocused();
  await customer.keyboard.type("Tom Baker");
  await number.focus();
  await customer.keyboard.type("123");
  await customer.keyboard.press("Enter");
  await expect(customer.getByText("Enter a valid phone number")).toBeVisible();
  await expect(name).toHaveValue("Tom Baker");
  await expect(number).toBeFocused();
  await number.fill("020 7946 0000");
  await customer.keyboard.press("Enter");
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
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: /^Where is my parcel/ }).click();
  await expect(panel.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(panel.getByText("+44 20 7946 0000")).toBeVisible();
  await expect(panel.getByText(asked)).toHaveCount(0);
  await expect(button).toHaveCount(0);
});

// The Files sheet (#196): every file on a ticket in one place, each shown there or downloaded.
test("a ticket's files are in one sheet, where each is shown or downloaded", { tag: "@TC-196-01" }, async ({ page }) => {
  test.setTimeout(120_000);
  // The tests' browser has no PDF viewer: with this the sheet asks for one, as in everyone's Chrome.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "pdfViewerEnabled", { get: () => true }));
  const email = `files-sheet-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah
  // A picture of one pixel and a video of a fifth of a second, both real, so that the browser can show them.
  const photo = { name: "lid-photo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
  const video = {
    name: "fitting-the-lid.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(
      "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAINEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggH37AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDFXQYxMYXZmNjMuMS4xMDFEiYhAaQAAAAAAABZUrmvXrgEAAAAAAABO14EBc8WISKN6cK5598icgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QL68IA4JCwgRC6gRCagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAxc3PVY8CLY8WISKN6cK5598hnyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAxIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDAuMjAwMDAwMDAwAB9DtnXB54EAo7yBAACA8AIAnQEqEAAQAABHCIWFiIWEiAICAnWqA/gD+gINTRgA/v7A6//xID6sdf/Ehf/pb3WTof/0pAAcU7trkbuPs4EAt4r3gQHxggGx8IED",
      "base64",
    ),
  };
  const invoice = { name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 paper") };
  const orders = { name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from("order,date\n1042,Monday") };
  const chooser = 'input[type="file"]';

  const newTicket = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await newTicket.getByLabel("Customer email").fill("tom@example.com");
  await newTicket.getByLabel("Customer name").fill("Tom Baker");
  await newTicket.getByLabel("Subject").fill("Where is my lid");
  await newTicket.getByLabel("Customer's message").fill("The lid came broken.");
  await newTicket.locator(chooser).setInputFiles([photo, invoice]);
  await newTicket.getByRole("button", { name: "Create ticket" }).click();
  const ticket = page.getByRole("region", { name: "Where is my lid" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  await expect(ticket.getByRole("button", { name: "Files (2)" })).toBeVisible();

  // The sample ticket has no files, so no Files button. The count grows as a note with files is added, without a reload.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.locator(chooser).setInputFiles([video, orders]);
  await composer.getByLabel("Your internal note").fill("See the lid.");
  await composer.getByRole("button", { name: "Add note" }).click();
  const button = ticket.getByRole("button", { name: "Files (4)" });
  await button.click();

  // Newest first, each with its size, who sent it and when.
  const sheet = page.getByRole("dialog", { name: "Files" });
  const rows = sheet.getByRole("list", { name: "Files" }).getByRole("button");
  await expect(rows).toHaveCount(4);
  for (const [i, name, from] of [[0, video.name, "Priya Shah"], [1, orders.name, "Priya Shah"], [2, photo.name, "Tom Baker"], [3, invoice.name, "Tom Baker"]] as const) {
    await expect(rows.nth(i)).toHaveAccessibleName(new RegExp(`^${name} 1 KB · ${from} · \\d{1,2} \\w+ \\d{4}, \\d\\d:\\d\\d$`));
  }

  // A picture and a video show in the list's place; "All files" and Escape go back, to the same row.
  const back = sheet.getByRole("button", { name: "All files" });
  await rows.nth(2).click();
  await expect(sheet.getByRole("img", { name: photo.name })).toHaveJSProperty("naturalWidth", 1);
  await expect(back).toBeFocused();
  await back.click();
  await expect(rows.nth(2)).toBeFocused();
  await rows.nth(0).click();
  await expect.poll(() => sheet.locator("video").evaluate((shown: HTMLVideoElement) => shown.videoWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(rows.nth(0)).toBeFocused();

  // A PDF is asked for to be shown, not downloaded.
  const asked = page.waitForResponse((response) => response.url().includes("/api/file-store?") && response.headers()["content-type"] === "application/pdf");
  await rows.nth(3).click();
  expect((await asked).headers()["content-disposition"]).toMatch(/^inline/);
  await expect(sheet.locator("iframe")).toHaveAttribute("title", invoice.name);
  await back.click();

  // A file the browser can't show says so, and downloads.
  await rows.nth(1).click();
  await expect(sheet.getByText("This file can't be shown here. Download it to open it.")).toBeVisible();
  const downloading = page.waitForEvent("download");
  await sheet.getByRole("link", { name: "Download" }).click();
  expect((await downloading).suggestedFilename()).toBe(orders.name);

  // Escape goes back to the list, then shuts the sheet; Close shuts it too. Both go back to the button.
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(button).toBeFocused();
});
