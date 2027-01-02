// The customer portal's pages: "My requests" (#518), its search and status menu (#520), a request with its files (#519), a reply on it (#521), "Mark as solved" (#525), "Add someone" (#524), a new request (#522), and Profile (#528), drawn at 390 px first.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { shownTime } from "../src/lib/shown-time";
import { askForLogin, customerPassword, menuOf, phone } from "./customer-login";
import { startHelpdesk } from "./fresh-helpdesk";
import { emailsTo, expectBadge, expectFits, openHere, otherBrowser, site } from "./helpers";
import { inbox, rowOf } from "./inbox-list";
import { fillInNewTicket, typeInTicket, type NewTicket } from "./new-ticket-sheet";
import { customerPanel, suspend, ticketOn } from "./open-ticket";
import { phoneField } from "./phone-field";

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const requestRows = (page: Page) => page.getByRole("list", { name: "My requests" }).getByRole("listitem");
/** A real picture, so that the browser can draw it. */
const onePixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
/** The messages themselves: the files under one are list items too. */
const requestMessages = (page: Page) => page.getByRole("list", { name: "Messages" }).locator(":scope > li");

/** A request that staff type in for this customer. */
const requestOf = (email: string, subject: string, nameIfNew = "Tom Baker"): NewTicket => ({ subject, message: "It was due on Monday.", email, nameIfNew });

/** Opens "My requests" from the customer's menu. */
async function openMyRequests(page: Page, name: string) {
  await menuOf(page, name).click();
  await page.getByRole("menuitem", { name: "My requests" }).click();
  await expect(heading(page, "My requests")).toBeVisible();
}

test("a customer finds their request in My requests and reads it", { tag: "@TC-518-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-requests", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);

  // Signed out, both pages lead to the customers' sign-in.
  for (const path of ["/portal", "/portal/1"]) {
    await customer.goto(`${site(subdomain)}${path}`);
    await expect(customer).toHaveURL(`${site(subdomain)}/portal/sign-in`);
  }
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await openMyRequests(customer, "Tom Baker");
  await expect(customer).toHaveTitle("My requests · Smoke Test Co");
  await expect(customer.getByText("You haven't sent a request yet.")).toBeVisible();

  // Two that staff typed in: #2 and #3, as the sample is #1. A reply on the older one puts it first; a note doesn't show.
  const parcel = await typeInTicket(page, requestOf(email, "Where is my parcel"));
  await typeInTicket(page, requestOf(email, "Wrong size"));
  await inbox(page).getByRole("link", { name: /Where is my parcel/ }).click();
  await parcel.sendReply("It is on its way.\nWhat is your postcode?");
  await parcel.asNote.check();
  await parcel.note.fill("Tom rang twice.");
  await parcel.addNote.click();
  await expect(parcel.entries.filter({ hasText: "Tom rang twice." })).toBeVisible();

  await customer.reload();
  await expect(requestRows(customer)).toHaveCount(2);
  const [first, second] = [requestRows(customer).nth(0), requestRows(customer).nth(1)];
  await expect(first).toContainText("Where is my parcel");
  await expect(first).toContainText("#2 · ");
  await expect(first.getByText("Awaiting your reply", { exact: true })).toBeVisible();
  await expect(second).toContainText("Wrong size");
  await expect(second).toContainText("#3 · ");
  await expectBadge(second, "Open");
  await expectFits(customer);
  await menuOf(customer, "Tom Baker").click();
  await expect(customer.getByRole("menuitem", { name: "My requests" })).toHaveAttribute("aria-current", "page");
  await customer.keyboard.press("Escape");

  await first.getByRole("link").click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/2`);
  await expect(heading(customer, "Where is my parcel")).toBeVisible();
  await expect(customer).toHaveTitle("Where is my parcel · Smoke Test Co");
  await expect(customer.getByRole("main").getByText("Awaiting your reply", { exact: true })).toBeVisible();
  await expect(requestMessages(customer)).toHaveCount(2);
  await expect(requestMessages(customer).nth(0)).toContainText("You");
  await expect(requestMessages(customer).nth(0)).toContainText("It was due on Monday.");
  await expect(requestMessages(customer).nth(1)).toContainText("Priya · Smoke Test Co Support");
  await expect(requestMessages(customer).nth(1)).toContainText("What is your postcode?");
  await expect(customer.getByText("Tom rang twice.")).toHaveCount(0);
  await expectFits(customer);

  await customer.getByRole("main").getByRole("link", { name: "My requests" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal`);
  await expect(heading(customer, "My requests")).toBeVisible();
});

