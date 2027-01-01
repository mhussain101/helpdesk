// Emails in (area 15 of the owner's test pack): an email becomes a ticket, or joins the one it answers.
// Held messages, bounces, CCs and files are in receiving-email.spec.ts.
// Each test's @TC-… tag names its case in docs/test-scripts/, the manual script it mirrors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readCapturedEmails } from "../src/lib/captured-emails";
import {
  anotherOwner, colours, customersList, darkColours, expectBadge, expectFits, expectNoLightBox, expectOneFocusOutline, linkFor, longCustomerName, openHere, signUp, tabTo, verify,
} from "./helpers";

const inbox = (page: Page) => page.getByRole("region", { name: "Inbox", exact: true });
const rows = (page: Page) => inbox(page).getByRole("listitem");
/** A ticket in the list, by the line under its subject, such as "#2 · Tom Baker". */
const rowOf = (page: Page, line: string) => rows(page).filter({ hasText: line });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const thread = (page: Page) => page.getByRole("list", { name: "Conversation" }).getByRole("listitem");
const status = (page: Page) => page.getByLabel("Status", { exact: true });
/** How a time is written on a ticket and in the list. */
const time = String.raw`\d{1,2} [A-Z][a-z]{2,3} \d{4}, \d\d:\d\d`;
/** A history line, all of it. */
const line = (words: string) => new RegExp(`^${words} · ${time}$`);
/** What Gmail puts under a reply: the email it answers. */
const quoted = "\n\nOn Thu, 24 Dec 2026 at 10:02, Smoke Test Co Support <smoke@mail.chatnow.help> wrote:\n\n> Is 12 Mill Lane the right address?\n>\n> Smoke Test Co Support";

