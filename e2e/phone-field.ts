// The driver for the phone number field (#470), which is in Your details, in "Set up your helpdesk", on customers and on the web form's
// pages. Where a helper goes: docs/test-scripts/README.md.
import type { Locator, Page } from "@playwright/test";

/** The two parts of the phone number field. on: where it sits, such as a sheet, or the page. By role, which leaves out a page that Next keeps hidden. */
export const phoneField = (on: Page | Locator) => ({
  /** The list of countries, invisible over the flag and code that show the one chosen. */
  country: on.getByRole("combobox", { name: "Country", exact: true }),
  number: on.getByRole("textbox", { name: "Number", exact: true }),
});
