// Files on tickets.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { linkFor, openHere, signUp, verify } from "./helpers";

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

  // On a note. The files stay when Reply is chosen, as the text does (#197).
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.locator(chooser).setInputFiles([zip, text("order.txt"), text("spare.txt")]);
  await expect(composer.getByText("order.zip wasn't attached: that type of file isn't allowed.")).toBeVisible();
  await expect(composer.getByRole("status").filter({ hasText: "attached" })).toHaveCount(1);
  await composer.getByRole("radio", { name: "Reply" }).check();
  await expect(composer.getByRole("list", { name: "Files" }).getByRole("listitem")).toHaveCount(2);
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await composer.getByRole("button", { name: "Remove spare.txt" }).click();
  await expect(composer.getByRole("button", { name: "Attach files" })).toBeFocused();
  await expect(composer.getByText("order.zip wasn't attached: that type of file isn't allowed.")).toHaveCount(0);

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

test("a reply's files reach the customer attached, or as links when they are over 20 MB together", { tag: "@TC-197-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const email = `reply-files-${Date.now()}@example.com`;
  const tom = `tom-${Date.now()}@example.com`;
  const pdf = (name: string, megabytes: number) => ({ name, mimeType: "application/pdf", buffer: Buffer.concat([Buffer.from("%PDF-1.7 "), Buffer.alloc(megabytes * 1024 * 1024 - 9)]) });
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email)); // the owner is Priya Shah, of Smoke Test Co

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("How do I fit the lid");
  await sheet.getByLabel("Customer's message").fill("It won't go on.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  const ticket = page.getByRole("region", { name: "How do I fit the lid" });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const messages = ticket.getByRole("list", { name: "Conversation" }).locator(":scope > li");
  const chooser = composer.locator('input[type="file"]');
  const notice = composer.getByText("These files are over 20 MB together, so Tom Baker gets links to them, not attachments. The links work for 30 days.");
  const mailTo = async (body: string) => {
    await expect.poll(async () => (await readCapturedEmails()).filter((m) => m.to === tom && m.text.startsWith(body)).length).toBe(1);
    return (await readCapturedEmails()).find((m) => m.to === tom && m.text.startsWith(body))!;
  };

  // A small file is attached, and the email says nothing of it.
  await chooser.setInputFiles(pdf("invoice.pdf", 1));
  await composer.getByLabel("Your reply").fill("Your invoice.");
  await expect(notice).toHaveCount(0);
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(messages.filter({ hasText: "Your invoice." }).getByRole("link", { name: "invoice.pdf" })).toBeVisible();
  await expect(composer.getByRole("list", { name: "Files" })).toHaveCount(0);
  await expect(page.locator("[data-toasts]").getByText(`Emailed to ${tom}`, { exact: true })).toBeVisible();
  const small = await mailTo("Your invoice.");
  expect(small.attachments).toEqual([{ name: "invoice.pdf", type: "application/pdf", size: 1024 * 1024 }]);
  expect(small.text).not.toContain("invoice.pdf");

  // Over 20 MB together: the notice, only on Reply, then links.
  await chooser.setInputFiles([pdf("fitting-the-lid.pdf", 18), pdf("manual.pdf", 7)]);
  await expect(notice).toBeVisible();
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(notice).toHaveCount(0);
  await composer.getByRole("radio", { name: "Reply" }).check();
  await composer.getByLabel("Your reply").fill("Follow these.");
  await composer.getByRole("button", { name: "Send reply" }).click();
  const sent = `Emailed to ${tom}, with its files as links`;
  await expect(page.locator("[data-toasts]").getByText(sent)).toBeVisible({ timeout: 20_000 });
  await expect(messages.filter({ hasText: "Follow these." }).getByRole("button", { name: sent })).toBeVisible();
  const big = await mailTo("Follow these.");
  expect(big.attachments).toBeUndefined();
  expect(big.text).toMatch(/\n\nFiles\n\nfitting-the-lid\.pdf \(18 MB\)\nhttp\S+\n\nmanual\.pdf \(7 MB\)\nhttp\S+\n\nThe links work for 30 days, until \d{1,2} \w{3,4} \d{4}\./);
  const link = big.text.match(/manual\.pdf \(7 MB\)\n(\S+)/)![1];

  // The link opens the file for someone who isn't signed in.
  const stranger = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const customer = await stranger.newPage();
  const download = async () => {
    const downloading = customer.waitForEvent("download");
    // A download ends the visit, which Playwright reports as an error.
    await customer.goto(link).catch(() => {});
    return (await downloading).suggestedFilename();
  };
  expect(await download()).toBe("manual.pdf");

  // Not while the ticket is deleted; again once it is restored.
  await ticket.getByRole("button", { name: "Delete" }).click();
  const undo = page.getByRole("region", { name: "No ticket open" }).getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible();
  await customer.goto(link);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
  await expect(customer).toHaveTitle("This link no longer works · Smoke Test Co");
  await expect(customer.getByText("Ask Smoke Test Co Support to send the file again.")).toBeVisible();
  await undo.click();
  await expect(ticket.getByRole("button", { name: "Delete" })).toBeVisible();
  expect(await download()).toBe("manual.pdf");

  await customer.goto(`${link}x`);
  await customer.getByRole("main").getByRole("link", { name: "Contact us" }).click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Contact Smoke Test Co");
  await stranger.close();
});

