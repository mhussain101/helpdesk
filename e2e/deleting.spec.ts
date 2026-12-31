// Deleting and restoring tickets (#92, #93). The cases: docs/test-scripts/area-11-deleting-and-restoring.md.
// Mark as spam, which deletes too (#187), is in held-and-spam.spec.ts; what its Undo brings back (#389) is here.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import { colours, darkColours, expectBusy, expectFieldRefused, expectOneFocusOutline, linkFor, openHere, sampleSubject, signIn, signUp, site, verify } from "./helpers";

const inbox = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });
const rows = (page: Page) => inbox(page).getByRole("listitem");
const rowOf = (page: Page, subject: string) => rows(page).filter({ hasText: subject });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
/** The open ticket. By role, which leaves out a page that Next keeps hidden. */
const ticketPane = (page: Page, subject: string) => page.getByRole("region", { name: subject, exact: true });
const nothingOpen = (page: Page) => page.getByRole("region", { name: "No ticket open" });
/** The bar over "No ticket open.", where the ticket was. */
const bar = (page: Page) => nothingOpen(page).getByRole("status");
const undo = (page: Page) => bar(page).getByRole("button", { name: "Undo" });
const deleteButton = (page: Page) => page.getByRole("button", { name: "Delete", exact: true });
const thread = (page: Page) => page.getByRole("list", { name: "Conversation" }).getByRole("listitem");
const statusButton = (page: Page) => inbox(page).getByRole("button", { name: /^Status: / });
const sortButton = (page: Page) => inbox(page).getByRole("button", { name: /^Sort: / });
const sampleRow = new RegExp(`^${sampleSubject}`);
const refusal = "This ticket was deleted. Restore it to add this.";
const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;

/** A moment as the app writes it: "23 Jan 2027, 14:05". */
const written = (iso: string, timeZone = "Europe/London") =>
  new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** A new owner, Priya Shah, in the inbox of their own helpdesk in London's time zone, wide enough for the customer panel. */
async function startHelpdesk(page: Page) {
  const email = `delete-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1280, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, subdomain };
}

/** Makes a ticket for Sam Lee, which then is open. */
async function newTicket(page: Page, subject: string, message = `About: ${subject}`, customer = "sam@example.com") {
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await inbox(page).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(customer);
  await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
  if (await sheet.getByLabel("Customer name").isVisible()) await sheet.getByLabel("Customer name").fill("Sam Lee");
  await sheet.getByLabel("Subject").fill(subject);
  await sheet.getByLabel("Customer's message").fill(message);
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText(subject);
}

async function open(page: Page, subject: string) {
  await rowOf(page, subject).getByRole("link").click();
  await expect(title(page)).toHaveText(subject);
}

/** Deletes the open ticket, #number. */
async function deleteOpen(page: Page, number: number) {
  await deleteButton(page).click();
  await expect(bar(page)).toContainText(`Ticket #${number} deleted.`);
}

/** Chooses a list in the Status menu. shown: what its button then reads. */
async function chooseStatus(page: Page, item: string, shown = item) {
  await statusButton(page).click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: item, exact: true }).click();
  await expect(statusButton(page)).toHaveText(`Status: ${shown}`);
}

const chooseDeleted = (page: Page) => chooseStatus(page, "Deleted tickets", "Deleted");

/** The bar, word for word, for a ticket deleted just now. Returns the moment it gives, for when the ticket is gone for good. */
async function expectWholeBar(page: Page, number: number, timeZone?: string) {
  await expect(bar(page)).toContainText(`Ticket #${number} deleted.`);
  const goneAt = (await bar(page).locator("time").getAttribute("datetime"))!;
  await expect(bar(page)).toHaveText(`Ticket #${number} deleted. It's deleted for good in 30 days, on ${written(goneAt, timeZone)}.Undo`);
  await expect(nothingOpen(page).getByText("No ticket open.")).toBeVisible();
  await expect(nothingOpen(page).getByText("Choose one from the list.")).toBeVisible();
  return goneAt;
}

/** An outlined button's edge and words, in one colour, with nothing behind them. */
async function expectOutlined(button: Locator, colour: string) {
  await expect(button).toHaveCSS("color", colour);
  await expect(button).toHaveCSS("border-top-color", colour);
  await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

/** In dark mode, no box on screen is white or light. */
const expectNothingLight = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [document.body, ...document.body.querySelectorAll("*")]
          .filter((e) => e.checkVisibility())
          .map((e) => getComputedStyle(e).backgroundColor)
          .filter((fill) => fill !== "rgba(0, 0, 0, 0)" && fill.match(/[\d.]+/g)!.slice(0, 3).every((part) => Number(part) > 200)),
      ),
    )
    .toEqual([]);

const expectNoSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

test("Delete takes a ticket away at once, and a bar says when it is gone for good", { tag: ["@TC-1101", "@TC-1102", "@TC-1103", "@TC-1104"] }, async ({ page, context }) => {
  await startHelpdesk(page);
  await newTicket(page, "Broken lamp");
  await newTicket(page, "Where is my parcel");
  await open(page, "Broken lamp");
  const address = page.url();

  // Delete is the last button in the ticket's header, in red.
  const header = ticketPane(page, "Broken lamp").getByRole("button");
  await expect(header.nth(0)).toHaveText("Edit");
  await expect(header.nth(1)).toHaveText("Mark as spam");
  await expect(header.nth(2)).toHaveText("Delete");
  await page.mouse.move(0, 0);
  await expectOutlined(deleteButton(page), colours.red);
  await deleteButton(page).hover();
  await expect(deleteButton(page)).toHaveCSS("background-color", "rgb(254, 226, 226)");

  // One click, and no question: the ticket, its row and its customer go, and the bar says until when it can come back.
  const before = Date.now();
  await expectBusy(page, "/inbox/", () => deleteButton(page).click(), "Deleting");
  const goneAt = await expectWholeBar(page, 2);
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  expect(Date.parse(goneAt)).toBeGreaterThanOrEqual(before + thirtyDays);
  expect(Date.parse(goneAt)).toBeLessThanOrEqual(Date.now() + thirtyDays);
  await page.mouse.move(0, 0);
  await expect(bar(page)).toHaveCSS("border-top-color", colours.fieldEdge);
  await expectOutlined(undo(page), colours.violet);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(ticketPane(page, "Broken lamp")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Customer", exact: true })).toHaveCount(0);
  await expect(rows(page)).toHaveText([/^Where is my parcel/, sampleRow]);

  // The ticket's address goes on saying so: after a reload, and in another window.
  await expect(page).toHaveURL(address);
  await page.reload();
  expect(await expectWholeBar(page, 2)).toBe(goneAt);
  const other = await context.newPage();
  await other.goto(address);
  expect(await expectWholeBar(other, 2)).toBe(goneAt);

  // The time is the helpdesk's: with another time zone in Settings, the same moment reads as it does there.
  await openHere(other, "/settings/workspace");
  await other.getByRole("combobox", { name: "Timezone" }).selectOption("Asia/Tokyo");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByRole("status").getByText("Changes saved")).toBeVisible();
  await page.reload();
  expect(await expectWholeBar(page, 2, "Asia/Tokyo")).toBe(goneAt);
});

test("a double click deletes a ticket once, and Back and Forward stay right", { tag: ["@TC-1105", "@TC-1106"] }, async ({ page }) => {
  await startHelpdesk(page);
  await newTicket(page, "Where is my parcel");
  await newTicket(page, "Wrong colour");
  await open(page, "Where is my parcel");
  await deleteOpen(page, 2);

  // Back: the ticket that was open before, beside a list without the deleted one. Forward: the bar.
  await page.goBack();
  await expect(title(page)).toHaveText("Wrong colour");
  await expect(rows(page)).toHaveText([/^Wrong colour/, sampleRow]);
  await page.goForward();
  await expectWholeBar(page, 2);
  await undo(page).click();
  await expect(title(page)).toHaveText("Where is my parcel");

  // Pressed twice while it is on its way, Delete and Undo each count once.
  await open(page, "Wrong colour");
  await expectBusy(page, "/inbox/", () => deleteButton(page).dblclick(), "Deleting");
  await expectWholeBar(page, 3);
  await expect(rows(page)).toHaveText([/^Where is my parcel/, sampleRow]);
  await expectBusy(page, "/inbox/", () => undo(page).dblclick(), "Restoring");
  await expect(title(page)).toHaveText("Wrong colour");
  await expect(rows(page)).toHaveCount(3);
  await expect(thread(page)).toHaveText([/About: Wrong colour/, /created the ticket/, /deleted the ticket/, /restored the ticket/]);
});

