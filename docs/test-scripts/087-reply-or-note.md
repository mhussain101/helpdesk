# #87 Reply to a ticket or add an internal note
Release: R2 · Requirements: WS-03, TKT-01, TKT-02, baseline §1d

The composer stays at the bottom of the open ticket while the thread scrolls. **Reply** and **Internal note** are two
halves of one switch. A reply has "Then set status to" (the Status menu's choices, Pending to start with), **Send
reply** and "Emailed to <the customer's address>"; in the thread it is a plain card that ends with what became of its
email (#142). An internal note
turns the box yellow, has no status menu and its button reads **Add note**; in the thread it is a yellow card with a
lock and "Internal note". Either is 1 to 20,000 characters of plain text ("Enter a reply", "Enter a note", "Keep it
under 20,000 characters") and moves the ticket's updated time. Enter adds a new line; only the button sends.

The integration tests cover the rules: a reply, its status and its history line are saved together or not at all; an
unchanged status adds no line; a note never changes the status; a reply to a Solved ticket sets the status chosen; a
request to set Closed, or New once the ticket has left it, is refused; another workspace's ticket isn't found.

## TC-87-01 — An owner replies to a ticket and adds an internal note
Type: Playwright
Playwright: an owner replies to a ticket and adds an internal note, and the two can't be confused

Preconditions: A verified account at qa+r{N}-tc8701@<test mailbox> with workspace name and subdomain qa-r{N}-tc8701,
whose name (from "Set up your helpdesk") is shown below as "you". A computer browser about 1280 px wide.

Steps:
1. Sign in. Create a ticket for `sam@example.com` (Customer name Sam Lee) with Subject `Can't sign in` and any message.
   Look at the bottom of the open ticket.
2. Click "Send reply" with the box empty.
3. Type `Try the newest link.` in the box. Click "Internal note", look, then click "Reply".
4. At the end of the text press Enter and type `It lasts an hour.` Then double-click "Send reply".
5. Reload the page.
6. Click "Internal note". Paste a text of more than 20,000 characters and click "Add note".
7. Replace the text with `Known bug, fix on Friday.` and click "Add note".
8. Make the window about 375 px wide (a phone).

Expected: Step 1: "Reply" is chosen, "Then set status to" shows Pending and offers New, Open, Pending, On-hold and
Solved, and "Emailed to sam@example.com" is under the button. Step 2 shows "Enter a reply" and adds nothing. Step 3:
as a note the box turns yellow, with a violet ring when you click in it, the status menu and "Emailed to sam@example.com" go, and the button reads "Add note";
the text is still there both times. Step 4: Enter only starts a new line; the double click adds one reply, not two: a
plain card with your name, the time, the two lines and, within a few seconds, "Emailed to sam@example.com" (on a preview it may say "Not sent"), then "<you> changed status from New to Pending ·
<date and time>". The box is empty again, and the Status menu and the list row say Pending. Step 5 shows the same four
entries. Step 6 shows "Keep it under 20,000 characters" and keeps the text. Step 7 adds a yellow card with a lock,
"Internal note", your name and the text, scrolled into view; the status is still Pending and there is no new "changed"
line. Step 8: the switch, box and button stay at the bottom, above the bottom bar, all visible.

## TC-87-02 — Reply and note in dark mode and by keyboard
Type: Manual only

Preconditions: The ticket from TC-87-01 open in a computer browser (Chrome, then Safari), the computer set to dark mode.

Steps:
1. Look at the reply and the note in the thread, then switch the box between "Reply" and "Internal note".
2. Using only the keyboard, Tab to the switch, press the right arrow, Tab to the box, type `Keyboard note`, Tab to
   "Add note" and press Enter.

Expected: Step 1: the note is dark yellow with a lock and "Internal note", the reply a plain card ending in its email line;
both are easy to read and to tell apart, and so are the two states of the box. Step 2: each control shows the violet
focus ring when reached, the right arrow changes to Internal note, and one note is added.

## TC-87-03 — The composer on a real phone
Type: Manual only

Preconditions: The account from TC-87-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in and open the ticket. Tap the box and type a few lines.
2. With the keyboard still up, scroll the thread, then tap "Internal note" and back to "Reply".
3. Tap "Send reply".
4. Close the keyboard.

Expected: Step 1: the page doesn't zoom in, and the switch, the box, the status menu and the button all sit above the
keyboard. Step 2: the thread scrolls behind while they stay put, and the text is kept. Step 3 adds one reply. Step 4:
the ticket fills the screen again, with the composer just above the bottom bar and no empty gap.