test("a customer who opens another customer's request by its address can't find it", { tag: "@TC-518-02" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-wall", width: 1440 });
  const stamp = Date.now();
  const people = [
    { firstName: "Ann", surname: "Other", email: `ann-${stamp}@example.com` },
    { firstName: "Tom", surname: "Baker", email: `tom-${stamp}@example.com` },
  ];
  const [ann, tom] = [await otherBrowser(browser, phone), await otherBrowser(browser, phone)];
  await ann.goto(await askForLogin(ann, subdomain, people[0]));
  await expect(menuOf(ann, "Ann Other")).toBeVisible();
  await tom.goto(await askForLogin(tom, subdomain, people[1]));
  await expect(menuOf(tom, "Tom Baker")).toBeVisible();
  await typeInTicket(page, requestOf(people[0].email, "My invoice is wrong", "Ann Other"));

  await openHere(ann, "/portal/2");
  await expect(heading(ann, "My invoice is wrong")).toBeVisible();

  // Hers and one that never was: the same page.
  for (const path of ["/portal/2", "/portal/999"]) {
    await openHere(tom, path);
    await expect(heading(tom, "We can't find that request")).toBeVisible();
    await expect(tom).toHaveTitle("We can't find that request · Smoke Test Co");
    await expect(tom.getByText("My invoice is wrong")).toHaveCount(0);
  }
  await expectFits(tom);
  await tom.getByRole("main").getByRole("link", { name: "My requests" }).click();
  await expect(tom).toHaveURL(`${site(subdomain)}/portal`);
  await expect(tom.getByText("You haven't sent a request yet.")).toBeVisible();

  // A customer's login opens no page of the staff's.
  await openHere(tom, "/inbox");
  await expect(tom).toHaveURL(`${site(subdomain)}/sign-in`);
});