/** A new owner, Priya Shah of Smoke Test Co, in the inbox of their helpdesk, with only the sample ticket, #1. */
async function startHelpdesk(page: Page) {
  const email = `emails-in-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return `${subdomain}@mail.chatnow.help`;
}

/** An address no other test writes from. */
const customer = (name: string) => `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;

const emailsTo = async (address: string) => (await readCapturedEmails()).filter((m) => m.to === address);

/** /test-email in another browser, which stands in for the mail service: what it sends is handled as a real email. */
async function openMail(browser: Browser, to: string) {
  const mail = await (await browser.newContext()).newPage();
  const outcome = mail.getByRole("status");
  return {
    outcome,
    /** Sends an email in, and checks what the page says became of it. */
    async sendIn(values: { from: string; subject?: string; message?: string; inReplyTo?: string; to?: string }, became: string | RegExp) {
      await mail.goto("/test-email");
      await mail.getByLabel("From").fill(values.from);
      await mail.getByLabel("To", { exact: true }).fill(values.to ?? to);
      await mail.getByLabel("Subject").fill(values.subject ?? "");
      await mail.getByLabel("Message", { exact: true }).fill(values.message ?? "");
      await mail.getByLabel("In reply to ticket #").fill(values.inReplyTo ?? "");
      await mail.getByRole("button", { name: "Send", exact: true }).click();
      await expect(outcome).toHaveText(became);
    },
    /** Delivers the same email once more, with the Message-ID it had. */
    sendAgain: () => mail.getByRole("button", { name: "Send", exact: true }).click(),
    close: () => mail.context().close(),
  };
}

const made = (number: number, workspace = "Smoke Test Co") => `Ticket #${number} made in ${workspace}. Its receipt is being sent.`;
const joined = (number: number) => `Reply added to ticket #${number} in Smoke Test Co. A reply gets no receipt.`;
const dropped = "Dropped: no workspace has that address, or From has no email address. Nothing was made or sent.";

/** Opens a ticket of the list as it is now, and waits until it is the one that is open. */
async function openTicket(page: Page, number: number, from: string) {
  await openHere(page, "/inbox");
  await rowOf(page, `#${number} · ${from}`).getByRole("link").click();
  await expect(page.getByText(new RegExp(`^#${number} · created `))).toBeVisible();
}

/** The message in this line of the conversation is exactly this, with its line breaks. */
const expectMessage = (page: Page, at: number, message: string) => expect(thread(page).nth(at).locator("p").first()).toHaveJSProperty("textContent", message);

test("an email to the built-in address becomes a ticket, and its sender gets one receipt", {
  tag: ["@TC-1501", "@TC-1502", "@TC-1503", "@TC-1504", "@TC-1505", "@TC-1511", "@TC-1512", "@TC-1521"],
}, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const address = await startHelpdesk(page);
  const tom = customer("tom");
  const mail = await openMail(browser, address);
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday.\nIs it lost?" }, made(2));

  // The list, and the ticket: how it came, its status, its message and its history.
  await page.reload();
  await expect(rows(page).first()).toHaveText(new RegExp(`^Where is my parcel${time}#2 · Tom Baker · UnassignedNew$`));
  await expectBadge(rows(page).first(), "New");
  await rows(page).first().getByRole("link").click();
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(page.getByText(/^#2 · created \d{1,2} [A-Z][a-z]{2,3} by email$/)).toBeVisible();
  await expect(status(page)).toHaveValue("new");
  await expect(page.getByLabel("Priority")).toHaveValue("normal");
  await expect(page.getByLabel("Assignee")).toHaveValue("");
  await expect(thread(page)).toHaveCount(2);
  await expect(thread(page).nth(0)).toHaveText(new RegExp(`^Tom Baker${time}It was due on Monday\\.\\s+Is it lost\\?By email$`));
  await expectMessage(page, 0, "It was due on Monday.\nIs it lost?");
  await expect(thread(page).nth(0)).toHaveCSS("background-color", colours.message);
  await expect(thread(page).nth(1)).toHaveText(line("Tom Baker created the ticket by email"));

  // The sender is a customer now.
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  await expect(pane.getByRole("heading", { name: "Tom Baker" })).toBeVisible();
  await expect(pane.getByText(tom, { exact: true })).toBeVisible();
  await expect(pane.getByText("No other tickets")).toBeVisible();
  await openHere(page, "/customers");
  await expect(customersList(page).getByRole("listitem")).toHaveText([/^Sample customer/, new RegExp(`^Tom Baker${tom}`)]);

  // Delivered again it makes nothing, and neither does one to an address nobody has, or from no address.
  await mail.sendAgain();
  await expect(mail.outcome).toHaveText("Ticket #2 in Smoke Test Co was already made from this email. Nothing new was made or sent.");
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Lost", message: "Hello?", to: address.replace("@", "-x@") }, dropped);
  await mail.sendIn({ from: "Tom Baker", subject: "Lost", message: "Hello?" }, dropped);
  await openHere(page, "/inbox");
  await expect(rows(page)).toHaveText([/^Where is my parcel/, /^SAMPLE: /]);

  // So Tom has one receipt, which answers their email.
  await expect.poll(async () => (await emailsTo(tom)).length).toBe(1);
  const [receipt] = await emailsTo(tom);
  expect(receipt).toMatchObject({ from: `Smoke Test Co Support <${address}>`, replyTo: address, subject: "Re: Where is my parcel [#2]" });
  expect(receipt.text).toBe(
    "We've got your request and we'll reply by email.\n\nYour reference is #2. To add anything, reply to this email.\n\nSmoke Test Co Support\n\nPowered by ChatNow: https://chatnow.help",
  );
  await mail.close();
});

test("a customer's next email is another ticket of theirs, under the name you saved, and shows as it was typed", {
  tag: ["@TC-1506", "@TC-1507", "@TC-1508", "@TC-1509"],
}, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const address = await startHelpdesk(page);
  const tom = customer("tom");
  const mail = await openMail(browser, address);
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));
  // Another name, both addresses in capitals, and words that look like HTML.
  const typed = "Do you open on <b>Sunday</b>? See https://example.com/hours. <script>document.title = 'Hacked'</script>";
  await mail.sendIn({ from: `Thomas B <${tom.toUpperCase()}>`, subject: "Opening hours", message: typed, to: address.toUpperCase() }, made(3));

  await page.reload();
  await expect(rows(page)).toHaveText([/^Opening hours.*#3 · Tom Baker/, /^Where is my parcel.*#2 · Tom Baker/, /^SAMPLE: /]);
  await openTicket(page, 3, "Tom Baker");
  await expect(thread(page)).toHaveCount(2);
  await expect(thread(page).nth(0)).toContainText("Tom Baker");
  await expectMessage(page, 0, typed);
  await expect(page).toHaveTitle("Inbox · ChatNow");
  const link = thread(page).nth(0).getByRole("link");
  await expect(link).toHaveText("https://example.com/hours");
  await expect(link).toHaveAttribute("href", "https://example.com/hours");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveCSS("color", colours.violet);
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  await expect(pane.getByRole("link", { name: /Where is my parcel/ })).toBeVisible();
  await expect(page.getByText("Thomas B")).toHaveCount(0);
  await openHere(page, "/customers");
  await expect(customersList(page).getByRole("listitem")).toHaveText([/^Sample customer/, new RegExp(`^Tom Baker${tom}`)]);
  await mail.close();
});

test("an email with gaps still becomes a ticket, and what is too long is cut", {
  tag: ["@TC-1513", "@TC-1514", "@TC-1515", "@TC-1516", "@TC-1517", "@TC-1518", "@TC-1519", "@TC-1520"],
}, async ({ page, browser }) => {
  test.setTimeout(120_000);
  const address = await startHelpdesk(page);
  const mail = await openMail(browser, address);
  const local = `ana.diaz.${Date.now()}`;
  const subject = (length: number) => "Parcel 1042 is late ".repeat(20).slice(0, length - 1) + "!";
  const from = (name: string) => `${name} <${customer("zoe")}>`;
  const cutName = `${longCustomerName.slice(0, 99)}…`;

  await mail.sendIn({ from: `${local}@example.com`, subject: "No name", message: "Hello there" }, made(2));
  const zoe = customer("zoe");
  await mail.sendIn({ from: `Zoe Adams <${zoe}>`, subject: "", message: "Hello there" }, made(3));
  await mail.sendIn({ from: from("Zoe Adams"), subject: "No message", message: "  \n " }, made(4));
  await mail.sendIn({ from: from("Zoe Adams"), subject: subject(250), message: "Hello there" }, made(5));
  await mail.sendIn({ from: from("Zoe Adams"), subject: subject(251), message: "Hello there" }, made(6));
  await mail.sendIn({ from: from(longCustomerName), subject: "Long name", message: "Hello there" }, made(7));
  await mail.sendIn({ from: from(longCustomerName), subject: subject(251), message: "Hello there" }, made(8));
  await mail.sendIn({ from: from("Zoe Adams"), subject: "Long message", message: `${"x".repeat(99_999)}YZ` }, made(9));

  /** The ticket's subject, whose it is, and its message. */
  const expectTicket = async (number: number, name: string, heading: string, message: string) => {
    await openTicket(page, number, name.slice(0, 20));
    await expect(title(page)).toHaveText(heading);
    await expect(thread(page).nth(1)).toHaveText(line(`${name} created the ticket by email`));
    await expectMessage(page, 0, message);
  };
  await expectTicket(2, local, "No name", "Hello there");
  await expectTicket(3, "Zoe Adams", "(No subject)", "Hello there");
  await expect.poll(async () => (await emailsTo(zoe)).map((m) => m.subject)).toEqual(["Re: (No subject) [#3]"]);
  await expectTicket(4, "Zoe Adams", "No message", "(No message)");
  await expectTicket(5, "Zoe Adams", subject(250), "Hello there");
  await expectTicket(6, "Zoe Adams", `${subject(251).slice(0, 249)}…`, `${subject(251)}\n\nHello there`);
  await expectTicket(7, cutName, "Long name", `${longCustomerName}\n\nHello there`);
  await expectTicket(8, cutName, `${subject(251).slice(0, 249)}…`, `${subject(251)}\n${longCustomerName}\n\nHello there`);
  await expectTicket(9, "Zoe Adams", "Long message", `${"x".repeat(99_999)}Y\n\nThis email was cut at 100,000 characters.`);
  await mail.close();
});

test("an email to two helpdesks is a ticket in each, and a reply never joins the other one's", { tag: ["@TC-1510", "@TC-1547"] }, async ({ page, browser }) => {
  test.setTimeout(120_000);
  const address = await startHelpdesk(page);
  const other = await anotherOwner(browser);
  const theirs = `${other.subdomain}@mail.chatnow.help`;
  const tom = customer("tom");
  const mail = await openMail(browser, address);
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday.", to: `${address}, ${theirs}` }, new RegExp(`^${made(2)}\\s*${made(2)}$`));
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Refund", message: "Please refund me." }, made(3));

  // #3 is only in the first helpdesk: to the other one its number says nothing.
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Re: Refund [#3]", message: "Any news?", to: theirs }, made(3));
  await openTicket(page, 3, "Tom Baker");
  await expect(thread(page)).toHaveCount(2);
  // Each has the ticket, on which the other one's address is a CC, as anyone else on the To line is.
  for (const [at, cc] of [[page, theirs], [other.page, address]] as const) {
    await openTicket(at, 2, "Tom Baker");
    await expect(thread(at)).toHaveText([/It was due on Monday\./, line("Tom Baker created the ticket by email"), line(`Tom Baker copied in ${cc}`)]);
  }
  await openTicket(other.page, 3, "Tom Baker");
  await expect(title(other.page)).toHaveText("Re: Refund [#3]");
  await expect(thread(other.page)).toHaveText([/Any news\?/, line("Tom Baker created the ticket by email")]);
  await expect(rows(other.page)).toHaveCount(3);
  await mail.close();
  await other.page.context().close();
});

test("a reply by email joins its ticket and reopens it", {
  tag: ["@TC-1522", "@TC-1523", "@TC-1524", "@TC-1525", "@TC-1526", "@TC-1527", "@TC-1528", "@TC-1529", "@TC-1530"],
}, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const address = await startHelpdesk(page);
  const tom = customer("tom");
  const mail = await openMail(browser, address);
  const answer = (message: string) => mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Re: Where is my parcel [#2]", message, inReplyTo: "2" }, joined(2));
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));
  await mail.sendIn({ from: `Ben Ode <${customer("ben")}>`, subject: "Broken lamp", message: "It arrived broken." }, made(3));

  // An answer to the receipt: the ticket stays New, with no history line, and goes to the top.
  await page.reload();
  await expect(rows(page)).toHaveText([/^Broken lamp/, /^Where is my parcel/, /^SAMPLE: /]);
  await answer("I'm in on Friday.");
  await page.reload();
  await expect(rows(page)).toHaveText([/^Where is my parcel.*New$/, /^Broken lamp/, /^SAMPLE: /]);
  await openTicket(page, 2, "Tom Baker");
  await expect(thread(page)).toHaveCount(3);
  await expect(thread(page).nth(2)).toHaveText(new RegExp(`^Tom Baker${time}I'm in on Friday\\.By email$`));
  await expect(status(page)).toHaveValue("new");

  // Priya takes it and replies, which leaves it Pending. Tom's answer shows on the open ticket without a reload.
  const priority = page.getByLabel("Priority");
  const assignee = page.getByLabel("Assignee");
  await assignee.selectOption("Priya Shah");
  await expect(thread(page)).toHaveCount(4);
  await priority.selectOption("High");
  await expect(thread(page)).toHaveCount(5);
  const composer = page.getByRole("form", { name: "Add to this ticket" });
  await composer.getByLabel("Your reply").fill("Is 12 Mill Lane the right address?");
  await composer.getByRole("button", { name: "Send reply" }).click();
  await expect(thread(page)).toHaveCount(7);
  await expect(thread(page).nth(5)).toContainText(`Emailed to ${tom}`);
  await expect(status(page)).toHaveValue("pending");
  await answer("Yes, it is.");
  await expect(thread(page)).toHaveCount(9, { timeout: 20_000 });
  await expect(thread(page).nth(7)).toHaveText(new RegExp(`^Tom Baker${time}Yes, it is\\.By email$`));
  await expect(thread(page).nth(8)).toHaveText(line("Tom Baker replied, so status changed from Pending to Open"));
  await expect(status(page)).toHaveValue("open");
  await expectBadge(rowOf(page, "#2 · Tom Baker · Priya Shah"), "Open");

  // The same reply delivered again is added once.
  await mail.sendAgain();
  await expect(mail.outcome).toHaveText("Ticket #2 in Smoke Test Co was already made from this email. Nothing new was made or sent.");
  // An Open ticket stays Open, with no history line.
  await answer("The blue door.");
  await openTicket(page, 2, "Tom Baker");
  await expect(thread(page)).toHaveCount(10);
  await expect(thread(page).nth(9)).toContainText("The blue door.");
  await expect(status(page)).toHaveValue("open");

  // On-hold and Solved are opened again. A solved ticket had left the list.
  let count = 10;
  for (const was of ["On-hold", "Solved"]) {
    await status(page).selectOption(was);
    await expect(thread(page)).toHaveCount(count + 1);
    await openHere(page, "/inbox");
    await expect(rowOf(page, "#3 · Ben Ode")).toBeVisible();
    await expect(rowOf(page, "#2 · Tom Baker")).toHaveCount(was === "Solved" ? 0 : 1);
    await answer(`It was ${was}.`);
    await openHere(page, "/inbox");
    await expect(rows(page).first()).toHaveText(/^Where is my parcel.*Open$/);
    await expectBadge(rows(page).first(), "Open");
    await openTicket(page, 2, "Tom Baker");
    count += 3;
    await expect(thread(page)).toHaveCount(count);
    await expect(thread(page).nth(count - 2)).toContainText(`It was ${was}.`);
    await expect(thread(page).last()).toHaveText(line(`Tom Baker replied, so status changed from ${was} to Open`));
    await expect(status(page)).toHaveValue("open");
  }

  // Who has it and its priority never changed, and Tom had one receipt and Priya's reply.
  await expect(assignee.locator("option:checked")).toHaveText("Priya Shah");
  await expect(priority).toHaveValue("high");
  expect((await emailsTo(tom)).map((m) => m.text.split("\n")[0])).toEqual(["We've got your request and we'll reply by email.", "Is 12 Mill Lane the right address?"]);
  await mail.close();
});

