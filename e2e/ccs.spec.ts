// CCs: who a reply goes to, adding and removing them, the emails they are copied in on, and what they write back.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  addCustomer, colours, customersList, darkColours, expectBusy, expectFieldMessage, expectFieldRefused, expectFits, expectNoLightBox, expectNoMessage, expectOneFocusOutline, linkFor, longCustomerName,
  openAccountMenu, openHere, otherBrowser, sampleSubject, signUp, tabTo, toastsOn, verify,
} from "./helpers";

const newCustomerHint = "New customer: they're added when you add the CC.";
const inboxList = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });

/**
 * A new helpdesk, Smoke Test Co, at its inbox, whose owner is Priya Shah. at: an address of this test's own for a name.
 * emails: what was sent to those addresses, oldest first.
 */
async function start(page: Page, key: string) {
  const ours = `-${key}-${Date.now()}@example.com`;
  const at = (name: string) => `${name}${ours}`;
  const owner = at("priya");
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, owner);
  await verify(page, await linkFor(owner));
  const emails = async () => (await readCapturedEmails()).filter((mail) => mail.to.endsWith(ours) && mail.to !== owner);
  return { at, owner, subdomain, emails };
}

/** The open ticket with this subject. A ticket that Next keeps hidden is no region, so it isn't found. */
function ticketOn(page: Page, subject: string) {
  const ticket = page.getByRole("region", { name: subject, exact: true });
  const composer = ticket.getByRole("form", { name: "Add to this ticket" });
  const conversation = ticket.getByRole("list", { name: "Conversation" });
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  const entries = conversation.getByRole("listitem");
  return {
    ticket,
    composer,
    conversation,
    /** The conversation: messages and history lines, oldest first. */
    entries,
    /** A history line with exactly these words, before its date and time. */
    line: (words: string) => entries.filter({ hasText: new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} · \\d{1,2} [A-Z][a-z]{2} \\d{4}, \\d\\d:\\d\\d$`) }),
    status: ticket.getByLabel("Status", { exact: true }),
    chips: composer.getByRole("list", { name: "CCs" }).getByRole("listitem"),
    field: composer.getByLabel("CC's email"),
    addCc: composer.getByRole("button", { name: "Add CC", exact: true }),
    cancel: composer.getByRole("button", { name: "Cancel", exact: true }),
    remove: (name: string) => composer.getByRole("button", { name: `Remove ${name} from the CCs`, exact: true }),
    asReply: composer.getByRole("radio", { name: "Reply" }),
    asNote: composer.getByRole("radio", { name: "Internal note" }),
    reply: composer.getByLabel("Your reply"),
    send: composer.getByRole("button", { name: "Send reply" }),
    /** A reply's mark, whose name is what became of its email, person by person. */
    mark: (...lines: string[]) => conversation.getByRole("button", { name: lines.join(", "), exact: true }),
    pane,
    change: pane.getByRole("button", { name: "Change customer", exact: true }),
    newEmail: pane.getByLabel("Customer email"),
    newName: pane.getByLabel("Customer name"),
    keep: (name: string) => pane.getByRole("checkbox", { name: `Keep ${name} copied in as a CC`, exact: true }),
  };
}
type OpenTicket = ReturnType<typeof ticketOn>;

/** Makes a ticket from New ticket, for someone new, and gives it, open. */
async function createTicket(page: Page, email: string, name: string, subject: string) {
  await inboxList(page).getByRole("button", { name: "New ticket" }).first().click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await sheet.getByLabel("Customer email").fill(email);
  await sheet.getByLabel("Customer name").fill(name);
  await sheet.getByLabel("Subject").fill(subject);
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  const made = ticketOn(page, subject);
  await expect(made.ticket).toBeVisible();
  return made;
}

/** Opens a ticket from the inbox, read again first. */
async function openTicket(page: Page, subject: string) {
  await openHere(page, "/inbox");
  await inboxList(page).getByRole("link", { name: new RegExp(`^${subject}`) }).click();
  const open = ticketOn(page, subject);
  await expect(open.ticket).toBeVisible();
  return open;
}

/** Copies someone in. shown: what their chip says, their address for someone with no name. */
async function copyIn({ addCc, field, chips }: OpenTicket, email: string, shown = email) {
  await addCc.click();
  await field.fill(email);
  await field.press("Enter");
  await expect(chips.filter({ hasText: shown })).toBeVisible();
  await expect(field).toHaveCount(0);
}

/** The first line of the reply box, word for word, between the switch and "Add CC". */
const expectTo = ({ composer }: OpenTicket, words: string) => expect(composer).toContainText(`Reply Internal note To ${words} Add CC`, { useInnerText: true });

/** A toast says this. Another may still be up: each stays 5 seconds. */
const expectToast = (page: Page, words: string, timeout = 5_000) => expect(toastsOn(page).getByText(words, { exact: true })).toBeVisible({ timeout });

async function sendReply(open: OpenTicket, text: string) {
  await open.reply.fill(text);
  await open.send.click();
  await expect(open.reply).toHaveValue("");
  await expect(open.entries.filter({ hasText: text })).toBeVisible();
}

/** Opens a customer from the Customers page, and gives their tickets. */
async function openCustomer(page: Page, name: string) {
  await openHere(page, "/customers");
  await customersList(page).getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  return page.getByRole("table", { name: "Tickets" });
}
async function suspend(page: Page) {
  await page.getByRole("button", { name: "Suspend customer" }).click();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();
}

/** /test-email, in a browser of its own: customers' emails in, and what the mail service says of a reply. */
async function mailOf(browser: Browser, subdomain: string) {
  const page = await otherBrowser(browser);
  const address = `${subdomain}@mail.chatnow.help`;
  const says = page.getByRole("status");
  type Email = { from: string; to?: string[]; cc?: string[]; subject?: string; message?: string; inReplyTo?: string; kind?: string };
  return {
    address,
    async send({ from, to = [], cc = [], subject = "Where is my parcel", message = "Any news?", inReplyTo = "", kind }: Email, outcome: string) {
      await page.goto("/test-email");
      await page.getByLabel("From").fill(from);
      await page.getByLabel("To", { exact: true }).fill([address, ...to].join(", "));
      await page.getByLabel("Cc", { exact: true }).fill(cc.join(", "));
      await page.getByLabel("Subject").fill(subject);
      await page.getByLabel("Message", { exact: true }).fill(message);
      await page.getByLabel("In reply to ticket #").fill(inReplyTo);
      if (kind) await page.getByLabel("Kind of email").selectOption({ label: kind });
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(says).toContainText(outcome);
    },
    async bounce(ticket: string, failed: string, outcome: string) {
      await page.goto("/test-email");
      await page.getByLabel("Workspace's address").fill(address);
      await page.getByLabel("Bounce the last reply on ticket #").fill(ticket);
      await page.getByLabel("Address it can't be delivered to").fill(failed);
      await page.getByRole("button", { name: "Bounce", exact: true }).click();
      await expect(says).toContainText(outcome);
    },
    async deliver(ticket: string) {
      await page.goto("/test-email");
      await page.getByLabel("Address of the workspace").fill(address);
      await page.getByLabel("Deliver the last reply on ticket #").fill(ticket);
      await page.getByRole("button", { name: "Deliver", exact: true }).click();
      await expect(says).toContainText("was delivered to");
    },
    close: () => page.context().close(),
  };
}

/** Turns on "Email me about new tickets and customer replies" in Your details. */
async function wantStaffEmails(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Your details" }).click();
  const sheet = page.getByRole("dialog", { name: "Your details" });
  await sheet.getByRole("switch", { name: "Email me about new tickets and customer replies" }).press("Space");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
}

test("the line over the reply box says who a reply goes to, and the sample ticket and New ticket have no CCs", { tag: ["@TC-1701", "@TC-1702", "@TC-1703", "@TC-1704"] }, async ({ page }) => {
  test.setTimeout(60_000);
  const { at } = await start(page, "cc-line");
  const open = await createTicket(page, at("tom"), "Tom Baker", "Where is my parcel");

  // With nobody copied in, no word "CC".
  await expectTo(open, "Tom Baker");
  await expect(open.composer.getByText("To", { exact: true })).toHaveCSS("color", colours.grey);
  const name = open.composer.getByText("Tom Baker", { exact: true });
  await expect(name).toHaveCSS("color", colours.ink);
  await expect(name).toHaveCSS("font-weight", "600");
  await page.mouse.move(0, 0);
  await expect(open.addCc).toHaveCSS("color", colours.violet);
  await expect(open.addCc.locator("svg")).toBeVisible();

  // An internal note goes to nobody.
  await open.asNote.check();
  await expect(open.addCc).toHaveCount(0);
  await expect(name).toHaveCount(0);
  await open.asReply.check();
  await expectTo(open, "Tom Baker");

  await inboxList(page).getByRole("button", { name: "New ticket" }).first().click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await expect(sheet.getByLabel("Customer email")).toBeFocused();
  for (const label of ["Customer email", "Subject", "Customer's message", "Priority", "Assignee"]) await expect(sheet.getByLabel(label, { exact: true })).toBeVisible();
  await expect(sheet.getByText(/\bCCs?\b/)).toHaveCount(0);
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);

  // The sample ticket has no CCs, also once it is a real customer's.
  await inboxList(page).getByRole("link", { name: new RegExp(`^${sampleSubject}`) }).click();
  const sample = ticketOn(page, sampleSubject);
  await expect(sample.reply).toBeVisible();
  await expect(sample.addCc).toHaveCount(0);
  await expect(sample.composer.getByText("Sample customer", { exact: true })).toHaveCount(0);
  await sample.change.click();
  await sample.newEmail.fill(at("tom"));
  await expect(sample.pane.getByText("Known customer: Tom Baker")).toBeVisible();
  await expect(sample.pane.getByRole("checkbox")).toHaveCount(0);
  await sample.change.click();
  await expect(sample.pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(sample.reply).toBeVisible();
  await expect(sample.addCc).toHaveCount(0);
  await expect(sample.composer.getByText("To", { exact: true })).toHaveCount(0);
});

test("a customer and someone new are copied in, once each, and nobody is emailed about it", { tag: ["@TC-1705", "@TC-1706", "@TC-1707", "@TC-1708", "@TC-1709", "@TC-1710", "@TC-1711", "@TC-1712", "@TC-1713"] }, async ({ page }) => {
  test.setTimeout(90_000);
  const { at, emails } = await start(page, "cc-add");
  const [sam, ana] = [at("sam"), at("ana")];
  await createTicket(page, at("tom"), "Tom Baker", "Where is my parcel");
  await createTicket(page, sam, "Sam Lee", "Broken lid");
  const open = await openTicket(page, "Where is my parcel");
  const entries = await open.entries.count();
  await open.reply.fill("Nearly ready");

  // The field opens in the row's place; Cancel and Escape shut it, and nothing is added.
  for (const leave of [() => open.cancel.click(), () => open.field.press("Escape")]) {
    await open.addCc.click();
    await expect(open.field).toBeFocused();
    await expect(open.field).toHaveValue("");
    await expect(open.addCc).toHaveCount(1);
    await page.mouse.move(0, 0);
    await expect(open.addCc).toHaveCSS("background-color", colours.violet);
    const row = (await open.composer.getByText("Tom Baker", { exact: true }).boundingBox())!;
    expect((await open.field.boundingBox())!.y).toBeGreaterThan(row.y + row.height);
    await open.field.fill(sam);
    await leave();
    await expect(open.field).toHaveCount(0);
    await expect(open.addCc).toBeFocused();
    await expectTo(open, "Tom Baker");
    await expect(open.reply).toHaveValue("Nearly ready");
  }
  await expect(open.entries).toHaveCount(entries);

  // Known, whatever the capitals. Enter adds them, and doesn't send the reply.
  await open.addCc.click();
  await open.field.fill(sam.toUpperCase());
  const known = open.composer.getByText("Known customer: Sam Lee");
  await expect(known).toHaveCSS("color", colours.green);
  await expect(known.getByText("Sam Lee", { exact: true })).toHaveCSS("font-weight", "600");
  await open.field.press("Enter");
  await expect(open.chips).toHaveText(["Sam Lee"]);
  await expect(open.addCc).toBeFocused();
  await expectTo(open, "Tom Baker CC Sam Lee");
  await expect(open.line("Priya Shah added Sam Lee as a CC")).toHaveCount(1);
  await expect(open.reply).toHaveValue("Nearly ready");
  const chip = open.chips.first();
  expect((await chip.boundingBox())!.height).toBe(28);
  await expect(chip).toHaveCSS("border-top-color", colours.fieldEdge);
  await expect(open.remove("Sam Lee")).toBeVisible();

  // Someone new, pressed twice: the button is busy, and they are added once.
  await open.addCc.click();
  await open.field.fill(ana);
  await expect(open.composer.getByText(newCustomerHint, { exact: true })).toHaveCSS("color", colours.grey);
  await expectBusy(page, new URL(page.url()).pathname, () => open.addCc.dblclick(), "Adding CC");
  await expect(open.chips).toHaveText(["Sam Lee", ana]);
  await expect(open.line(`Priya Shah added ${ana} as a CC`)).toHaveCount(1);

  // It counts as an update, so the ticket is at the top; its status is as it was, and nobody was emailed.
  await expect(inboxList(page).getByRole("listitem").first()).toContainText("Where is my parcel");
  await expect(open.status).toHaveValue("new");
  await page.reload();
  await expect(open.chips).toHaveText(["Sam Lee", ana]);
  expect(await emails()).toEqual([]);

  // Ana is a customer now. The name she gets on her page is on her chip.
  await openHere(page, "/customers");
  await customersList(page).getByRole("link", { name: ana }).click();
  const details = page.getByRole("region", { name: "Details" });
  await details.getByLabel("Name").fill("Ana Diaz");
  await details.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana Diaz");
  await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: "Where is my parcel" }).click();
  await expect(open.chips).toHaveText(["Sam Lee", "Ana Diaz"]);
});

test("someone who can't be a CC is refused with the reason, which goes as soon as the field is changed", { tag: ["@TC-1714", "@TC-1715", "@TC-1716", "@TC-1717", "@TC-1718", "@TC-1719", "@TC-1720", "@TC-1721", "@TC-1722", "@TC-1723", "@TC-1790"] }, async ({ page }) => {
  test.setTimeout(120_000);
  const { at, owner, subdomain } = await start(page, "cc-refused");
  await openHere(page, "/customers");
  await addCustomer(page, at("ana"), "Ana Diaz");
  await suspend(page);
  await openHere(page, "/customers");
  await addCustomer(page, at("sam"), "Sam Lee");
  await openHere(page, "/inbox");
  const open = await createTicket(page, at("tom"), "Tom Baker", "Where is my parcel");
  await copyIn(open, at("sam"), "Sam Lee");

  await open.addCc.click();
  const refused: [typed: string, message: string][] = [
    ["", "Enter a valid email address"],
    ["sam@", "Enter a valid email address"],
    [at("tom").toUpperCase(), "Tom Baker is this ticket's customer"],
    [at("sam"), "Sam Lee is already a CC"],
    [owner, "A staff member can't be a CC"],
    [`${subdomain}@mail.chatnow.help`, "That's one of your helpdesk's own addresses"],
    ["sample.customer@example.com", "The sample customer can't be a CC"],
    [at("ana"), "Ana Diaz is suspended, so they can't be a CC"],
  ];
  for (const [typed, message] of refused) {
    await open.field.fill(typed);
    await open.addCc.click();
    await expectFieldRefused(open.field, message);
    await expect(open.field).toHaveValue(typed);
    // Changed by one letter, it is no longer refused.
    await open.field.press("End");
    await open.field.pressSequentially("x");
    await expectNoMessage(open.field, message);
  }
  await expect(open.chips).toHaveText(["Sam Lee"]);
  // A reply refused while this field is red too: the cursor goes to the reply, and then, for this field's own refusal, back here.
  const incomplete = "Enter a valid email address";
  await open.field.fill("sam@");
  await open.addCc.click();
  await expectFieldRefused(open.field, incomplete);
  await open.send.click();
  await expectFieldRefused(open.reply, "Enter a reply");
  await expectFieldMessage(open.field, incomplete);
  await expect(open.field).toHaveValue("sam@");
  await open.addCc.click();
  await expectFieldRefused(open.field, incomplete);
  await open.cancel.click();

  // Ten at most.
  for (let n = 2; n <= 10; n++) await copyIn(open, at(`person${n}`));
  await expect(open.chips).toHaveCount(10);
  await open.addCc.click();
  await open.field.fill(at("person11"));
  await open.addCc.click();
  await expectFieldRefused(open.field, "A ticket can have at most 10 CCs");
  await expect(open.field).toHaveValue(at("person11"));
  await expect(open.chips).toHaveCount(10);
});

test("a CC is taken off at once, and stays a customer, also when another window was first", { tag: ["@TC-1724", "@TC-1725", "@TC-1726", "@TC-1727", "@TC-1728"] }, async ({ page }) => {
  test.setTimeout(90_000);
  const { at } = await start(page, "cc-remove");
  const [sam, ana] = [at("sam"), at("ana")];
  await createTicket(page, sam, "Sam Lee", "Broken lid");
  const open = await createTicket(page, at("tom"), "Tom Baker", "Where is my parcel");
  await copyIn(open, sam, "Sam Lee");
  await copyIn(open, ana);
  await open.reply.fill("Nearly ready");

  await open.remove("Sam Lee").click();
  await expect(open.chips).toHaveText([ana]);
  await expect(open.addCc).toBeFocused();
  await expect(open.line("Priya Shah removed Sam Lee from the CCs")).toHaveCount(1);
  await expect(open.reply).toHaveValue("Nearly ready");

  // The last one takes the word "CC" with them.
  await open.remove(ana).click();
  await expect(open.chips).toHaveCount(0);
  await expectTo(open, "Tom Baker");
  await page.reload();
  await expectTo(open, "Tom Baker");

  // Added again, then taken off in another window: this one's X only catches up.
  await copyIn(open, sam, "Sam Lee");
  await expect(open.line("Priya Shah added Sam Lee as a CC")).toHaveCount(2);
  const other = await page.context().newPage();
  await other.goto(page.url());
  const there = ticketOn(other, "Where is my parcel");
  await there.remove("Sam Lee").click();
  await expect(there.chips).toHaveCount(0);
  await open.remove("Sam Lee").click();
  await expect(open.chips).toHaveCount(0);
  await expect(open.line("Priya Shah removed Sam Lee from the CCs")).toHaveCount(2);
  await expect(open.addCc).toBeFocused();

  // Deleted in the other window, the ticket takes no CC, and this one says so.
  await there.ticket.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(there.ticket).toHaveCount(0);
  await other.close();
  await open.addCc.click();
  await open.field.fill(sam);
  await open.addCc.click();
  const gone = page.getByRole("region", { name: "No ticket open" });
  await expect(gone.getByRole("status")).toContainText(/Ticket #3 deleted\. It's deleted for good in 30 days, on \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}\./);
  await gone.getByRole("button", { name: "Undo" }).click();
  await expect(open.ticket).toBeVisible();
  await expectTo(open, "Tom Baker");

  // Taken off, both are customers still.
  await openHere(page, "/customers");
  for (const person of [/^Sam Lee/, ana]) await expect(customersList(page).getByRole("link", { name: person })).toBeVisible();
});

test("a reply is one email to the customer and the CCs, and its mark has a line for each of them", { tag: ["@TC-1729", "@TC-1730", "@TC-1731", "@TC-1732", "@TC-1733"] }, async ({ page }) => {
  test.setTimeout(90_000);
  const { at, emails } = await start(page, "cc-reply");
  const [tom, sam, ana] = [at("tom"), at("sam"), at("ana")];
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  await copyIn(open, sam);
  await copyIn(open, ana);

  await sendReply(open, "It's on its way.");
  await expectToast(page, `Emailed to ${tom} and 2 CCs`);
  const everyone = open.mark(`Emailed to ${tom}`, `Emailed to ${sam}`, `Emailed to ${ana}`);
  await expect(everyone.locator("svg")).toHaveCSS("color", colours.grey);
  await everyone.hover();
  for (const address of [tom, sam, ana]) {
    const line = open.entries.getByText(`Emailed to ${address}`, { exact: true });
    await expect(line).toBeVisible();
    await expect(line.locator("..").locator("svg")).toBeVisible();
  }
  expect(await emails()).toMatchObject([{ to: tom, cc: [sam, ana], subject: "Re: Where is my parcel [#2]", text: expect.stringContaining("It's on its way.") }]);

  // A note is for staff: once the reply's toast has gone, no other comes.
  await expect(toastsOn(page).getByRole("paragraph")).toHaveCount(0, { timeout: 10_000 });
  await open.asNote.check();
  await open.composer.getByLabel("Your internal note").fill("Ask the depot.");
  await open.composer.getByRole("button", { name: "Add note" }).click();
  await expect(open.entries.filter({ hasText: "Ask the depot." })).toBeVisible();
  await expect(toastsOn(page).getByRole("paragraph")).toHaveCount(0);
  expect(await emails()).toHaveLength(1);

  // Taken off, Ana gets no more.
  await open.asReply.check();
  await open.remove(ana).click();
  await expect(open.chips).toHaveText([sam]);
  await sendReply(open, "It arrives today.");
  await expectToast(page, `Emailed to ${tom} and 1 CC`);
  await expect(open.mark(`Emailed to ${tom}`, `Emailed to ${sam}`)).toBeVisible();
  const sent = await emails();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({ to: tom, cc: [sam], text: expect.stringContaining("It arrives today.") });
});

test("a suspended CC is left out of replies until their suspension is lifted, and a suspended customer's reply reaches nobody", { tag: ["@TC-1735", "@TC-1736", "@TC-1737", "@TC-1738", "@TC-1739", "@TC-1740", "@TC-1741"] }, async ({ page }) => {
  test.setTimeout(120_000);
  const { at, emails } = await start(page, "cc-suspended");
  const [tom, sam, ana] = [at("tom"), at("sam"), at("ana")];
  await createTicket(page, sam, "Sam Lee", "Broken lid");
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  await copyIn(open, sam, "Sam Lee");
  await copyIn(open, ana);

  // Sam's page has both tickets, and says which one they are only copied in on. Beside their own ticket, that one isn't listed.
  const tickets = await openCustomer(page, "Sam Lee");
  await expect(tickets.getByRole("row", { name: /Where is my parcel/ }).getByText("CC", { exact: true })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Broken lid/ }).getByText("CC", { exact: true })).toHaveCount(0);
  await tickets.getByRole("link", { name: "Broken lid" }).click();
  await expect(ticketOn(page, "Broken lid").pane.getByText("No other tickets")).toBeVisible();

  await openCustomer(page, "Sam Lee");
  await suspend(page);
  await tickets.getByRole("link", { name: "Where is my parcel" }).click();
  await expect(open.chips).toHaveText(["Sam LeeSuspended", ana]);
  const suspended = open.chips.first().getByText("Suspended", { exact: true });
  await expect(suspended).toHaveCSS("color", "rgb(153, 27, 27)");
  await expect(suspended.locator("svg")).toBeVisible();
  await sendReply(open, "It's on its way.");
  await expectToast(page, `Emailed to ${tom} and 1 CC`);
  await expect(open.mark(`Emailed to ${tom}`, `Emailed to ${ana}`)).toBeVisible();
  expect(await emails()).toMatchObject([{ to: tom, cc: [ana] }]);

  await openCustomer(page, "Sam Lee");
  await page.getByRole("button", { name: "Lift suspension" }).click();
  await expect(page.getByRole("button", { name: "Suspend customer" })).toBeVisible();
  await tickets.getByRole("link", { name: "Where is my parcel" }).click();
  await expect(open.chips).toHaveText(["Sam Lee", ana]);
  await sendReply(open, "It arrives today.");
  await expectToast(page, `Emailed to ${tom} and 2 CCs`);
  expect((await emails()).at(-1)).toMatchObject({ to: tom, cc: [sam, ana] });

  // The ticket's customer suspended: the CCs get nothing either.
  await openCustomer(page, "Tom Baker");
  await suspend(page);
  await tickets.getByRole("link", { name: "Where is my parcel" }).click();
  await expect(open.composer.getByText("Tom Baker is suspended, so this reply won't be emailed.", { exact: true })).toBeVisible();
  const before = (await emails()).length;
  await sendReply(open, "Did it come?");
  await expect(open.mark("Not emailed: the customer was suspended")).toBeVisible();
  await expect(open.entries.filter({ hasText: "Did it come?" }).getByRole("paragraph").filter({ hasText: "Not emailed: the customer was suspended" })).toBeVisible();
  expect(await emails()).toHaveLength(before);

  // Off the ticket, it is off Sam's page.
  await open.remove("Sam Lee").click();
  await expect(open.chips).toHaveText([ana]);
  await openCustomer(page, "Sam Lee");
  await expect(tickets.getByRole("row", { name: /Broken lid/ })).toBeVisible();
  await expect(tickets.getByRole("row", { name: /Where is my parcel/ })).toHaveCount(0);
});

// Change customer (#194): the old customer stays as a CC while the box is ticked.
test("a ticket moves to another customer, and the old one stays as a CC only while the box is ticked", { tag: ["@TC-1742", "@TC-1743", "@TC-1744", "@TC-1745", "@TC-1746", "@TC-1747", "@TC-1765"] }, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { at, emails, subdomain } = await start(page, "keep-cc");
  const [tom, ana] = [at("tom"), at("ana")];
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  const { pane, change, newEmail } = open;
  const firstMessage = open.entries.first();
  const sentWith = async (text: string) => (await emails()).filter((mail) => mail.text.includes(text)).map(({ to, cc }) => ({ to, cc: cc ?? [] }));

  // Above the buttons, ticked to start with.
  await change.click();
  await expect(open.keep("Tom Baker")).toBeChecked();
  const box = (await open.keep("Tom Baker").boundingBox())!;
  expect(box.y).toBeGreaterThan((await newEmail.boundingBox())!.y);
  expect(box.y).toBeLessThan((await change.boundingBox())!.y);

  // A refusal leaves it as it was put; Cancel changes nothing, and it is ticked again next time.
  await open.keep("Tom Baker").uncheck();
  await newEmail.fill("ana@");
  await change.click();
  await expectFieldRefused(newEmail, "Enter a valid email address");
  await expect(open.keep("Tom Baker")).not.toBeChecked();
  await pane.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expectTo(open, "Tom Baker");
  await change.click();
  await expect(open.keep("Tom Baker")).toBeChecked();

  // Tom is a CC, his message stays his, and the reply goes to both.
  await newEmail.fill(ana);
  await open.newName.fill("Ana Diaz");
  await change.click();
  await expect(pane.getByRole("heading", { name: "Ana Diaz" })).toBeVisible();
  await expect(open.line("Priya Shah changed customer from Tom Baker to Ana Diaz and kept Tom Baker as a CC")).toBeVisible();
  await expectTo(open, "Ana Diaz CC Tom Baker");
  await expect(firstMessage).toContainText("Tom Baker");
  await expect(firstMessage.getByText("CC", { exact: true })).toBeVisible();
  await sendReply(open, "It's on its way.");
  await expectToast(page, `Emailed to ${ana} and 1 CC`);
  expect(await sentWith("It's on its way.")).toEqual([{ to: ana, cc: [tom] }]);

  // Back to Tom, a CC, and unticked: Tom is the customer only, and Ana is off the ticket.
  await change.click();
  await newEmail.fill(tom);
  await expect(pane.getByText("Known customer: Tom Baker")).toBeVisible();
  await open.keep("Ana Diaz").uncheck();
  await change.click();
  await expect(pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(open.line("Priya Shah changed customer from Ana Diaz to Tom Baker")).toBeVisible();
  await expectTo(open, "Tom Baker");
  await expect(firstMessage.getByText("CC", { exact: true })).toHaveCount(0);
  await sendReply(open, "It arrives today.");
  await expectToast(page, `Emailed to ${tom}`);
  expect(await sentWith("It arrives today.")).toEqual([{ to: tom, cc: [] }]);

  // Nor does Tom's next email bring Ana back.
  const mail = await mailOf(browser, subdomain);
  await mail.send({ from: `Tom Baker <${tom}>`, cc: [`Ana Diaz <${ana}>`], message: "Ana should know too.", inReplyTo: "2" }, "Reply added to ticket #2");
  await mail.close();
  await page.reload();
  await expect(open.entries.filter({ hasText: "Ana should know too." })).toBeVisible();
  await expectTo(open, "Tom Baker");
});

test("Change customer has no box when the old customer can't become a CC", { tag: ["@TC-1748", "@TC-1749", "@TC-1750", "@TC-1751"] }, async ({ page }) => {
  test.setTimeout(120_000);
  const { at } = await start(page, "cc-no-box");
  const [tom, ana] = [at("tom"), at("ana")];
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  const { pane, change, newEmail } = open;
  const boxes = pane.getByRole("checkbox");

  // The sample customer's tickets have no CCs.
  await change.click();
  await expect(open.keep("Tom Baker")).toBeVisible();
  await newEmail.fill("sample.customer@example.com");
  await expect(boxes).toHaveCount(0);
  await newEmail.fill(ana);
  await expect(open.keep("Tom Baker")).toBeChecked();
  await pane.getByRole("button", { name: "Cancel", exact: true }).click();

  // With ten CCs there is room only when the new customer is one of them.
  await copyIn(open, ana);
  for (let n = 2; n <= 10; n++) await copyIn(open, at(`person${n}`));
  await change.click();
  await expect(newEmail).toBeFocused();
  await expect(boxes).toHaveCount(0);
  await newEmail.fill(at("person11"));
  await expect(open.newName).toBeVisible();
  await expect(boxes).toHaveCount(0);
  await newEmail.fill(ana);
  await expect(pane.getByText(`Known customer: ${ana}`)).toBeVisible();
  await expect(open.keep("Tom Baker")).toBeChecked();
  await change.click();
  await expect(open.line(`Priya Shah changed customer from Tom Baker to ${ana} and kept Tom Baker as a CC`)).toBeVisible();
  await expect(open.chips).toHaveText([...Array.from({ length: 9 }, (_, i) => at(`person${i + 2}`)), "Tom Baker"]);

  // Nor can a suspended one be a CC.
  await openHere(page, "/inbox");
  const second = await createTicket(page, at("lee"), "Lee Wong", "Broken lid");
  await second.pane.getByRole("link", { name: "Open customer" }).click();
  await suspend(page);
  await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: "Broken lid" }).click();
  await second.change.click();
  await expect(second.newEmail).toBeFocused();
  await expect(second.pane.getByRole("checkbox")).toHaveCount(0);
});

test("a CC's address that fails is named in the mark, a toast and an email, and reopens the ticket once", { tag: ["@TC-1752", "@TC-1753", "@TC-1754", "@TC-1755", "@TC-1756", "@TC-1757", "@TC-1791"] }, async ({ page, browser }) => {
  test.setTimeout(300_000);
  const { at, owner, subdomain } = await start(page, "cc-bounce");
  const [tom, sam, ana] = [at("tom"), at("sam"), at("ana")];
  await wantStaffEmails(page);
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  await copyIn(open, sam);
  await copyIn(open, ana);
  const mail = await mailOf(browser, subdomain);
  const told = async () => (await readCapturedEmails()).filter((m) => m.to === owner && m.subject === "Your reply on #2 couldn't be delivered");
  const reopened = open.line("A reply couldn't be delivered, so status changed from Pending to Open");

  await sendReply(open, "It's on its way.");
  await expectToast(page, `Emailed to ${tom} and 2 CCs`);
  await expect(open.status).toHaveValue("pending");
  await mail.bounce("2", sam, `couldn't be delivered to ${sam}.`);
  // The page finds out by itself.
  await expectToast(page, `Couldn't be delivered to ${sam}`, 75_000);
  await expect(toastsOn(page).getByRole("paragraph").filter({ hasText: `Couldn't be delivered to ${sam}` }).locator("svg")).toHaveCSS("color", colours.red);
  const one = open.mark(`Emailed to ${tom}`, `Couldn't be delivered to ${sam}`, `Emailed to ${ana}`);
  await expect(one.locator("svg")).toHaveCSS("color", colours.red);
  await one.hover();
  for (const [words, colour] of [[`Emailed to ${tom}`, colours.grey], [`Couldn't be delivered to ${sam}`, colours.red], [`Emailed to ${ana}`, colours.grey]]) {
    await expect(open.entries.getByText(words, { exact: true }).locator("..").locator("svg")).toHaveCSS("color", colour);
  }
  await expect(open.status).toHaveValue("open");
  await expect(reopened).toHaveCount(1);
  await expect.poll(async () => (await told()).length).toBe(1);
  const [{ text }] = await told();
  expect(text).toContain(`couldn't be delivered to ${sam}. Check the address is right. The ticket is Open again.`);
  expect(text).not.toContain(tom);

  // The others get it, which shows by itself too, with no toast.
  await expect(toastsOn(page)).toHaveText("", { timeout: 10_000 });
  await mail.deliver("2");
  const others = open.mark(`Delivered to ${tom}`, `Couldn't be delivered to ${sam}`, `Delivered to ${ana}`);
  await expect(others).toBeVisible({ timeout: 75_000 });
  await expect(toastsOn(page)).toHaveText("", { timeout: 1_000 });
  await expect(others.locator("svg")).toHaveCSS("color", colours.red);

  // Ana's address fails later, with the ticket Pending again. That shows by itself, but it isn't reopened, and Priya isn't emailed again.
  await open.status.selectOption("pending");
  await expect(open.line("Priya Shah changed status from Open to Pending")).toBeVisible();
  await mail.bounce("2", ana, `Now ${ana} is among those it couldn't be delivered to; nothing else changed.`);
  await expectToast(page, `Couldn't be delivered to ${ana}`, 75_000);
  await expect(toastsOn(page).getByRole("paragraph").filter({ hasText: `Couldn't be delivered to ${ana}` }).locator("svg")).toHaveCSS("color", colours.red);
  const both = open.mark(`Delivered to ${tom}`, `Couldn't be delivered to ${sam}`, `Couldn't be delivered to ${ana}`);
  await expect(both).toBeVisible();
  await page.reload();
  await expect(both).toBeVisible();
  await expect(open.status).toHaveValue("pending");
  await expect(reopened).toHaveCount(1);
  expect(await told()).toHaveLength(1);

  // Delivered to all of them: green.
  await sendReply(open, "It arrives today.");
  await expectToast(page, `Emailed to ${tom} and 2 CCs`);
  await mail.deliver("2");
  await mail.close();
  await page.reload();
  const all = open.mark(`Delivered to ${tom}`, `Delivered to ${sam}`, `Delivered to ${ana}`);
  await expect(all.locator("svg")).toHaveCSS("color", colours.green);
});

test("people copied in on an email become CCs, but not the helpdesk, staff or anyone suspended, and an email takes nobody off", { tag: ["@TC-1758", "@TC-1759", "@TC-1760", "@TC-1761", "@TC-1762", "@TC-1763", "@TC-1764", "@TC-1766"] }, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { at, owner, subdomain, emails } = await start(page, "cc-mail");
  const [tom, sam, ana, lee, kim, max] = ["tom", "sam", "ana", "lee", "kim", "max"].map(at);
  await openHere(page, "/customers");
  await addCustomer(page, kim, "Kim Park");
  await suspend(page);
  const mail = await mailOf(browser, subdomain);

  // Those on its To line too. Sam's name isn't given.
  await mail.send(
    { from: `Tom Baker <${tom}>`, to: [`Ana Diaz <${ana}>`], cc: [sam, `Priya Shah <${owner}>`, `Kim Park <${kim}>`, "Sample customer <sample.customer@example.com>", mail.address], message: "It was due on Monday." },
    "Ticket #2 made",
  );
  const open = await openTicket(page, "Where is my parcel");
  await expectTo(open, `Tom Baker CC Ana Diaz ${sam}`);
  await expect(open.entries).toHaveCount(3);
  await expect(open.line(`Tom Baker copied in Ana Diaz and ${sam}`)).toBeVisible();
  await expect(open.entries.first().getByText("CC", { exact: true })).toHaveCount(0);
  // The receipt is Tom's alone.
  await expect.poll(async () => (await emails()).length).toBe(1);
  expect((await emails()).map(({ to, cc }) => ({ to, cc: cc ?? [] }))).toEqual([{ to: tom, cc: [] }]);

  // A later one adds Lee, gives Sam a name, leaves Ana hers, and takes nobody off.
  await mail.send({ from: `Tom Baker <${tom}>`, cc: [`Lee Wong <${lee}>`, `Sam Lee <${sam}>`, `"A. Diaz" <${ana}>`], message: "Lee knows more.", inReplyTo: "2" }, "Reply added to ticket #2");
  await page.reload();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee", "Lee Wong"]);
  await expect(open.line("Tom Baker copied in Lee Wong")).toBeVisible();
  await mail.send({ from: `Tom Baker <${tom}>`, message: "Just me.", inReplyTo: "2" }, "Reply added to ticket #2");
  await page.reload();
  await expect(open.entries.filter({ hasText: "Just me." })).toBeVisible();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee", "Lee Wong"]);

  // Taken off by Priya, Lee isn't brought back by an email.
  await open.remove("Lee Wong").click();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee"]);
  await mail.send({ from: `Tom Baker <${tom}>`, cc: [`Lee Wong <${lee}>`], message: "Lee again.", inReplyTo: "2" }, "Reply added to ticket #2");
  await page.reload();
  await expect(open.entries.filter({ hasText: "Lee again." })).toBeVisible();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee"]);
  await expect(open.line("Tom Baker copied in Lee Wong")).toHaveCount(1);

  // Max, with no name, is taken off and added again: a later email still names them.
  await copyIn(open, max);
  await open.remove(max).click();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee"]);
  await copyIn(open, max);
  await mail.send({ from: `Tom Baker <${tom}>`, cc: [`Max Power <${max}>`], message: "Max, please look.", inReplyTo: "2" }, "Reply added to ticket #2");
  await page.reload();
  await expect(open.chips).toHaveText(["Ana Diaz", "Sam Lee", "Max Power"]);

  // A held email's people come with it once it is a ticket.
  await mail.send({ from: `Tom Baker <${tom}>`, cc: [`Sam Lee <${sam}>`], subject: "Broken lid", message: "The lid is broken.", kind: "Looks like spam" }, "Held in Smoke Test Co");
  await mail.close();
  await openHere(page, "/inbox?status=held");
  const waiting = inboxList(page).getByRole("listitem").filter({ hasText: "Broken lid" });
  await expect(waiting).toContainText("Looks like spam");
  await waiting.getByRole("button", { name: "Make a ticket" }).click();
  const held = ticketOn(page, "Broken lid");
  await expect(held.chips).toHaveText(["Sam Lee"]);
  await expect(held.line("Tom Baker copied in Sam Lee")).toBeVisible();
});

