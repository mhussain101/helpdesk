# #90 Sample ticket and guided first reply
Release: R2 · Requirements: baseline §1e, TKT-01, TKT-02, WS-03

Finishing "Set up your helpdesk" makes the owner's workspace one **sample ticket**: a real ticket, #1, "SAMPLE: Unable
to sign in after a password reset" from "Sample customer" (`sample.customer@example.com`), New, Normal and assigned to
the owner. ChatNow made it, so its message says "Added by ChatNow" and its header and history say "created … by
ChatNow". The inbox then opens once with the **"Reply to a sample ticket"** side sheet (480 px, full screen on a
phone): "See how answering a customer works before real tickets come in. Write a reply and add it. Everything is saved
on the ticket.", the sample message, a **Reply** box with **Add reply**, and **Close** and **Open ticket** at the
foot. Add reply adds an ordinary public reply, sets the ticket Pending and opens it; Close, Escape and Open ticket add
nothing. The sheet never opens again: not after a refresh, nor after signing in again. The owner's own first ticket is
#2. Workspaces whose owner finished "Set up your helpdesk" before this shipped get no sample ticket.

The integration tests cover the rules: the sample ticket is made once, even when asked twice at the same moment, and
never again once it is gone, so its number is kept; it isn't made in a workspace that already has a ticket; only the
request that finishes the owner's onboarding asks for it; and if it can't be made the owner still reaches their inbox.

## TC-90-01 — A new owner replies to the sample ticket, or closes the sheet, and their first ticket is #2
Type: Playwright
Playwright: a new owner's inbox opens once with a sample ticket to reply to, and their own first ticket is #2

Preconditions: Three fresh addresses, qa+r{N}-tc9001a@, qa+r{N}-tc9001b@ and qa+r{N}-tc9001c@<test mailbox>, each
signed up with its own workspace name and subdomain (qa-r{N}-tc9001a, …b, …c) and its verification link opened, but
"Set up your helpdesk" not yet finished. Your name there is shown below as "you". A computer browser about 1280 px
wide for the first two; for the third, a window about 375 px wide (a phone).

Steps:
1. As the first owner, finish "Set up your helpdesk" (any name, Skip, any team size, "Go to your inbox"). Look at
   what opens.
2. Click "Add reply" with the box empty.
3. Type `Never added` in the box and click "Close" at the foot of the sheet. Look at the inbox list.
4. Reload the page. Then sign out and sign in again.
5. Open the sample ticket from the list.
6. Click "New ticket" and create a ticket for `sam@example.com` (Customer name Sam Lee) with Subject `Refund for order 1042` and any message.
7. As the second owner, finish "Set up your helpdesk", then click "Open ticket" at the foot of the sheet. Then press
   the browser's Back button.
8. As the third owner, in the phone-sized window, finish "Set up your helpdesk". Look at the sheet.
9. Type `Thanks for getting in touch.`, press Enter, type `Try the newest reset link.` and double-click "Add reply".

Expected: Step 1 opens the inbox with a sheet on the right, 480 px wide, titled "Reply to a sample ticket": the
sentence "See how answering a customer works before real tickets come in. Write a reply and add it. Everything is
saved on the ticket.", then a message from "Sample customer" that starts "Hi, this is a sample message so you can try
replying." and ends "Added by ChatNow", then a "Reply" box with the cursor in it and "Add reply", and "Close" and
"Open ticket" at the foot. There is no status menu and no "Replies aren't emailed yet.". Step 2 shows "Enter a reply"
and adds nothing. Step 3 shuts the sheet; the list has one ticket, "SAMPLE: Unable to sign in after a password reset",
"#1 · Sample customer · <you>", with a New badge. Step 4: the sheet doesn't open again either time. Step 5 shows
"#1 · created <today's date> by ChatNow", Status New, Priority Normal, Assignee you; the thread has only the sample
message ("Added by ChatNow") and "ChatNow created the ticket · <date and time>"; the customer panel says "Sample
customer" and `sample.customer@example.com`. Step 6 opens "#2 · created <today's date> by <you>". Step 7 opens the
sample ticket, still New, with the same two entries and no reply; Back shows the inbox without the sheet. Step 8: the
sheet fills the whole screen. Step 9 adds one reply, not two, and opens the ticket: Status Pending, and after the two
entries a plain card with your name, the two lines and "Not emailed", then "<you> changed status from New to Pending ·
<date and time>".

## TC-90-02 — The sheet by keyboard, in dark mode, and on a real phone
Type: Manual only

Preconditions: Two more fresh sign-ups as in TC-90-01, verified but with "Set up your helpdesk" not finished: one in
a computer browser (Chrome, then repeat in Safari with a third) set to dark mode, one on a phone (iPhone with Safari
or Android with Chrome).

Steps:
1. On the computer, finish "Set up your helpdesk" using only the keyboard. In the sheet, Tab through every control.
2. Press Escape. Then open the sample ticket from the list.
3. On the phone, finish "Set up your helpdesk". Tap the Reply box, type a few lines and tap "Add reply".

Expected: Step 1: the sheet opens with the cursor in the Reply box; Tab reaches "Add reply", "Open ticket", "Close"
and the Close button at the top, each with the violet focus ring, and never leaves the sheet; the sheet, the sample
message and the box are easy to read in dark mode. Step 2: Escape shuts the sheet and nothing was added: the ticket is
New with two entries. Step 3: the sheet fills the screen, the page doesn't zoom in when the box is tapped, "Add reply"
can be reached with the keyboard up, and the ticket opens as Pending with the one reply.
