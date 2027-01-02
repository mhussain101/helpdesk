// Emails out: replies to customers, their marks, the daily limit and the region they are sent from.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { startHelpdesk } from "./fresh-helpdesk";
import {
  anotherOwner, changeEmailOf, colours, darkColours, emailsTo, expectFits, expectNoLightBox, expectOneFocusOutline, holdBack, linkFor, mailServiceOf, openHere, openTicketOn, otherBrowser, password, sampleSubject, signIn,
  signOutFromInbox, signUp, site, tabTo, toastsOn, verify, whileMailIsDown,
} from "./helpers";
import { typeInTicket, type NewTicket } from "./new-ticket-sheet";

// Area 14 of the test pack: docs/test-scripts/area-14-emails-out.md. Its Email page and emails to staff are in settings.spec.ts, and what bounces is in receiving-email.spec.ts.

/** A ticket about a late parcel, for this customer. */
const aboutParcel = (email: string, nameIfNew = "Tom Baker"): NewTicket => ({ subject: "Where is my parcel", message: "It was due on Monday.", email, nameIfNew });
const openSample = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true }).getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();

test("a public reply is emailed to the customer as it was typed, and its mark and a toast say so", {
  tag: ["@TC-1401", "@TC-1402", "@TC-1403", "@TC-1404", "@TC-1405", "@TC-1406", "@TC-1407", "@TC-1408"],
}, async ({ page }) => {
  test.setTimeout(90_000);
  const { email, subdomain } = await startHelpdesk(page, { owner: "emails", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { ticket, composer, lines, reply, status, mark, send } = await typeInTicket(page, aboutParcel(tom));

  // Nothing under the button. Sent, the reply is there at once, and its toast and mark come without a reload.
  await expect(composer.getByRole("radio", { name: "Reply", exact: true })).toBeChecked();
  await expect(composer.getByText("Tom Baker", { exact: true })).toBeVisible();
  await expect(composer.getByRole("button", { name: "Send reply" })).toHaveCSS("background-color", colours.violet);
  await expect(composer.getByText(/emailed|limit/i)).toHaveCount(0);
  await send("It's on its way.\nIt should arrive today.");
  await expect(lines.nth(2)).toContainText("Priya Shah");
  expect(await lines.nth(2).innerText()).toContain("It's on its way.\nIt should arrive today.");
  await expect(status).toHaveValue("pending");
  await expect(toastsOn(page)).toHaveText(`Emailed to ${tom}`);
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  await expect(mark(`Emailed to ${tom}`).locator("svg")).toHaveCSS("color", colours.grey);
  await expect(lines.nth(2).getByRole("paragraph")).toHaveCount(1);

  // What is typed while the next one goes stays.
  await send("Is there anything else?");
  await reply.pressSequentially("A draft");
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(2);
  await expect(reply).toHaveValue("A draft");
  await expect(reply).toBeFocused();
  await send('<b>Free</b> & "easy": 50% off 😀');
  await expect(ticket.getByText('<b>Free</b> & "easy": 50% off 😀', { exact: true })).toBeVisible();
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(3);

  // One email for each reply, and none for the ticket that Priya typed in.
  const from = { from: `Smoke Test Co Support <${subdomain}@mail.chatnow.help>`, replyTo: `${subdomain}@mail.chatnow.help`, subject: "Re: Where is my parcel [#2]" };
  const end = "Priya\nSmoke Test Co Support\n\nPowered by ChatNow: https://chatnow.help";
  const mails = await emailsTo(tom);
  expect(mails).toHaveLength(3);
  expect(mails).toMatchObject([
    { ...from, text: `It's on its way.\nIt should arrive today.\n\n${end}` },
    { ...from, text: `Is there anything else?\n\n${end}` },
    { ...from, text: `<b>Free</b> & "easy": 50% off 😀\n\n${end}` },
  ]);
  expect(mails[0].html).toContain("It&#39;s on its way.<br>It should arrive today.</p>");
  expect(mails[0].html).toContain("Priya<br>Smoke Test Co Support</p>");
  expect(mails[0].html).toContain('Powered by <a href="https://chatnow.help">ChatNow</a>');
  expect(mails[2].html).toContain("&lt;b&gt;Free&lt;/b&gt; &amp; &quot;easy&quot;: 50% off 😀");
  // ChatNow's own emails name no sender of their own: they come from EMAIL_FROM.
  expect((await emailsTo(email))[0].from).toBeUndefined();

  // A reload, and leaving and coming back, keep the marks and bring no toast back.
  await page.reload();
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(3);
  await expect(toastsOn(page)).toHaveText("");
  await openSample(page);
  await expect(openTicketOn(page, sampleSubject).ticket).toBeVisible();
  await page.goBack();
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(3);
  await expect(toastsOn(page)).toHaveText("");
});

test("the sample customer is never emailed, and the ticket says so", { tag: "@TC-1409" }, async ({ page }) => {
  await startHelpdesk(page, { owner: "emails", width: 1280 });
  await openSample(page);
  const { composer, lines, mark, details, send, sendAgain } = openTicketOn(page, sampleSubject);
  const line = composer.getByText("Replies to the sample customer aren't emailed.", { exact: true });
  await expect(line).toBeVisible();
  await expect(line).toHaveCSS("color", colours.grey);
  await send("Try the newest link.");
  await expect(mark("Not emailed")).toBeVisible();
  await expect(mark("Not emailed").locator("svg")).toHaveCSS("color", colours.grey);
  await mark("Not emailed").hover();
  await expect(details("Not emailed")).toBeVisible();
  await expect(lines.filter({ hasText: "Try the newest link." }).getByRole("paragraph")).toHaveCount(1);
  await expect(sendAgain).toHaveCount(0);
  await expect(toastsOn(page)).toHaveText("");
  expect(await emailsTo("sample.customer@example.com")).toEqual([]);
});

test("a reply that can't be sent says so and stays, and Send again sends it once, to the address the customer has now", {
  tag: ["@TC-1441", "@TC-1442", "@TC-1443", "@TC-1444", "@TC-1445", "@TC-1446"],
}, async ({ page }) => {
  test.setTimeout(120_000);
  await startHelpdesk(page, { owner: "emails", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { lines, status, mark, details, send, sendAgain } = await typeInTicket(page, aboutParcel(tom));
  const notSent = lines.nth(2).getByRole("paragraph").filter({ hasText: "Not sent" });

  await whileMailIsDown(async () => {
    // The reply and its status are kept, and it says that it wasn't sent, after a reload too.
    await send("It has arrived.", "Solved");
    await expect(toastsOn(page)).toHaveText("Not sent", { timeout: 15_000 });
    await expect(toastsOn(page).locator("svg")).toHaveCSS("color", colours.red);
    for (const when of ["now", "after a reload"]) {
      if (when === "after a reload") await page.reload();
      await expect(lines.nth(2)).toContainText("It has arrived.");
      await expect(mark("Not sent").locator("svg")).toHaveCSS("color", colours.red);
      await expect(notSent).toHaveText("Not sent·Send again");
      await expect(notSent).toHaveCSS("color", colours.red);
      await expect(notSent.locator("svg")).toBeVisible();
      await expect(sendAgain).toHaveCSS("color", colours.violet);
      await expect(sendAgain).toHaveCSS("text-decoration-line", "underline");
      await expect(status).toHaveValue("solved");
    }
    await expect(toastsOn(page)).toHaveText("");

    // On a small phone, and in dark mode.
    await page.setViewportSize({ width: 320, height: 800 });
    await sendAgain.scrollIntoViewIfNeeded();
    await expect(sendAgain).toBeInViewport({ ratio: 1 });
    expect((await sendAgain.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectFits(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(notSent).toHaveCSS("color", darkColours.red);
    await expect(mark("Not sent").locator("svg")).toHaveCSS("color", darkColours.red);
    await expect(sendAgain).toHaveCSS("color", darkColours.violetText);
    await expectNoLightBox(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 1280, height: 900 });

    // Send again while it is still down: the line goes while it tries, and comes back.
    const letGo = await holdBack(page, "/inbox/*");
    await sendAgain.click();
    await expect(mark("Sending").locator("svg")).toHaveCSS("color", colours.grey);
    await expect(sendAgain).toHaveCount(0);
    await mark("Sending").hover();
    await expect(details("Sending")).toBeVisible();
    await page.mouse.move(0, 0);
    await letGo();
    await expect(toastsOn(page)).toHaveText("Not sent", { timeout: 15_000 });
    await expect(notSent).toBeVisible();
  });
  expect(await emailsTo(tom)).toEqual([]);

  // Back up: two presses send it once, and nothing else on the ticket changes.
  const entries = await lines.count();
  await sendAgain.dblclick();
  await expect(mark(`Emailed to ${tom}`)).toBeVisible({ timeout: 15_000 });
  await expect(toastsOn(page)).toContainText(`Emailed to ${tom}`);
  await expect(sendAgain).toHaveCount(0);
  await expect(status).toHaveValue("solved");
  await expect(lines).toHaveCount(entries);

  // The next one fails too. The customer's address is corrected, and Send again, by keyboard, uses it.
  await whileMailIsDown(async () => {
    await send("Is it the right size?");
    await expect(sendAgain).toBeVisible({ timeout: 15_000 });
  });
  const address = page.url();
  const corrected = `corrected-${tom}`;
  await changeEmailOf(page, "Tom Baker", corrected);
  await page.goto(address);
  await tabTo(sendAgain);
  await expectOneFocusOutline(page);
  const letGo = await holdBack(page, "/inbox/*");
  await page.keyboard.press("Enter");
  await expect(mark("Sending")).toBeFocused();
  await expectOneFocusOutline(page);
  await expect(details("Sending")).toBeVisible();
  await letGo();
  await expect(mark(`Emailed to ${corrected}`)).toBeFocused({ timeout: 15_000 });
  await expect(details(`Emailed to ${corrected}`)).toBeVisible();
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  expect((await emailsTo(tom)).map((m) => m.text.split("\n")[0])).toEqual(["It has arrived."]);
  expect((await emailsTo(corrected)).map((m) => m.text.split("\n")[0])).toEqual(["Is it the right size?"]);
});

test("the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box", {
  tag: ["@TC-1447", "@TC-1448", "@TC-1449", "@TC-1450", "@TC-1451", "@TC-1452", "@TC-1453"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  // It really sends 100 replies, one after another.
  test.setTimeout(240_000);
  await startHelpdesk(page, { owner: "emails", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { composer, lines, mark, send, sendAgain } = await typeInTicket(page, aboutParcel(tom));
  const warning = composer.getByText("Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow.");

  // The first 99 leave no warning; the 100th is emailed too, and then the warning shows.
  for (let n = 1; n <= 99; n++) await send(`Reply ${n}`);
  await expect(warning).toHaveCount(0);
  await expect(toastsOn(page)).toHaveText("", { timeout: 15_000 });
  await send("Reply 100");
  await expect(toastsOn(page)).toHaveText(`Emailed to ${tom}`);
  await expect(lines.last()).toContainText("Reply 100");
  await expect(lines.last()).toContainText(`Emailed to ${tom}`);
  await expect(warning).toBeVisible();
  await expect(warning).toHaveCSS("color", colours.red);
  await expect(warning.locator("xpath=..").locator("svg")).toBeVisible();
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(100);

  // The 101st is saved, not sent, and Send again says the same until tomorrow.
  const limitLine = "Not sent: today's limit of 100 emails is used up";
  const notSent = lines.last().getByRole("paragraph").filter({ hasText: limitLine });
  await send("Reply 101");
  await expect(lines.last()).toContainText("Reply 101");
  await expect(toastsOn(page)).toContainText(limitLine);
  await expect(mark(limitLine).locator("svg")).toHaveCSS("color", colours.red);
  await expect(notSent).toHaveText(`${limitLine}·Send again`);
  await expect(notSent).toHaveCSS("color", colours.red);
  await expect(toastsOn(page)).toHaveText("", { timeout: 10_000 });
  await sendAgain.click();
  await expect(toastsOn(page)).toHaveText(limitLine);
  await expect(notSent).toBeVisible();
  await expect(sendAgain).toBeVisible();
  await page.reload();
  await expect(notSent).toBeVisible();
  await expect(warning).toBeVisible();
  expect(await emailsTo(tom)).toHaveLength(100);

  // On a small phone and in dark mode, both wrap.
  await page.setViewportSize({ width: 320, height: 800 });
  for (const words of [notSent, sendAgain, warning]) {
    await words.scrollIntoViewIfNeeded();
    await expect(words).toBeInViewport({ ratio: 1 });
  }
  for (const words of [notSent, warning]) expect((await words.boundingBox())!.height).toBeGreaterThan(30);
  await expectFits(page);
  await page.emulateMedia({ colorScheme: "dark" });
  for (const words of [notSent, warning]) await expect(words).toHaveCSS("color", darkColours.red);
  await expect(sendAgain).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });

  // An internal note isn't emailed, so it has no warning; nor has the sample ticket, which says why.
  await composer.getByRole("radio", { name: "Internal note" }).check();
  await expect(warning).toHaveCount(0);
  await openSample(page);
  const sample = openTicketOn(page, sampleSubject);
  await expect(sample.composer.getByText("Replies to the sample customer aren't emailed.")).toBeVisible();
  await expect(sample.composer.getByText(/Today's limit/)).toHaveCount(0);
  await openHere(page, "/settings/email");
  await expect(page.getByText("You can email customers 100 times a day. 100 used today.")).toBeVisible();

  // Another helpdesk has a hundred of its own.
  const other = await anotherOwner(browser);
  const theirs = await typeInTicket(other.page, aboutParcel(tom));
  await theirs.send("Hello");
  await expect(toastsOn(other.page)).toHaveText(`Emailed to ${tom}`);
  await expect(theirs.mark(`Emailed to ${tom}`)).toBeVisible();
  await expect(theirs.composer.getByText(/Today's limit/)).toHaveCount(0);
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

// The mark by a reply's time (#250): what became of its email, without a reload, with its words in its details and in toasts.
test("a reply's mark goes from emailed to delivered to undelivered without a reload, its details say so, and toasts come and go", {
  tag: ["@TC-1412", "@TC-1413", "@TC-1414", "@TC-1454"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(150_000);
  const { subdomain } = await startHelpdesk(page, { owner: "emails", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { ticket, lines, status, mark, details, send, sendAgain } = await typeInTicket(page, aboutParcel(tom));
  const toasts = toastsOn(page);

  // A toast goes with the ticket when you leave it, and isn't there when you come back.
  await send("It's on its way.");
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  await openSample(page);
  await expect(openTicketOn(page, sampleSubject).ticket).toBeVisible();
  await expect(toasts).toHaveText("", { timeout: 1_000 });
  await page.goBack();
  await expect(ticket).toBeVisible();
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  await expect(toasts).toHaveText("", { timeout: 1_000 });

  // Else it goes by itself, after 5 seconds and not before 3.
  await send("Are you in on Friday?");
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  await page.waitForTimeout(3_000);
  await expect(toasts).toHaveText(`Emailed to ${tom}`);
  await expect(toasts).toHaveText("", { timeout: 5_000 });

  // The details, by mouse: Escape shuts them, and so does moving away.
  const first = mark(`Emailed to ${tom}`).first();
  await first.hover();
  await expect(details(`Emailed to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(`Emailed to ${tom}`)).toHaveCount(0);
  await page.mouse.move(0, 0);
  await first.hover();
  await expect(details(`Emailed to ${tom}`)).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(details(`Emailed to ${tom}`)).toHaveCount(0);

  // Delivered: green, with no toast. The first reply keeps its grey tick.
  const mail = await mailServiceOf(browser, subdomain);
  await expect(await mail.deliver(2)).toHaveText(`The last reply on ticket #2 in Smoke Test Co was delivered to ${tom}.`);
  const delivered = mark(`Delivered to ${tom}`);
  await expect(delivered).toBeVisible({ timeout: 75_000 });
  await expect(delivered.locator("svg")).toHaveCSS("color", colours.green);
  await expect(toasts).toHaveText("");
  await expect(mark(`Emailed to ${tom}`)).toHaveCount(1);

  // By keyboard: a violet ring, the details open, and Escape shuts them but keeps the ring.
  await tabTo(delivered);
  await expect(delivered).toHaveCSS("outline-style", "solid");
  await expect(delivered).toHaveCSS("outline-color", colours.violet);
  await expect(details(`Delivered to ${tom}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(`Delivered to ${tom}`)).toHaveCount(0);
  await expect(delivered).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(delivered).not.toBeFocused();

  // Bounced after all: red, with a toast, no Send again, and the ticket is Open.
  await expect(await mail.bounce(2)).toContainText("couldn't be delivered");
  await expect(toasts).toHaveText(`Couldn't be delivered to ${tom}`, { timeout: 75_000 });
  await expect(mark(`Couldn't be delivered to ${tom}`).locator("svg")).toHaveCSS("color", colours.red);
  await expect(lines.nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(sendAgain).toHaveCount(0);
  await expect(status).toHaveValue("open");
});

test("marks, their details and toasts fit a small phone with a long address, and follow dark mode", {
  tag: ["@TC-1415", "@TC-1416", "@TC-1417", "@TC-1462"],
}, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { email, subdomain } = await startHelpdesk(page, { owner: "emails", width: 1280 });
  const lena = `lena-with-a-very-long-address-that-does-not-fit-${Date.now()}@a-long-domain-name.example.com`;
  const onComputer = await typeInTicket(page, aboutParcel(lena, "Lena Long"));
  const mail = await mailServiceOf(browser, subdomain);
  // The first reply comes back, and the second is delivered.
  await onComputer.send("Hello Lena.");
  await expect(onComputer.mark(`Emailed to ${lena}`)).toBeVisible();
  await expect(await mail.bounce(2)).toContainText("couldn't be delivered");
  await onComputer.send("Hello again.");
  await expect(onComputer.mark(`Emailed to ${lena}`)).toBeVisible();
  await expect(await mail.deliver(2)).toContainText("was delivered");

  const phone = await otherBrowser(browser, { hasTouch: true, viewport: { width: 320, height: 800 } });
  await phone.goto(`${site(subdomain)}/sign-in`);
  await signIn(phone, email);
  await expect(phone).toHaveURL(/\/inbox$/);
  await phone.goto(page.url());
  const { ticket, mark, details, send } = openTicketOn(phone);
  /** The box around the details' words. */
  const boxOf = (words: string) => details(words).locator("xpath=ancestor::span[contains(@class, 'rounded-lg')]");
  const marks = [
    { words: `Couldn't be delivered to ${lena}`, light: colours.red, dark: darkColours.red, text: "Hello Lena." },
    { words: `Delivered to ${lena}`, light: colours.green, dark: darkColours.green, text: "Hello again." },
  ];

  for (const mode of ["light", "dark"] as const) {
    await phone.emulateMedia({ colorScheme: mode });
    for (const { words, text, ...colour } of marks) {
      await expect(mark(words).locator("svg")).toHaveCSS("color", colour[mode]);
      // 44 px to tap, round the mark's 24.
      expect(await mark(words).evaluate((e) => getComputedStyle(e, "::after").width)).toBe("44px");
      await mark(words).tap();
      await expect(details(words)).toBeInViewport({ ratio: 1 });
      const box = (await boxOf(words).boundingBox())!;
      const message = (await ticket.getByRole("listitem").filter({ has: phone.getByText(text, { exact: true }) }).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(message.x);
      expect(box.x + box.width).toBeLessThanOrEqual(message.x + message.width);
      // The address wraps, whole.
      expect(box.height).toBeGreaterThan(40);
      await expect(boxOf(words)).toHaveCSS("background-color", mode === "dark" ? darkColours.card : colours.card);
      await expect(details(words)).toHaveCSS("color", mode === "dark" ? darkColours.ink : colours.ink);
      await expectFits(phone);
      // The box covers the reply's text, so the tap is on the line above the ticket's title.
      await ticket.getByText(/^#2 · created /).tap();
      await expect(details(words)).toHaveCount(0);
    }

    // A reply from the phone: its toast stays inside the screen.
    await send(mode === "light" ? "Thank you." : "Good night.");
    const toast = toastsOn(phone).getByRole("paragraph");
    await expect(toast).toHaveText(`Emailed to ${lena}`);
    await expect(toast).toBeInViewport({ ratio: 1 });
    await expect(toast).toHaveCSS("background-color", mode === "dark" ? darkColours.card : colours.card);
    await expect(toast).toHaveCSS("color", mode === "dark" ? darkColours.ink : colours.ink);
    await expect(toast.locator("svg")).toHaveCSS("color", mode === "dark" ? darkColours.grey : colours.grey);
    await expect(mark(`Emailed to ${lena}`).last().locator("svg")).toHaveCSS("color", mode === "dark" ? darkColours.grey : colours.grey);
    await expectFits(phone);
    if (mode === "dark") await expectNoLightBox(phone);
    // Gone before the next one comes.
    await expect(toastsOn(phone)).toHaveText("", { timeout: 10_000 });
  }

  // On a computer in dark mode, by mouse.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await onComputer.mark(`Delivered to ${lena}`).hover();
  await expect(onComputer.details(`Delivered to ${lena}`)).toHaveCSS("color", darkColours.ink);
  await expectNoLightBox(page);
});

// Signed out elsewhere (#420): the page that was open turns into "Sign in", and signing in there leads on at the first try.
test("signing in again from the page an open ticket or a waiting inbox turned into opens the ticket, the first time", { tag: ["@TC-1482", "@TC-1483"] }, async ({ page }) => {
  test.setTimeout(90_000);
  const { email, subdomain } = await startHelpdesk(page, { owner: "emails", width: 1280 });
  const tom = `tom-${Date.now()}@example.com`;
  const { ticket, mark, send } = await typeInTicket(page, aboutParcel(tom));
  await send("It's on its way.");
  await expect(mark(`Emailed to ${tom}`)).toBeVisible();
  const parcel = page.url();
  const heading = page.getByRole("heading", { level: 1, name: "Sign in", exact: true });

  async function signOutInAnotherTab() {
    const other = await page.context().newPage();
    await other.goto(`${site(subdomain)}/inbox`);
    await signOutFromInbox(other);
    await expect(other).toHaveURL(/\/sign-in$/);
    await other.close();
  }

  // The ticket looks for news of its email, and finds that you are signed out.
  await signOutInAnotherTab();
  await expect(page).toHaveURL(/\/sign-in\?ticket=/, { timeout: 75_000 });
  await expect(heading).toBeVisible();
  await signIn(page, email);
  await expect(ticket).toBeVisible();
  await expect(page).toHaveURL(parcel);
  await expect(heading).toHaveCount(0);

  // The inbox doesn't look by itself: it finds out when a ticket is clicked.
  await openHere(page, "/inbox");
  await signOutInAnotherTab();
  await openSample(page);
  await expect(page).toHaveURL(/\/sign-in\?ticket=/);
  await expect(heading).toBeVisible();
  await signIn(page, email);
  await expect(openTicketOn(page, sampleSubject).ticket).toBeVisible();
  await expect(page).toHaveURL(/\/inbox\/[^/]+$/);
  await expect(heading).toHaveCount(0);
});
