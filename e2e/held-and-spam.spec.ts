// The Held list, suspending a customer and Mark as spam (#147, #150, #185, #186, #187). The cases: docs/test-scripts/area-16-held-suspending-and-spam.md.
// The mail service's verdicts, a virus and spam (#189), are in receiving-email.spec.ts; what's typed when a ticket is marked as spam (#389) is in deleting.spec.ts.
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  anotherOwner, colours, customersList, darkColours, expectBusy, expectFits, expectNoLightBox, expectOneFocusOutline, linkFor, openHere, otherBrowser, sampleSubject, signIn, signUp, site, tabTo, toastsOn, verify,
} from "./helpers";

const inbox = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });
const rows = (page: Page) => inbox(page).getByRole("listitem");
const rowOf = (page: Page, subject: string) => rows(page).filter({ hasText: subject });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const statusButton = (page: Page) => inbox(page).getByRole("button", { name: /^Status: / });
const searchBox = (page: Page) => inbox(page).getByRole("searchbox", { name: "Search tickets and customers" });
const noMessageOpen = (page: Page) => page.getByRole("region", { name: "No message open" });
/** The open ticket, held message or customer. By role, which leaves out a page that Next keeps hidden. */
const pane = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const lines = (page: Page) => page.getByRole("list", { name: "Conversation" }).getByRole("listitem");
const panel = (page: Page) => page.getByRole("region", { name: "Customer", exact: true });
const suspendedPill = (on: Locator) => on.getByText("Suspended", { exact: true });
const suspendButton = (page: Page) => pane(page, "Tom Baker").getByRole("button", { name: "Suspend customer" });
const liftButton = (page: Page) => pane(page, "Tom Baker").getByRole("button", { name: "Lift suspension" });
/** The box at the top of Tom's page: that he is suspended, or that it was lifted. */
const suspensionBox = (page: Page) => pane(page, "Tom Baker").getByRole("status").filter({ hasText: /suspen/i });
const spamButton = (page: Page) => page.getByRole("button", { name: "Mark as spam" });
/** The bar over "No ticket open.", where the ticket was. */
const bar = (page: Page) => page.getByRole("region", { name: "No ticket open" }).getByRole("status");
const undo = (page: Page) => bar(page).getByRole("button", { name: "Undo" });

const time = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
const isSuspended = "Tom Baker is suspended. Anything new they send is held, and they are emailed nothing.";
const darkerViolet = "rgb(76, 29, 149)";
const redFill = "rgb(254, 226, 226)";
const darkRed = "rgb(252, 165, 165)";

type FormRequest = { subject: string; message?: string; email: string; name?: string };