test("a customer opens a file on their request, and another customer can't at the same address", { tag: "@TC-519-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-files", width: 1440 });
  const stamp = Date.now();
  const people = [
    { firstName: "Tom", surname: "Baker", email: `tom-${stamp}@example.com` },
    { firstName: "Ann", surname: "Other", email: `ann-${stamp}@example.com` },
  ];
  const [tom, ann] = [await otherBrowser(browser, phone), await otherBrowser(browser, phone)];
  await tom.goto(await askForLogin(tom, subdomain, people[0]));
  await expect(menuOf(tom, "Tom Baker")).toBeVisible();
  await ann.goto(await askForLogin(ann, subdomain, people[1]));
  await expect(menuOf(ann, "Ann Other")).toBeVisible();

  // #2, as the sample is #1.
  const { sheet, create } = await fillInNewTicket(page, requestOf(people[0].email, "Cracked kettle lid"));
  await sheet.locator('input[type="file"]').setInputFiles([
    { name: "lid-photo.png", mimeType: "image/png", buffer: onePixel },
    { name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${"x".repeat(300 * 1024)}`) },
  ]);
  await create.click();
  await expect(sheet).toHaveCount(0);
  await expect(ticketOn(page, "Cracked kettle lid").ticket).toBeVisible();

  await openHere(tom, "/portal/2");
  const files = requestMessages(tom).first().getByRole("list", { name: "Files" }).getByRole("listitem");
  await expect(files).toHaveCount(2);
  const [photo, invoice] = [files.nth(0), files.nth(1)];
  await expect(photo.getByText("1 KB")).toBeVisible();
  await expect.poll(() => photo.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await expect(invoice.getByText("300 KB")).toBeVisible();
  await expectFits(tom);

  // The picture opens in a new tab, the other file downloads.
  const opening = tom.waitForEvent("popup");
  await photo.getByRole("link", { name: "lid-photo.png" }).click();
  const opened = await opening;
  await opened.waitForURL(/\/api\/file-store\?/);
  await opened.close();
  const downloading = tom.waitForEvent("download");
  await invoice.getByRole("link", { name: "invoice.pdf" }).click();
  expect((await downloading).suggestedFilename()).toBe("invoice.pdf");

  // At the same address: another customer is told what a wrong reference gets, and a staff login alone leads to the customers' sign-in.
  const address = (await invoice.getByRole("link", { name: "invoice.pdf" }).getAttribute("href"))!;
  await openHere(ann, address);
  await expect(heading(ann, "We can't find that request")).toBeVisible();
  await expect(ann).toHaveTitle("We can't find that request · Smoke Test Co");
  await openHere(page, address);
  await expect(page).toHaveURL(`${site(subdomain)}/portal/sign-in`);
});

test("a customer sends files with a reply and with a new request, and staff find them on the tickets", { tag: "@TC-523-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-send-files", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7 ${name}`) });
  const zip = { name: "order.zip", mimeType: "application/zip", buffer: Buffer.from("PK") };
  const photo = { name: "lid-photo.png", mimeType: "image/png", buffer: onePixel };

  // #2, as the sample is #1.
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));
  await openHere(customer, "/portal/2");
  const main = customer.getByRole("main");
  const card = main.locator("form").filter({ has: customer.getByLabel("Your reply") });
  const box = card.getByLabel("Your reply");
  const chips = card.getByRole("list", { name: "Files" }).getByRole("listitem");
  await box.fill("Here is the lid.");
  await expect(card.getByRole("button", { name: "Attach files" })).toBeVisible();
  await card.locator('input[type="file"]').setInputFiles([photo, zip, pdf("invoice.pdf"), pdf("wrong.pdf")]);
  await expect(card.getByText("order.zip wasn't attached: that type of file isn't allowed.")).toBeVisible();
  await expect(chips).toHaveCount(3);
  await expect(card.getByText("Uploading")).toHaveCount(0);
  await expectFits(customer);
  await card.getByRole("button", { name: "Remove wrong.pdf" }).click();
  await expect(chips).toHaveCount(2);
  await expect(box).toHaveValue("Here is the lid.");
  await card.getByRole("button", { name: "Send reply" }).click();

  const reply = requestMessages(customer).last();
  await expect(reply).toContainText("Here is the lid.");
  await expect(reply.getByRole("link")).toHaveText([/lid-photo\.png/, /invoice\.pdf/]);
  await expect.poll(() => reply.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await expect(chips).toHaveCount(0);
  await expect(box).toHaveValue("");
  await expectFits(customer);
  await page.reload();
  const onTicket = lid.entries.filter({ hasText: "Here is the lid." });
  await expect(onTicket.getByRole("img", { name: "lid-photo.png" })).toBeVisible();
  await expect(onTicket.getByRole("link", { name: "invoice.pdf" })).toBeVisible();

  // A new request's files go once it is sent: an eleventh is refused as it is chosen, and the others stay.
  await openHere(customer, "/portal/new");
  const files = main.getByRole("group", { name: "Files (optional)" });
  const chosen = files.getByRole("listitem");
  await expect(files.getByText("Up to 10 files, 50 MB each. Photos, videos, PDFs and documents.")).toBeVisible();
  await main.getByLabel("Subject").fill("Two cups missing");
  await main.getByLabel("Message").fill("The box had four.");
  await files.locator('input[type="file"]').setInputFiles(Array.from({ length: 11 }, (_, i) => pdf(`page-${i + 1}.pdf`)));
  await expect(files.getByText("You can attach at most 10 files to one message.")).toBeVisible();
  await expect(chosen).toHaveCount(10);
  await expectFits(customer);
  for (let left = 10; left > 1; left--) await files.getByRole("button", { name: `Remove page-${left}.pdf` }).click();
  await expect(chosen).toHaveCount(1);
  // Without the bot check nothing goes, and the file stays.
  await main.getByRole("button", { name: "Send request" }).click();
  await expect(main.getByText("Tick the box to show you're not a robot")).toBeVisible();
  await expect(chosen).toHaveCount(1);
  await main.getByRole("checkbox", { name: "I'm not a robot" }).check();
  await main.getByRole("button", { name: "Send request" }).click();
  await expect(main.getByText("Request sent. Your reference is #3.")).toBeVisible();
  await expect(requestMessages(customer).last().getByRole("link", { name: "page-1.pdf" })).toBeVisible();
  await openHere(page, "/inbox");
  await rowOf(page, "Two cups missing").getByRole("link").click();
  await expect(ticketOn(page, "Two cups missing").entries.filter({ hasText: "The box had four." }).getByRole("link", { name: "page-1.pdf" })).toBeVisible();
});

