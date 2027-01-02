# Area 5: Forgot password
Release: R1 to R3b · Requirements: REQ-501 to REQ-505

What staff see when they have forgotten their password: asking for a link, the email, choosing a new password, and a link that no longer
works. The same rows are in the owner's test sheet, in the tab "Run – 05 Forgot password", with the setup they start from.

- REQ-501 (TC-501, TC-502, TC-503, TC-504, TC-505, TC-506, TC-507, TC-508, TC-509, TC-510): As a staff member who has forgotten my password, I want to ask for a reset link so that I can get back into my helpdesk.
- REQ-502 (TC-511, TC-512, TC-513): As a staff member, I want the reset email to arrive quickly and be clear so that I trust it and know what to do.
- REQ-503 (TC-514, TC-515, TC-516, TC-517, TC-518, TC-519, TC-520, TC-521, TC-522, TC-523, TC-524, TC-525): As a staff member, I want to choose a new, safe password from the link so that only I can get in.
- REQ-504 (TC-526, TC-527, TC-528, TC-536, TC-537, TC-529, TC-530, TC-531): As a staff member, I want a reset link to work once and for a short time so that nobody else can use an old one.
- REQ-505 (TC-532, TC-533, TC-534, TC-535): As a staff member, I want these pages to work on any device so that I can reset my password wherever I am.

## TC-501 — The "Forgot password?" link is on the sign-in page
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: Window 2, signed out

Steps:
1. Go to https://qa-reset.chatnow.help/sign-in
2. Look under the "Sign in" button

Expected: On screen: the title "Sign in", with a white card under it. In the card, from top to bottom: an "Email" field, a "Password" field, a wide violet "Sign in" button, then the link "Forgot password?", in violet and underlined.

## TC-502 — The Forgot password page looks right and leads back to sign-in
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: Sign-in page is open (TC-501)

Steps:
1. Click "Forgot password?"
2. Read the page
3. Click "Back to sign in"

Expected: Step 2, on screen, from top to bottom:
- the ChatNow logo, centred
- the large title "Forgot password", centred
- a white card with rounded corners and a soft shadow
- in grey: "Enter your email and we'll send you a link to choose a new password."
- an empty field with the label "Email" above it
- a wide violet button, "Send link", in white letters
- the link "Back to sign in", in violet and underlined
Step 3, on screen: the title "Sign in", with empty "Email" and "Password" fields.

## TC-503 — An empty email is refused
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: Forgot password page is open

Steps:
1. Leave "Email" empty
2. Click "Send link"

Expected: Message: "Enter a valid email address"
Where: just under the "Email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: you are still on "Forgot password". No box with a list of errors appears at the top.

## TC-504 — Something that isn't an email address is refused, and what you typed is kept
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: Forgot password page is open

Steps:
1. Type not-an-email in "Email"
2. Click "Send link"
3. Type one more letter, without pressing the button

Expected: Message: "Enter a valid email address"
Where: just under the "Email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says not-an-email, and you are still on "Forgot password".
Step 3, on screen: the red message and the red outline are gone.

## TC-505 — The cursor moves to the field that has the error, so it can be fixed straight away
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: Forgot password page, freshly reloaded

Steps:
1. Leave "Email" empty
2. Click "Send link" with the mouse
3. Without clicking anything, type abc

Expected: Step 2, message: "Enter a valid email address", in red under the "Email" field. The cursor is now blinking in that field, which has a violet ring around its red outline.
Step 3, on screen: the letters abc appear in the "Email" field.

## TC-506 — Asking for a link with a registered email shows the confirmation page
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: Forgot password page is open

Steps:
1. Type the email you signed up with
2. Click "Send link"

Expected: Message: "If an account exists for that email, we've sent a link."
On screen, from top to bottom:
- the ChatNow logo and the large title "Check your email", centred
- a white card with the message above, in black
- under it, in grey: "The link works for 60 minutes."
- the link "Back to sign in", in violet and underlined
Goes away: the "Email" field and the "Send link" button.

