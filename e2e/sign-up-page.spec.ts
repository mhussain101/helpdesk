// The landing page and the sign-up form, up to "Check your email": area 1 of the test pack, docs/test-scripts/area-01-….md.
// Each @TC-… tag names the row a test checks.
import { expect, test, type Browser, type Locator, type Page, type Route } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { databasesIn, expectInboxOf, linkFor, openAccountMenu, password, shown, site, style, verify } from "./helpers";

/** Fills in the form as someone would, and leaves the timezone and data region that were chosen for them. */
async function fillSignUp(page: Page, typed: { email: string; password?: string; workspaceName?: string; subdomain?: string }) {
  await page.getByLabel("Work email").fill(typed.email);
  await page.getByLabel("Password").fill(typed.password ?? password);
  await page.getByLabel("Workspace name").fill(typed.workspaceName ?? "QA Signup");
  await page.getByLabel("Subdomain").fill(typed.subdomain ?? `qa-signup-${Date.now()}`);
}

test("the landing page says what ChatNow is, and leads to sign-up and to sign-in", { tag: ["@TC-101", "@TC-102", "@TC-103"] }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("ChatNow");
  await expect(page.getByRole("img", { name: "ChatNow" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "ChatNow" })).toBeVisible();
  await expect(page.getByText("One shared inbox for every email, form and chat your customers send.")).toBeVisible();
  const create = page.getByRole("link", { name: "Create your helpdesk" });
  const signIn = page.getByRole("link", { name: "Sign in", exact: true });
  const violet = "rgb(109, 40, 217)";
  expect(await style(create, "backgroundColor")).toBe(violet);
  expect(await style(signIn, "borderTopColor")).toBe(violet);
  expect(await style(signIn, "color")).toBe(violet);
  expect(await style(page.locator("body"), "backgroundColor")).toBe("rgb(246, 245, 251)");
  // Side by side.
  expect((await signIn.boundingBox())!.y).toBe((await create.boundingBox())!.y);

  await create.click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(page.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" })).toBeVisible();

  // "Sign in" can't know which helpdesk yet, so it asks for that and nothing else.
  await page.goto("/");
  await signIn.click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Subdomain").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Forgot your subdomain?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a helpdesk" })).toBeVisible();
  await expect(page.getByLabel("Email").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByLabel("Password").filter({ visible: true })).toHaveCount(0);
});