test("Undo brings a deleted ticket back as it was, also with the keyboard alone", { tag: ["@TC-1107", "@TC-1108", "@TC-1109", "@TC-1110"] }, async ({ page }) => {
  await startHelpdesk(page);
  await newTicket(page, "Broken lamp", "The lamp arrived broken.");
  await newTicket(page, "Where is my parcel");
  await open(page, "Broken lamp");
  const lamp = ticketPane(page, "Broken lamp");
  await lamp.getByLabel("Status", { exact: true }).selectOption("Open");
  await expect(lamp.getByText(/changed status from New to Open/)).toBeVisible();
  await lamp.getByLabel("Priority").selectOption("High");
  await expect(lamp.getByText(/changed priority from Normal to High/)).toBeVisible();
  await lamp.getByRole("radio", { name: "Internal note" }).check();
  await lamp.getByLabel("Your internal note").fill("Check the depot.");
  await lamp.getByRole("button", { name: "Add note" }).click();
  await expect(thread(page).filter({ hasText: "Check the depot." })).toBeVisible();
  // Changed after it, so that Broken lamp is second in the list, and would move up if deleting or restoring counted as a change.
  await newTicket(page, "Wrong colour");
  await open(page, "Broken lamp");
  await expect(rows(page)).toHaveText([/^Wrong colour/, /^Broken lamp/, /^Where is my parcel/, sampleRow]);
  const list = await rows(page).allTextContents();
  const updated = (await rowOf(page, "Broken lamp").locator("time").getAttribute("datetime"))!;
  const conversation = await thread(page).allTextContents();

  await deleteOpen(page, 2);
  await expectBusy(page, "/inbox/", () => undo(page).click(), "Restoring");

  // As it was, with a line for each at the end of its conversation.
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(nothingOpen(page)).toHaveCount(0);
  await expect(lamp.getByLabel("Status", { exact: true })).toHaveValue("open");
  await expect(lamp.getByLabel("Priority")).toHaveValue("high");
  await expect(lamp.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await expect(thread(page)).toHaveText([...conversation, new RegExp(`^Priya Shah deleted the ticket · ${time}$`), new RegExp(`^Priya Shah restored the ticket · ${time}$`)]);
  // Small, grey and in the middle, with the name in bold.
  const line = thread(page).last();
  await expect(line).toHaveCSS("font-size", "13px");
  await expect(line).toHaveCSS("color", colours.grey);
  await expect(line).toHaveCSS("text-align", "center");
  await expect(line.getByText("Priya Shah", { exact: true })).toHaveCSS("font-weight", "600");
  await expect(page.getByRole("region", { name: "Customer", exact: true }).getByRole("heading", { name: "Sam Lee" })).toBeVisible();

  // The same place in the list, with the same time.
  await expect(rows(page)).toHaveText(list);
  await expect(rowOf(page, "Broken lamp").locator("time")).toHaveAttribute("datetime", updated);

  // By keyboard: Tab from Edit to Delete, Enter, Tab to Undo, Enter, and back on Delete.
  await lamp.getByRole("button", { name: "Edit" }).focus();
  await page.keyboard.press("Tab");
  await expect(lamp.getByRole("button", { name: "Mark as spam" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(deleteButton(page)).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(undo(page)).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(deleteButton(page)).toBeFocused();
  await expectOneFocusOutline(page);
});

test("Undo brings back a reply or note that wasn't sent, in the window it was typed in", { tag: "@TC-1143" }, async ({ page, context }) => {
  test.setTimeout(90_000);
  await startHelpdesk(page);
  await newTicket(page, "Where is my parcel");
  await newTicket(page, "Broken lamp");
  /** A ticket's box. files: those chosen for the message, not those of messages in the conversation. */
  const boxOf = (window: Page, subject: string) => {
    const composer = ticketPane(window, subject).getByRole("form", { name: "Add to this ticket" });
    return {
      composer,
      asReply: composer.getByRole("radio", { name: "Reply" }),
      asNote: composer.getByRole("radio", { name: "Internal note" }),
      reply: composer.getByLabel("Your reply"),
      note: composer.getByLabel("Your internal note"),
      setTo: composer.getByLabel("Then set status to"),
      files: composer.getByRole("list", { name: "Files" }).getByRole("listitem"),
    };
  };
  const { composer, asReply, asNote, reply, note, setTo, files } = boxOf(page, "Broken lamp");
  const words = "A new lamp is on its way.";
  const inConversation = thread(page).filter({ hasText: words });
  const undoHere = async () => {
    await undo(page).click();
    await expect(title(page)).toHaveText("Broken lamp");
  };
  const expectEmpty = async (window: Page, subject: string) => {
    const box = boxOf(window, subject);
    await expect(box.asReply).toBeChecked();
    await expect(box.reply).toHaveValue("");
    await expect(box.files).toHaveCount(0);
  };
  const expectFiles = () => expect(files).toHaveText([/^order\.txt.*1 KB$/, /^receipt\.txt.*1 KB$/]);
  const textFile = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from("It was due on Monday.") });

  // A reply, its status and its files: one is there, and one is still uploading as the ticket goes.
  let letThrough = () => {};
  const held = new Promise<void>((resolve) => (letThrough = resolve));
  await reply.fill(words);
  await setTo.selectOption("Solved");
  await composer.locator('input[type="file"]').setInputFiles(textFile("order.txt"));
  await expect(composer.getByRole("status").filter({ hasText: "order.txt attached" })).toHaveCount(1);
  await page.route("**/api/file-store", async (route) => {
    await held;
    await route.continue();
  });
  await composer.locator('input[type="file"]').setInputFiles(textFile("receipt.txt"));
  await expect(files.last()).toContainText("Uploading receipt.txt");
  await deleteOpen(page, 3);
  await expect(page.getByText(words)).toHaveCount(0);
  letThrough();
  await undoHere();
  await expect(asReply).toBeChecked();
  await expect(reply).toHaveValue(words);
  await expect(setTo).toHaveValue("solved");
  await expectFiles();
  await expect(inConversation).toHaveCount(0);

  // A note comes back as a note, and Mark as spam has the same Undo.
  const expectNoteBack = async () => {
    await expect(asNote).toBeChecked();
    await expect(note).toHaveValue(words);
    await expect(note).toHaveCSS("background-color", colours.note);
    await expect(reply).toHaveCount(0);
    await expectFiles();
    await expect(inConversation).toHaveCount(0);
  };
  await asNote.check();
  await page.getByRole("button", { name: "Mark as spam" }).click();
  await expect(bar(page)).toContainText("Ticket #3 marked as spam and deleted, and Sam Lee is suspended. It's deleted for good in 30 days, on ");
  await undoHere();
  await expectNoteBack();
  const customer = page.getByRole("region", { name: "Customer", exact: true });
  await expect(customer.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(customer.getByText("Suspended", { exact: true })).toHaveCount(0);

  // Not in another window, even when the ticket is restored there: nothing was saved.
  const other = await context.newPage();
  await other.goto(page.url());
  await expectEmpty(other, "Broken lamp");
  await deleteOpen(page, 3);
  await other.reload();
  await undo(other).click();
  await expect(title(other)).toHaveText("Broken lamp");
  await expectEmpty(other, "Broken lamp");
  await expect(other.getByText(words)).toHaveCount(0);
  await other.close();
  await undoHere();
  await expectNoteBack();

  // Never on another ticket, also one that is deleted and restored itself. It is still in its own ticket's box after that.
  await open(page, "Where is my parcel");
  await expectEmpty(page, "Where is my parcel");
  await deleteOpen(page, 2);
  await undo(page).click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expectEmpty(page, "Where is my parcel");
  await open(page, "Broken lamp");
  await expectNoteBack();

  // It can be sent, and once sent it doesn't come back.
  await asReply.check();
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(inConversation.getByRole("link", { name: "order.txt" })).toBeVisible();
  await expect(inConversation.getByRole("link", { name: "receipt.txt" })).toBeVisible();
  await expectEmpty(page, "Broken lamp");
  await deleteOpen(page, 3);
  await undoHere();
  await expectEmpty(page, "Broken lamp");

  // Nor on a ticket opened from the bar.
  await reply.fill("One more thing.");
  await deleteOpen(page, 3);
  await open(page, "Where is my parcel");
  await expectEmpty(page, "Where is my parcel");
});

test("a deleted ticket is in no search, list or customer page, and its number isn't used again", { tag: ["@TC-1111", "@TC-1112", "@TC-1113", "@TC-1114"] }, async ({ page }) => {
  await startHelpdesk(page);
  await newTicket(page, "Where is my parcel");
  await newTicket(page, "Broken lamp", "The lamp arrived broken.");
  const address = page.url();
  const lamp = ticketPane(page, "Broken lamp");
  await lamp.getByLabel("Status", { exact: true }).selectOption("Open");
  await expect(lamp.getByText(/changed status from New to Open/)).toBeVisible();
  await lamp.getByRole("radio", { name: "Internal note" }).check();
  await lamp.getByLabel("Your internal note").fill("Check the depot.");
  await lamp.getByRole("button", { name: "Add note" }).click();
  await expect(thread(page).filter({ hasText: "Check the depot." })).toBeVisible();

  // Each search finds it first, so that finding nothing later is because it was deleted.
  const box = inbox(page).getByRole("searchbox", { name: "Search tickets and customers" });
  const searchFor = async (query: string) => {
    await box.fill(query);
    await box.press("Enter");
    // The results are this search's, not the last one's.
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(query);
  };
  const queries = ["#3", "lamp", "arrived broken", "depot"];
  for (const query of queries) {
    await searchFor(query);
    await expect(rows(page)).toHaveText([/^Broken lamp/]);
    await expect(inbox(page).getByRole("heading", { name: "Tickets · 1" })).toBeVisible();
  }
  await deleteOpen(page, 3);
  for (const query of queries) {
    await searchFor(query);
    await expect(inbox(page).getByText(`No tickets or customers match "${query}".`)).toBeVisible();
    await expect(inbox(page).getByRole("link", { name: "Clear search" })).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
  }

  // Its customer is still found, and neither their page nor their other ticket's panel has it.
  await searchFor("Sam Lee");
  await expect(inbox(page).getByRole("heading", { name: "Customers · 1" })).toBeVisible();
  await expect(rows(page)).toHaveText(["Sam Leesam@example.com"]);
  await rows(page).getByRole("link").click();
  await expect(title(page)).toHaveText("Sam Lee");
  const table = page.getByRole("table", { name: "Tickets" }).getByRole("row");
  await expect(table).toHaveCount(2);
  await expect(table.last()).toContainText("Where is my parcel");
  await inbox(page).getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await open(page, "Where is my parcel");
  await expect(page.getByRole("region", { name: "Customer", exact: true }).getByText("No other tickets")).toBeVisible();

  // It was the only Open ticket.
  await chooseStatus(page, "Open");
  await expect(inbox(page).getByText("No Open tickets.")).toBeVisible();
  await inbox(page).getByRole("link", { name: "Show all statuses" }).click();
  await expect(rows(page)).toHaveText([/^Where is my parcel/, sampleRow]);

  // It had the highest number, #3, and the next ticket is still #4. Back from that one leads to the bar.
  await page.goto(address);
  await expect(bar(page)).toContainText("Ticket #3 deleted.");
  await newTicket(page, "Spare part");
  await expect(rowOf(page, "Spare part")).toContainText("#4 · Sam Lee");
  await page.goBack();
  await expect(bar(page)).toContainText("Ticket #3 deleted.");
  await undo(page).click();
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(rowOf(page, "Broken lamp")).toContainText("#3 · Sam Lee");
});

test("a ticket deleted in another window takes no reply or change there until it is restored", {
  tag: ["@TC-1115", "@TC-1116", "@TC-1117", "@TC-1118", "@TC-1141", "@TC-1142", "@TC-1119", "@TC-1120", "@TC-1121"],
}, async ({ page, context }) => {
  test.setTimeout(120_000);
  await startHelpdesk(page);
  const sam = `sam-${Date.now()}@example.com`;
  await newTicket(page, "Broken lamp", undefined, sam);
  const address = page.url();
  const other = await context.newPage();
  await other.setViewportSize({ width: 1280, height: 900 });
  await other.goto(address);
  const lamp = ticketPane(other, "Broken lamp");
  const emailsToSam = async () => (await readCapturedEmails()).filter((m) => m.to === sam).map((m) => m.text);
  /** Refused under the box, with the cursor in it and the words still there. */
  const expectNotAdded = async (label: string, words: string) => {
    await expectFieldRefused(lamp.getByLabel(label), refusal);
    await expect(lamp.getByLabel(label)).toHaveValue(words);
  };

  // A reply, and the same words as a note, are refused and stay typed.
  const words = "A new lamp is on its way.";
  await lamp.getByLabel("Your reply").fill(words);
  await deleteOpen(page, 2);
  await lamp.getByRole("button", { name: "Send reply" }).click();
  await expectNotAdded("Your reply", words);
  await lamp.getByRole("radio", { name: "Internal note" }).check();
  await expect(lamp.getByText(refusal)).toHaveCount(0);
  await lamp.getByRole("button", { name: "Add note" }).click();
  await expectNotAdded("Your internal note", words);
  expect(await emailsToSam()).toEqual([]);

  // Once the ticket is back, the same words are sent.
  await undo(page).click();
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(thread(page).filter({ hasText: words })).toHaveCount(0);
  await lamp.getByRole("radio", { name: "Reply" }).check();
  await lamp.getByRole("button", { name: "Send reply" }).click();
  await expect(thread(other).filter({ hasText: words })).toHaveCount(1);
  await expect(lamp.getByLabel("Your reply")).toHaveValue("");
  await expect.poll(emailsToSam).toEqual([expect.stringContaining(words)]);

  // Every other change is refused with the bar, and Undo there shows the ticket without it.
  const changeWhileDeleted = async (change: () => Promise<void>) => {
    await page.goto(address);
    await other.goto(address);
    await expect(lamp).toBeVisible();
    await deleteOpen(page, 2);
    await change();
    await expectWholeBar(other, 2);
    await undo(other).click();
    await expect(title(other)).toHaveText("Broken lamp");
  };
  const changes = thread(other).filter({ hasText: /Priya Shah changed / });
  await expect(changes).toHaveCount(1); // the reply set the ticket to Pending
  await changeWhileDeleted(async () => void (await lamp.getByLabel("Status", { exact: true }).selectOption("Solved")));
  await expect(lamp.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await changeWhileDeleted(async () => void (await lamp.getByLabel("Priority").selectOption("Low")));
  await expect(lamp.getByLabel("Priority")).toHaveValue("normal");
  await changeWhileDeleted(async () => void (await lamp.getByLabel("Assignee").selectOption("Unassigned")));
  await expect(lamp.getByLabel("Assignee").locator("option:checked")).toHaveText("Priya Shah");
  await changeWhileDeleted(async () => {
    await lamp.getByRole("button", { name: "Edit" }).click();
    await lamp.getByLabel("Subject").fill("Broken desk lamp");
    await lamp.getByRole("button", { name: "Save subject" }).click();
  });
  const panel = other.getByRole("region", { name: "Customer", exact: true });
  await changeWhileDeleted(async () => {
    await panel.getByRole("button", { name: "Change customer" }).click();
    await panel.getByLabel("Customer email").fill("alex@example.com");
    await expect(panel.getByText("New customer: they're added when you change the customer.")).toBeVisible();
    await panel.getByLabel("Customer name").fill("Alex Kim");
    await panel.getByRole("button", { name: "Change customer" }).click();
  });
  await expect(panel.getByRole("heading", { name: "Sam Lee" })).toBeVisible();
  await expect(changes).toHaveCount(1);

  // Delete, then Undo, pressed in both windows: each counts once.
  await page.goto(address);
  const [deleted, restored] = [/Priya Shah deleted the ticket/, /Priya Shah restored the ticket/].map((hasText) => thread(page).filter({ hasText }));
  await expect(title(page)).toHaveText("Broken lamp");
  const linesBefore = await deleted.count();
  await expect(restored).toHaveCount(linesBefore);
  await deleteOpen(page, 2);
  await deleteButton(other).click();
  await expectWholeBar(other, 2);
  await undo(other).click();
  await expect(title(other)).toHaveText("Broken lamp");
  await undo(page).click();
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(deleted).toHaveCount(linesBefore + 1);
  await expect(restored).toHaveCount(linesBefore + 1);

  // An email is sent after the page has its answer. By now one for the refused reply would be here too.
  expect(await emailsToSam()).toHaveLength(1);
});

test("Deleted tickets lists what was deleted, the last first, and Restore brings one back", {
  tag: ["@TC-1122", "@TC-1123", "@TC-1124", "@TC-1125", "@TC-1126", "@TC-1127", "@TC-1128", "@TC-1129"],
}, async ({ page, context }) => {
  test.setTimeout(90_000);
  await startHelpdesk(page);
  const longSubject = "The lampshade I ordered in blue came in green, and the invoice in the box is for somebody else altogether";
  await newTicket(page, "Broken lamp");
  await newTicket(page, "Where is my parcel");
  await newTicket(page, longSubject);
  await open(page, "Broken lamp");
  await deleteOpen(page, 2);
  const goneAt = await expectWholeBar(page, 2);

  // In the Status menu it comes after a line, with only Held under it.
  await sortButton(page).click();
  await page.getByRole("menu", { name: "Sort" }).getByRole("menuitemradio", { name: "Number, newest first" }).click();
  await expect(sortButton(page)).toHaveText("Sort: Number");
  await statusButton(page).click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio", { checked: true })).toHaveText(["All statuses"]);
  await expect(menu.getByRole("menuitemradio", { name: "All statuses" }).locator("svg")).toBeVisible();
  await expect(menu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(menu.getByRole("separator")).toHaveCount(1);
  await expect(menu.locator("> li").nth(6)).toHaveRole("separator");
  await menu.getByRole("menuitemradio", { name: "Deleted tickets" }).click();

  // The list: whose it is, until when it can come back on a line of its own, and Restore.
  await expect(statusButton(page)).toHaveText("Status: Deleted");
  await expect(sortButton(page)).toHaveCount(0);
  await expect(rows(page)).toHaveText([`Broken lamp#2 · Sam LeeDeleted for good on ${written(goneAt)}Restore`]);
  const [who, when] = [rows(page).getByText("#2 · Sam Lee"), rows(page).getByText(/^Deleted for good on/)];
  expect((await when.boundingBox())!.y).toBeGreaterThan((await who.boundingBox())!.y);
  expect((await when.boundingBox())!.height).toBeLessThan(24);
  await expect(inbox(page).getByText("Deleted tickets stay 30 days, then they're gone for good.")).toBeVisible();
  const restore = (subject: string, on = page) => rowOf(on, subject).getByRole("button", { name: "Restore" });
  await page.mouse.move(0, 0);
  await expectOutlined(restore("Broken lamp"), colours.violet);
  expect((await restore("Broken lamp").boundingBox())!.height).toBe(32);

  // A row can't be opened.
  await expect(rows(page).getByRole("link")).toHaveCount(0);
  const address = page.url();
  await rows(page).getByText("Broken lamp").click();
  await expect(nothingOpen(page)).toBeVisible();
  await expect(page).toHaveURL(address);

  // The last deleted comes first, though the inbox was sorted by number; a long subject is cut short beside its Restore.
  await chooseStatus(page, "All statuses", "All");
  await open(page, longSubject);
  await deleteOpen(page, 4);
  await open(page, "Where is my parcel");
  await deleteOpen(page, 3);
  await chooseDeleted(page);
  await expect(rows(page)).toHaveText([/^Where is my parcel/, /^The lampshade/, /^Broken lamp/]);
  const subject = rows(page).getByText(longSubject);
  await expect(subject).toHaveCSS("text-overflow", "ellipsis");
  expect(await subject.evaluate((e) => e.scrollWidth > e.clientWidth && e.getBoundingClientRect().height < 24)).toBe(true);
  const [row, button] = [(await rowOf(page, longSubject).boundingBox())!, (await restore(longSubject).boundingBox())!];
  expect(button.x + button.width).toBeLessThanOrEqual(row.x + row.width);
  expect((await subject.boundingBox())!.x + (await subject.boundingBox())!.width).toBeLessThanOrEqual(button.x);

  // Restore opens the ticket, and the list, still Deleted tickets, no longer has it.
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(rows(other)).toHaveCount(3);
  await expectBusy(page, "/inbox", () => restore("Broken lamp").click(), "Restoring");
  await expect(title(page)).toHaveText("Broken lamp");
  await expect(thread(page).last()).toHaveText(new RegExp(`^Priya Shah restored the ticket · ${time}$`));
  await expect(statusButton(page)).toHaveText("Status: Deleted");
  await expect(rows(page)).toHaveText([/^Where is my parcel/, /^The lampshade/]);

  // Restored already, a row still in another window only opens it.
  await restore("Broken lamp", other).click();
  await expect(title(other)).toHaveText("Broken lamp");
  await expect(thread(other).filter({ hasText: "restored the ticket" })).toHaveCount(1);

  // The other lists are sorted as before.
  await chooseStatus(page, "All statuses", "All");
  await expect(sortButton(page)).toHaveText("Sort: Number");
  await expect(rows(page)).toHaveText([/^Broken lamp/, sampleRow]);
});

test("a solved ticket comes back solved, and the lists say when they are empty", { tag: ["@TC-1130", "@TC-1131", "@TC-1132"] }, async ({ page }) => {
  await startHelpdesk(page);
  await newTicket(page, "Where is my parcel");
  const parcel = ticketPane(page, "Where is my parcel");
  await parcel.getByLabel("Status", { exact: true }).selectOption("Solved");
  await expect(parcel.getByText(/changed status from New to Solved/)).toBeVisible();
  await deleteOpen(page, 2);
  await chooseDeleted(page);
  await rows(page).getByRole("button", { name: "Restore" }).click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(parcel.getByLabel("Status", { exact: true })).toHaveValue("solved");

  // Nothing deleted is left, and the button leads back to every ticket, which leaves out Solved.
  const nothing = inbox(page).getByText("No deleted tickets.");
  await expect(nothing).toHaveCSS("font-weight", "600");
  const circle = nothing.locator("xpath=preceding-sibling::span");
  await expect(circle).toHaveCSS("background-color", "rgb(237, 233, 254)");
  await expect(circle.locator("svg")).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(inbox(page).getByText("Deleted tickets stay 30 days")).toHaveCount(0);
  await inbox(page).getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton(page)).toHaveText("Status: All");
  await expect(rows(page)).toHaveText([sampleRow]);
  await chooseStatus(page, "Solved");
  await expect(rows(page)).toHaveText([/^Where is my parcel/]);
  await deleteOpen(page, 2);

  // The sample ticket can be deleted too. With no ticket left, the inbox is as good as new.
  await chooseStatus(page, "All statuses", "All");
  await open(page, sampleSubject);
  await deleteOpen(page, 1);
  await expect(inbox(page).getByText("No tickets yet.")).toBeVisible();
  await expect(inbox(page).getByText("When customers get in touch, their requests appear here.")).toBeVisible();
  await expect(inbox(page).getByRole("button", { name: "New ticket" })).toHaveCount(2);
  await expect(rows(page)).toHaveCount(0);

  // And one can still come back, and be opened again.
  await chooseDeleted(page);
  await expect(rows(page)).toHaveText([sampleRow, /^Where is my parcel/]);
  await rowOf(page, "Where is my parcel").getByRole("button", { name: "Restore" }).click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await parcel.getByLabel("Status", { exact: true }).selectOption("Open");
  await expect(parcel.getByText(/changed status from Solved to Open/)).toBeVisible();
  await chooseStatus(page, "All statuses", "All");
  await expect(rows(page)).toHaveText([/^Where is my parcel/]);
});

test("a deleted ticket's address shows nothing to someone signed out or in another helpdesk", { tag: ["@TC-1133", "@TC-1134"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { email } = await startHelpdesk(page);
  await newTicket(page, "Broken lamp");
  const address = page.url();
  await deleteOpen(page, 2);

  // Signed out, it asks to sign in, and signing in leads on to the bar.
  const signedOut = await (await browser.newContext()).newPage();
  await signedOut.goto(address);
  await expect(signedOut).toHaveURL(/\/sign-in\?ticket=/);
  await expect(title(signedOut)).toHaveText("Sign in");
  await expect(signedOut.getByRole("main")).not.toContainText(/#2|deleted|lamp/i);
  await signIn(signedOut, email);
  await expect(signedOut).toHaveURL(address);
  await expectWholeBar(signedOut, 2);
  await signedOut.context().close();

  // At another helpdesk, whose owner is signed in, there is no such ticket.
  const elsewhere = await (await browser.newContext()).newPage();
  const { subdomain } = await startHelpdesk(elsewhere);
  await elsewhere.goto(`${site(subdomain)}${new URL(address).pathname}`);
  await expect(title(elsewhere)).toHaveText("404");
  await expect(elsewhere.getByText("This page could not be found.")).toBeVisible();
  await expect(elsewhere.getByText(/deleted/)).toHaveCount(0);
  await elsewhere.goto(`${site(subdomain)}/inbox?status=deleted`);
  await expect(inbox(elsewhere).getByText("No deleted tickets.")).toBeVisible();
  await elsewhere.context().close();
});

test("the bar and Deleted tickets fit a narrow window, and follow dark mode", { tag: ["@TC-1136", "@TC-1137"] }, async ({ page }) => {
  await startHelpdesk(page);
  await newTicket(page, "Broken lamp");

  // As narrow as a window goes, one pane at a time: the bar, with Undo under its words, below the way back to the list.
  await page.setViewportSize({ width: 320, height: 700 });
  await deleteOpen(page, 2);
  await expectNoSidewaysScroll(page);
  const back = nothingOpen(page).getByRole("link", { name: "Back to inbox" });
  const [backBox, words, undoBox] = [(await back.boundingBox())!, (await bar(page).getByRole("paragraph").boundingBox())!, (await undo(page).boundingBox())!];
  expect(words.y).toBeGreaterThanOrEqual(backBox.y + backBox.height);
  expect(undoBox.y).toBeGreaterThanOrEqual(words.y + words.height);
  expect(undoBox.height).toBe(44);
  await expect(inbox(page)).toHaveCount(0);
  await back.click();
  await expect(rows(page)).toHaveText([sampleRow]);
  await chooseDeleted(page);
  await expectNoSidewaysScroll(page);
  const restore = rows(page).getByRole("button", { name: "Restore" });
  const restoreBox = (await restore.boundingBox())!;
  expect(restoreBox.height).toBe(44);
  expect(restoreBox.x + restoreBox.width).toBeLessThanOrEqual(320);

  // Dark mode: the list, the red Delete, and the bar.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.mouse.move(0, 0);
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expect(inbox(page)).toHaveCSS("background-color", darkColours.card);
  await expectNothingLight(page);
  await expect(rows(page).getByText("Broken lamp")).toHaveCSS("color", darkColours.ink);
  await expect(rows(page).getByText(/^Deleted for good on/)).toHaveCSS("color", darkColours.grey);
  await expectOutlined(restore, darkColours.violetText);
  await restore.click();
  await expect(title(page)).toHaveText("Broken lamp");
  await page.mouse.move(0, 0);
  await expectOutlined(deleteButton(page), "rgb(252, 165, 165)");
  await expectNothingLight(page);
  await deleteOpen(page, 2);
  await page.mouse.move(0, 0);
  await expect(nothingOpen(page)).toHaveCSS("background-color", darkColours.card);
  await expect(bar(page)).toHaveCSS("color", darkColours.ink);
  await expect(bar(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(bar(page)).toHaveCSS("border-top-color", darkColours.fieldEdge);
  await expectNothingLight(page);
  await expectOutlined(undo(page), darkColours.violetText);
});