## TC-507 — An email with no account gets the same answer and no email, so nobody can find out who has an account
Type: Playwright
Playwright: a reset email goes once for a double click, says what it is for, and never goes to an address with no account

Preconditions: A second address you can read that has never signed up to ChatNow

Steps:
1. Go to https://qa-reset.chatnow.help/forgot-password
2. Type the second address and click "Send link"
3. Wait 5 minutes, then check that address's inbox and spam folder

Expected: Step 2, message: "If an account exists for that email, we've sent a link."
Step 2, on screen: the title "Check your email", the message above, "The link works for 60 minutes." in grey, and the link "Back to sign in". Nothing says that the address has no account.
Step 3, email: none from ChatNow, in the inbox or in spam.

## TC-508 — Capital letters in the email make no difference
Type: Playwright
Playwright: a reset email goes once for a double click, says what it is for, and never goes to an address with no account

Preconditions: Forgot password page is open. A minute or more since TC-506

Steps:
1. Type the email you signed up with, all in capitals
2. Click "Send link"
3. Check your inbox

Expected: Step 2, message: "If an account exists for that email, we've sent a link.", under the title "Check your email".
Step 3, email: a new one from ChatNow with the subject "Reset your password".

## TC-509 — A double click on "Send link" sends only one email
Type: Playwright
Playwright: a reset email goes once for a double click, says what it is for, and never goes to an address with no account

Preconditions: Forgot password page is open. A minute or more since TC-508. Note how many "Reset your password" emails you have

Steps:
1. Type the email you signed up with
2. Double-click "Send link"
3. Wait 2 minutes, then count the emails again

Expected: Step 2, on screen: the "Send link" button turns grey and its words change to "Sending link", with no spinner. This can be very quick. Then the title "Check your email" shows, with the message "If an account exists for that email, we've sent a link."
Step 3, email: exactly one more "Reset your password" email than before, not two.

## TC-510 — The main site asks which helpdesk you mean, as it can't reset a password by itself
Type: Playwright
Playwright: the main site asks which helpdesk before a password can be reset

Preconditions: None

Steps:
1. Go to https://chatnow.help/forgot-password

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Sign in", centred
- a white card with one field, "Subdomain", with ".chatnow.help" in grey inside its right-hand end
- the link "Forgot your subdomain?"
- a wide violet "Continue" button
- "New here? Create a helpdesk", where "Create a helpdesk" is a link
Not there: an "Email" field or the title "Forgot password".

## TC-511 — The reset email reaches the inbox, from the right sender
Type: Manual only
By hand because: A real inbox and its spam folder.

Preconditions: TC-506 done

Steps:
1. Open your inbox on your phone or computer
2. If the email isn't there, check the spam folder

Expected: Email, in the inbox and not in spam, within a few minutes:
- From: ChatNow, with the address accounts@chatnow.help
- Subject: "Reset your password"
- To: the address you signed up with

## TC-512 — The wording of the reset email
Type: Playwright
Playwright: a reset email goes once for a double click, says what it is for, and never goes to an address with no account

Preconditions: TC-511 passed

Steps:
1. Open the newest "Reset your password" email
2. Read it

Expected: Email, from top to bottom:
- "Choose a new password with this link:"
- a link with the words "Reset your password"
- "The link works for 60 minutes, once. If you didn't ask for this, you can ignore this email: your password stays the same."
Look: plain black text on white, with an ordinary underlined link. It has no logo, picture or button.

## TC-513 — The emailed link opens your own helpdesk, on a phone too
Type: Manual only
By hand because: A real phone, and a real email.

Preconditions: TC-511 passed. A phone

Steps:
1. On the phone, open the newest "Reset your password" email
2. Tap "Reset your password"
3. Look at the address at the top of the browser
4. Close the page without typing a password

Expected: Step 2, on screen: the ChatNow logo, the large title "Choose a new password", an empty "New password" field and a violet "Set new password" button.
Step 3, address: it starts with https://qa-reset.chatnow.help/ (your phone may shorten this to qa-reset.chatnow.help).

## TC-514 — The "Choose a new password" page looks right
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: TC-511 passed