test("a customer searches their requests, chooses a status and clears the search", { tag: "@TC-520-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-search", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // #2 is solved and #3 is open; the sample is #1. "It was due on Monday." is the message of both.
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));
  await lid.sendReply("A new lid is on its way.", "Solved");
  await typeInTicket(page, requestOf(email, "Kettle too loud"));

  await openMyRequests(customer, "Tom Baker");
  const box = customer.getByRole("searchbox", { name: "Search your requests" });
  const status = (chosen: string) => customer.getByRole("button", { name: `Status: ${chosen}`, exact: true });
  const choose = async (from: string, to: string) => {
    await status(from).click();
    await customer.getByRole("menuitemradio", { name: to, exact: true }).click();
    await expect(status(to)).toBeVisible();
  };
  await expect(requestRows(customer)).toHaveCount(2);
  await expectFits(customer);

  // Without a button: by the subject, by a word of the reply, and by the reference.
  for (const words of ["kett lid", "on its way", "#2"]) {
    await box.fill(words);
    await expect(requestRows(customer)).toHaveCount(1);
    await expect(requestRows(customer)).toContainText("Cracked kettle lid");
  }
  await box.fill("kettle");
  await expect(requestRows(customer)).toHaveCount(2);

  // A status chosen before the search has run keeps it, and a search typed before the status has come keeps that.
  await box.fill("kettle lid");
  await choose("All", "Solved");
  await expect(customer).toHaveURL(`${site(subdomain)}/portal?q=kettle+lid&status=solved`);
  await status("Solved").click();
  await customer.getByRole("menuitemradio", { name: "All", exact: true }).click();
  await box.fill("kettle");
  await expect(customer).toHaveURL(`${site(subdomain)}/portal?q=kettle`);
  await expect(requestRows(customer)).toHaveCount(2);

  await choose("All", "Solved");
  await expect(requestRows(customer)).toHaveCount(1);
  await expect(requestRows(customer)).toContainText("Cracked kettle lid");
  await customer.reload();
  await expect(box).toHaveValue("kettle");
  await expect(status("Solved")).toBeVisible();
  await expect(requestRows(customer)).toHaveCount(1);
  await requestRows(customer).getByRole("link").click();
  await expect(heading(customer, "Cracked kettle lid")).toBeVisible();
  await customer.goBack();
  await expect(box).toHaveValue("kettle");
  await expect(status("Solved")).toBeVisible();
  await expect(requestRows(customer)).toHaveCount(1);

  await box.fill("kettel");
  await expect(customer.getByText('No requests match "kettel".')).toBeVisible();
  await expectFits(customer);
  await customer.getByRole("main").getByRole("link", { name: "Clear search" }).click();
  await expect(box).toHaveValue("");
  await expect(requestRows(customer)).toHaveCount(1);
  await choose("Solved", "Awaiting your reply");
  await expect(customer.getByText("No requests awaiting your reply.")).toBeVisible();
  await choose("Awaiting your reply", "All");
  await expect(customer).toHaveURL(`${site(subdomain)}/portal`);
  await expect(requestRows(customer)).toHaveCount(2);
});

