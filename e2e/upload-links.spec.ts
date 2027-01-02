// Upload links: an agent sends one with a reply, and whoever has it opens its page.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { startHelpdesk } from "./fresh-helpdesk";
import { emailsTo, expectFits, otherBrowser, site } from "./helpers";
import { sampleRow } from "./inbox-list";
import { typeInTicket } from "./new-ticket-sheet";

test("a reply with an upload link emails a page that names its request, and the next one ends it", { tag: "@TC-505-01" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { subdomain } = await startHelpdesk(page, { owner: "upload", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { composer, lines, mark, reply, send } = await typeInTicket(page, { email: tom, name: "Tom Baker", subject: "Cracked kettle lid", message: "It arrived cracked." });
  const box = composer.getByRole("checkbox", { name: "Include an upload link" });
  const help = composer.getByText("Tom Baker gets a button to send up to 10 files of 50 MB each. It works for 4 days, until they send files or you reply again.");

  // The box is the reply's: not on a note, and its tick waits with the words.
  await expect(box).not.toBeChecked();
  await expect(help).toHaveCount(0);
  await box.check();
  await expect(help).toBeVisible();
  await reply.fill("Send us a video of it.");
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(box).toHaveCount(0);
  await expect(help).toHaveCount(0);
  await composer.getByRole("radio", { name: "Reply", exact: true }).check();
  await expect(box).toBeChecked();
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(reply).toHaveValue("");
  await expect(box).not.toBeChecked();
  await expect(mark(`Emailed to ${tom}, with an upload link`)).toBeVisible();
  await expect(lines.filter({ hasText: "Priya Shah sent an upload link" })).toHaveCount(1);

  // The email's button, with its link on a line of its own in plain text.
  const [mail] = await emailsTo(tom);
  const linkIn = (text: string) => text.match(/^http\S+\/send-files\?token=\S+$/m)![0];
  const first = linkIn(mail.text);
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
  await expect(main).toHaveText("Send files to Smoke Test Co SupportSmoke Test Co Support asked you for files about your request Cracked kettle lid (#2).");
  await expectFits(customer);

  // A second link ends the first. So does making one up give the same page.
  await box.check();
  await send("A photo is fine too.");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(2);
  const second = linkIn((await emailsTo(tom))[1].text);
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
