# #86 Change a ticket's status, priority, assignee and subject
Release: R2 · Requirements: TKT-01, TKT-02, baseline §1d, §1e

The open ticket's header is editable. Under the subject sit three menus, 36 px in a row (full width and 44 px on a
phone): **Status** (Open, Pending, On-hold, Solved, with New only while the ticket is still New; never Closed),
**Priority** (Low, Normal, High, Urgent) and **Assignee** ("Unassigned" and the workspace's staff). Each saves as
soon as a value is chosen. **Edit**, on the "#1 · created …" line, turns the subject into a field in place: Enter or
"Save subject" saves it (1 to 250 characters: "Enter a subject", "Use 250 characters or fewer"), Escape or "Cancel"
leaves it as it was. Each change adds one line to the thread, like "**Priya Shah** changed status from **New** to
**Pending** · 23 Dec 2026, 09:31" (and "changed priority / assignee / subject from … to …"), and moves the ticket's
updated time, so it rises to the top of the inbox. Choosing the value it already has adds no line and doesn't move
it.

The integration tests cover the rules: each change writes exactly one line with who, before and after; a request
to set New once the ticket has left it, or Closed, or a priority that doesn't exist, or an assignee from another
workspace, is refused and changes nothing; another workspace's ticket isn't found; two changes at the same moment
each get their true "before"; and no change alters an earlier history line. Nothing in the app changes or deletes a
history line.

## TC-86-01 — An owner changes a ticket's status, priority, assignee and subject, each a line in its history
Type: Playwright
Playwright: an owner changes a ticket's status, priority, assignee and subject, each a line in its history

Preconditions: A verified account at qa+r{N}-tc8601@<test mailbox> with workspace name and subdomain qa-r{N}-tc8601,
whose name (from "Set up your helpdesk") is shown below as "you". A computer browser about 1280 px wide.

Steps:
1. Sign in. Create a ticket for `sam@example.com` (Customer name Sam Lee) with Subject `Refund for order 1042` and
   any message. Then create another for `sam@example.com` with Subject `Can't sign in` and any message.
2. On the open "Can't sign in" ticket, open the Status, Priority and Assignee menus in turn and look at their choices.
3. Choose Pending as Status.
4. Choose Urgent as Priority, then Unassigned as Assignee.
5. Choose Urgent as Priority again (it already is). Reload the page.
6. Click "Edit". Clear the field and click "Save subject". Then type 251 letters and press Enter. Then press Escape.
7. Click "Edit", type `Can't sign in after a reset` and press Enter.
8. Click the "Refund for order 1042" ticket in the list and choose On-hold as its Status.
9. Make the window about 375 px wide (a phone).

Expected: Step 2: Status shows New and offers New, Open, Pending, On-hold and Solved (no Closed); Priority shows
Normal and offers Low, Normal, High and Urgent; Assignee shows you and offers Unassigned and you. The thread has Sam
Lee's message and "<you> created the ticket · …". Step 3 saves at once, with no button to press: the thread ends with
"**<you>** changed status from **New** to **Pending** · <date and time>" (written like "23 Dec 2026, 09:31"), the
list row's badge says Pending, and the Status menu no longer offers New. Step 4 adds "<you> changed priority from
Normal to Urgent · …" and "<you> changed assignee from <you> to Unassigned · …"; the row shows "Urgent" and "#2 · Sam
Lee · Unassigned". Step 5 adds no line: after the reload there are still three "changed" lines, and the menus show
Pending, Urgent and Unassigned. Step 6: Edit turns the title into a field labelled Subject holding "Can't sign in",
with the cursor in it, and "Save subject" and "Cancel" under it; "Enter a subject" shows under the empty field, then
"Use 250 characters or fewer" with the 251 letters kept and the cursor still in the field; Escape puts the title back
as "Can't sign in", the cursor on Edit, and adds no line. Step 7 shows the new title and adds "<you> changed subject
from Can't sign in to Can't sign in after a reset · …"; the list row shows the new subject. Step 8: the Refund ticket
was second in the list; after On-hold it moves to the top with an On-hold badge. Step 9: the ticket fills the screen and
Status, Priority and Assignee are each full width, one under another, and 44 px high.

## TC-86-02 — The menus and Edit by keyboard alone
Type: Manual only

Preconditions: The account from TC-86-01, signed in, the "Can't sign in after a reset" ticket open. A computer
browser (Chrome, then Safari), no mouse used after opening the ticket.

Steps:
1. Press Tab until the focus ring is on "Edit", then press Enter. Type a few letters and press Escape.
2. Press Tab to reach the Status menu. Open it with Space (or Alt+Down on Windows), move with the arrow keys to
   On-hold and press Enter.
3. Tab to Priority and choose High the same way; Tab to Assignee and choose you.
4. Tab back to "Edit", press Enter, type `Can't sign in (keyboard)` and press Enter.

Expected: Every control shows the violet focus ring when reached. Step 1 opens the field with the cursor in it and
Escape closes it with the focus back on Edit and nothing changed. Steps 2 and 3 each add one line to the thread ("…
changed status from Pending to On-hold", "… changed priority from Urgent to High", "… changed assignee from
Unassigned to <you>") and the focus stays on the menu just used. Step 4 shows the new title and adds one "changed
subject" line, with the focus back on Edit.

## TC-86-03 — Menus on a real phone
Type: Manual only

Preconditions: The account from TC-86-01. An iPhone with Safari and an Android phone with Chrome.

Steps:
1. On each phone, sign in, open the "Refund for order 1042" ticket.
2. Tap Status and choose Open. Tap Priority and choose Low. Tap Assignee and choose Unassigned.
3. Tap "Edit", change the subject and tap "Save subject".
4. Tap "Back to inbox".

Expected: Step 1 shows Status, Priority and Assignee full width, one under another, each easy to tap, nothing cut off
or scrolling sideways. Step 2 opens each phone's own picker; each choice saves at once and adds one line to the
thread. Step 3: Edit shows the field without the page zooming in; the new subject replaces the title and adds a line.
Step 4: the Refund ticket is first in the list with its new subject and an Open badge.