/** A new owner, Priya Shah of Smoke Test Co, in their inbox, wide enough for the customer panel; a customer's browser; and an address for Tom Baker. */
async function startHelpdesk(page: Page, browser: Browser) {
  const now = Date.now();
  const [email, tom] = [`held-${now}@example.com`, `tom-held-${now}@example.com`];
  await page.setViewportSize({ width: 1360, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, tom, subdomain, address: `${subdomain}@mail.chatnow.help`, outside: await otherBrowser(browser) };
}

const emailsTo = async (address: string) => (await readCapturedEmails()).filter((mail) => mail.to === address);

/** Sends the web form, and leaves the page that says to check your email open. */
async function sendForm(outside: Page, subdomain: string, { subject, message = "Please help.", email, name = "Tom Baker" }: FormRequest) {
  await outside.goto(`${site(subdomain)}/contact`);
  const [first, last] = name.split(" ");
  await outside.getByLabel("First name").fill(first);
  await outside.getByLabel("Surname").fill(last);
  await outside.getByLabel("Email").fill(email);
  await outside.getByLabel("Subject").fill(subject);
  await outside.getByLabel("Message").fill(message);
  await outside.getByLabel("I'm not a robot").check();
  await outside.getByRole("button", { name: "Send request" }).click();
  await expect(title(outside)).toHaveText("Check your email to send your request");
}

/** Sends the web form, and returns the link that would confirm it, not opened: until then the request is held. */
async function sendUnconfirmed(outside: Page, subdomain: string, request: FormRequest) {
  const before = (await emailsTo(request.email)).length;
  await sendForm(outside, subdomain, request);
  await expect.poll(async () => (await emailsTo(request.email)).length).toBe(before + 1);
  return linkFor(request.email);
}

/** Sends an email in from the test page, which stands in for the mail service, and returns what the page says became of it. */
async function sendIn(outside: Page, to: string, values: { from: string; subject: string; message?: string; inReplyTo?: string; kind?: string }) {
  await outside.goto("/test-email");
  await outside.getByLabel("From").fill(values.from);
  await outside.getByLabel("To", { exact: true }).fill(to);
  await outside.getByLabel("Subject").fill(values.subject);
  await outside.getByLabel("Message", { exact: true }).fill(values.message ?? "Hello.");
  await outside.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
  await outside.getByLabel("Kind of email").selectOption({ label: values.kind ?? "Ordinary email" });
  await outside.getByRole("button", { name: "Send", exact: true }).click();
  return outside.getByRole("status");
}

/** Makes a ticket for Tom Baker, which then is open. */
async function newTicket(page: Page, tom: string, subject: string) {
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await inbox(page).getByRole("button", { name: "New ticket" }).first().click();
  await sheet.getByLabel("Customer email").fill(tom);
  await expect(sheet.getByText(/^(New customer|Known customer)/)).toBeVisible();
  if (await sheet.getByLabel("Customer name").isVisible()) await sheet.getByLabel("Customer name").fill("Tom Baker");
  await sheet.getByLabel("Subject").fill(subject);
  await sheet.getByLabel("Customer's message").fill("It was due on Monday.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(title(page)).toHaveText(subject);
}

/** Chooses a list in the Status menu. shown: what its button then reads. */
async function chooseStatus(page: Page, item: string, shown = item) {
  await statusButton(page).click();
  await page.getByRole("menu", { name: "Status" }).getByRole("menuitemradio", { name: item, exact: true }).click();
  await expect(statusButton(page)).toHaveText(`Status: ${shown}`);
}

async function open(page: Page, subject: string) {
  await rowOf(page, subject).getByRole("link").click();
  await expect(title(page)).toHaveText(subject);
}

/** From the open ticket, to its customer's page. */
async function openTom(page: Page) {
  await panel(page).getByRole("link", { name: "Open customer" }).click();
  await expect(title(page)).toHaveText("Tom Baker");
}

/** Suspends Tom, whose page is open. */
async function suspend(page: Page) {
  await suspendButton(page).click();
  await expect(suspensionBox(page)).toContainText(isSuspended);
}

/** An outlined button's edge and words, in one colour, with nothing behind them. */
async function expectOutlined(button: Locator, colour: string) {
  await button.page().mouse.move(0, 0);
  await expect(button).toHaveCSS("color", colour);
  await expect(button).toHaveCSS("border-top-color", colour);
  await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

/** The bar, word for word, for a ticket marked as spam just now, in London's time zone. suspended: what it says of its customer. Returns the date it gives. */
async function expectSpamBar(page: Page, number: number, suspended = ", and Tom Baker is suspended") {
  await expect(bar(page)).toContainText(`Ticket #${number} marked as spam and deleted${suspended}.`);
  const goneAt = new Date((await bar(page).locator("time").getAttribute("datetime"))!);
  const inThirtyDays = Date.now() + 30 * 24 * 60 * 60 * 1000;
  expect(Math.abs(goneAt.getTime() - inThirtyDays)).toBeLessThan(2 * 60 * 1000);
  const written = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(goneAt);
  await expect(bar(page)).toHaveText(`Ticket #${number} marked as spam and deleted${suspended}. It's deleted for good in 30 days, on ${written}.Undo`);
  return written;
}

const box = async (element: Locator) => (await element.boundingBox())!;

test("Held is the last choice in Status, and says when nothing is held", { tag: "@TC-1601" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  await startHelpdesk(page, browser);
  await statusButton(page).click();
  const menu = page.getByRole("menu", { name: "Status" });
  await expect(menu.getByRole("menuitemradio")).toHaveText(["All statuses", "New", "Open", "Pending", "On-hold", "Solved", "Deleted tickets", "Held"]);
  await expect(menu.getByRole("menuitemradio", { name: "All statuses" })).toBeChecked();
  await expect(menu.locator("> li").nth(6)).toHaveRole("separator"); // between Solved and Deleted tickets
  await menu.getByRole("menuitemradio", { name: "Held" }).click();
  await expect(page).toHaveURL(/\/inbox\?status=held$/);
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(inbox(page).getByRole("button", { name: /^Sort: / })).toHaveCount(0);
  await expect(inbox(page).getByText("Nothing is held.")).toBeVisible();
  await expect(noMessageOpen(page)).toContainText("No message open.Choose one from the list.");
  await inbox(page).getByRole("link", { name: "Show all statuses" }).click();
  await expect(statusButton(page)).toHaveText("Status: All");
  await expect(rows(page)).toHaveText([new RegExp(`^${sampleSubject}`)]);
});

test("a request that isn't confirmed waits in Held, where the owner can read all of it", { tag: ["@TC-1602", "@TC-1603", "@TC-1604", "@TC-1605", "@TC-1606", "@TC-1607", "@TC-1608"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  const ana = `ana-${tom}`;
  const long = "Question about the blue kettle with the glass lid that I bought for my sister in November";
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Where is my parcel", message: "It was due on Monday.\nIs it lost?" });
  await sendUnconfirmed(outside, subdomain, { email: ana, name: "Ana Diaz", subject: "Cheap watches" });
  await sendUnconfirmed(outside, subdomain, { email: ana, name: "Ana Diaz", subject: long });

  // Not in the inbox, but in Held, the newest first: each with who sent it, why it is held, its days left and its two buttons.
  await page.reload();
  await expect(rows(page)).toHaveText([new RegExp(`^${sampleSubject}`)]);
  await chooseStatus(page, "Held");
  const row = (subject: string, sender: string) =>
    new RegExp(`^${subject}${time}${sender}Waiting for the sender to confirmDeleted for good in 7 daysMake a ticketDelete$`);
  await expect(rows(page)).toHaveText([row(long, `Ana Diaz · ${ana}`), row("Cheap watches", `Ana Diaz · ${ana}`), row("Where is my parcel", `Tom Baker · ${tom}`)]);
  await expect(inbox(page).getByText("1–3 of 3")).toBeVisible();
  const parcel = rowOf(page, "Where is my parcel");
  await expectOutlined(parcel.getByRole("button", { name: "Make a ticket" }), colours.violet);
  await expectOutlined(parcel.getByRole("button", { name: "Delete" }), colours.red);
  expect((await box(parcel.getByRole("button", { name: "Delete" }))).height).toBe(32);
  await parcel.getByRole("button", { name: "Make a ticket" }).hover();
  await expect(parcel.getByRole("button", { name: "Make a ticket" })).toHaveCSS("color", darkerViolet);
  await parcel.getByRole("button", { name: "Delete" }).hover();
  await expect(parcel.getByRole("button", { name: "Delete" })).toHaveCSS("background-color", redFill);

  // A long subject is cut off on its one line, with the time whole beside it.
  const cut = rowOf(page, long).getByText(long);
  await expect(cut).toHaveCSS("text-overflow", "ellipsis");
  expect(await cut.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  const [subject, at, whole] = [await box(cut), await box(rowOf(page, long).locator("time")), await box(rowOf(page, long))];
  expect(at.x).toBeGreaterThanOrEqual(subject.x + subject.width);
  expect(at.x + at.width).toBeLessThanOrEqual(whole.x + whole.width);

  // Choosing one opens the whole message, with nothing to reply in and no customer beside it.
  await open(page, "Where is my parcel");
  await expect(parcel.getByRole("link")).toHaveAttribute("aria-current", "page");
  const message = pane(page, "Where is my parcel");
  await expect(message.getByText(new RegExp(`^Held · ${time}$`))).toBeVisible();
  await expect(message.getByText(`Tom Baker · ${tom}`)).toBeVisible();
  await expect(message.getByText("Waiting for the sender to confirm · Deleted for good in 7 days")).toBeVisible();
  const words = message.getByText("It was due on Monday.\nIs it lost?");
  await expect(words).toBeVisible();
  expect(await words.innerText()).toBe("It was due on Monday.\nIs it lost?");
  await expect(message.getByText("From the web form", { exact: true })).toBeVisible();
  await expect(message.getByRole("button")).toHaveText(["Delete", "Make a ticket"]);
  await expectOutlined(message.getByRole("button", { name: "Delete" }), colours.red);
  await expect(message.getByRole("button", { name: "Make a ticket" })).toHaveCSS("background-color", colours.violet);
  await expect(parcel).toHaveCSS("background-color", colours.selected);
  await expect(page.getByLabel("Your reply")).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);

  // Reload, Back and Forward keep to it.
  await page.reload();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(statusButton(page)).toHaveText("Status: Held");
  await open(page, "Cheap watches");
  await page.goBack();
  await expect(title(page)).toHaveText("Where is my parcel");
  await page.goForward();
  await expect(title(page)).toHaveText("Cheap watches");

  // A search looks in tickets and customers, not here, and leaves the message open.
  await searchBox(page).fill("watches");
  await expect(inbox(page).getByText('No tickets or customers match "watches".')).toBeVisible();
  await expect(title(page)).toHaveText("Cheap watches");
  await inbox(page).getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(rows(page)).toHaveCount(3);

  // The whole of a long subject is above its message.
  await open(page, long);
  expect(await title(page).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});

test("a held message is made a ticket once, and its sender gets a receipt", { tag: ["@TC-1609", "@TC-1610", "@TC-1611", "@TC-1612", "@TC-1613"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  const link = await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Where is my parcel" });
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Blue kettle" });
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Parcel for Ana" });
  await openHere(page, "/inbox?status=held");

  // Above the message: the ticket opens beside the list, which no longer has it.
  await open(page, "Where is my parcel");
  await expectBusy(page, "/inbox/held/", () => pane(page, "Where is my parcel").getByRole("button", { name: "Make a ticket" }).click(), "Making ticket");
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held$/);
  const ticket = pane(page, "Where is my parcel");
  await expect(ticket.getByText(/^#2 · created .+ from the web form$/)).toBeVisible();
  await expect(ticket.getByLabel("Status", { exact: true })).toHaveValue("new");
  await expect(ticket.getByLabel("Priority")).toHaveValue("normal");
  await expect(ticket.getByLabel("Assignee").locator("option:checked")).toHaveText("Unassigned");
  await expect(lines(page)).toHaveCount(3);
  await expect(lines(page).nth(0)).toContainText("Please help.");
  await expect(lines(page).nth(1)).toHaveText(new RegExp(`^Tom Baker created the ticket from the web form · ${time}$`));
  await expect(lines(page).nth(2)).toHaveText(new RegExp(`^Priya Shah made the ticket from a held message · ${time}$`));
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(rows(page)).toHaveText([/^Parcel for Ana/, /^Blue kettle/]);

  // Tom gets one receipt, and his own link then says that it was sent.
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(4);
  const receipt = (await emailsTo(tom)).at(-1)!;
  expect(receipt.subject).toBe("Where is my parcel [#2]");
  expect(receipt.text).toContain("We've got your request and we'll reply by email.");
  expect(receipt.text).toContain("Your reference is #2. To add anything, reply to this email.");
  await outside.goto(link);
  await expect(title(outside)).toHaveText("Request sent");
  await expect(outside.getByText("This request was already sent. Its reference is #2.")).toBeVisible();

  // On a row, two quick presses make one ticket.
  await rowOf(page, "Blue kettle").getByRole("button", { name: "Make a ticket" }).dblclick();
  await expect(title(page)).toHaveText("Blue kettle");
  await expect(pane(page, "Blue kettle").getByText(/^#3 · created/)).toBeVisible();
  await expect(rows(page)).toHaveText([/^Parcel for Ana/]);

  // With a search on, the search stays, and clearing it leads back to Held.
  await open(page, "Parcel for Ana");
  await searchBox(page).fill("parcel");
  await expect(page).toHaveURL(/\/inbox\/held\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await expect(inbox(page).getByRole("link", { name: /^Where is my parcel/ })).toBeVisible();
  await pane(page, "Parcel for Ana").getByRole("button", { name: "Make a ticket" }).click();
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held&q=parcel$/);
  await expect(pane(page, "Parcel for Ana").getByText(/^#4 · created/)).toBeVisible();
  await expect(searchBox(page)).toHaveValue("parcel");
  await expect(inbox(page).getByRole("link", { name: /^Parcel for Ana/ })).toBeVisible();
  await inbox(page).getByRole("search").getByRole("button", { name: "Clear search" }).click();
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(inbox(page).getByText("Nothing is held.")).toBeVisible();
  await expect(title(page)).toHaveText("Parcel for Ana");

  await chooseStatus(page, "All statuses", "All");
  await expect(rows(page)).toHaveText([/^Parcel for Ana/, /^Blue kettle/, /^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);
});

test("a held message is deleted at once and for good", { tag: ["@TC-1614", "@TC-1615", "@TC-1616"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(60_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Broken lid" });
  const link = await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Cheap watches" });
  await newTicket(page, tom, "Where is my parcel");
  // The ticket stays open, beside the Held list.
  await openHere(page, `${new URL(page.url()).pathname}?status=held`);
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(title(page)).toHaveText("Where is my parcel");

  // On a row: no question and no Undo, and the open ticket stays.
  await expectBusy(page, "/inbox/", () => rowOf(page, "Cheap watches").getByRole("button", { name: "Delete" }).click(), "Deleting");
  await expect(rows(page)).toHaveText([/^Broken lid/]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await expect(title(page)).toHaveText("Where is my parcel");

  // The sender's link no longer works, and makes no ticket.
  await outside.goto(link);
  await expect(title(outside)).toHaveText("This link no longer works");
  await expect(outside.getByText("Send your request again.")).toBeVisible();
  await outside.getByRole("link", { name: "Contact us" }).click();
  await expect(outside).toHaveURL(/\/contact$/);

  // Above the open message: back to the list, and Back doesn't bring it back.
  await open(page, "Broken lid");
  await pane(page, "Broken lid").getByRole("button", { name: "Delete" }).click();
  await expect(noMessageOpen(page)).toContainText("No message open.Choose one from the list.");
  await expect(inbox(page).getByText("Nothing is held.")).toBeVisible();
  await page.goBack();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(page.getByText("Broken lid").filter({ visible: true })).toHaveCount(0);
  await openHere(page, "/inbox");
  await expect(rows(page)).toHaveText([/^Where is my parcel/, new RegExp(`^${sampleSubject}`)]);
});

test("a held message that was confirmed or deleted meanwhile opens its ticket, or leaves the list", { tag: ["@TC-1617", "@TC-1618", "@TC-1619", "@TC-1620"] }, async ({ page, context, browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  const links: Record<string, string> = {};
  // From two people: one address gets at most 3 confirm emails a day.
  for (const subject of ["Refund for order 1042", "Do you sell lamps"]) links[subject] = await sendUnconfirmed(outside, subdomain, { email: tom, subject });
  for (const subject of ["Spare part", "Old news"]) await sendUnconfirmed(outside, subdomain, { email: `ana-${tom}`, name: "Ana Diaz", subject });
  await openHere(page, "/inbox?status=held");
  /** Tom opens the link in his email, which makes ticket #number. */
  const confirm = async (subject: string, number: number) => {
    await outside.goto(links[subject]);
    await expect(outside.getByText(new RegExp(`^Your reference is #${number}\\.`))).toBeVisible();
  };
  const expectConfirmedTicket = async (subject: string, number: number) => {
    await expect(pane(page, subject).getByText(new RegExp(`^#${number} · created .+ from the web form$`))).toBeVisible();
    await expect(lines(page)).toHaveCount(2);
    await expect(lines(page).last()).toContainText("Tom Baker created the ticket from the web form");
  };

  // Delete, above a message that Tom has just confirmed, opens his ticket and deletes nothing.
  await open(page, "Refund for order 1042");
  await confirm("Refund for order 1042", 2);
  await pane(page, "Refund for order 1042").getByRole("button", { name: "Delete" }).click();
  await expectConfirmedTicket("Refund for order 1042", 2);

  // Make a ticket makes no second one.
  await confirm("Do you sell lamps", 3);
  await rowOf(page, "Do you sell lamps").getByRole("button", { name: "Make a ticket" }).click();
  await expectConfirmedTicket("Do you sell lamps", 3);

  // The address of a message that was made a ticket opens the ticket.
  await open(page, "Spare part");
  const address = page.url();
  await pane(page, "Spare part").getByRole("button", { name: "Make a ticket" }).click();
  await expect(pane(page, "Spare part").getByText(/^#4 · created/)).toBeVisible();
  await page.goto(address);
  await expect(page).toHaveURL(/\/inbox\/[0-9a-f-]{36}\?status=held$/);
  await expect(pane(page, "Spare part").getByText(/^#4 · created/)).toBeVisible();
  await expect(statusButton(page)).toHaveText("Status: Held");

  // One that another tab deleted just goes.
  await open(page, "Old news");
  const secondTab = await context.newPage();
  await secondTab.goto(page.url());
  await expect(title(secondTab)).toHaveText("Old news");
  await pane(page, "Old news").getByRole("button", { name: "Delete" }).click();
  await expect(noMessageOpen(page)).toBeVisible();
  await pane(secondTab, "Old news").getByRole("button", { name: "Make a ticket" }).click();
  await expect(noMessageOpen(secondTab)).toContainText("No message open.Choose one from the list.");
  await expect(inbox(secondTab).getByText("Nothing is held.")).toBeVisible();
  await openHere(page, "/inbox");
  await expect(rows(page)).toHaveText([/^Spare part/, /^Do you sell lamps/, /^Refund for order 1042/, new RegExp(`^${sampleSubject}`)]);
});

test("a held message's address shows nothing to someone signed out or in another helpdesk", { tag: ["@TC-1621", "@TC-1622"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { email, tom, subdomain, outside } = await startHelpdesk(page, browser);
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Private question", message: "Please keep this to yourself." });
  await openHere(page, "/inbox?status=held");
  await open(page, "Private question");
  const address = page.url();

  await outside.goto(address);
  await expect(outside).toHaveURL(/\/sign-in/);
  await expect(title(outside)).toHaveText("Sign in");
  await expect(outside.getByRole("main")).not.toContainText(new RegExp(`private|yourself|Tom Baker|${tom}`, "i"));
  await signIn(outside, email);
  await expect(statusButton(outside)).toBeVisible();

  const { page: elsewhere, subdomain: other } = await anotherOwner(browser);
  await elsewhere.goto(`${site(other)}${new URL(address).pathname}?status=held`);
  await expect(elsewhere).toHaveURL(/\/inbox\?status=held$/);
  await expect(inbox(elsewhere).getByText("Nothing is held.")).toBeVisible();
  await expect(noMessageOpen(elsewhere)).toBeVisible();
  await expect(elsewhere.getByText("Private question")).toHaveCount(0);
});

test("the owner suspends a customer, whose replies are then saved but not emailed, and lifts it", { tag: ["@TC-1623", "@TC-1624", "@TC-1625", "@TC-1626", "@TC-1627", "@TC-1628", "@TC-1629", "@TC-1637", "@TC-1638"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  // Tom writes himself: only then can he be asked for his details.
  await outside.goto(await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Where is my parcel" }));
  await expect(title(outside)).toHaveText("Request sent");
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(2); // the link and the receipt
  await openHere(page, "/inbox");
  await open(page, "Where is my parcel");
  await expect(suspendedPill(panel(page))).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Ask for details" })).toBeVisible();

  // Suspend customer, in red, is on the line of "Customer since", at its right.
  await openTom(page);
  const customer = pane(page, "Tom Baker");
  await expectOutlined(suspendButton(page), colours.red);
  const [since, button] = [await box(customer.getByText(/^Customer since \d{1,2} [A-Z][a-z]+$/)), await box(suspendButton(page))];
  const whole = await box(customer);
  expect(button.x).toBeGreaterThan(since.x + since.width);
  expect(whole.x + whole.width - (button.x + button.width)).toBeLessThan(48); // the pane's edge and its scroll bar
  expect(Math.abs(button.y + button.height / 2 - (since.y + since.height / 2))).toBeLessThan(3);
  await expect(suspendedPill(customer)).toHaveCount(0);

  // One press, and no question: the pill beside the name and in the list, and the box in the place of the button.
  await expectBusy(page, "/customers/", () => suspendButton(page).click(), "Suspending");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(suspensionBox(page)).toHaveText(`${isSuspended}Lift suspension`);
  await expect(suspensionBox(page)).toBeFocused();
  await expect(suspendButton(page)).toHaveCount(0);
  await expect(customer.getByRole("button", { name: "Ask for details" })).toHaveCount(0);
  await expect(suspendedPill(customer)).toHaveCSS("color", "rgb(153, 27, 27)");
  await expect(suspendedPill(customer).locator("svg")).toBeVisible();
  await expect(suspensionBox(page)).toHaveCSS("border-top-color", colours.fieldEdge);
  await expectOutlined(liftButton(page), colours.violet);
  const list = customersList(page);
  for (const again of [false, true]) {
    if (again) await page.reload();
    await expect(suspendedPill(list.getByRole("link", { name: /Tom Baker/ }))).toBeVisible();
    await expect(suspendedPill(list)).toHaveCount(1);
  }

  // The sample customer can't be suspended.
  await list.getByRole("link", { name: /Sample customer/ }).click();
  await expect(title(page)).toHaveText("Sample customer");
  await expect(page.getByRole("button", { name: "Suspend customer" })).toHaveCount(0);

  // Their ticket is as it was, but for the pill in the panel.
  await openHere(page, "/inbox");
  await open(page, "Where is my parcel");
  const ticket = pane(page, "Where is my parcel");
  const status = ticket.getByLabel("Status", { exact: true });
  await expect(suspendedPill(panel(page))).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Ask for details" })).toHaveCount(0);
  await expect(status).toHaveValue("new");
  await expect(lines(page)).toHaveCount(2);

  // The warning, on a reply but not on a note.
  const warning = ticket.getByText("Tom Baker is suspended, so this reply won't be emailed.");
  await expect(warning).toBeVisible();
  await expect(warning).toHaveCSS("color", colours.red);
  await ticket.getByRole("radio", { name: "Internal note" }).check();
  await expect(warning).toHaveCount(0);
  await ticket.getByRole("radio", { name: "Reply" }).check();
  await expect(warning).toBeVisible();

  // A reply is saved with its status, and nothing is emailed.
  const before = (await emailsTo(tom)).length;
  const notEmailed = "Not emailed: the customer was suspended";
  await ticket.getByLabel("Your reply").fill("It's on its way.");
  await ticket.getByLabel("Then set status to").selectOption("Solved");
  await ticket.getByRole("button", { name: "Send reply" }).click();
  await expect(toastsOn(page)).toContainText(notEmailed);
  await expect(lines(page)).toHaveCount(4);
  const reply = lines(page).nth(2);
  await expect(reply).toContainText("It's on its way.");
  // The crossed-out envelope is beside the reply's time, and again in the grey line under it.
  const [crossedEnvelope, tick] = ['svg path[d$="M3 3l18 18"]', 'svg path[d*="M8 12.5l2.8 2.8"]'];
  await expect(reply.getByRole("button", { name: notEmailed }).locator(crossedEnvelope)).toBeVisible();
  await expect(reply.getByRole("paragraph").filter({ hasText: notEmailed }).locator(crossedEnvelope)).toBeVisible();
  await expect(reply.getByRole("paragraph").filter({ hasText: notEmailed })).toHaveCSS("color", colours.grey);
  await expect(lines(page).nth(3)).toContainText("Priya Shah changed status from New to Solved");
  await expect(status).toHaveValue("solved");
  await expect(ticket.getByRole("button", { name: "Send again" })).toHaveCount(0);
  expect(await emailsTo(tom)).toHaveLength(before);

  // Lifted: the pill and the box go, and the page says so, once.
  await openTom(page);
  await expectBusy(page, "/customers/", () => liftButton(page).click(), "Lifting suspension");
  await expect(suspensionBox(page)).toHaveText("Suspension lifted.");
  await expect(suspensionBox(page)).toHaveCSS("color", colours.green);
  await expect(suspensionBox(page)).toHaveCSS("border-top-color", colours.green);
  await expect(suspendButton(page)).toBeVisible();
  await expect(suspendedPill(customer)).toHaveCount(0);
  await expect(suspendedPill(list)).toHaveCount(0);
  await list.getByRole("link", { name: /Sample customer/ }).click();
  await expect(title(page)).toHaveText("Sample customer");
  await list.getByRole("link", { name: /Tom Baker/ }).click();
  await expect(suspendButton(page)).toBeVisible();
  await expect(customer.getByText("Suspension lifted.")).toHaveCount(0);

  // The reply can now be sent. All statuses leaves out Solved.
  await openHere(page, "/inbox?status=solved");
  await open(page, "Where is my parcel");
  await expect(warning).toHaveCount(0);
  await expect(reply).toContainText(notEmailed);
  await reply.getByRole("button", { name: "Send again" }).click();
  await expect(toastsOn(page)).toContainText(`Emailed to ${tom}`);
  await expect(reply.getByRole("button", { name: `Emailed to ${tom}` }).locator(tick)).toBeVisible();
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(before + 1);
  expect((await emailsTo(tom)).at(-1)!.text).toMatch(/^It's on its way\./);
});

// What a suspended customer sends (#186) waits in Held, and nothing tells them.
test("a suspended customer's email, reply and form request are held, and lifting the suspension lets them through", { tag: ["@TC-1630", "@TC-1631", "@TC-1632", "@TC-1633", "@TC-1634", "@TC-1635", "@TC-1636"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { tom, subdomain, address, outside } = await startHelpdesk(page, browser);
  const from = `Tom Baker <${tom}>`;
  const subjectsToTom = async () => (await emailsTo(tom)).map((mail) => mail.subject);

  // Tom's ticket, Solved, and a request whose link he hasn't opened when he is suspended.
  await expect(await sendIn(outside, address, { from, subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(subjectsToTom).toEqual(["Re: Where is my parcel [#2]"]);
  const link = await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Before" });
  await openHere(page, "/inbox");
  await open(page, "Where is my parcel");
  const status = pane(page, "Where is my parcel").getByLabel("Status", { exact: true });
  await status.selectOption("Solved");
  await expect(lines(page).last()).toContainText("changed status from New to Solved");
  await openTom(page);
  await suspend(page);

  // Everything he sends looks sent to him.
  for (let opening = 1; opening <= 2; opening++) {
    await outside.goto(link);
    await expect(title(outside)).toHaveText("Request sent");
    await expect(outside.getByText(`We'll reply by email to ${tom}.`)).toBeVisible();
    await expect(outside.getByText("reference")).toHaveCount(0);
    await expect(outside.getByRole("heading", { name: "One more thing" })).toHaveCount(0);
  }
  await sendForm(outside, subdomain, { email: tom, subject: "Wrong colour" });
  const heldNow = "Held in Smoke Test Co: From a suspended customer. Nothing was sent.";
  await expect(await sendIn(outside, address, { from, subject: "Cheap kettles", message: "Do you sell them?" })).toHaveText(heldNow);
  await expect(await sendIn(outside, address, { from, subject: "Any news", message: "Any news on my parcel?", inReplyTo: "2" })).toHaveText(heldNow);

  // All four wait in Held, and the ticket is as it was. All statuses leaves out Solved.
  await openHere(page, "/inbox?status=solved");
  await open(page, "Where is my parcel");
  await expect(status).toHaveValue("solved");
  await expect(lines(page)).toHaveCount(3);
  await openHere(page, "/inbox?status=held");
  await expect(rows(page)).toHaveCount(4);
  for (const subject of ["Before", "Wrong colour", "Cheap kettles", "Any news"]) {
    await expect(rowOf(page, subject)).toContainText("From a suspended customerDeleted for good in 14 days");
  }
  await open(page, "Cheap kettles");
  await expect(pane(page, "Cheap kettles").getByText("Do you sell them?")).toBeVisible();
  await expect(pane(page, "Cheap kettles").getByText("By email", { exact: true })).toBeVisible();

  // Make a ticket lets one through, and he stays suspended. The ticket has the time the email came in; Priya's line is from now.
  const timeOf = (within: Locator) => within.locator("time").getAttribute("datetime");
  const cameIn = await timeOf(pane(page, "Cheap kettles").getByText(/^Held · /));
  await rowOf(page, "Cheap kettles").getByRole("button", { name: "Make a ticket" }).click();
  await expect(pane(page, "Cheap kettles").getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(lines(page).last()).toContainText("Priya Shah made the ticket from a held message");
  expect(await Promise.all([0, 1].map((line) => timeOf(lines(page).nth(line))))).toEqual([cameIn, cameIn]);
  expect(Date.parse((await timeOf(lines(page).nth(2)))!)).toBeGreaterThan(Date.parse(cameIn!));
  await expect(rows(page)).toHaveCount(3);
  await expect(suspendedPill(panel(page))).toBeVisible();
  expect(await subjectsToTom()).toHaveLength(2);

  // Lifting lets the rest through: the requests' receipts go, and the reply is on its ticket, which is open again.
  await openTom(page);
  await liftButton(page).click();
  await expect(suspensionBox(page)).toHaveText("Suspension lifted. 3 held messages from Tom Baker are now tickets.");
  await expect.poll(async () => (await subjectsToTom()).slice(2).sort()).toEqual(["Before [#4]", "Wrong colour [#5]"]);
  await openHere(page, "/inbox?status=held");
  await expect(inbox(page).getByText("Nothing is held.")).toBeVisible();
  await openHere(page, "/inbox");
  await expect(rowOf(page, "Before")).toBeVisible();
  await open(page, "Where is my parcel");
  await expect(status).toHaveValue("open");
  await expect(lines(page)).toHaveCount(5);
  await expect(lines(page).nth(3)).toContainText("Any news on my parcel?");
  await expect(lines(page).nth(4)).toContainText("Tom Baker replied, so status changed from Solved to Open");
});

test("lifting a suspension says when one held message became a ticket", { tag: "@TC-1639" }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  await newTicket(page, tom, "Where is my parcel");
  await openTom(page);
  await suspend(page);
  await sendForm(outside, subdomain, { email: tom, subject: "Gift card" });
  await liftButton(page).click();
  await expect(suspensionBox(page)).toHaveText("Suspension lifted. 1 held message from Tom Baker is now a ticket.");
});

test("an owner marks a ticket as spam, undoes it, and restores one from Deleted tickets", { tag: ["@TC-1640", "@TC-1641", "@TC-1642", "@TC-1643", "@TC-1644", "@TC-1645", "@TC-1646", "@TC-1647"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, address, outside } = await startHelpdesk(page, browser);

  // Not on the sample ticket.
  await open(page, sampleSubject);
  await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
  await expect(spamButton(page)).toHaveCount(0);

  await newTicket(page, tom, "Gift card");
  await newTicket(page, tom, "Cheap watches");
  const suspended = suspendedPill(panel(page));

  // Between Edit and Delete, in red, with a light red fill under the pointer.
  const buttons = pane(page, "Cheap watches").getByRole("button");
  for (const [place, name] of ["Edit", "Mark as spam", "Delete"].entries()) await expect(buttons.nth(place)).toHaveText(name);
  await expectOutlined(spamButton(page), colours.red);
  await spamButton(page).hover();
  await expect(spamButton(page)).toHaveCSS("background-color", redFill);

  // One press, and no question: the ticket goes, its customer is suspended, and their other ticket stays.
  await expectBusy(page, "/inbox/", () => spamButton(page).click(), "Marking as spam");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectSpamBar(page, 3);
  await expect(bar(page)).toBeFocused();
  await expect(page.getByRole("region", { name: "No ticket open" })).toContainText("No ticket open.Choose one from the list.");
  await expect(rows(page)).toHaveText([/^Gift card/, new RegExp(`^${sampleSubject}`)]);
  await page.reload();
  await expectSpamBar(page, 3);
  await open(page, "Gift card");
  await expect(suspended).toBeVisible();
  await page.goBack();
  await expectSpamBar(page, 3);

  // What Tom sends next is held. Undo takes both back, and lets that through without a word.
  await expect(await sendIn(outside, address, { from: `Tom Baker <${tom}>`, subject: "Refund please" })).toHaveText("Held in Smoke Test Co: From a suspended customer. Nothing was sent.");
  await expectBusy(page, "/inbox/", () => undo(page).click(), "Restoring");
  await expect(title(page)).toHaveText("Cheap watches");
  await expect(lines(page).nth(-2)).toHaveText(new RegExp(`^Priya Shah marked the ticket as spam · ${time}$`));
  await expect(lines(page).last()).toHaveText(new RegExp(`^Priya Shah restored the ticket · ${time}$`));
  await expect(suspended).toHaveCount(0);
  await expect(rowOf(page, "Refund please")).toBeVisible();
  await expect(page.getByText(/Suspension lifted|held message/)).toHaveCount(0);

  // Deleted tickets says that it was spam; restoring it from there leaves the customer suspended.
  await spamButton(page).click();
  const goneAt = await expectSpamBar(page, 3);
  await chooseStatus(page, "Deleted tickets", "Deleted");
  await expect(rows(page)).toHaveText([`Cheap watches#3 · Tom Baker · Marked as spamDeleted for good on ${goneAt}Restore`]);
  await rows(page).getByRole("button", { name: "Restore" }).click();
  await expect(title(page)).toHaveText("Cheap watches");
  await expect(lines(page).last()).toContainText("Priya Shah restored the ticket");
  await expect(suspended).toBeVisible();

  // Suspended already: the bar doesn't say so, and Undo leaves them suspended.
  await spamButton(page).click();
  await expectSpamBar(page, 3, "");
  await undo(page).click();
  await expect(title(page)).toHaveText("Cheap watches");
  await expect(suspended).toBeVisible();
});

// Held emails (#150): what a machine or the business itself sends waits in Held, and nothing is sent back.
test("automatic replies, failure notices, staff mail and a loop are held, and one let through joins its ticket", { tag: ["@TC-1658", "@TC-1659", "@TC-1660", "@TC-1661", "@TC-1662", "@TC-1665", "@TC-1666", "@TC-1667"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(120_000);
  const { email, tom, address, outside } = await startHelpdesk(page, browser);
  const loop = `loop-${tom}`;
  const countTo = async (to: string) => (await emailsTo(to)).length;
  await expect(await sendIn(outside, address, { from: `Tom Baker <${tom}>`, subject: "Where is my parcel" })).toContainText("Ticket #2 made");
  await expect.poll(() => countTo(tom)).toBe(1);

  // Priya replies, which leaves the ticket Pending.
  await page.reload();
  await open(page, "Where is my parcel");
  const parcel = pane(page, "Where is my parcel");
  await parcel.getByLabel("Your reply").fill("Is this the right address?");
  await parcel.getByRole("button", { name: "Send reply" }).click();
  await expect(lines(page).nth(2)).toContainText(`Emailed to ${tom}`);
  await expect(lines(page)).toHaveCount(4);
  const [sentToTom, sentToPriya] = [await countTo(tom), await countTo(email)];

  // An out-of-office answer, delivered twice, a failure notice, Priya's own email and one from the helpdesk's address are held.
  const heldFor = (reason: string) => `Held in Smoke Test Co: ${reason}. Nothing was sent.`;
  const away = { from: `Tom Baker <${tom}>`, subject: "Out of office", message: "I am away until Monday.", inReplyTo: "2", kind: "Automatic reply" };
  await expect(await sendIn(outside, address, away)).toHaveText(heldFor("Automatic reply"));
  await outside.getByRole("button", { name: "Send", exact: true }).click();
  await expect(outside.getByRole("status")).toHaveText("Already held in Smoke Test Co from this email: Automatic reply. Nothing new was held or sent.");
  await expect(await sendIn(outside, address, { from: "Mail Delivery <mailer-daemon@example.com>", subject: "Undelivered mail", kind: "Delivery failure notice" })).toHaveText(heldFor("Delivery failure notice"));
  await expect(await sendIn(outside, address, { from: email, subject: "A note to myself" })).toHaveText(heldFor("From a staff member"));
  await expect(await sendIn(outside, address, { from: address, subject: "From ourselves" })).toHaveText(heldFor("From one of your own addresses"));

  // The ticket has nothing new; the four wait in Held, the newest first.
  await page.reload();
  await expect(lines(page)).toHaveCount(4);
  await expect(parcel.getByLabel("Status", { exact: true })).toHaveValue("pending");
  await chooseStatus(page, "Held");
  const row = (subject: string, sender: string, reason: string) => new RegExp(`^${subject}${time}${sender}${reason}Deleted for good in 14 daysMake a ticketDelete$`);
  await expect(rows(page)).toHaveText([
    row("From ourselves", address, "From one of your own addresses"),
    row("A note to myself", email, "From a staff member"),
    row("Undelivered mail", "Mail Delivery · mailer-daemon@example.com", "Delivery failure notice"),
    row("Out of office", `Tom Baker · ${tom}`, "Automatic reply"),
  ]);

  // Let through, Tom's joins the ticket it answers and reopens it, with no line about being held.
  await open(page, "Out of office");
  const message = pane(page, "Out of office");
  await expect(message.getByText("Automatic reply · Deleted for good in 14 days")).toBeVisible();
  await expect(message.getByText("I am away until Monday.")).toBeVisible();
  await expect(message.getByText("By email", { exact: true })).toBeVisible();
  const cameIn = await message.getByText(/^Held · /).locator("time").getAttribute("datetime");
  await message.getByRole("button", { name: "Make a ticket" }).click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(lines(page)).toHaveCount(6);
  await expect(lines(page).nth(4)).toContainText("I am away until Monday.");
  await expect(lines(page).nth(4).locator("time")).toHaveAttribute("datetime", cameIn!);
  await expect(lines(page).nth(5)).toContainText("Tom Baker replied, so status changed from Pending to Open");

  // Priya's own becomes a ticket of its own, which says who made it.
  await rowOf(page, "A note to myself").getByRole("button", { name: "Make a ticket" }).click();
  await expect(pane(page, "A note to myself").getByText(/^#3 · created .+ by email$/)).toBeVisible();
  await expect(lines(page)).toHaveCount(3);
  await expect(lines(page).nth(2)).toContainText("Priya Shah made the ticket from a held message");
  await expect(rows(page)).toHaveCount(2);

  // The 21st email from one sender within the hour is held.
  for (let number = 4; number <= 23; number++) {
    await expect(await sendIn(outside, address, { from: `Loop <${loop}>`, subject: "Loop" })).toHaveText(`Ticket #${number} made in Smoke Test Co. Its receipt is being sent.`);
  }
  await expect(await sendIn(outside, address, { from: `Loop <${loop}>`, subject: "Loop" })).toHaveText(heldFor("Too many emails from this sender"));
  await openHere(page, "/inbox?status=held");
  await expect(rows(page).first()).toHaveText(row("Loop", `Loop · ${loop}`, "Too many emails from this sender"));
  // The 20 receipts are the last emails: nothing went to anyone whose email was held.
  await expect.poll(() => countTo(loop)).toBe(20);
  expect([await countTo(tom), await countTo(email), await countTo("mailer-daemon@example.com")]).toEqual([sentToTom, sentToPriya, 0]);
});

test("held messages, suspending and spam work with the keyboard alone", { tag: ["@TC-1648", "@TC-1649", "@TC-1650"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "First" });
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Second" });
  await newTicket(page, tom, "Where is my parcel");
  const ticketAddress = page.url();

  // The row, then its two buttons. After Delete, Tab goes on in the list, not from the top of the page.
  await openHere(page, "/inbox?status=held");
  const row = rowOf(page, "Second");
  await tabTo(row.getByRole("link"));
  await expectOneFocusOutline(page);
  for (const name of ["Make a ticket", "Delete"]) {
    await page.keyboard.press("Tab");
    await expect(row.getByRole("button", { name })).toBeFocused();
    await expectOneFocusOutline(page);
  }
  await page.keyboard.press("Space");
  await expect(row).toHaveCount(0);
  await expect(inbox(page).getByRole("group", { name: "Held" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(rowOf(page, "First").getByRole("link")).toBeFocused();
  await expectOneFocusOutline(page);

  // Suspending leads to the box, one Tab from Lift suspension; lifting to its message.
  await page.goto(ticketAddress);
  await openTom(page);
  await tabTo(suspendButton(page));
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(suspensionBox(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(liftButton(page)).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(suspensionBox(page)).toHaveText("Suspension lifted.");
  await expect(suspensionBox(page)).toBeFocused();
  await tabTo(suspendButton(page));

  // Marking as spam leads to the bar, one Tab from Undo; undoing back to the button.
  await page.goto(ticketAddress);
  await tabTo(spamButton(page));
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(undo(page)).toBeFocused();
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(spamButton(page)).toBeFocused();
  await expectOneFocusOutline(page);
});

test("Held, suspending and spam fit a narrow window, and follow dark mode", { tag: ["@TC-1651", "@TC-1652", "@TC-1653"] }, async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(90_000);
  const { tom, subdomain, outside } = await startHelpdesk(page, browser);
  await sendUnconfirmed(outside, subdomain, { email: tom, subject: "Private question" });
  await newTicket(page, tom, "Where is my parcel");
  const ticketAddress = page.url();
  await openTom(page);
  const customerAddress = page.url();
  const back = page.getByRole("link", { name: "Back to inbox" });
  const below = async (lower: Locator, upper: Locator) => expect((await box(lower)).y).toBeGreaterThanOrEqual((await box(upper)).y + (await box(upper)).height);

  // As narrow as a window goes, one pane at a time. The message: the way back, then its two buttons as wide as the page.
  await page.setViewportSize({ width: 320, height: 700 });
  await openHere(page, "/inbox?status=held");
  await expectFits(page);
  await open(page, "Private question");
  await expect(inbox(page)).toHaveCount(0);
  const message = pane(page, "Private question");
  const [make, remove] = ["Make a ticket", "Delete"].map((name) => message.getByRole("button", { name }));
  await below(make, back);
  await below(remove, make);
  await below(title(page), remove);
  for (const button of [make, remove]) {
    expect((await box(button)).height).toBe(44);
    expect((await box(button)).width).toBeGreaterThan(280);
  }
  await expectFits(page);
  await back.click();
  await expect(statusButton(page)).toHaveText("Status: Held");
  await expect(rows(page)).toHaveCount(1);

  // The customer's page, with Lift suspension under the box's words, and the bar with Undo under its words.
  await page.goto(customerAddress);
  await suspend(page);
  await below(liftButton(page), suspensionBox(page).getByRole("paragraph"));
  await expectFits(page);
  await page.getByRole("link", { name: "Customers", exact: true }).first().click();
  await expect(suspendedPill(customersList(page))).toBeVisible();
  await expectFits(page);
  await page.goto(ticketAddress);
  await expect(page.getByText("Tom Baker is suspended, so this reply won't be emailed.")).toBeVisible();
  await expectFits(page);
  await page.goto(customerAddress);
  await liftButton(page).click();
  await expect(suspensionBox(page)).toHaveText("Suspension lifted.");
  await expectFits(page);
  await page.goto(ticketAddress);
  await spamButton(page).click();
  await expectSpamBar(page, 2);
  await below(undo(page), bar(page).getByRole("paragraph"));
  await expectFits(page);
  await undo(page).click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expectFits(page);

  // Dark mode, in a wide window: the list with a message open.
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await openHere(page, "/inbox?status=held");
  await open(page, "Private question");
  await expect(page.locator("body")).toHaveCSS("background-color", darkColours.page);
  await expectNoLightBox(page);
  await expect(title(page)).toHaveCSS("color", darkColours.ink);
  await expect(rows(page).getByText("Private question")).toHaveCSS("color", darkColours.ink);
  await expect(rows(page).getByText(/^Deleted for good/)).toHaveCSS("color", darkColours.grey);
  await expectOutlined(rows(page).getByRole("button", { name: "Make a ticket" }), darkColours.violetText);
  await expectOutlined(remove, darkRed);
  await expect(make).toHaveCSS("background-color", "rgb(124, 58, 237)");

  // The customer's page, suspended and lifted, and the bar.
  await page.goto(customerAddress);
  await suspend(page);
  await expectNoLightBox(page);
  await expect(suspendedPill(pane(page, "Tom Baker"))).toHaveCSS("color", darkRed);
  await expect(suspensionBox(page)).toHaveCSS("color", darkColours.ink);
  await expectOutlined(liftButton(page), darkColours.violetText);
  await liftButton(page).click();
  await expect(suspensionBox(page)).toHaveCSS("color", darkColours.green);
  await expect(suspensionBox(page)).toHaveCSS("border-top-color", darkColours.green);
  await page.goto(ticketAddress);
  await spamButton(page).click();
  await expect(bar(page)).toHaveCSS("color", darkColours.ink);
  await expectOutlined(undo(page), darkColours.violetText);
  await expectNoLightBox(page);
});