test("a reply finds its ticket by the email it answers, then by the number in its subject", {
  tag: ["@TC-1531", "@TC-1532", "@TC-1533", "@TC-1534", "@TC-1535", "@TC-1536"],
}, async ({ page, browser }) => {
  test.setTimeout(120_000);
  const address = await startHelpdesk(page);
  const tom = customer("tom");
  const from = `Tom Baker <${tom}>`;
  const mail = await openMail(browser, address);
  await mail.sendIn({ from, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));
  await mail.sendIn({ from, subject: "Refund for order 1042", message: "Please refund me." }, made(3));

  // By the email it answers, whatever its subject; by the number alone; and by the email first when the two differ.
  await mail.sendIn({ from, subject: "Something else", message: "With a new subject.", inReplyTo: "2" }, joined(2));
  await mail.sendIn({ from, subject: "Re: Refund for order 1042 [#3]", message: "With the number only." }, joined(3));
  await mail.sendIn({ from, subject: "Re: Refund for order 1042 [#3]", message: "Look for the purple van.", inReplyTo: "2" }, joined(2));
  // The number of no ticket: a new one, with every word as it was written.
  await mail.sendIn({ from, subject: "Re: Old order [#99]", message: `Any news?${quoted}` }, made(4));

  await openTicket(page, 2, "Tom Baker");
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(thread(page)).toHaveText([/It was due on Monday\./, /created the ticket by email/, /With a new subject\./, /Look for the purple van\./]);
  await openTicket(page, 3, "Tom Baker");
  await expect(thread(page)).toHaveText([/Please refund me\./, /created the ticket by email/, /With the number only\./]);
  await openTicket(page, 4, "Tom Baker");
  await expect(title(page)).toHaveText("Re: Old order [#99]");
  await expect(thread(page)).toHaveCount(2);
  await expectMessage(page, 0, `Any news?${quoted}`);

  // A ticket Priya typed in for Tom: only the reply came by email.
  await inbox(page).getByRole("button", { name: "New ticket" }).click();
  const sheet = page.getByRole("dialog", { name: "New ticket" });
  await sheet.getByLabel("Customer email").fill(tom);
  await expect(sheet.getByText("Known customer: Tom Baker")).toBeVisible();
  await sheet.getByLabel("Subject").fill("Phone call");
  await sheet.getByLabel("Customer's message").fill("Tom rang about an invoice.");
  await sheet.getByRole("button", { name: "Create ticket" }).click();
  await expect(title(page)).toHaveText("Phone call");
  await mail.sendIn({ from, subject: "Re: Phone call [#5]", message: "Here is the invoice number." }, joined(5));
  await page.reload();
  await expect(thread(page)).toHaveCount(3);
  await expect(thread(page).nth(0)).toHaveText(/Tom rang about an invoice\.Added by Priya Shah$/);
  await expect(thread(page).nth(2)).toHaveText(/Here is the invoice number\.By email$/);

  // Words of a reply find its ticket.
  const box = inbox(page).getByRole("searchbox", { name: "Search tickets and customers" });
  await box.fill("purple van");
  await box.press("Enter");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("purple van");
  await expect(rows(page)).toHaveText([/^Where is my parcel/]);
  await mail.close();
});