test("a customer's reply on a solved request opens it again, and waits in Held while they are suspended", { tag: ["@TC-521-01", "@TC-1672"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-reply", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // #2, as the sample is #1.
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));
  await lid.sendReply("A new lid is on its way.", "Solved");
  await expect(lid.status).toHaveValue("solved");

  await openHere(customer, "/portal/2");
  const main = customer.getByRole("main");
  const solved = main.getByText("This request is solved. Reply to open it again.");
  const box = main.getByLabel("Your reply");
  const sendReply = main.getByRole("button", { name: "Send reply" });
  await expect(main.getByText("Solved", { exact: true })).toBeVisible();
  await expect(solved).toBeVisible();
  await sendReply.click();
  await expect(main.getByText("Enter a reply")).toBeVisible();
  await expect(box).toBeFocused();

  const emailsBefore = (await emailsTo(email)).length;
  await box.fill("It never came.");
  await sendReply.click();
  await expect(requestMessages(customer)).toHaveCount(3);
  await expect(requestMessages(customer).last()).toContainText("You");
  await expect(requestMessages(customer).last()).toContainText("It never came.");
  await expect(box).toHaveValue("");
  await expect(solved).toHaveCount(0);
  await expectBadge(main, "Open");
  await expectFits(customer);

  // Staff get it as an emailed reply, with nothing under it about how it came.
  await page.reload();
  await expect(lid.status).toHaveValue("open");
  await expect(lid.entries.last()).toContainText("Tom Baker replied, so status changed from Solved to Open");
  const reply = lid.entries.filter({ hasText: "It never came." });
  await expect(reply).toBeVisible();
  await expect(reply.getByText(/Added by|By email|web form|portal/i)).toHaveCount(0);
  expect(await emailsTo(email)).toHaveLength(emailsBefore);

  // Solved again, and then he is suspended: what he sends next looks sent to him.
  await lid.status.selectOption("Solved");
  await expect(lid.entries.last()).toContainText("changed status from Open to Solved");
  await customerPanel(page).getByRole("link", { name: "Open customer" }).click();
  await suspend(page, page.getByRole("button", { name: "Lift suspension" }));
  await customer.reload();
  await expect(solved).toBeVisible();
  await box.fill("Is anyone there?");
  await sendReply.click();
  await expect(box).toHaveValue("");
  await expect(main.getByText(/held|suspended/i)).toHaveCount(0);

  await openHere(page, "/inbox?status=held");
  await expect(rowOf(page, "Cracked kettle lid")).toContainText("From a suspended customerDeleted for good in 14 days");
  await rowOf(page, "Cracked kettle lid").getByRole("link").click();
  const held = page.getByRole("region", { name: "Cracked kettle lid", exact: true });
  await expect(held.getByText("Is anyone there?")).toBeVisible();
  await expect(held.getByText(/Added by|By email|web form|portal/i)).toHaveCount(0);
  await held.getByRole("button", { name: "Make a ticket" }).click();
  await expect(lid.status).toHaveValue("open");
  await expect(lid.entries.filter({ hasText: "Is anyone there?" })).toBeVisible();
  await expect(lid.entries.last()).toContainText("Tom Baker replied, so status changed from Solved to Open");

  await customer.reload();
  await expect(requestMessages(customer).last()).toContainText("Is anyone there?");
  await expectBadge(main, "Open");
});

test("a customer marks a request as solved, and their reply opens it again", { tag: "@TC-525-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-solved", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // #2 and #3, as the sample is #1.
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));
  await typeInTicket(page, requestOf(email, "Wrong size"));
  await inbox(page).getByRole("link", { name: /Cracked kettle lid/ }).click();
  await expect(lid.ticket).toBeVisible();

  await openHere(customer, "/portal/2");
  const main = customer.getByRole("main");
  const markAsSolved = main.getByRole("button", { name: "Mark as solved" });
  const byTom = main.getByText("You marked this request as solved. Reply to open it again.");
  await expectFits(customer);
  const emailsBefore = (await emailsTo(email)).length;
  await markAsSolved.click();
  await expect(byTom).toBeVisible();
  await expect(main.locator(":focus")).toHaveText("You marked this request as solved. Reply to open it again.");
  await expect(main.getByText("Solved", { exact: true })).toBeVisible();
  await expect(markAsSolved).toHaveCount(0);
  await expectFits(customer);

  await openMyRequests(customer, "Tom Baker");
  await expect(requestRows(customer).first()).toContainText("Cracked kettle lid");
  await expect(requestRows(customer).first().getByText("Solved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(lid.status).toHaveValue("solved");
  await expect(lid.entries.last()).toContainText("Solved by customer");
  expect(await emailsTo(email)).toHaveLength(emailsBefore);

  await requestRows(customer).first().getByRole("link").click();
  await expect(byTom).toBeVisible();
  await main.getByLabel("Your reply").fill("It broke again.");
  await main.getByRole("button", { name: "Send reply" }).click();
  await expect(requestMessages(customer).last()).toContainText("It broke again.");
  await expectBadge(main, "Open");
  await expect(byTom).toHaveCount(0);
  await expect(markAsSolved).toBeVisible();
  await page.reload();
  await expect(lid.status).toHaveValue("open");
  await expect(lid.entries.last()).toContainText("Tom Baker replied, so status changed from Solved to Open");

  // Solved by staff: the other line, and no button.
  await lid.status.selectOption("Solved");
  await expect(lid.entries.last()).toContainText("changed status from Open to Solved");
  await customer.reload();
  await expect(main.getByText("This request is solved. Reply to open it again.")).toBeVisible();
  await expect(markAsSolved).toHaveCount(0);
});