// HEIC pictures become JPEG (#200): an iPhone's picture shows in every browser. A real one, src/test/photo.heic.
test("a HEIC picture is attached as a JPEG with a thumbnail, and a broken one stays a file", { tag: "@TC-200-01" }, async ({ page }) => {
  test.setTimeout(120_000);
  const email = `heic-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));
  const photo = { name: "photo.heic", mimeType: "image/heic", buffer: readFileSync("src/test/photo.heic") };
  const broken = { name: "broken.heic", mimeType: "image/heic", buffer: photo.buffer.subarray(0, 5000) };

  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("tom@example.com");
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Broken lid");
  await sheet.getByLabel("Customer's message").fill("See the photo.");
  await sheet.locator('input[type="file"]').setInputFiles([photo, broken]);
  // The chips have the names they are kept under.
  await expect(sheet.getByRole("button", { name: "Remove photo.jpg" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Remove broken.heic" })).toBeVisible();
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  const ticket = page.getByRole("region", { name: "Broken lid" });
  const first = ticket.getByRole("list", { name: "Conversation" }).locator(":scope > li").first();
  const thumbnail = first.getByRole("img", { name: "photo.jpg" });
  await expect(thumbnail).toBeVisible();
  // The browser can draw it, upright: it is stored on its side.
  await expect.poll(() => thumbnail.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1536, 2048]);
  await expect(first.getByRole("link", { name: "broken.heic" })).toBeVisible();
  await expect(first.getByText("5 KB")).toBeVisible();
  await expect(first.getByRole("img", { name: "broken.heic" })).toHaveCount(0);
});

// The 1 GB a workspace can store (#201). What happens when it is full is in the integration tests: filling it takes too long here.
test("Settings shows how much of its 1 GB of files a workspace uses, and it goes up when a file is attached", { tag: "@TC-201-01" }, async ({ page }) => {
  const email = `storage-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));
  await openHere(page, "/settings/workspace");
  await expect(page.getByText("Files: 0 MB of 1 GB used", { exact: true })).toBeVisible();

  await openHere(page, "/inbox");
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await page.getByRole("region", { name: "Inbox", exact: true }).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill("tom@example.com");
  await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill("Where is my lid");
  await sheet.getByLabel("Customer's message").fill("The lid came broken.");
  await sheet.locator('input[type="file"]').setInputFiles({ name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${"x".repeat(2 * 1024 * 1024)}`) });
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);

  await openHere(page, "/settings/workspace");
  await expect(page.getByText("Files: 2 MB of 1 GB used", { exact: true })).toBeVisible();
});

/** The inbox of a new helpdesk, for what happens to an upload when its box goes out of sight (#405). */
async function startUploading(page: Page) {
  const email = `carries-on-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUp(page, email);
  await verify(page, await linkFor(email));
  const inbox = page.getByRole("region", { name: "Inbox", exact: true });
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  const title = page.getByRole("heading", { level: 1 });
  const rows = inbox.getByRole("listitem");
  const fillNewTicket = async (subject: string) => {
    await inbox.getByRole("button", { name: "New ticket" }).first().click();
    await sheet.getByLabel("Customer email").fill("tom@example.com");
    await expect(sheet.getByText(/^(New|Known) customer: /)).toBeVisible();
    if (await sheet.getByLabel("Customer name").isVisible()) await sheet.getByLabel("Customer name").fill("Tom Baker");
    await sheet.getByLabel("Subject").fill(subject);
    await sheet.getByLabel("Customer's message").fill("Please help.");
  };
  return {
    sheet,
    title,
    rows,
    fillNewTicket,
    async create(subject: string) {
      await fillNewTicket(subject);
      await sheet.getByRole("button", { name: "Create ticket" }).click();
      await expect(title).toHaveText(subject);
    },
    async open(subject: string) {
      await rows.filter({ hasText: subject }).getByRole("link").click();
      await expect(title).toHaveText(subject);
    },
    /** Chooses a text file in this form, whose upload has started and waits until finish is called: it then goes through, or fails. */
    async upload(form: Locator, name: string) {
      let end: (how: "through" | "failed") => void = () => {};
      const ended = new Promise<"through" | "failed">((resolve) => (end = resolve));
      await page.route("**/api/file-store", async (route) => {
        // One that was stopped meanwhile can do neither.
        await ((await ended) === "failed" ? route.abort() : route.continue()).catch(() => {});
      });
      const started = page.waitForRequest("**/api/file-store");
      await form.locator('input[type="file"]').setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("It was due on Monday.") });
      await started;
      await expect(form.getByText(`Uploading ${name}`)).toBeVisible();
      return async function finish(how: "through" | "failed" = "through") {
        end(how);
        await page.unrouteAll({ behavior: "wait" });
      };
    },
  };
}