Steps:
1. In Window 2, open the link from the newest "Reset your password" email
2. Read the page

Expected: On screen, from top to bottom:
- the ChatNow logo, centred
- the large title "Choose a new password", centred
- a white card with rounded corners and a soft shadow
- an empty field with the label "New password" above it
- under the field, in grey, an empty circle and "At least 10 characters"
- a wide violet button, "Set new password", in white letters

## TC-515 — The password rule ticks itself as you type
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: "Choose a new password" page is open

Steps:
1. Type nine-char
2. Add ! so that it is 10 characters long

Expected: Step 1, on screen: from the first letter, "At least 10 characters" under the field is red with a red X in front.
Step 2, on screen: as soon as you type the 10th character, the same words turn green with a green tick in front.
The password itself shows as dots the whole time.

## TC-516 — An empty password is refused
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: "Choose a new password" page is open

Steps:
1. Clear "New password"
2. Click "Set new password"

Expected: Message: "Use at least 10 characters"
Where: just under the "New password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is in grey with an empty circle.
Stays the same: you are still on "Choose a new password".

## TC-517 — A password that is too short is refused
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: "Choose a new password" page is open

Steps:
1. Type short
2. Click "Set new password"

Expected: Message: "Use at least 10 characters"
Where: just under the "New password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is also red, with a red X.
Stays the same: the 5 dots you typed are still in the field, and you are still on "Choose a new password".

## TC-518 — A password known from a data breach is refused
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: "Choose a new password" page is open

Steps:
1. Type password1234
2. Click "Set new password"

Expected: Message: "This password has appeared in a data breach. Choose a different password"
Where: just under the "New password" field, in red, with a red circle and exclamation mark in front. It may take two lines. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is green with a tick, as the password is long enough.
Stays the same: the dots are still in the field, and you are still on "Choose a new password".

## TC-519 — A password that is too long is refused with a message anyone can understand
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: "Choose a new password" page is open

Steps:
1. Copy this 129-character text and paste it as the password: aaaaaaaaaabbbbbbbbbbccccccccccddddddddddeeeeeeeeeeffffffffffgggggggggghhhhhhhhhhiiiiiiiiiijjjjjjjjjjkkkkkkkkkkllllllllllmmmmmmmmm
2. Click "Set new password"

Expected: Message: "Use 128 characters or fewer"
Where: just under the "New password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is green with a tick.
Stays the same: the dots are still in the field, and you are still on "Choose a new password".
Not there: computer wording such as "Too big: expected string to have <=128 characters".

## TC-520 — The link still works after passwords were refused
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: TC-516 to TC-519 done with the same link

Steps:
1. Reload the page

Expected: On screen: the title "Choose a new password", an empty "New password" field, the rule "At least 10 characters" in grey with an empty circle, and the violet "Set new password" button. The red message is gone.
Not there: the title "This link no longer works".

## TC-521 — A good password is saved and signs you in
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: "Choose a new password" page is open in Window 2. Window 1 is still signed in

Steps:
1. In Window 2, type Password B
2. Click "Set new password"

Expected: On screen: your inbox opens straight away, without asking you to sign in:
- the title "Inbox" and a violet "New ticket" button at the top of the list
- one ticket in the list, starting "SAMPLE: Unable to sign in", with a violet "New" label
- on the right, "No ticket open." and "Choose one from the list."
No message says that the password was changed.

## TC-522 — A reset signs you out everywhere else
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-521 passed

Steps:
1. In Window 1, reload the inbox

Expected: On screen: the inbox is gone. The title "Sign in" shows, with empty "Email" and "Password" fields and a violet "Sign in" button.
No message explains why you were signed out.

## TC-523 — The old password no longer works
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-522 passed. Window 1 shows the sign-in page

Steps:
1. In Window 1, type your email and Password A
2. Click "Sign in"

Expected: Message: "Email or password is wrong"
Where: just under the "Password" field, in red, with a red circle and exclamation mark in front. The "Password" field has a thick red outline; the "Email" field doesn't.
Stays the same: your email is still filled in, and you are still on "Sign in".
Goes away: the password you typed. The field is empty.

