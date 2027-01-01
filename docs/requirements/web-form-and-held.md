# The web form, held messages, spam and suspending

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## The web form

- Fields: first name and surname (both required, at most 50 characters each as for staff, saved as the customer's one
  name, "Tom Baker": customers keep a single Name field, whose limit grows from §1d's 100 characters to 101 so the
  longest pair fits), email, subject (1 to 250) and message (1 to 20,000), the limits of New ticket. Attachments join in
  3b, custom fields in Release 5. [§1k]
- **Nothing typed is lost**: the form keeps what was typed through any error or reload. It is kept in that browser tab
  only and cleared once the request is sent. A failed bot check is tried again in place, with no reload. [§1k]
- **Confirming**: the sender confirms their email before the request becomes a ticket. The emailed link works once, for
  the 7 days the request is kept. Opening it creates the ticket, shows the reference and sends the receipt. One click
  does it: a company mail scanner that opens links may send the request first, which is accepted. Signed-in customers
  skip this. [§1g, §1k]
- **One more thing**: the page the link opens also asks for a phone number, optional, with the country dropdown of §1j,
  whenever the customer has none saved, new customer or not. It shows on any opening of the link, for the 7 days, until
  a number is saved. It never shows details already saved. The form's name fills an empty customer name but never
  replaces one a staff member saved. The page is the same for every business, with no off switch; choosing what it asks
  arrives with custom fields (Release 5). [§1k]
- **Limits**: 10 submissions per IP per minute; at most 3 confirmation emails per address per 24 hours, past which the
  page looks the same and the request is held with no email sent. A hidden trap field catches simple bots. Past the 200
  automatic emails a day the page looks the same too, and the confirm email never goes, not even the next day: the
  request can only be let through from the Held list, so a flood can't use up the next day's 200. A confirm email that
  failed and waits for the daily job counts towards both limits, so a flood while Resend is down can't pile up either.
  [§1k]
- **A bot check on the form page**: **Cloudflare Turnstile** (WEB-01), checked on the server. Chosen over Google
  reCAPTCHA because it is free, usually shows no puzzle, and its terms use visitor data only to detect bots; reCAPTCHA
  sets a Google cookie, against "no third-party trackers" (§4) and "no cookie banner" (§1i). The owner creates a free
  Cloudflare account and adds its two keys in Vercel before the ticket merges; the privacy page names Cloudflare before
  go-live. Its box sits above the "Send request" button: it ticks itself for most people and asks for a click when it
  isn't sure. Cloudflare's box is on the live site only, whose two keys are set in Vercel for Production. Locally, in CI
  and on previews a stand-in tick box, "I'm not a robot", takes its place. Without its keys the live site refuses every
  send with "We couldn't check you're not a robot. Try again in a moment."; none goes through unchecked. [§1k]

## Wording: the web form

- **Confirm email**: subject "Confirm your request to Acme Support". Body: `You wrote to Acme Support about "Where is my
  parcel". Confirm your email address to send your request:`, a button "Send my request", then "The link works for 7
  days, once. If this wasn't you, ignore this email and nothing is sent." [§1k]
- **The confirm email's plain-text version** has the bare link on its own line where the button is. [§1k]
- **Web form**: title "Contact Acme"; fields "First name", "Surname", "Email", "Subject", "Message"; button "Send
  request", "Sending request" while busy. Errors: "Enter your first name", "Enter your surname", "Use 50 characters or
  fewer", "Enter a valid email address", "Enter a subject", "Use 250 characters or fewer", "Enter a message", "Keep it
  under 20,000 characters". The bot check box not ticked: "Tick the box to show you're not a robot". Past the limit of
  10 sends a minute from one internet address: "There are too many people trying to send us a message from your
  location. Try again in a minute." The bot check can't be reached: "We couldn't check you're not a robot. Try again in
  a moment." [§1k]
- **After sending the form**: title "Check your email to send your request"; "We sent a link to tom@example.com. Your
  request is sent when you open it. The link works for 7 days." [§1k]
- **When the confirm email can't be handed to Resend**: after the usual three tries the request is kept all the same, so
  the sender never has to send it twice. The page has the same title and says "Our email isn't working right now, so
  your link to tom@example.com may take a day or so to arrive. We've kept your request: you don't need to send it
  again." The daily job sends the link once Resend is back, and its 7 days count from then; a request whose link still
  hasn't gone 7 days after it was sent is given up. [§1k]