test("the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill", { tag: ["@TC-104", "@TC-105", "@TC-108", "@TC-142", "@TC-144"] }, async ({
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
  await expect(desktop).toHaveTitle("Sign up · ChatNow");
  await expect(desktop.locator("form label")).toHaveText(["Work email", "Password", "Workspace name", "Subdomain", "Timezone", "Data region"]);
  await expect(desktop.getByLabel("Workspace name")).toHaveAttribute("placeholder", "Acme Support");
  await expect(desktop.getByLabel("Subdomain")).toHaveAttribute("placeholder", "acme");
  await expect(desktop.getByRole("list", { name: "Must have" })).toHaveText("At least 10 characters (not yet)");
  await expect(desktop.getByRole("button", { name: "Create workspace" })).toBeVisible();
  await expect(desktop.getByText(/workspace address/i)).toHaveCount(0);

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

  // A 30-character address, the longest there can be, is cut off before ".localhost", never under it, and written out in full below.
  const long = `qa-50-${Date.now()}-abcdefghijklmnop`.slice(0, 30);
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

  // Someone who already has a helpdesk.
  await desktop.getByRole("link", { name: "Sign in" }).click();
  await expect(desktop.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(desktop.getByLabel("Subdomain").filter({ visible: true })).toBeVisible();
});

test("the sign-up page, and no other, warns that this is a demo environment", { tag: ["@TC-106", "@TC-107"] }, async ({ page }) => {
  const notice = page.getByRole("note").filter({ hasText: "Demo environment, do not enter real customer data" });

  await page.goto("/");
  await expect(notice).toBeHidden();
  await page.getByRole("link", { name: "Create your helpdesk" }).click();
  await expect(page.getByLabel("Work email")).toBeVisible();
  // A strip across the whole top of the page, above the logo.
  await expect(notice).toBeVisible();
  expect(await notice.boundingBox()).toMatchObject({ x: 0, y: 0, width: page.viewportSize()!.width });

  // By its links, as Next keeps the sign-up page mounted, hidden, after leaving it.
  const title = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(title("Sign in")).toBeVisible();
  await expect(notice).toBeHidden();
  await page.getByRole("link", { name: "Forgot your subdomain?" }).click();
  await expect(page).toHaveURL(/\/forgot-subdomain/);
  await expect(title("Sign in")).toBeHidden();
  await expect(notice).toBeHidden();
});

test("a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed", { tag: ["@TC-110", "@TC-111", "@TC-113", "@TC-116", "@TC-133", "@TC-134", "@TC-183"] }, async ({ page }) => {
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
  for (const bad of Object.values(field)) await expect(bad).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#timezone-error, #dataRegion-error")).toHaveCount(0);

  // Each message goes as its field is filled in, without pressing the button. The address was copied with a space after it.
  await field.email.fill(`${email} `);
  await expect(message.email).toHaveCount(0);
  await field.password.fill("short");
  await expect(message.password).toHaveCount(0);
  await field.name.fill("A");
  await expect(message.name).toHaveCount(0);
  await field.subdomain.fill(`qa-refused-${Date.now()}`);
  await expect(message.subdomain).toHaveCount(0);

  // The first bad field is now the password: the same message comes back.
  await create.click();
  await expect(message.password).toHaveText("Use at least 10 characters");
  await expect(message.email).toHaveCount(0);
  await expect(message.name).toHaveText("Use at least 3 characters");
  await expect(field.password).toBeFocused();
  await field.name.fill("Ab");
  await create.click();
  await expect(message.name).toHaveText("Use at least 3 characters");
  await expect(field.name).toHaveValue("Ab");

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

test("a refused sign-up keeps everything typed, also when Enter sends it", { tag: ["@TC-112", "@TC-154", "@TC-162", "@TC-179"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const email = `kept-${Date.now()}@example.com`;
  const typed = { email, password: "short", workspaceName: "Kept Co", subdomain: `qa-kept-${Date.now()}` };
  await fillSignUp(page, typed);
  await page.getByLabel("Timezone").selectOption("America/New_York");
  // The browser says it is in the UK, so EU is the region that wasn't chosen for them.
  await page.getByLabel("Data region").selectOption("eu");
  const kept = async (subdomain: string) => {
    await expect(page.getByLabel("Work email")).toHaveValue(email);
    await expect(page.getByLabel("Password")).toHaveValue(typed.password);
    await expect(page.getByLabel("Workspace name")).toHaveValue(typed.workspaceName);
    await expect(page.getByLabel("Subdomain")).toHaveValue(subdomain);
    await expect(page.getByLabel("Timezone").locator("option:checked")).toHaveText(/^New York \(UTC-0[45]:00\)$/);
    await expect(page.getByLabel("Data region").locator("option:checked")).toHaveText("EU (Frankfurt)");
  };

  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.locator("#password-error")).toHaveText("Use at least 10 characters");
  await kept(typed.subdomain);

  // Enter in a field does the same as the button.
  typed.password = password;
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Subdomain").fill("support");
  await page.getByLabel("Workspace name").press("Enter");
  await expect(page.getByLabel("Subdomain")).toBeFocused();
  await expect(page.locator("#workspaceAddress-error")).toHaveText("That subdomain is reserved");
  await kept("support");
});

test("sign-up refuses what isn't an email address, but never a likely typo", { tag: ["@TC-114", "@TC-115", "@TC-126"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const field = page.getByLabel("Work email");
  const message = page.locator("#email-error");
  // Reserved, so nothing here creates a workspace.
  await fillSignUp(page, { email: "", subdomain: "support" });
  for (const wrong of ["not-an-email", "priya@acme"]) {
    await field.fill(wrong);
    await expect(message).toHaveCount(0);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(message).toHaveText("Enter a valid email address");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveValue(wrong);
  }

  // The tip stays a tip: only the subdomain is refused.
  await field.fill("priya@gmail.con");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByLabel("Subdomain")).toBeFocused();
  await expect(page.locator("#workspaceAddress-error")).toHaveText("That subdomain is reserved");
  await expect(message).toHaveCount(0);
  await expect(page.getByText("Did you mean gmail.com?")).toBeVisible();
  await expect(field).toHaveValue("priya@gmail.con");
});

test("the email field finishes a provider's domain and offers to fix a typo", { tag: ["@TC-117", "@TC-118", "@TC-119", "@TC-120", "@TC-121", "@TC-122", "@TC-123", "@TC-124", "@TC-125"] }, async ({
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
  await expect(field).toBeFocused();

  // Escape hides the grey text until the next letter.
  const grey = (text: string) => page.getByText(text, { exact: true });
  await field.fill(`${name}@gma`);
  await expect(grey("il.com")).toBeVisible();
  await field.press("Escape");
  await expect(grey("il.com")).toHaveCount(0);
  await expect(field).toHaveValue(`${name}@gma`);
  await field.press("i");
  await expect(grey("l.com")).toBeVisible();

  // It shows only while the cursor is at the end.
  await field.fill("priya@gma");
  await expect(grey("il.com")).toBeVisible();
  for (let step = 0; step < "@gma".length; step++) await field.press("ArrowLeft");
  await field.press("x");
  await expect(field).toHaveValue("priyax@gma");
  await expect(grey("il.com")).toHaveCount(0);
  await field.press("End");
  await expect(grey("il.com")).toBeVisible();

  // Two mistakes in a longer name, and an ending that doesn't exist, are caught too.
  await field.fill("priya@hotmial.con");
  await expect(page.getByText("Did you mean hotmail.com?")).toBeVisible();
  await field.fill("priya@gmail.con");
  await expect(page.getByText("Did you mean gmail.com?")).toBeVisible();
  await expect(page.locator("#email-error")).toHaveCount(0);

  // Company addresses, and providers spelled right, are left alone.
  for (const domain of ["acme.com", "hey.com", "msn.com", "skype.com", "gmail.com", "hotmail.co.uk", "northwind.example"]) {
    await field.fill(`priya@${domain}`);
    await expect(page.getByText("Did you mean")).toHaveCount(0);
    await expect(page.getByText("suggested. Press Tab to accept.")).toHaveCount(0);
  }
});

test("sign-up lists the password rule, ticks it once met, and refuses a short or leaked password", { tag: ["@TC-127", "@TC-128", "@TC-129", "@TC-130", "@TC-131", "@TC-132"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const rule = page.getByRole("list", { name: "Must have" }).getByRole("listitem");
  await expect(rule).toHaveText("At least 10 characters (not yet)");
  const colours = { grey: "rgb(75, 67, 99)", red: "rgb(185, 28, 28)", green: "rgb(22, 101, 52)" };
  await expect(rule).toHaveCSS("color", colours.grey);

  // From the first key: red (danger) until met, then green (success), with the words for screen readers (#49).
  const passwordBox = page.getByLabel("Password");
  await passwordBox.pressSequentially("n");
  await expect(rule).toHaveCSS("color", colours.red);
  await passwordBox.fill("nine-char");
  await expect(rule).toHaveText("At least 10 characters (not yet)");
  await expect(rule).toHaveCSS("color", colours.red);
  await passwordBox.press("!");
  await expect(rule).toHaveText("At least 10 characters (done)");
  await expect(rule).toHaveCSS("color", colours.green);

  // The box shows dots throughout.
  await expect(passwordBox).toHaveAttribute("type", "password");

  // Refused, with what was typed still there.
  const email = `rule-${Date.now()}@example.com`;
  const subdomain = `qa-pw-${Date.now()}`;
  const message = page.locator("#password-error");
  const create = page.getByRole("button", { name: "Create workspace" });
  const leaked = "This password has appeared in a data breach. Choose a different password";
  await fillSignUp(page, { email, subdomain, password: "nine-char" });
  await create.click();
  await expect(message).toHaveText("Use at least 10 characters");
  await expect(rule).toHaveCSS("color", colours.red);
  await expect(passwordBox).toHaveValue("nine-char");

  // On the fixed leaked list that stands in for Have I Been Pwned outside Vercel. The rule itself is met.
  await passwordBox.fill("password1234");
  await create.click();
  await expect(message).toHaveText(leaked);
  await expect(rule).toHaveText("At least 10 characters (done)");
  await expect(passwordBox).toHaveValue("password1234");

  // Letters only, and 128 characters, the most there can be: only the reserved subdomain is refused.
  await page.getByLabel("Subdomain").fill("support");
  for (const fine of ["vqkzmwrtpxjh", "aB3-".repeat(32)]) {
    await passwordBox.fill(fine);
    await create.click();
    // The answer has come once the cursor is in the first bad field.
    await expect(page.getByLabel("Subdomain")).toBeFocused();
    await expect(page.locator("#workspaceAddress-error")).toHaveText("That subdomain is reserved");
    await expect(message).toHaveCount(0);
    await expect(rule).toHaveCSS("color", colours.green);
  }

  await passwordBox.fill(password);
  await page.getByLabel("Subdomain").fill(subdomain);
  await create.click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await verify(page, await linkFor(email));

  // An email that has a helpdesk gets the same answer, so it tells nobody who has one.
  await page.goto("/sign-up");
  await fillSignUp(page, { email, password: "password1234" });
  await create.click();
  await expect(message).toHaveText(leaked);
  await expect(page.locator("#email-error")).toHaveCount(0);
});

test("a workspace name can't be only spaces or over 60 characters", { tag: ["@TC-135", "@TC-136", "@TC-137"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const field = page.getByLabel("Workspace name");
  const message = page.locator("#workspaceName-error");
  const create = page.getByRole("button", { name: "Create workspace" });
  await fillSignUp(page, { email: `name-${Date.now()}@example.com`, subdomain: "support" });

  await field.fill("     ");
  await create.click();
  await expect(message).toHaveText("Enter your workspace name");

  const longest = "Northwind Customer Support for Europe, the Middle East and A";
  expect(longest).toHaveLength(60);
  await field.fill(`${longest}f`);
  await create.click();
  await expect(message).toHaveText("Use 60 characters or fewer");
  await expect(field).toHaveValue(`${longest}f`);

  // At 60 only the reserved subdomain is refused.
  await field.fill(longest);
  await create.click();
  await expect(page.getByLabel("Subdomain")).toBeFocused();
  await expect(message).toHaveCount(0);
});

test("the subdomain follows the workspace name until it is edited", { tag: ["@TC-138", "@TC-139", "@TC-140", "@TC-141"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const name = page.getByLabel("Workspace name");
  const subdomain = page.getByLabel("Subdomain");
  for (const [typed, suggested] of [
    ["Northwind Help Team", "northwind-help-team"],
    ["Café Zürich & Co.", "cafe-zurich-co"],
    ["A very long workspace name that goes on and on", "a-very-long-workspace-name-tha"],
  ]) {
    await name.fill(typed);
    await expect(subdomain).toHaveValue(suggested);
    await expect(page.locator("#workspaceAddress-error")).toHaveCount(0);
  }

  await subdomain.fill("qa-mine");
  await name.fill("Northwind Help");
  await expect(subdomain).toHaveValue("qa-mine");
});

test("each subdomain rule has its own message, shown while typing", { tag: ["@TC-143", "@TC-145", "@TC-146", "@TC-147", "@TC-148"] }, async ({ page }) => {
  await page.goto("/sign-up");
  const field = page.getByLabel("Subdomain");
  const characters = "Use only lowercase letters, numbers and hyphens";
  const hyphen = "Don't start or end with a hyphen";
  const reserved = ["admin", "api", "app", "dev", "help", "mail", "preview", "staging", "status", "support", "www"];
  const refused: [string, string][] = [
    ["ab", "Use at least 3 characters"],
    ["abcdefghijklmnopqrstuvwxyz12345", "Use 30 characters or fewer"],
    ...["Acme", "my shop", "my_shop", "café"].map((typed): [string, string] => [typed, characters]),
    ["-acme", hyphen],
    ["acme-", hyphen],
    ...reserved.map((word): [string, string] => [word, "That subdomain is reserved"]),
  ];
  for (const [typed, message] of refused) {
    await field.fill(typed);
    await expect(page.locator("#workspaceAddress-error"), typed).toHaveText(message);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveValue(typed);
  }
});

test("the owner chooses their subdomain and sees it in the inbox", { tag: ["@TC-7-01", "@TC-109", "@TC-149", "@TC-150", "@TC-151", "@TC-166"] }, async ({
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

  await page.getByLabel("Timezone").selectOption("America/New_York");
  await page.getByLabel("Data region").selectOption("eu");

  // Someone else takes the address between the check and submit: told so, with everything typed kept.
  const rival = await (await browser.newContext()).newPage();
  await rival.goto("/sign-up");
  await fillSignUp(rival, { email: `rival-${email}`, workspaceName: "Rival", subdomain: address });
  await rival.getByRole("button", { name: "Create workspace" }).click();
  await expect(rival.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // The rival hasn't confirmed their email, and the subdomain is kept for them already: said while typing.
  const third = await (await browser.newContext()).newPage();
  await third.goto("/sign-up");
  await third.getByLabel("Subdomain").fill(address);
  await expect(third.locator("#workspaceAddress-error")).toHaveText("That subdomain is taken");
  await expect(third.getByText("Taken", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("That subdomain is taken")).toBeVisible();
  // The red "Taken" pill on the label row too (#50).
  await expect(page.getByText("Taken", { exact: true })).toBeVisible();
  await expect(field).toBeFocused();
  await expect(page.getByLabel("Work email")).toHaveValue(email);
  await expect(page.getByLabel("Password")).toHaveValue(password);
  await expect(page.getByLabel("Workspace name")).toHaveValue("Northwind Help");
  await expect(page.getByLabel("Timezone")).toHaveValue("America/New_York");
  await expect(page.getByLabel("Data region")).toHaveValue("eu");

  // The cursor is in the field, so typing changes it straight away.
  const mine = `${address}-2`;
  await page.keyboard.press("End");
  await page.keyboard.type("-2");
  await expect(field).toHaveValue(mine);
  await expect(page.getByText("That subdomain is taken")).toHaveCount(0);
  await expect(page.getByText(`${mine}.localhost is available`)).toBeVisible();
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await verify(page, await linkFor(email));
  await openAccountMenu(page);
  await expect(page.getByText(`${mine}.localhost`, { exact: true })).toBeVisible();

  // To anyone else it is now taken, said before they press a button. Sign-up at a helpdesk's own address is ChatNow's page.
  await page.goto(`${site(mine)}/sign-up`);
  await expect(page).toHaveURL("http://localhost:3000/sign-up");
  await expect(page.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" })).toBeVisible();
  await expect(page.getByLabel("Work email")).toHaveValue("");
  // Typed again if the page wasn't ready for it: the redirect has only just drawn it.
  await expect(async () => {
    await page.getByLabel("Subdomain").fill("");
    await page.getByLabel("Subdomain").fill(mine);
    await expect(page.locator("#workspaceAddress-error")).toHaveText("That subdomain is taken", { timeout: 3_000 });
  }).toPass();
  await expect(page.getByText("Taken", { exact: true })).toBeVisible();
});

test("sign-up pre-selects the browser's timezone, from a list grouped by region", { tag: ["@TC-152", "@TC-153"] }, async ({ browser }: { browser: Browser }) => {
  const page = await (await browser.newContext({ timezoneId: "Asia/Tokyo" })).newPage();
  await page.goto("/sign-up");
  const timezone = page.getByLabel("Timezone");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  // Grouped by region, each place with its offset: Tokyo has no summer time, so it is always UTC+09:00.
  await expect(timezone.locator('optgroup[label="Asia"] option[value="Asia/Tokyo"]')).toHaveText("Tokyo (UTC+09:00)");

  await expect(timezone.locator('optgroup[label="America"] option[value="America/New_York"]')).toHaveText(/^New York \(UTC-0[45]:00\)$/);

  // Every group and every place in it, A to Z, each with its offset. Never UTC, and no underscores.
  const groups = await timezone.locator("optgroup").evaluateAll((all) =>
    all.map((group) => ({ label: (group as HTMLOptGroupElement).label, places: [...group.querySelectorAll("option")].map((option) => option.text) })),
  );
  expect(groups.map((group) => group.label)).toEqual(["Africa", "America", "Antarctica", "Arctic", "Asia", "Atlantic", "Australia", "Europe", "Indian", "Pacific"]);
  for (const { places } of groups) {
    // Port-au-Prince comes before Port of Spain: a hyphen counts as a space.
    const names = places.map((place) => place.replace(/ \(UTC[+-]\d\d:\d\d\)$/, "").replaceAll("-", " "));
    expect(names).toEqual([...names].sort());
    expect(places.filter((place) => !/^[^_]+ \(UTC[+-]\d\d:\d\d\)$/.test(place) || /^(UTC|GMT)/.test(place))).toEqual([]);
  }
});

test("when the browser says only UTC, sign-up pre-selects the internet address's timezone, else leaves Timezone blank", { tag: ["@TC-8-03", "@TC-155"] }, async ({ browser }: { browser: Browser }) => {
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

  await fillSignUp(page, { email: `blank-tz-${Date.now()}@example.com`, subdomain: `qa-blank-tz-${Date.now()}` });
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Choose a timezone from the list")).toBeVisible();

  await timezone.selectOption("Europe/Paris");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("sign-up pre-selects the data region from the visitor's country, else asks for one, and the one chosen is where the workspace's database is made", { tag: ["@TC-94-01", "@TC-157", "@TC-161"] }, async ({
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
  await fillSignUp(page, { email: `regoin-${stamp}@example.com`, workspaceName: "Region Co", subdomain: `qa-region-${stamp}` });
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Choose a data region from the list")).toBeVisible();

  // A refused submit keeps the region the owner picked.
  await expect(region.locator("option", { hasText: "Choose a data region" })).toBeDisabled();
  await region.selectOption("EU (Frankfurt)");
  await expect(region).toHaveValue("eu");
  await region.selectOption("UK (London)");
  await expect(page.getByText("Choose a data region from the list")).toHaveCount(0);
  await expect(page.locator("#dataRegion-hint")).toBeVisible();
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

test("a double click creates one workspace and sends one email, and going back shows an empty form", { tag: ["@TC-163", "@TC-164", "@TC-165", "@TC-167"] }, async ({ page }) => {
  const email = `double-${Date.now()}@example.com`;
  await page.goto("/sign-up");
  await fillSignUp(page, { email: email.toUpperCase(), subdomain: `qa-double-${Date.now()}` });
  // Slowed down, so that the busy button can be seen.
  const slowly = async (route: Route) => {
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  };
  await page.route("**/sign-up", slowly);
  await page.getByRole("button", { name: "Create workspace" }).dblclick();
  await expect(page.getByRole("button", { name: "Creating workspace" })).toHaveAttribute("aria-disabled", "true");
  await page.unroute("**/sign-up", slowly);

  // The address in small letters, and everything there is to do next.
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  await expect(page.getByText("We sent a link to")).toBeVisible();
  await expect(shown(page, email)).toHaveText(email);
  await expect(page.getByText("The link works for 24 hours.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send the email again" })).toBeDisabled();
  await expect(page.getByText(/^You can send it again in \d+ seconds?\.$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Change email address" })).toBeVisible();
  await expect(page.getByRole("link", { name: "support@chatnow.help" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await linkFor(email);
  // Time for a second one to arrive, if there were one.
  await page.waitForTimeout(2_000);
  expect((await readCapturedEmails()).filter((mail) => mail.to.toLowerCase() === email).map((mail) => mail.subject)).toEqual(["Confirm your email address"]);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" })).toBeVisible();
  for (const label of ["Work email", "Password", "Workspace name", "Subdomain"]) await expect(page.getByLabel(label)).toHaveValue("");
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
});

test("the landing page and sign-up follow the device's dark mode", { tag: ["@TC-176", "@TC-177"] }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  // docs/DESIGN.md's dark colours: the page, a card, nearly white text, and violet that reads on dark.
  const colours = { page: "rgb(18, 16, 25)", ink: "rgb(238, 235, 245)", card: "rgb(28, 24, 41)", violetText: "rgb(196, 181, 253)", deepViolet: "rgb(46, 16, 101)" };
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "ChatNow" })).toBeVisible();
  expect(await style(page.locator("body"), "backgroundColor")).toBe(colours.page);
  expect(await style(page.getByRole("link", { name: "Sign in", exact: true }), "color")).toBe(colours.violetText);

  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { level: 1, name: "Let's set up your helpdesk" })).toBeVisible();
  expect(await style(page.getByRole("note"), "backgroundColor")).toBe(colours.card);
  expect(await style(page.getByRole("complementary", { name: "Every customer conversation in one place" }), "backgroundColor")).toBe(colours.deepViolet);
  expect(await style(page.locator("body"), "backgroundColor")).toBe(colours.page);
  expect(await style(page.getByText("Work email", { exact: true }), "color")).toBe(colours.ink);
  await page.getByLabel("Subdomain").fill(`qa-dark-${Date.now()}`);
  const pill = page.getByText("Available", { exact: true });
  await expect(pill).toBeVisible();
  expect(await style(pill, "color")).toBe("rgb(134, 239, 172)");
  expect(await style(pill, "backgroundColor")).toBe("rgb(15, 42, 26)");
});

test("the keyboard alone goes through the sign-up form in order", { tag: "@TC-178" }, async ({ page }) => {
  await page.goto("/sign-up");
  const inOrder = [
    page.getByRole("link", { name: "Sign in" }),
    ...["Work email", "Password", "Workspace name", "Subdomain", "Timezone", "Data region"].map((label) => page.getByLabel(label)),
    page.getByRole("button", { name: "Create workspace" }),
  ];
  for (const next of inOrder) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    // The violet outline is on the field itself or on the box around it, and nowhere else.
    const outlined = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .filter((e) => getComputedStyle(e).outlineStyle === "solid" && getComputedStyle(e).outlineColor === "rgb(109, 40, 217)")
          .map((e) => e.contains(document.activeElement)),
      );
    await expect.poll(outlined).toEqual([true]);
  }
});