## TC-524 — The new password works
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-523 done

Steps:
1. In Window 1, type your email and Password B
2. Click "Sign in"

Expected: On screen: your inbox opens, with the title "Inbox", a violet "New ticket" button and the ticket starting "SAMPLE: Unable to sign in" in the list.
No error message shows.

## TC-525 — The reset shows in "Your recent sign-ins"
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-521 to TC-524 done, with no other sign-ins in between

Steps:
1. In Window 1, click your initials at the bottom left
2. Click "Your recent sign-ins"
3. Read the list from the top

Expected: On screen: the link "Back to inbox", the title "Your recent sign-ins", and in grey "Your last 10 sign-ins, failed sign-ins and sign-outs, newest first. Times are in Europe/London." (or the timezone you chose).
Then a list in this order, from the top:
1. "Signed in"
2. "Wrong password"
3. "Signed in"
4. "Signed out: password reset"
Each line has its words in bold on the left, the date and time on the right, such as "30 Dec 2026, 12:56", and under them in grey an IP address and your browser, such as "Chrome on macOS".

## TC-526 — A link that was already used no longer works
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-521 passed

Steps:
1. In Window 2, open again the same emailed link you used in TC-521

Expected: Message: "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes."
On screen, from top to bottom:
- the ChatNow logo and the large title "This link no longer works", centred
- a white card with the message above, in black, not red
- the link "Send a new link", in violet and underlined
Not there: a "New password" field.

## TC-527 — "Send a new link" lets you start again
Type: Playwright
Playwright: a forgotten password can be reset by email, which signs out other browsers and opens the inbox

Preconditions: TC-526 page is open

Steps:
1. Click "Send a new link"

Expected: On screen: the title "Forgot password", the line "Enter your email and we'll send you a link to choose a new password.", an empty "Email" field, a violet "Send link" button and the link "Back to sign in".

## TC-528 — A made-up link doesn't work
Type: Playwright
Playwright: choosing a new password ticks its rule, refuses an empty or leaked one, and leaves the link working

Preconditions: None

Steps:
1. Go to https://qa-reset.chatnow.help/reset-password?token=made-up

Expected: Message: "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes."
On screen: the title "This link no longer works", the message above in black, and the link "Send a new link", in violet and underlined.
Not there: a "New password" field.

## TC-536 — Asking for a new link cancels the earlier one
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: A minute or more since your last reset email. At most 3 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Ask for a link on the Forgot password page
2. Wait a minute, then ask for another one
3. When both emails have come, open the link in the older one
4. Open the link in the newer one

Expected: Step 3, message: "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes."
Step 3, on screen: the title "This link no longer works", the message above in black, and the link "Send a new link", in violet and underlined.
Step 4, on screen: the title "Choose a new password" and an empty "New password" field.

## TC-537 — Asking twice within a minute sends only one email
Type: Playwright
Playwright: a password reset is emailed once a minute, only the newest link works, and a refused form puts the cursor in its field

Preconditions: A minute or more since your last reset email. Note how many "Reset your password" emails you have. At most 3 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Ask for a link on the Forgot password page
2. Straight away, open the Forgot password page again and ask for another one
3. Wait 2 minutes, then count the emails again

Expected: Steps 1 and 2, message, both times: "If an account exists for that email, we've sent a link.", under the title "Check your email". Nothing says that you have to wait, as that would tell a stranger that the address has an account.
Step 3, email: exactly one more "Reset your password" email than before. Its link works.

## TC-529 — A link stops working after 60 minutes
Type: Manual only
By hand because: The link has to be an hour old.

Preconditions: A minute or more since your last reset email. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Ask for a new link on the Forgot password page and note the time
2. Don't open the link, and don't ask for another one: that would cancel it. Do rows of another area in the meantime
3. After 61 minutes, open it

Expected: Step 3, message: "This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes."
Step 3, on screen: the title "This link no longer works", the message above in black, and the link "Send a new link", in violet and underlined.
Not there: a "New password" field.