- **The link, opened**: title "Request sent"; "Your reference is #101. We'll reply by email to tom@example.com." When
  the customer has no phone number saved, then: heading "One more thing"; field "Phone number (optional)" with the help
  "In case our emails don't reach you, we'll call or message you instead."; buttons "Save number" and "No thanks"; after
  saving, "Thanks, we've saved your number."; error "Enter a valid phone number" (§1j). Save number with nothing typed
  gives that same error; while saving, the button says "Saving". A number saved meanwhile, by staff or in another tab,
  is never replaced: the card just goes away, with no message. [§1k]
- **The link, opened again**: title "Request sent"; "This request was already sent. Its reference is #101.", with "One
  more thing" below it while no number is saved. **An old or unknown link**: title "This link no longer works"; "Send
  your request again." with a "Contact us" button. [§1k]

## Held messages

- The queue of messages waiting is called **Held**. **Suspended** is kept for customers only. [§1k]
- **The Held list**: seen by the owner, and admins from Release 4; never agents. Each row shows the sender, subject,
  reason and time, with "Make a ticket" and "Delete". Unconfirmed form requests are kept 7 days (§1g), everything else
  14, then deleted for good by the daily job. Letting a form request through sends its receipt. [§1k]
- **Where Held sits**: the last choice in the inbox's Status menu, under Deleted tickets, for the owner only (and admins
  from Release 4). Choosing a row opens the whole message, so it can be read before deciding; "Make a ticket" and
  "Delete" are on the row and above the open message. [§1k]
- **Delete on a held message** deletes it for good at once: no dialog and no Undo. A customer whose form request was
  deleted sees "This link no longer works" when they open their link. [§1k]
- **Make a ticket** handles the message as if it had never been held. An email that answers a ticket, from that ticket's
  customer, joins it and reopens it by the usual rule; anything else becomes a new ticket, whose history says "Priya
  Shah made the ticket from a held message". Either way that ticket opens. A form request let through still sends its
  receipt; a held email never gets one. Busy labels: "Making ticket", "Deleting". With no message chosen: "No message
  open." / "Choose one from the list." *(A form request's ticket has both history lines, "Tom Baker created the ticket
  from the web form", then Priya's. A message its sender confirmed meanwhile opens its ticket; one that is gone just
  leaves the list. While one opens: "Loading this message…".)* [§1k] From 3c, a held reply from the portal joins the
  request it answered, and a held new request from the portal becomes a ticket, with its receipt:
  `later/portal.md`, "Letting a held portal message through". [#500]
- **A held email that is let through shows the time it came in**, however it is let through: on its message, and, for a new
  ticket, after "created" and in "Tom Baker created the ticket by email". An answer stands in its ticket's conversation
  at that time. Every other line has the time it was let through ("Priya Shah made the ticket from a held message", a
  change of status, "sent this in reply to", CCs), and so does the ticket's place in the inbox. *(Owner, 31 Dec 2026, #427. A web form request is
  as before: its ticket has the time it was let through or confirmed.)*