test("an email copies in ten people at most, and each one left out is named once and added when there is room", { tag: ["@TC-1767", "@TC-1768", "@TC-1769"] }, async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { at, subdomain } = await start(page, "cc-ten");
  const mail = await mailOf(browser, subdomain);
  const from = `Tom Baker <${at("tom")}>`;
  const people = (count: number) => Array.from({ length: count }, (_, i) => `Person ${i + 1}`);
  const cc = people(12).map((name, i) => `${name} <${at(`p${i + 1}`)}>`);
  await mail.send({ from, cc }, "Ticket #2 made");
  const open = await openTicket(page, "Where is my parcel");
  await expect(open.chips).toHaveText(people(10));
  const leftOut = (name: string) => open.line(`${name} wasn't added as a CC: a ticket can have at most 10`);
  for (const name of ["Person 11", "Person 12"]) await expect(leftOut(name)).toHaveCount(1);

  // Listed again, they get no second line.
  await mail.send({ from, cc, message: "Everyone again.", inReplyTo: "2" }, "Reply added to ticket #2");
  await page.reload();
  await expect(open.entries.filter({ hasText: "Everyone again." })).toBeVisible();
  for (const name of ["Person 11", "Person 12"]) await expect(leftOut(name)).toHaveCount(1);

  // With room for one, the next email adds the first of them.
  await open.remove("Person 1").click();
  await expect(open.chips).toHaveCount(9);
  await mail.send({ from, cc, message: "Is there room now?", inReplyTo: "2" }, "Reply added to ticket #2");
  await mail.close();
  await page.reload();
  await expect(open.chips).toHaveText([...people(10).slice(1), "Person 11"]);
  await expect(open.line("Tom Baker copied in Person 11")).toBeVisible();
});