## TC-530 — A locked account is offered a reset
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: Window 2, signed out, on the sign-in page (your initials, then "Sign out")

Steps:
1. Type your email and a wrong password, and click "Sign in"
2. Do that 5 times in all
3. Click "Reset your password" in the red box

Expected: Tries 1 to 4, message: "Email or password is wrong", in red under the "Password" field.
Try 5, message: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Try 5, where: in red, in a box with a thin red outline at the top of the card, above "Email". The words "Reset your password" are bold and underlined. Your email is still filled in and the password is empty.
Step 3, on screen: the title "Forgot password", with an empty "Email" field and a violet "Send link" button.

## TC-531 — A reset unlocks the account at once
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-530 done less than 15 minutes ago. A minute or more since your last reset email. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Type your email and click "Send link"
2. Open the link in the newest "Reset your password" email in Window 2
3. Type Password C and click "Set new password"

Expected: Step 1, message: "If an account exists for that email, we've sent a link.", under the title "Check your email".
Step 2, on screen: the title "Choose a new password" and an empty "New password" field.
Step 3, on screen: your inbox opens, with the title "Inbox" and the violet "New ticket" button, although the 15 minutes aren't over.
Not there: the red box about the locked account.

## TC-532 — Both pages fit a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: A phone in light mode. A new reset link, asked for a minute or more after the last one. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. On the phone, go to https://qa-reset.chatnow.help/forgot-password
2. Open the emailed link and look at "Choose a new password"

Expected: Step 1, on screen: the logo, the title "Forgot password" on one line, and the card almost as wide as the phone, with the grey text, the "Email" field, the violet "Send link" button and "Back to sign in".
Step 2, on screen: the logo, the title "Choose a new password", which may take two lines, and the card with the "New password" field, the rule "At least 10 characters" and the violet "Set new password" button.
On both: nothing is cut off, nothing overlaps and the page doesn't move sideways. You can read everything without zooming, and the screen doesn't zoom in when you tap a field.

## TC-533 — Both pages look right in dark mode
Type: Playwright
Playwright: the keyboard alone asks for a reset link, and both pages follow the device's dark mode

Preconditions: Phone or computer switched to dark mode. A new reset link, asked for a minute or more after the last one. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Go to https://qa-reset.chatnow.help/forgot-password
2. Open the emailed link and look at "Choose a new password"

Expected: On both pages:
- the background is almost black
- the card is a slightly lighter dark purple-grey, with a thin edge and no shadow
- the title and labels are white or nearly white; the smaller text is light grey
- the field is dark with a thin grey edge
- the button is violet with white letters
- the logo's circle is light violet, and so are the links
Not there: any white or light-coloured box.

## TC-534 — The Forgot password page works with the keyboard only
Type: Playwright
Playwright: the keyboard alone asks for a reset link, and both pages follow the device's dark mode

Preconditions: A computer. Forgot password page, freshly reloaded. A minute or more since your last reset email. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Press Tab until "Email" is outlined, and type your email
2. Press Tab until "Send link" is outlined
3. Press Enter

Expected: Steps 1 and 2, on screen: a clear violet outline, with a small gap, moves from "Email" to "Send link" as you press Tab. Only one thing has the outline at a time.
Step 3, message: "If an account exists for that email, we've sent a link.", under the title "Check your email".

## TC-535 — A password manager can make and save the new password
Type: Manual only
By hand because: A real password manager.

Preconditions: A browser with a password manager, such as Safari's or 1Password. A new reset link, asked for a minute or more after the last one. At most 4 links asked for from this internet connection in the last hour, as the sixth is refused: after more, use another one, such as a phone's mobile data

Steps:
1. Open the emailed link
2. Click "New password" and let the password manager suggest a password
3. Accept it and click "Set new password"

Expected: Step 2, on screen: your password manager's own box appears by the "New password" field and offers a strong password.
Step 3, on screen: dots fill the field, and "At least 10 characters" turns green with a tick. After you click "Set new password", your inbox opens with the title "Inbox". Your password manager may ask to save or update the password.
Not there: a red error message.