test("a reply shows only what is new in it, and a forwarded email is whole", { tag: ["@TC-1537", "@TC-1538", "@TC-1539", "@TC-1540"] }, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const address = await startHelpdesk(page);
  const from = `Tom Baker <${customer("tom")}>`;
  const mail = await openMail(browser, address);
  await mail.sendIn({ from, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));
  const forwarded = "For you\n\n---------- Forwarded message ---------\nFrom: Post <post@example.com>\nSubject: Late\n\nYour parcel is late.";
  const answers: [string, string, string][] = [
    ["Re: Where is my parcel [#2]", `Yes, it is.${quoted}`, "Yes, it is."],
    ["Re: Where is my parcel [#2]", "See below.\n> Is 12 Mill Lane the right address?\nNo, 14.\n> Is Monday fine?\nYes.", "See below.\n\nNo, 14.\n\nYes."],
    ["Re: Where is my parcel [#2]", quoted.trim(), "(No message)"],
    ["Fwd: Where is my parcel [#2]", forwarded, forwarded],
  ];
  for (const [subject, message] of answers) await mail.sendIn({ from, subject, message, inReplyTo: "2" }, joined(2));

  await openTicket(page, 2, "Tom Baker");
  await expect(thread(page)).toHaveCount(6);
  for (const [i, [, , shown]] of answers.entries()) await expectMessage(page, 2 + i, shown);
  await mail.close();
});

