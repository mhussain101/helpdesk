// Signing in and staying signed in: passwords, lockouts, limits, subdomains, reminders and recent sign-ins.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  colours, expectDark, expectInboxOf, expectLightCard, expectOneFocusOutline, expectPageSays, expectRefused, linkFor, linkIn, openAccountMenu, openHere, password, sampleSubject, signIn, signOutFromInbox, signUp,
  site, verify,
} from "./helpers";

const newPassword = "brand-new-horse-2";
const signInPage = "ChatNow Sign in Email Password Sign in Forgot password? New here? Create a helpdesk";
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
  await signIn(page, email);
  await expect(page.locator("#password-error")).toHaveText("Email or password is wrong");
  await expect(page.locator("#password-error")).toHaveCSS("color", colours.red);
  await expect(page.getByLabel("Password")).toHaveCSS("border-top-color", colours.red);
  await expect(page.getByLabel("Password")).toHaveCSS("border-top-width", "2px");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await expect(page.getByLabel("Email")).not.toHaveCSS("border-top-color", colours.red);
  await expect(page).toHaveURL(/\/sign-in$/);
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
  const signIns = page.getByRole("listitem");
  const line = (event: string) => new RegExp(`^${event}\\d{1,2} [A-Z][a-z]{2} \\d{4}, \\d{2}:\\d{2}\\d+\\.\\d+\\.\\d+\\.\\d+ · Chrome on \\w+$`);
  await expect(signIns).toHaveText(["Signed in", "Wrong password", "Signed in", "Signed out: password reset", "Signed in"].map(line));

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
  await expectPageSays(page, /^ChatNow\s+Sign in\s+Subdomain\s+\.\S+\s+Forgot your subdomain\?\s+Continue\s+New here\? Create a helpdesk$/);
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
  await expect(busy).toHaveCSS("background-color", "rgb(107, 114, 128)");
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
  const dark = { ink: "rgb(238, 235, 245)", grey: "rgb(171, 164, 194)", fieldEdge: "rgb(119, 112, 143)" };
  for (const [address, label, small] of [
    [`${site(subdomain)}/forgot-password`, "Email", "Enter your email and we'll send you a link"],
    [await resetLinkFor(email), "New password", "At least 10 characters"],
  ]) {
    await page.goto(address);
    await expect(page.getByText(label, { exact: true })).toHaveCSS("color", dark.ink);
    await expect(page.getByText(small)).toHaveCSS("color", dark.grey);
    await expect(page.getByLabel(label)).toHaveCSS("border-top-color", dark.fieldEdge);
    await expect(page.getByRole("button")).toHaveCSS("color", "rgb(255, 255, 255)");
    await expectDark(page);
  }
});

test("five wrong passwords lock the account, even against the right password, until a password reset", { tag: ["@TC-11-01", "@TC-530", "@TC-531"] }, async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  test.setTimeout(60_000);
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
    await expect(other.locator("#password-error")).toHaveText("Email or password is wrong");
    await expect(other.locator("#password-error")).toHaveCSS("color", colours.red);
  }
  await other.getByLabel("Password").fill("wrong-horse-9");
  await other.getByRole("button", { name: "Sign in" }).click();
  // Found by its text: Next.js adds its own empty role="alert" route announcer.
  const locked = other.getByRole("alert").filter({ hasText: "This account is locked" });
  await expect(locked).toHaveText("This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now.");
  await expect(locked).toHaveCSS("color", colours.red);
  await expect(locked).toHaveCSS("border-top-color", colours.red);
  await expect(locked.getByRole("link", { name: "Reset your password" })).toHaveCSS("text-decoration-line", "underline");
  await expect(other.getByLabel("Email")).toHaveValue(email);
  await expect(other.getByLabel("Password")).toHaveValue("");

  // Even the right password is refused while locked.
  await signIn(other, email);
  await expect(other.getByLabel("Password")).toHaveValue("");
  await expect(locked).toBeVisible();
  await expect(other).toHaveURL(/\/sign-in$/);

  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email && m.subject === "Your account was locked")).toBe(true);

  // A reset ends the lock at once.
  await locked.getByRole("link", { name: "Reset your password" }).click();
  await expectPageSays(other, forgotPasswordPage);
  const main = other.getByRole("main");
  await expect(main.getByLabel("Email")).toHaveValue("");
  await main.getByLabel("Email").fill(email);
  await main.getByRole("button", { name: "Send link" }).click();
  await expectPageSays(other, linkSentPage);
  await other.goto(await resetLinkFor(email));
  await other.getByLabel("New password").fill(newPassword);
  await other.getByRole("button", { name: "Set new password" }).click();
  await expect(other).toHaveURL(/\/inbox$/);
  await expectInboxOf(other, "Smoke Test Co");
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
