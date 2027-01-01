# #224 Components page: every shared component in every state, and one button component
Release: R3 · Requirements: none (docs/DESIGN.md "Buttons")

The page **/components** shows every shared component in each of its states, for whoever is working on the design. It uses
made-up data, needs no sign-in, works locally and on Vercel previews, and is not found on the live site (TC-223-04). Every
button in ChatNow is now drawn by one component, so they all have the same states.

The unit tests check that a busy or unavailable button of each look does nothing, what a screen reader is told, and that
the page is not found when `VERCEL_ENV` is `production`.

## TC-224-01 — Every shared component, and every button state, on the components page
Type: Playwright
Playwright: the components page shows every shared component, and each button look in each of its states

Preconditions: The preview, in a private window on a computer, not signed in to ChatNow.

Steps:
1. Open the preview's address with /components at the end. Scroll through it.
2. Under "Buttons", in Button look="primary", "outline", "danger" and "text", look at Normal, Busy and Unavailable.
3. In each of the four, point at a Normal button, then hold the mouse down on it.
4. Click the heading "Buttons", then press Tab several times.
5. Click a Busy and an Unavailable button in each of the four.
6. Under "Dialogs and sheets", click "Open dialog", then "Save changes". While it reads "Saving", press Escape and click
   "Cancel". Do the same with "Open side sheet", but only click "Save changes" and wait.
7. Under "Layout", click "Status: All", then press Escape. Click a "Copy" button.
8. Switch the computer to dark mode and look through the page again.
9. Make the window as narrow as a phone, and scroll through it.

Expected: Step 1: the headings are Fields, Forms, Buttons, Badges and icons, Messages, Dialogs and sheets, and Layout; each card has
its component's name in the code. Step 2: Busy reads "Saving", "Restoring", "Deleting" or "Cancelling"; Unavailable keeps
its words; both are grey with white words, and for "text" just grey words. Step 3: the button gets darker, or red-filled for
"danger", and moves down slightly while held. Step 4: each button gets a violet ring; Unavailable ones are skipped.
Step 5: nothing happens. Step 6: "Save changes" turns grey and reads "Saving", and the dialog's Cancel turns grey; Escape
and Cancel do nothing; after 2 seconds it closes. Step 7: the menu opens and closes; Copy reads "Copied" with a tick for 2
seconds. Step 8: everything is as easy to read. Step 9: nothing scrolls sideways.

## TC-224-02 — The buttons people already use look and work as before
Type: Manual only

Preconditions: A verified account at qa+r{N}-tc22402@<test mailbox> with workspace name and subdomain qa-r{N}-tc22402, on
a computer. Then the same account on a phone.

Steps:
1. Sign in and open the sample ticket. Look at Edit, Delete, the reply box's button and the customer's two buttons.
2. Click "Edit", change the Subject and click "Save subject".
3. Write an internal note and click "Add note", watching the button.
4. Click "Delete", watching the button, then "Undo".
5. Open Status, choose "Deleted tickets", then go back to All statuses.
6. Open Settings, Workspace. Change the workspace name and click "Save changes". If it asks about the sender name, click
   "Proceed" and watch "Cancel".
7. Do steps 1 to 4 again on the phone, holding a finger on each button for a moment.
8. In a private window, sign up with a new address and open its link. On the phone number step, click "Skip".

Expected: Every button is the size, colour and place it was. Steps 2 to 4: while it works, the button turns grey and reads
"Saving subject", "Adding note", "Deleting" or "Restoring". Step 6: "Cancel" turns grey while "Proceed" reads "Saving".
Step 7: buttons are 44 px high and easy to tap. Step 8: Skip and Next turn grey for a moment, and the next step opens.