test("a customer copies someone in on a request, and an address that can't be copied in is refused", { tag: ["@TC-524-01", "@TC-1792"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain, email: owner } = await startHelpdesk(page, { owner: "portal-copy-in", width: 1440 });
  const stamp = Date.now();
  const [email, sam] = [`tom-${stamp}@example.com`, `sam-${stamp}@example.com`];
  const customer = await otherBrowser(browser, phone);
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();

  // #2 is Sam's own, so he has a name, and #3 is Tom's; the sample is #1.
  await typeInTicket(page, requestOf(sam, "Wrong size", "Sam Lee"));
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));

  await openHere(customer, "/portal/3");
  const main = customer.getByRole("main");
  const addSomeone = main.getByRole("button", { name: "Add someone" });
  const field = main.getByLabel("Email address");
  const add = main.getByRole("button", { name: "Add", exact: true });
  await expect(main.getByText("Copied in:")).toHaveCount(0);
  await addSomeone.click();
  await expect(field).toBeFocused();
  await expect(main.getByText("They'll get Smoke Test Co Support's replies by email. They won't see this page.")).toBeVisible();
  await expect(addSomeone).toHaveCount(0);
  await expectFits(customer);
  await customer.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(addSomeone).toBeFocused();

  await addSomeone.click();
  await field.fill(sam);
  await add.click();
  await expect(main.getByText(`Copied in: ${sam}`, { exact: true })).toBeVisible();
  await expect(field).toHaveCount(0);
  await expect(addSomeone).toBeFocused();
  await expectFits(customer);

  // Refused: the owner's own address, without a word about why. Nothing changes, and nothing there takes Sam off.
  await addSomeone.click();
  await field.fill(owner);
  await field.press("Enter");
  await expect(main.getByText("That address can't be copied in")).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(owner);
  await expectFits(customer);
  await main.getByRole("button", { name: "Cancel" }).click();
  await expect(main.getByText(`Copied in: ${sam}`, { exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: /remove/i })).toHaveCount(0);
  expect(await emailsTo(sam)).toEqual([]);

  // Staff see him among the CCs, and he gets their next reply.
  await page.reload();
  await expect(lid.chips).toHaveCount(1);
  await expect(lid.chips).toContainText("Sam Lee");
  await expect(lid.line("Tom Baker copied in Sam Lee")).toBeVisible();
  await lid.sendReply("A new lid is on its way.");
  await expect.poll(async () => (await emailsTo(email)).at(-1)).toMatchObject({ text: expect.stringContaining("A new lid is on its way."), cc: [sam] });
});

