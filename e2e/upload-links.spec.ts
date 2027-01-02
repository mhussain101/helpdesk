// Upload links: an agent sends one with a reply, and whoever has it opens its page.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { startHelpdesk } from "./fresh-helpdesk";
import { emailsTo, expectFits, otherBrowser, site } from "./helpers";
import { sampleRow } from "./inbox-list";
import { typeInTicket } from "./new-ticket-sheet";

/** The upload link in a reply's email, on a line of its own in plain text. */
const uploadLinkIn = ({ text }: { text: string }) => text.match(/^http\S+\/send-files\?token=\S+$/m)![0];

// A real picture of one pixel, so that the browser can draw it.
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const pictureNamed = (name: string) => ({ name, mimeType: "image/png", buffer: pixel });
const zipFile = { name: "order.zip", mimeType: "application/zip", buffer: Buffer.from("PK\x03\x04 order") };

/** Priya sends Tom an upload link on #2, "Cracked kettle lid", which sets it to Pending; and its page, open on a phone that is signed in to nothing. */
async function openLinkOnPhone(page: Page, browser: Browser) {
  await startHelpdesk(page, { owner: "upload", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const ticket = await typeInTicket(page, { email: tom, name: "Tom Baker", subject: "Cracked kettle lid", message: "It arrived cracked." });
  await ticket.composer.getByRole("checkbox", { name: "Include an upload link" }).check();
  await ticket.sendReply("Send us a picture of it.", "Pending");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(1);
  const link = uploadLinkIn((await emailsTo(tom))[0]);
  const customer = await otherBrowser(browser, { viewport: { width: 390, height: 800 } });
  await customer.goto(link);
  const main = customer.getByRole("main");
  return {
    ticket,
    link,
    customer,
    main,
    heading: main.getByRole("heading", { level: 1 }),
    choose: main.getByRole("button", { name: "Choose files" }),
    chooser: main.locator('input[type="file"]'),
    chosen: main.getByRole("list", { name: "Files" }).getByRole("listitem"),
    remove: (name: string) => main.getByRole("button", { name: `Remove ${name}`, exact: true }).click(),
    send: main.getByRole("button", { name: "Send files" }),
  };
}

test("a reply with an upload link emails a page that names its request, and the next one ends it", { tag: "@TC-505-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { subdomain } = await startHelpdesk(page, { owner: "upload", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { composer, asReply, asNote, line, mark, reply, send, sendReply } = await typeInTicket(page, { email: tom, name: "Tom Baker", subject: "Cracked kettle lid", message: "It arrived cracked." });
  const box = composer.getByRole("checkbox", { name: "Include an upload link" });
  const help = composer.getByText("Tom Baker gets a button to send up to 10 files of 50 MB each. It works for 4 days, until they send files or you reply again.");

  // The box is the reply's: not on a note, and its tick waits with the words.
  await expect(box).not.toBeChecked();
  await expect(help).toHaveCount(0);
  await box.check();
  await expect(help).toBeVisible();
  await reply.fill("Send us a video of it.");
  await asNote.check();
  await expect(box).toHaveCount(0);
  await expect(help).toHaveCount(0);
  await asReply.check();
  await expect(box).toBeChecked();
  await send.click();
  await expect(reply).toHaveValue("");
  await expect(box).not.toBeChecked();
  await expect(mark(`Emailed to ${tom}, with an upload link`)).toBeVisible();
  await expect(line("Priya Shah sent an upload link")).toHaveCount(1);

  // The email's button, with its link on a line of its own in plain text.
  const [mail] = await emailsTo(tom);
  const first = uploadLinkIn(mail);
  expect(mail.text).toMatch(/\nSmoke Test Co Support\n\nhttp\S+\n\nUp to 10 files, 50 MB each\. The link works for 4 days, until \d{1,2} \w{3,4} \d{4}, or until you've sent your files\.\n\nPowered by/);
  expect(mail.html).toContain(">Send files</a>");

  // Its page, on a phone, signed in to nothing, as often as it is opened.
  const customer = await otherBrowser(browser, { viewport: { width: 390, height: 800 } });
  const main = customer.getByRole("main");
  for (let opened = 0; opened < 2; opened += 1) {
    await customer.goto(first);
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Send files to Smoke Test Co Support");
  }
  await expect(customer).toHaveTitle("Send files · Smoke Test Co");
  await expect(main).toHaveText("Send files to Smoke Test Co SupportSmoke Test Co Support asked you for files about your request Cracked kettle lid (#2).FilesChoose filesUp to 10 files, 50 MB each. Photos, videos, PDFs and documents.Send files");
  await expectFits(customer);

  // A second link ends the first. So does making one up give the same page.
  await box.check();
  await sendReply("A photo is fine too.");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(2);
  const second = uploadLinkIn((await emailsTo(tom))[1]);
  for (const dead of [first, `${site(subdomain)}/send-files?token=made-up`]) {
    await customer.goto(dead);
    await expect(main).toHaveText("This link no longer worksYour files were sent already, or the link has expired. To send more, reply to Smoke Test Co Support's email.Contact us");
    await expect(customer).toHaveTitle("This link no longer works · Smoke Test Co");
  }
  await expectFits(customer);
  await customer.goto(second);
  await expect(main.getByText("Cracked kettle lid")).toBeVisible();
  await customer.context().close();

  // The sample customer is emailed nothing, so there is no box.
  await sampleRow(page).click();
  await expect(page.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Include an upload link" })).toHaveCount(0);
});

test("files sent through an upload link arrive on the ticket as one message, and the link works once", { tag: "@TC-506-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { ticket, link, customer, main, heading, chooser, chosen, send } = await openLinkOnPhone(page, browser);
  const uploads: string[] = [];
  customer.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/file-store")) uploads.push(request.url());
  });

  // Choosing uploads nothing. The button says what it is doing, here while the uploads are held up.
  await chooser.setInputFiles([pictureNamed("lid.png"), pictureNamed("box.png")]);
  await expect(chosen).toHaveCount(2);
  expect(uploads).toEqual([]);
  let letThrough = () => {};
  const heldUp = new Promise<void>((resolve) => (letThrough = resolve));
  await customer.route("**/api/file-store", async (route) => {
    await heldUp;
    await route.continue();
  });
  await send.click();
  await expect(main.getByRole("button", { name: "Sending files" })).toBeVisible();
  await expect.poll(() => uploads.length).toBe(2);
  letThrough();

  await expect(heading).toHaveText("Files sent");
  await expect(main).toHaveText("Files sentThanks. Smoke Test Co Support has your 2 files and will reply by email.");
  await expect(customer).toHaveTitle("Files sent · Smoke Test Co");
  await expectFits(customer);
  await customer.goto(link);
  await expect(heading).toHaveText("This link no longer works");
  await customer.context().close();

  // On the ticket (hasText would ignore case, and find the history line too): the message with both files, the history, and the ticket open again.
  await page.reload();
  const message = ticket.entries.filter({ hasText: /Sent 2 files/ });
  await expect(message).toHaveCount(1);
  await expect(message.getByRole("list", { name: "Files" }).getByRole("listitem")).toHaveCount(2);
  await expect(ticket.line("Tom Baker sent 2 files by the upload link")).toHaveCount(1);
  await expect(ticket.line("Tom Baker replied, so status changed from Pending to Open")).toHaveCount(1);
  await expect(ticket.status).toHaveValue("open");
  await expect(ticket.ticket.getByRole("button", { name: "Files (2)" })).toBeVisible();
});

test("an upload link's page names each file it refuses, and the link still works", { tag: "@TC-506-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { ticket, customer, main, heading, choose, chooser, chosen, remove, send } = await openLinkOnPhone(page, browser);
  const says = (words: string) => main.getByText(words, { exact: true });

  // None chosen.
  await send.click();
  await expect(says("Choose at least one file")).toBeVisible();
  await expect(choose).toBeFocused();

  // What is wrong with the files shows as they are chosen, and goes with the file.
  await chooser.setInputFiles([pictureNamed("lid.png"), zipFile]);
  await expect(says("Choose at least one file")).toHaveCount(0);
  const wrongType = says("order.zip can't be sent: that type of file isn't allowed");
  await expect(wrongType).toBeVisible();
  await send.click();
  await expect(choose).toBeFocused();
  await remove("order.zip");
  await expect(wrongType).toHaveCount(0);
  await chooser.setInputFiles(Array.from({ length: 10 }, (_, n) => pictureNamed(`extra-${n}.png`)));
  await expect(says("You can send at most 10 files")).toBeVisible();
  for (let n = 0; n < 10; n += 1) await remove(`extra-${n}.png`);
  await expect(says("You can send at most 10 files")).toHaveCount(0);
  await expectFits(customer);

  // What only the server can tell, once it is uploaded: a ZIP called a picture.
  await chooser.setInputFiles({ ...zipFile, name: "order.png" });
  await send.click();
  await expect(says("order.png can't be sent: that type of file isn't allowed")).toBeVisible();
  await expect(chosen).toHaveCount(2);
  await remove("order.png");

  // An upload that fails.
  await customer.route("**/api/file-store", (route) => route.abort());
  await send.click();
  await expect(says("We couldn't upload your files. Try again.")).toBeVisible();
  await customer.unroute("**/api/file-store");

  // Nothing has reached the ticket, and the one file that is right is sent.
  await page.reload();
  await expect(ticket.entries.filter({ hasText: /Sent \d/ })).toHaveCount(0);
  await send.click();
  await expect(heading).toHaveText("Files sent");
  await expect(main).toHaveText("Files sentThanks. Smoke Test Co Support has your file and will reply by email.");
  await customer.context().close();
  await page.reload();
  await expect(ticket.entries.filter({ hasText: /Sent 1 file/ })).toHaveCount(1);
  await expect(ticket.line("Tom Baker sent 1 file by the upload link")).toHaveCount(1);
});