test("a CC's reply joins the ticket with their tag and reopens it, and once they are taken off it makes a new ticket", { tag: ["@TC-1770", "@TC-1771", "@TC-1772", "@TC-1773", "@TC-1774", "@TC-1775", "@TC-1776", "@TC-1777"] }, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { at, owner, subdomain, emails } = await start(page, "cc-writes");
  const [tom, sam, lee] = [at("tom"), at("sam"), at("lee")];
  await wantStaffEmails(page);
  const open = await createTicket(page, tom, "Tom Baker", "Where is my parcel");
  await copyIn(open, sam);
  await sendReply(open, "Is this the right address?");
  await expectToast(page, `Emailed to ${tom} and 1 CC`); // its email has gone, before they are counted
  await expect(open.status).toHaveValue("pending");

  // Sam answers, and copies in Lee. Nobody but Priya is emailed about it.
  const mail = await mailOf(browser, subdomain);
  const before = (await emails()).length;
  await mail.send({ from: `Sam Lee <${sam}>`, to: [tom], cc: [`Lee Wong <${lee}>`], message: "I can answer that.", inReplyTo: "2" }, "Reply added to ticket #2");
  const told = async () => (await readCapturedEmails()).filter((m) => m.to === owner && m.subject === "Sam Lee replied on #2: Where is my parcel");
  await expect.poll(async () => (await told()).length).toBe(1);
  expect((await told())[0].text).toContain("I can answer that.");
  expect(await emails()).toHaveLength(before);
  await page.reload();
  const theirs = open.entries.filter({ hasText: "I can answer that." });
  for (const words of ["Sam Lee", "CC", "By email"]) await expect(theirs.getByText(words, { exact: true })).toBeVisible();
  await expect(open.status).toHaveValue("open");
  await expect(open.line("Sam Lee replied, so status changed from Pending to Open")).toBeVisible();
  await expect(open.line("Sam Lee copied in Lee Wong")).toBeVisible();

  // Priya's next reply goes to everyone.
  await sendReply(open, "Thank you, Sam.");
  await expectToast(page, `Emailed to ${tom} and 2 CCs`);
  expect((await emails()).at(-1)).toMatchObject({ to: tom, cc: [sam, lee] });

  // Taken off, Sam's message keeps its tag, and what they write next is a ticket of their own.
  await open.remove("Sam Lee").click();
  await expect(open.chips).toHaveText(["Lee Wong"]);
  await expect(theirs.getByText("CC", { exact: true })).toBeVisible();
  await mail.send({ from: `Sam Lee <${sam}>`, subject: "Re: Where is my parcel", message: "One more thing.", inReplyTo: "2" }, "Ticket #3 made");
  await mail.close();
  await openHere(page, "/inbox");
  await inboxList(page).getByRole("link").filter({ hasText: "#3 · Sam Lee" }).click();
  await expect(open.ticket.getByText(/^#3 · created /)).toBeVisible();
  const from = open.line("Sam Lee sent this in reply to ticket #2");
  await expect(from).toBeVisible();
  await expectTo(open, "Sam Lee");
  // The number leads to the old ticket, which has no new message.
  await from.getByRole("link", { name: "#2", exact: true }).click();
  await expect(open.ticket.getByText(/^#2 · created /)).toBeVisible();
  await expect(open.entries.filter({ hasText: "Thank you, Sam." })).toBeVisible();
  await expect(open.entries.filter({ hasText: "One more thing." })).toHaveCount(0);
});

test("a reply that needs more of the day's emails than are left isn't sent, until enough CCs are taken off", { tag: ["@TC-1786", "@TC-1787", "@TC-1788", "@TC-1789"] }, async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { at, emails, subdomain } = await start(page, "cc-limit");
  const tom = at("tom");
  const mail = await mailOf(browser, subdomain);
  const cc = Array.from({ length: 10 }, (_, i) => `Person ${i + 1} <${at(`p${i + 1}`)}>`);
  await mail.send({ from: `Tom Baker <${tom}>`, cc }, "Ticket #2 made");
  await mail.close();
  await expect.poll(async () => (await emails()).length).toBe(1); // Tom's receipt, which doesn't count
  const open = await openTicket(page, "Where is my parcel");
  const takeOff = async (...numbers: number[]) => {
    for (const n of numbers) {
      await open.remove(`Person ${n}`).click();
      await expect(open.remove(`Person ${n}`)).toHaveCount(0);
    }
  };

  // Eight replies to 11 people and one to 10 use up 98 of the day's 100.
  for (let n = 1; n <= 8; n++) await sendReply(open, `Reply number ${n} to all`);
  await takeOff(1);
  await sendReply(open, "Reply number 9 to all");
  await takeOff(2, 3, 4, 5, 6, 7, 8);
  await expect(open.chips).toHaveText(["Person 9", "Person 10"]);

  /** The red line under the reply box, with its icon. */
  const tooFew = (needs: string) => open.composer.getByRole("paragraph").filter({ hasText: new RegExp(`^This reply needs ${needs} left\\. Your reply is saved, and you can send it again tomorrow\\.$`) });
  const needsThree = tooFew("3 emails and only 2 of today's 100 are");
  await expect(needsThree).toHaveCSS("color", colours.red);
  await expect(needsThree.locator("svg")).toBeVisible();
  const sentSoFar = 10; // the receipt and nine replies
  await expect.poll(async () => (await emails()).length).toBe(sentSoFar);
  await sendReply(open, "It's on its way.");
  const notSent = "Not sent: it needs 3 emails and only 2 of today's 100 are left";
  await expectToast(page, notSent);
  const refused = open.entries.filter({ hasText: "It's on its way." });
  await expect(open.mark(notSent).locator("svg")).toHaveCSS("color", colours.red);
  await expect(refused.getByRole("paragraph").filter({ hasText: notSent })).toHaveCSS("color", colours.red);
  expect(await emails()).toHaveLength(sentSoFar);

  // Without the two CCs there is enough: "Send again" goes to those the ticket has now.
  await takeOff(9, 10);
  await expect(needsThree).toHaveCount(0);
  await refused.getByRole("button", { name: "Send again" }).click();
  await expectToast(page, `Emailed to ${tom}`);
  await expect(refused.getByRole("button", { name: "Send again" })).toHaveCount(0);
  const sent = (await emails()).at(-1)!;
  expect({ to: sent.to, cc: sent.cc ?? [] }).toEqual({ to: tom, cc: [] });
  expect(sent.text).toContain("It's on its way.");

  await copyIn(open, at("p1"), "Person 1");
  const needsTwo = tooFew("2 emails and only 1 of today's 100 is");
  await expect(needsTwo).toHaveCSS("color", colours.red);
  await expect(needsTwo.locator("svg")).toBeVisible();
});

test("ten CCs and the field fit on a phone, and are dark in dark mode", { tag: ["@TC-1779", "@TC-1780", "@TC-1781"] }, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const { at, subdomain } = await start(page, "cc-phone");
  const longest = longCustomerName.slice(0, 100);
  const mail = await mailOf(browser, subdomain);
  await mail.send({ from: `Tom Baker <${at("tom")}>`, cc: [`${longest} <${at("p1")}>`, ...Array.from({ length: 9 }, (_, i) => `Person ${i + 2} <${at(`p${i + 2}`)}>`)] }, "Ticket #2 made");
  await mail.close();
  const open = await openTicket(page, "Where is my parcel");
  await expect(open.chips).toHaveCount(10);

  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    await expectFits(page);
    // A long name is cut short with "…", and its X stays in reach.
    const name = open.chips.first().getByText(longest);
    await expect(name).toHaveCSS("text-overflow", "ellipsis");
    expect(await name.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await expect(open.remove(longest)).toBeVisible();
    await open.addCc.click();
    await open.field.fill(at("lee"));
    const hint = open.composer.getByText(newCustomerHint, { exact: true });
    await expect(hint).toBeVisible();
    await expectFits(page);
    // The field is as wide as the reply's, with its hint under it, and the buttons under that.
    const [field, reply, under] = [(await open.field.boundingBox())!, (await open.reply.boundingBox())!, (await hint.boundingBox())!];
    expect(field.width).toBeGreaterThan(reply.width - 30);
    expect(under.y).toBeGreaterThanOrEqual(field.y + field.height);
    for (const button of [open.addCc, open.cancel]) expect((await button.boundingBox())!.y).toBeGreaterThanOrEqual(under.y + under.height);
    await open.cancel.click();
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await open.addCc.click();
  await expectNoLightBox(page);
  await expect(open.composer.getByText("To", { exact: true })).toHaveCSS("color", darkColours.grey);
  await expect(open.composer.getByText("Tom Baker", { exact: true })).toHaveCSS("color", darkColours.ink);
  await expect(open.chips.nth(1)).toHaveCSS("color", darkColours.ink);
  await expect(open.chips.nth(1)).toHaveCSS("border-top-color", darkColours.fieldEdge);
  await open.field.fill(at("p2"));
  await expect(open.composer.getByText("Known customer: Person 2")).toHaveCSS("color", darkColours.green);
});

test("CCs are added, taken off and kept with the keyboard only", { tag: ["@TC-1782", "@TC-1783"] }, async ({ page }) => {
  test.setTimeout(90_000);
  const { at } = await start(page, "cc-keyboard");
  const open = await createTicket(page, at("tom"), "Tom Baker", "Where is my parcel");
  const { keyboard } = page;

  // Add CC, the field, its buttons, and back.
  await tabTo(open.addCc);
  await expectOneFocusOutline(page);
  await keyboard.press("Enter");
  await expect(open.field).toBeFocused();
  await expectOneFocusOutline(page);
  await keyboard.type(at("sam"));
  await keyboard.press("Tab");
  await expect(open.addCc).toBeFocused();
  await expectOneFocusOutline(page);
  await keyboard.press("Tab");
  await expect(open.cancel).toBeFocused();
  await keyboard.press("Shift+Tab");
  await keyboard.press("Enter");
  await expect(open.chips).toHaveText([at("sam")]);
  await expect(open.addCc).toBeFocused();

  // The X is the stop before it.
  await keyboard.press("Shift+Tab");
  await expect(open.remove(at("sam"))).toBeFocused();
  await expectOneFocusOutline(page);
  await keyboard.press("Enter");
  await expect(open.chips).toHaveCount(0);
  await expect(open.addCc).toBeFocused();

  // The box in Change customer, with Space.
  await tabTo(open.change);
  await keyboard.press("Enter");
  await expect(open.newEmail).toBeFocused();
  await tabTo(open.keep("Tom Baker"));
  await expectOneFocusOutline(page);
  await keyboard.press("Space");
  await expect(open.keep("Tom Baker")).not.toBeChecked();
  await keyboard.press("Space");
  await expect(open.keep("Tom Baker")).toBeChecked();
  await keyboard.press("Escape");
  await expect(open.change).toBeFocused();
});
