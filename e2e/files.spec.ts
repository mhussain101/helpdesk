// Files on tickets.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { linkFor, signUp, verify } from "./helpers";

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