- **Held automatically**: automatic replies (out-of-office), delivery-failure notices, anything from the workspace's own
  addresses, email from a staff member's address (reason "From a staff member": creating tickets by forwarding waits
  until customers ask), and a sender past 20 emails in an hour (a loop). No receipt is ever sent in answer to held or
  automatic mail. *("Automatic reply" is any email whose headers mark it as automatic or as bulk: out-of-office replies,
  systems' notifications and most newsletters. One marked only as a mailing list still becomes a ticket, because Google
  Groups puts that mark on every customer email it forwards. Every email from a sender counts towards the 20, held ones
  too, so a loop stays stopped. The receipt and the web form's confirm email carry the standard mark "Auto-Submitted",
  so that other systems don't answer them; agents' replies don't.)* [§1k]
- Amazon's spam and virus verdicts are used on Amazon: an email it marks as spam, or as carrying a virus, is held, each
  with its own reason, for 14 days. "Make a ticket" recovers a mistake. Resend gives no score, so nothing is held as
  spam there. [§1k, §1l]
- **Only Amazon's plain "fail" holds an email**: a verdict it isn't sure of, or couldn't reach, doesn't. [§1l]
- **The Held list**: called "Held" (in the Status menu, see "Where Held sits"); buttons "Make a ticket" and "Delete";
  each row ends "Deleted for good in N days"; empty, "Nothing is held." Reasons: "Waiting for the sender to confirm",
  "Automatic reply", "Delivery failure notice", "From one of your own addresses", "From a staff member", "Too many
  emails from this sender". [§1k]
- **The Held list's new reasons**: "From a suspended customer", "Looks like spam", "May contain a virus". [§1l]

## Mark as spam

- Whoever may delete tickets can mark one as spam: the ticket is deleted and its customer suspended. Undo restores the
  ticket and lifts the suspension. [§1k]
- Whoever may delete tickets may mark as spam, suspend and lift a suspension: the owner only until Release 4. [§1l]
- The sample ticket has no "Mark as spam", and the sample customer can't be suspended. [§1l]
- Restoring a ticket from Deleted tickets later doesn't lift the suspension. Only Undo or "Lift suspension" does. [§1l]
- **Held as spam**: a ticket a staff member marks as spam is deleted, not held. What is held as spam is an email Amazon
  judged spam on arrival. So 3b adds three reasons to the Held list: from a suspended customer, spam, and a virus. [§1l]
- **Mark as spam** is its own button in the ticket's header, between Edit and Delete. No menu. [§1l]
- **Mark as spam**: the button "Mark as spam", "Marking as spam" while busy. The bar: "Ticket #101 marked as spam and
  deleted, and Tom Baker is suspended. It's deleted for good in 30 days, on 25 Jan 2027, 14:05." with "Undo". When the
  customer was suspended already: "Ticket #101 marked as spam and deleted. It's deleted for good in 30 days, on 25 Jan
  2027, 14:05." Its row in Deleted tickets: "#101 · Tom Baker · Marked as spam". History: "Priya Shah marked the ticket
  as spam", then "Priya Shah restored the ticket" as now. After Undo the ticket is back and nothing more is said, even
  when held messages became tickets. [§1l]

## Suspending

- The customer's page shows "Suspended" with "Lift suspension", and a "Suspend customer" button suspends without a spam
  ticket. Their other tickets stay as they are. Anything new from them is held, and they are sent nothing. [§1k]
- **A suspended customer's new mail**: an email, new or answering their own ticket, is held as "From a suspended
  customer" for 14 days. The web form looks the same to them ("Check your email"), but no confirm email goes and the
  request is held with that reason. "Make a ticket" lets that one message through and the suspension stays. [§1l]
- **A confirm link opened after its sender was suspended**: the request is held as "From a suspended customer", for 14
  days from then, and no receipt goes. The page looks sent: title "Request sent"; "We'll reply by email to
  tom@example.com.", with no reference, as there is no ticket yet, and no "One more thing". Opened again, it says the
  same. [§1l]
- **Lifting a suspension lets through everything held from that customer**, as if "Make a ticket" were pressed on each,
  oldest first. So does Undo after "Mark as spam". A suspension is nearly always lifted because it was a mistake. [§1l]
- **A reply to a suspended customer is saved but not emailed**, with a warning before it is sent. It arises because
  marking a ticket as spam deletes that ticket only, and "Suspend customer" deletes none: their other tickets stay as
  they are (§1k). One rule: a suspended customer is never emailed, the emails about their login included (from 3c:
  `later/portal.md`). [§1l; owner, 1 Jan 2027, #458]
- **A reply that wasn't emailed because its customer was suspended** gets "Send again" once the suspension is lifted.
  [§1l]
- **"Suspended" shows everywhere the customer appears**: on their page (with "Lift suspension"), in the ticket's
  customer panel and in the Customers list. [§1l]
- **Suspending**: the pill "Suspended". Buttons "Suspend customer" ("Suspending" while busy) and "Lift suspension"
  ("Lifting suspension"). On a suspended customer's page: "**Tom Baker is suspended.** Anything new they send is held,
  and they are emailed nothing." After lifting: "Suspension lifted. 2 held messages from Tom Baker are now tickets." ("1
  held message from Tom Baker is now a ticket."), or just "Suspension lifted." [§1l]
- **A reply to a suspended customer**. Under the reply box: "Tom Baker is suspended, so this reply won't be emailed."
  The reply's line: "Not emailed: the customer was suspended", with "Send again" once the suspension is lifted. [§1l]