test("a customer who is signed in sends a new request, and it waits in Held once they are suspended", { tag: ["@TC-522-01", "@TC-1379", "@TC-1673"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-new-request", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  const customer = await otherBrowser(browser, phone);

  // Signed out, the web form's address is the web form.
  await customer.goto(`${site(subdomain)}/contact`);
  await expect(heading(customer, "Contact Smoke Test Co")).toBeVisible();
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  const main = customer.getByRole("main");
  await main.getByRole("link", { name: "Contact us" }).click();
  await expect(heading(customer, "New request")).toBeVisible();
  await openHere(customer, "/contact");
  await expect(heading(customer, "New request")).toBeVisible();

  await openMyRequests(customer, "Tom Baker");
  await expect(main.getByText("You haven't sent a request yet.")).toBeVisible();
  await expectFits(customer);
  const newRequest = main.getByRole("link", { name: "New request" });
  await newRequest.click();
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/new`);
  await expect(customer).toHaveTitle("New request · Smoke Test Co");
  const [subject, message] = [main.getByLabel("Subject"), main.getByLabel("Message")];
  const notARobot = main.getByRole("checkbox", { name: "I'm not a robot" });
  const sendRequest = main.getByRole("button", { name: "Send request" });
  const from = main.getByRole("group", { name: "From" });
  await expect(from).toContainText("Tom Baker");
  await expect(from).toContainText(email);
  await expect(from.getByRole("textbox")).toHaveCount(0);

  await sendRequest.click();
  for (const error of ["Enter a subject", "Enter a message", "Tick the box to show you're not a robot"]) await expect(main.getByText(error)).toBeVisible();
  await expect(subject).toBeFocused();
  await expectFits(customer);
  const emailsBefore = (await emailsTo(email)).length;
  await subject.fill("Cracked kettle lid");
  await message.fill("It broke on Monday.");
  await sendRequest.click();
  await expect(notARobot).toBeFocused();
  await expect(subject).toHaveValue("Cracked kettle lid");
  await expect(message).toHaveValue("It broke on Monday.");
  await notARobot.check();
  await sendRequest.click();

  // #2, as the sample is #1.
  await expect(main.getByText("Request sent. Your reference is #2.")).toBeVisible();
  await expect(heading(customer, "Cracked kettle lid")).toBeVisible();
  await expectBadge(main, "Open");
  await expect(requestMessages(customer)).toHaveCount(1);
  await expect(requestMessages(customer)).toContainText("You");
  await expect(requestMessages(customer)).toContainText("It broke on Monday.");
  await expectFits(customer);
  await expect.poll(async () => (await emailsTo(email)).slice(emailsBefore).map((mail) => mail.subject)).toEqual(["Cracked kettle lid [#2]"]);

  await main.getByRole("link", { name: "My requests" }).click();
  await expect(requestRows(customer)).toHaveCount(1);
  await expect(requestRows(customer)).toContainText("#2 · ");
  await expectBadge(requestRows(customer), "Open");
  await expect(main.getByText("Request sent.")).toHaveCount(0);

  // Staff find it as any new ticket.
  await openHere(page, "/inbox");
  await rowOf(page, "Cracked kettle lid").getByRole("link").click();
  const lid = ticketOn(page, "Cracked kettle lid");
  await expect(lid.status).toHaveValue("new");
  await expect(lid.assignee).toHaveValue("");
  await expect(lid.entries.last()).toContainText("Tom Baker created the ticket");
  await expect(lid.ticket.getByText(/Added by|by email|web form|portal/i)).toHaveCount(0);

  // Suspended, his next one looks sent to him, from a form that is empty again.
  await customerPanel(page).getByRole("link", { name: "Open customer" }).click();
  await suspend(page, page.getByRole("button", { name: "Lift suspension" }));
  await newRequest.click();
  await expect(subject).toHaveValue("");
  await expect(message).toHaveValue("");
  await expect(main.getByText("Tick the box to show you're not a robot")).toHaveCount(0);
  await subject.fill("Two cups missing");
  await message.fill("The box had four.");
  await notARobot.check();
  await sendRequest.click();
  await expect(heading(customer, "My requests")).toBeVisible();
  await expect(main.getByText("Request sent.", { exact: true })).toBeVisible();
  await expect(main.getByText(/held|suspended|Your reference/i)).toHaveCount(0);
  await expect(requestRows(customer)).toHaveCount(1);
  await expectFits(customer);

  await openHere(page, "/inbox?status=held");
  await expect(rowOf(page, "Two cups missing")).toContainText("From a suspended customerDeleted for good in 14 days");
  await rowOf(page, "Two cups missing").getByRole("link").click();
  const held = page.getByRole("region", { name: "Two cups missing", exact: true });
  await expect(held.getByText("The box had four.")).toBeVisible();
  await expect(held.getByText(/Added by|By email|web form|portal/i)).toHaveCount(0);
  await held.getByRole("button", { name: "Make a ticket" }).click();
  const cups = ticketOn(page, "Two cups missing");
  await expect(cups.status).toHaveValue("new");
  await expect(cups.entries.last()).toContainText("made the ticket from a held message");
  await customer.reload();
  await expect(requestRows(customer).first()).toContainText("Two cups missing");
  expect(await emailsTo(email)).toHaveLength(emailsBefore + 1);
});

test("a customer corrects their details in Profile, and the time zone they choose changes the times they are shown", { tag: "@TC-528-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { subdomain } = await startHelpdesk(page, { owner: "portal-profile", width: 1440 });
  const email = `tom-${Date.now()}@example.com`;
  // The helpdesk is in London.
  const customer = await otherBrowser(browser, { ...phone, timezoneId: "America/New_York" });
  await customer.goto(await askForLogin(customer, subdomain, { firstName: "Tom", surname: "Baker", email }));
  await expect(menuOf(customer, "Tom Baker")).toBeVisible();
  const lid = await typeInTicket(page, requestOf(email, "Cracked kettle lid"));

  const expectTimesIn = async (on: Page, timezone: string) => {
    const time = on.getByRole("main").getByRole("time").filter({ visible: true }).first();
    const at = new Date((await time.getAttribute("datetime"))!);
    await expect(time).toHaveText(shownTime(at, timezone));
  };
  await openMyRequests(customer, "Tom Baker");
  await expect(requestRows(customer)).toHaveCount(1);
  await expectTimesIn(customer, "America/New_York");

  await menuOf(customer, "Tom Baker").click();
  await expect(customer.getByRole("menuitem")).toHaveText(["My requests", "Profile", "Sign out"]);
  await customer.getByRole("menuitem", { name: "Profile" }).click();
  await expect(heading(customer, "Profile")).toBeVisible();
  await expect(customer).toHaveTitle("Profile · Smoke Test Co");
  const main = customer.getByRole("main");
  const name = main.getByRole("textbox", { name: "Name" });
  const { number } = phoneField(main);
  const timezone = main.getByRole("combobox", { name: "Timezone" });
  const save = main.getByRole("button", { name: "Save", exact: true });
  const saved = main.getByText("Saved.", { exact: true });
  await expect(name).toHaveValue("Tom Baker");
  await expect(main.getByRole("group", { name: "Email" })).toContainText(email);
  await expect(main.getByRole("group", { name: "Email" }).getByRole("textbox")).toHaveCount(0);
  await expect(main.getByText("To change your email address, write to Smoke Test Co Support.")).toBeVisible();
  await expect(number).toHaveValue("");
  await expect(timezone).toHaveValue("America/New_York");
  await expectFits(customer);
  await menuOf(customer, "Tom Baker").click();
  await expect(customer.getByRole("menuitem", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  await customer.keyboard.press("Escape");

  await name.fill("");
  await number.fill("12");
  await save.click();
  await expect(main.getByText("Enter your name")).toBeVisible();
  await expect(main.getByText("Enter a valid phone number")).toBeVisible();
  await expect(name).toBeFocused();
  await expect(number).toHaveValue("12");
  await expectFits(customer);

  await name.fill("Thomas Baker");
  await number.fill("02079460000");
  await save.click();
  await expect(saved).toBeVisible();
  await expect(number).toHaveValue("020 7946 0000");
  await expect(menuOf(customer, "Thomas Baker")).toBeVisible();
  await expectFits(customer);

  // Staff see both at once.
  await page.reload();
  await expect(lid.ticket).toBeVisible();
  await customerPanel(page).getByRole("link", { name: "Open customer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Thomas Baker" })).toBeVisible();
  await expect(phoneField(page).number).toHaveValue("020 7946 0000");

  await timezone.selectOption("Asia/Tokyo");
  await save.click();
  await expect(saved).toBeVisible();
  await openMyRequests(customer, "Thomas Baker");
  await expectTimesIn(customer, "Asia/Tokyo");
  await requestRows(customer).getByRole("link").click();
  await expect(heading(customer, "Cracked kettle lid")).toBeVisible();
  await expectTimesIn(customer, "Asia/Tokyo");

  // In another browser, which is somewhere else, too.
  const laptop = await otherBrowser(browser, { timezoneId: "America/New_York" });
  await laptop.goto(`${site(subdomain)}/portal/sign-in`);
  await laptop.getByRole("main").getByLabel("Email").fill(email);
  await laptop.getByRole("main").getByLabel("Password").fill(customerPassword);
  await laptop.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await openMyRequests(laptop, "Thomas Baker");
  await expectTimesIn(laptop, "Asia/Tokyo");

  await openHere(customer, "/portal/profile");
  await expect(timezone).toHaveValue("Asia/Tokyo");
  await main.getByRole("button", { name: "Sign out" }).click();
  await expect(customer).toHaveURL(`${site(subdomain)}/`);
  await expect(menuOf(customer, "Thomas Baker")).toHaveCount(0);
  await openHere(customer, "/portal/profile");
  await expect(customer).toHaveURL(`${site(subdomain)}/portal/sign-in`);
  await openHere(laptop, "/portal/profile");
  await expect(heading(laptop, "Profile")).toBeVisible();
});
