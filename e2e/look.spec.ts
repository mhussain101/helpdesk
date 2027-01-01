// How the app looks: the design and the components page.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Locator } from "@playwright/test";
import { expectFieldMessage, expectFieldRefused, style } from "./helpers";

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

  // An error goes, with its red edge, once its field is changed.
  const change: Record<string, (control: Locator) => Promise<unknown>> = {
    SelectField: (control) => control.selectOption("second"),
    TimezoneField: (control) => control.selectOption("Asia/Tokyo"),
    DateField: (control) => control.fill("2027-07-04"),
    CheckboxField: (control) => control.uncheck(),
    Switch: (control) => control.uncheck(),
  };
  for (const component of components) {
    const error = sample(component, "Error");
    await (change[component] ?? ((control: Locator) => control.pressSequentially("x")))(error.control);
    await expect(error.control).not.toHaveAttribute("aria-invalid");
    await expect(error.box).not.toHaveCSS("border-top-color", modes[1].danger);
    await expect(page.getByRole("region", { name: component, exact: true }).getByText("This is an error message.")).toHaveCount(0);
  }
  // The phone field's goes with another country too.
  await page.reload();
  const phone = page.getByRole("region", { name: "PhoneField", exact: true });
  await expect(phone.getByText("This is an error message.")).toBeVisible();
  await phone.getByRole("group", { name: "Error", exact: true }).getByRole("combobox", { name: "Country" }).selectOption("FR");
  await expect(phone.getByText("This is an error message.")).toHaveCount(0);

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

test("a refused form puts the cursor in its first bad field and keeps what was typed", { tag: "@TC-455-01" }, async ({ page }) => {
  await page.goto("/components");
  const sample = (caption: string) => {
    const form = page.getByRole("region", { name: "Form", exact: true }).getByRole("group", { name: caption, exact: true });
    const [name, choice, email, password] = ["Name", "Dropdown", "Email", "Password"].map((label) => form.getByLabel(label));
    return { form, name, choice, email, password, send: form.getByRole("button", { name: "Send" }) };
  };

  // Two fields are refused: the cursor is in the first of them, past the two that are right.
  const { name, choice, email, password, send } = sample("Refused, with a field that is emptied");
  await name.fill("Priya Shah");
  await choice.selectOption("second");
  await email.fill("priya");
  await password.fill("correct-horse-1");
  await send.click();
  await expectFieldRefused(email, "Enter a valid email address");
  await expectFieldMessage(password, "That password is wrong");
  await expect(name).toHaveValue("Priya Shah");
  await expect(choice).toHaveValue("second");
  await expect(email).toHaveValue("priya");
  await expect(password).toHaveValue("");

  // The same refusal again moves the cursor again.
  await name.press("Enter");
  await expect(email).toBeFocused();

  await email.fill("priya@example.com");
  await password.fill("correct-horse-1");
  await send.click();
  await expectFieldRefused(password, "That password is wrong");
  await expect(password).toHaveValue("");
  await expect(email).toHaveValue("priya@example.com");
  await expect(choice).toHaveValue("second");

  // A refusal about no field leaves the cursor where it is.
  const other = sample("Refused, about no field");
  await other.choice.selectOption("second");
  await other.email.fill("sam");
  await other.password.fill("correct-horse-1");
  await other.name.fill("Sam Lee");
  await other.name.press("Enter");
  await expect(other.form.getByRole("alert")).toHaveText("That's too many tries for now. Try again in an hour.");
  await expect(other.name).toBeFocused();
  await expect(other.name).toHaveValue("Sam Lee");
  await expect(other.choice).toHaveValue("second");
  await expect(other.email).toHaveValue("sam");
  await expect(other.password).toHaveValue("");
});

test("the components page shows every shared component, and each button look in each of its states", { tag: "@TC-224-01" }, async ({ page }) => {
  const parts = {
    Fields: ["Field", "TimezoneField"],
    Forms: ["Form"],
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
      { look: "primary", label: "Save changes", busyLabel: "Saving", over: ["background-color", primary], sizes: 5 },
      { look: "outline", label: "Restore", busyLabel: "Restoring", over: ["color", violet], sizes: 5 },
      { look: "danger", label: "Delete", busyLabel: "Deleting", over: ["color", danger], sizes: 5 },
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