// Next keeps the ticket before, hidden: its uploads go on, as its words stay (#405).
test("a file still uploading carries on while another ticket is open, and goes with the reply", { tag: "@TC-405-01" }, async ({ page }) => {
  test.setTimeout(120_000);
  const { title, create, open, upload } = await startUploading(page);
  await create("Where is my parcel");
  await create("Broken lamp");
  const ticket = page.getByRole("region", { name: "Broken lamp", exact: true });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const files = composer.getByRole("list", { name: "Files" }).getByRole("listitem");

  // Still uploading on coming back, and then there.
  await composer.getByLabel("Your reply").fill("A new lamp is on its way.");
  const finishReceipt = await upload(composer, "receipt.txt");
  await open("Where is my parcel");
  await expect(page.getByRole("list", { name: "Files" })).toHaveCount(0);
  await open("Broken lamp");
  await expect(files).toContainText("Uploading receipt.txt");
  await finishReceipt();
  await expect(files).toHaveText(/^receipt\.txt.*1 KB$/);

  // One that fails while the other ticket is open says so on coming back.
  const finishPhoto = await upload(composer, "photo.txt");
  await open("Where is my parcel");
  await finishPhoto("failed");
  await open("Broken lamp");
  await expect(composer.getByText("photo.txt couldn't be uploaded. Try again.")).toBeVisible();
  await expect(files).toHaveText(/^receipt\.txt.*1 KB$/);

  // One that finishes meanwhile is there, also after Delete and Undo.
  const finishOrder = await upload(composer, "order.txt");
  await ticket.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await open("Where is my parcel");
  await finishOrder();
  await page.goBack();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(title).toHaveText("Broken lamp");
  await expect(files).toHaveText([/^receipt\.txt.*1 KB$/, /^order\.txt.*1 KB$/]);

  await composer.getByRole("button", { name: "Send reply" }).click();
  const sent = ticket.getByRole("list", { name: "Conversation" }).locator(":scope > li").filter({ hasText: "A new lamp is on its way." });
  await expect(sent.getByRole("link", { name: "receipt.txt" })).toBeVisible();
  await expect(sent.getByRole("link", { name: "order.txt" })).toBeVisible();
  await expect(files).toHaveCount(0);
});

test("closing New ticket stops its upload, and makes no ticket though Create ticket was waiting for it", { tag: "@TC-405-02" }, async ({ page }) => {
  test.setTimeout(60_000);
  const { sheet, rows, fillNewTicket, create, upload } = await startUploading(page);
  await fillNewTicket("Never made");
  const finish = await upload(sheet, "spare.txt");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet.getByRole("button", { name: "Creating ticket" })).toBeVisible();
  const stopped = page.waitForEvent("requestfailed", (request) => request.url().includes("/api/file-store"));
  await sheet.getByRole("button", { name: "Close" }).click();
  await stopped;
  await expect(sheet).toHaveCount(0);
  await finish();

  // The browser sends one press after another, so the first ticket would be there by the time this one is.
  await create("Broken lamp");
  await page.reload();
  await expect(rows).toHaveText([/^Broken lamp/, /^SAMPLE/]);
});