test("a reply that can't join its ticket is a new one, which leads to the first", {
  tag: ["@TC-1541", "@TC-1542", "@TC-1543", "@TC-1544", "@TC-1545", "@TC-1546"],
}, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const address = await startHelpdesk(page);
  const [tom, sam, ana] = ["tom", "sam", "ana"].map(customer);
  const mail = await openMail(browser, address);
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));

  // Sam answers Tom's ticket: it is Sam's own, without "Re:", the number or the quote, and Sam gets a receipt.
  await mail.sendIn({ from: `Sam Lee <${sam}>`, subject: "Re: Where is my parcel [#2]", message: `I can answer that.${quoted}`, inReplyTo: "2" }, made(3));
  await openTicket(page, 3, "Sam Lee");
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(status(page)).toHaveValue("new");
  await expect(thread(page)).toHaveText([/^Sam Lee.*By email$/, line("Sam Lee created the ticket by email"), line("Sam Lee sent this in reply to ticket #2")]);
  await expectMessage(page, 0, "I can answer that.");
  await expect.poll(async () => (await emailsTo(sam)).map((m) => m.subject)).toEqual(["Re: Where is my parcel [#3]"]);

  // The number leads to the first ticket, by keyboard too, which has nothing of Sam's.
  const first = thread(page).last().getByRole("link", { name: "#2", exact: true });
  await expect(first).toHaveCSS("color", colours.violet);
  await expect(first).toHaveCSS("text-decoration-line", "underline");
  await tabTo(first);
  await expectOneFocusOutline(page);
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^#2 · created /)).toBeVisible();
  await expect(thread(page)).toHaveText([/It was due on Monday\./, line("Tom Baker created the ticket by email")]);
  await page.goBack();
  await expect(page.getByText(/^#3 · created /)).toBeVisible();
  await first.click();
  await expect(page.getByText(/^#2 · created /)).toBeVisible();

  // Nothing is left of this subject.
  await mail.sendIn({ from: `Sam Lee <${sam}>`, subject: "Re: [#2]", message: "Hello?" }, made(4));
  await openTicket(page, 4, "Sam Lee");
  await expect(title(page)).toHaveText("(No subject)");
  await expect(thread(page).last()).toHaveText(line("Sam Lee sent this in reply to ticket #2"));

  // Tom's ticket is deleted: their reply is a new one, whose link shows the bar with Undo.
  await openTicket(page, 2, "Tom Baker");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const bar = page.getByRole("region", { name: "No ticket open" }).getByRole("status");
  await expect(bar).toContainText("Ticket #2 deleted.");
  await mail.sendIn({ from: `Tom Baker <${tom}>`, subject: "Re: Where is my parcel [#2]", message: "Any news?" }, made(5));
  await openTicket(page, 5, "Tom Baker");
  await expect(title(page)).toHaveText("Where is my parcel");
  await expect(status(page)).toHaveValue("new");
  await expectMessage(page, 0, "Any news?");
  await expect(rowOf(page, "#2 · Tom Baker")).toHaveCount(0);
  await expect(thread(page).last()).toHaveText(line("Tom Baker sent this in reply to ticket #2"));
  await thread(page).last().getByRole("link", { name: "#2", exact: true }).click();
  await expect(bar).toContainText("Ticket #2 deleted. It's deleted for good in 30 days");
  await expect(bar.getByRole("button", { name: "Undo" })).toBeVisible();

  // Ana's ticket is moved to Alex: Ana's next reply is their own.
  await mail.sendIn({ from: `Ana Diaz <${ana}>`, subject: "Broken lamp", message: "It arrived broken." }, made(6));
  await openTicket(page, 6, "Ana Diaz");
  const pane = page.getByRole("region", { name: "Customer", exact: true });
  const change = pane.getByRole("button", { name: "Change customer" });
  await change.click();
  await pane.getByLabel("Customer email").fill(customer("alex"));
  await pane.getByLabel("Customer name").fill("Alex Kim");
  await pane.getByLabel("Keep Ana Diaz copied in as a CC").uncheck();
  await change.click();
  await expect(thread(page).last()).toHaveText(line("Priya Shah changed customer from Ana Diaz to Alex Kim"));
  await mail.sendIn({ from: `Ana Diaz <${ana}>`, subject: "Re: Broken lamp [#6]", message: "Is it mended?", inReplyTo: "6" }, made(7));
  await openTicket(page, 7, "Ana Diaz");
  await expect(status(page)).toHaveValue("new");
  await expectMessage(page, 0, "Is it mended?");
  await expect(thread(page).last()).toHaveText(line("Ana Diaz sent this in reply to ticket #6"));
  await openTicket(page, 6, "Alex Kim");
  await expect(thread(page)).toHaveCount(3);
  await mail.close();
});

test("a ticket made from an email fits a narrow window, and follows dark mode", { tag: ["@TC-1548", "@TC-1549"] }, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const address = await startHelpdesk(page);
  const mail = await openMail(browser, address);
  await mail.sendIn({ from: `Tom Baker <${customer("tom")}>`, subject: "Where is my parcel", message: "It was due on Monday." }, made(2));
  const word = "Rindfleischetikettierung".repeat(8);
  await mail.sendIn({ from: `Sam Lee <${customer("sam")}>`, subject: `Re: ${word} [#2]`, message: `${word}\nhttps://example.com/${word}` }, made(3));
  await openTicket(page, 3, "Sam Lee");
  await expect(title(page)).toHaveText(word);

  await page.setViewportSize({ width: 320, height: 640 });
  await expect(inbox(page)).toBeHidden();
  await expectFits(page);
  const conversation = page.getByRole("list", { name: "Conversation" });
  expect(await conversation.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await page.getByRole("link", { name: "Back to inbox" }).click();
  await expect(rows(page)).toHaveCount(3);
  await expectFits(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await openTicket(page, 3, "Sam Lee");
  await expect(thread(page).nth(0)).toHaveCSS("background-color", darkColours.message);
  await expect(thread(page).last().getByRole("link", { name: "#2", exact: true })).toHaveCSS("color", darkColours.violetText);
  await expectNoLightBox(page);
  await mail.close();
});

test("a customer's name of 100 letters with no space fits the window, and so do the ticket's buttons", { tag: "@TC-1550" }, async ({ page, browser }) => {
  test.setTimeout(90_000);
  const address = await startHelpdesk(page);
  const mail = await openMail(browser, address);
  const name = "N".repeat(100);
  await mail.sendIn({ from: `${name} <${customer("long")}>`, subject: "Long word as a name", message: "Hello there" }, made(2));
  await openTicket(page, 2, name);

  const conversation = page.getByRole("list", { name: "Conversation" });
  const sender = thread(page).nth(0).getByText(name, { exact: true });
  for (const width of [1024, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(sender).toBeVisible();
    // All of the name is there, on more than one line.
    expect(await sender.evaluate((e) => e.clientHeight > 1.5 * parseFloat(getComputedStyle(e).lineHeight))).toBe(true);
    for (const button of ["Edit", "Mark as spam", "Delete", /^Customer/, "Add CC", "Send reply"]) {
      const box = (await page.getByRole("button", { name: button, exact: true }).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    if (width < 768) {
      // On a phone the customer's button has their name too, cut short with "…".
      const onButton = page.getByText(`Customer: ${name}`, { exact: true });
      await expect(onButton).toHaveCSS("text-overflow", "ellipsis");
      expect(await onButton.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    }
    await expectFits(page);
    expect(await conversation.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
  await mail.close();
});
