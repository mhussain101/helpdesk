# Area 4: Signing in and out
Release: R0 to R3b · Requirements: REQ-401 to REQ-409

Finding your helpdesk's sign-in page, signing in and out, the lock after 5 wrong passwords, "Your recent sign-ins", one email at two helpdesks, and the limit for each IP address.
The same rows are in the owner's test sheet, in the tab "Run – 04 Signing in and out", with the setup they start from.

Integration tests check what nobody can see or wait for by hand: 12 hours idle, with a fake clock (`src/features/auth/idle-sign-out.test.ts`, `sign-in-audit.test.ts`),
the end of a lock and of the IP address's 15 minutes (`sign-in.test.ts`, `ip-limit.test.ts`, `region-databases.test.ts`), the one-time hand-over link after confirming (`handover.test.ts`), and
the browsers' names (`browser-label.test.ts`).

- REQ-401 (TC-401, TC-402, TC-403, TC-404, TC-405, TC-406, TC-407, TC-408, TC-409, TC-410, TC-411, TC-468): As a staff member, I want to find my helpdesk's sign-in page so that I can get to my inbox.
- REQ-402 (TC-412, TC-413, TC-414, TC-415, TC-416, TC-417, TC-418, TC-419, TC-420, TC-421, TC-422, TC-423, TC-424, TC-466, TC-467, TC-469): As a staff member, I want only the right email and password to open my helpdesk so that nobody else can read our tickets.
- REQ-403 (TC-425, TC-426, TC-427, TC-428, TC-429, TC-430, TC-431, TC-432): As a staff member, I want to stay signed in until I sign out so that I can work without interruption, and leave safely.
- REQ-404 (TC-433, TC-434, TC-435, TC-436, TC-437, TC-438, TC-439, TC-440, TC-470): As a staff member, I want my account to lock after wrong passwords so that nobody can guess their way in.
- REQ-405 (TC-441, TC-442, TC-443, TC-444, TC-445, TC-446): As a staff member, I want to see my recent sign-ins so that I notice when someone else tries my account.
- REQ-406 (TC-447, TC-448, TC-449, TC-450, TC-451, TC-452, TC-453, TC-454): As someone with two businesses, I want one email to work at both helpdesks, apart from each other, so that one can't open or lock the other.
- REQ-407 (TC-455, TC-456, TC-457, TC-458, TC-459): As a staff member, I want signing in to work on any device, also without a mouse or without seeing the screen, so that I can work wherever I am.
- REQ-408 (TC-460, TC-461, TC-462): As the owner of a helpdesk, I want one place to be stopped after many failed sign-ins so that nobody can try passwords on all of us.
- REQ-409 (TC-463, TC-464, TC-465): As the owner, I want to test helpdesks on a preview, which has no subdomains, so that I can check a change before it is live.

## TC-401 — The main site's sign-in page looks right
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: Setup done. Window 2

Steps:
1. Go to https://chatnow.help
2. Click "Sign in"
3. Read the page and the browser tab

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Sign in", centred
- in a white card with a soft shadow: a "Subdomain" field, empty, with ".chatnow.help" in grey at its right-hand end
- the link "Forgot your subdomain?"
- a wide violet button, "Continue"
- "New here?" in grey, then the link "Create a helpdesk"
The links are violet and underlined.
Browser tab: "Sign in · ChatNow".
Not there: an "Email" or "Password" field.

## TC-402 — An empty subdomain is refused
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open, with nothing typed

Steps:
1. Click "Continue"

Expected: Message: "There's no helpdesk at this address"
Where: just under "Subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: you are still on the same page.

## TC-403 — A subdomain that nobody has is refused, and what you typed is kept
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open

Steps:
1. Type qa-nobody-here as Subdomain
2. Click "Continue"

Expected: Message: "There's no helpdesk at this address"
Where: just under "Subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says qa-nobody-here.

## TC-404 — A name that ChatNow keeps for itself is refused in the same way
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: TC-403 done

Steps:
1. Replace the subdomain with admin
2. Click "Continue"

Expected: Message: "There's no helpdesk at this address"
Where: just under "Subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field says admin.
Not there: any hint that this name is special.

## TC-405 — The cursor goes back to the subdomain after it is refused
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open, with nothing typed

Steps:
1. Click "Continue"
2. Type the letter q, without clicking anywhere first

Expected: Step 1, where: the cursor is in "Subdomain".
Step 2, on screen: the q is in "Subdomain".

## TC-406 — The message goes away as soon as you change the subdomain
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open. Clear the field and click "Continue", so that the message shows

Steps:
1. Type one letter in "Subdomain", without pressing the button

Expected: Goes away: "There's no helpdesk at this address" and the red outline.
Stays the same: the letter you typed.

## TC-407 — The right subdomain opens that helpdesk's own sign-in page
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open

Steps:
1. Type qa-signin as Subdomain
2. Click "Continue"

Expected: On screen: the button turns grey and says "Continuing" for a moment. Then the page "Sign in" with an "Email" and a "Password" field.
The address is https://qa-signin.chatnow.help/sign-in.

## TC-408 — Capital letters and spaces in the subdomain make no difference
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open

Steps:
1. Type two spaces, then QA-SignIn, as Subdomain
2. Click "Continue"

Expected: On screen: the page "Sign in" with an "Email" and a "Password" field.
The address is https://qa-signin.chatnow.help/sign-in, in small letters.

## TC-409 — A helpdesk's own sign-in page looks right
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: TC-408 done

Steps:
1. Read the page and the browser tab

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Sign in", centred
- in a white card with a soft shadow: an "Email" and a "Password" field, both empty
- a wide violet button, "Sign in"
- the link "Forgot password?"
- "New here?" in grey, then the link "Create a helpdesk"
The links are violet and underlined.
Browser tab: "Sign in · ChatNow".
Not there: a "Subdomain" field, or the link "Use another subdomain".

## TC-410 — "Create a helpdesk" leads to sign-up on the main site
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: TC-409 done

Steps:
1. Click "Create a helpdesk"

Expected: On screen: the sign-up page, with the title "Let's set up your helpdesk".
The address is https://chatnow.help/sign-up, without qa-signin in it.

## TC-411 — An address that no helpdesk has says so
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: Window 2

Steps:
1. Go to https://qa-nobody-here.chatnow.help/inbox
2. Read the page and the browser tab
3. Click "Go to chatnow.help"

Expected: Step 2, on screen: the ChatNow logo, the large title "There's no helpdesk at this address", centred, and a white card with one link, "Go to chatnow.help", in violet and underlined.
Browser tab: "No helpdesk here · ChatNow".
Step 3, on screen: ChatNow's landing page, at https://chatnow.help.

## TC-412 — Your email and password open the inbox
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: Window 2 is at https://qa-signin.chatnow.help/sign-in

Steps:
1. Type you+d1 as Email and Password A as Password
2. Click "Sign in"
3. Click your initials, at the bottom left

Expected: Step 2, on screen: the button turns grey and says "Signing in" for a moment. Then your inbox opens, with the title "Inbox" and the sample ticket "SAMPLE: Unable to sign in after a password reset" in the list.
Step 3, on screen: the menu shows your name, your email address, "QA Sign In" and "qa-signin.chatnow.help".
Not there: "Set up your helpdesk", which comes only once.

## TC-413 — A double click on "Sign in" signs you in once
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: TC-412 done

Steps:
1. In the menu, click "Sign out"
2. Type you+d1 and Password A
3. Double-click "Sign in"
4. Click your initials, then "Your recent sign-ins"

Expected: Step 3, on screen: your inbox opens.
Step 4, on screen: the first line says "Signed in" and the second "Signed out". There is one "Signed in" line for this sign-in, not two.

## TC-414 — Signing in with nothing filled in is refused
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: Window 2, signed out (your initials, then "Sign out"), at https://qa-signin.chatnow.help/sign-in

Steps:
1. Click "Sign in"

Expected: Message: "Enter your email and password"
Where: just under "Email", the first empty field, in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: you are still on "Sign in".

## TC-415 — A missing password is refused, and your email is kept
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type you+d1 as Email, and leave Password empty
2. Click "Sign in"

Expected: Message: "Enter your email and password"
Where: just under "Password", in red, with a red circle and exclamation mark in front. The field has a thick red outline. "Email" doesn't.
Stays the same: your email is still filled in.

## TC-416 — A missing email is shown at the email, not at the password
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in, freshly reloaded

Steps:
1. Leave Email empty, and type Password A as Password
2. Click "Sign in"

Expected: Message: "Enter your email and password"
Where: just under "Email", in red, with a red circle and exclamation mark in front. That field has a thick red outline, and the cursor is in it.
Not there: a red outline round "Password".

## TC-417 — A wrong password is refused
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type you+d1 as Email and a wrong password
2. Click "Sign in"

Expected: Message: "Email or password is wrong"
Where: just under "Password", in red, with a red circle and exclamation mark in front. The field has a thick red outline. "Email" doesn't.
Stays the same: you are still on "Sign in", and your email is still filled in.
Goes away: the password you typed. The field is empty.

## TC-418 — The cursor goes back to the password after it is refused
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: TC-417 done

Steps:
1. Type another wrong password and click "Sign in"
2. Type the letter x, without clicking anywhere first

Expected: Step 1, where: the cursor is in "Password".
Step 2, on screen: one dot is in "Password".

## TC-419 — The message goes away as soon as you change the password
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: The message from TC-418 shows. If it doesn't, sign in with a wrong password once

Steps:
1. Type one letter in "Password", without pressing the button

Expected: Goes away: "Email or password is wrong" and the red outline.
Stays the same: your email, and what you typed.

## TC-420 — An email with no account gets the same answer, so nobody can find out who works here
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type you+nobody as Email and a wrong password
2. Click "Sign in"

Expected: Message: "Email or password is wrong"
Where: just under "Password", in red, with a red circle and exclamation mark in front.
Stays the same: the email you typed is still filled in.
Not there: anything that says this email has no account.

## TC-421 — Another helpdesk's staff can't sign in at yours
Type: Playwright
Playwright: a helpdesk's sign-in and session are for its own staff only

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type you+b4 as Email and that address's own, right password (the owner of qa-confirm)
2. Click "Sign in"

Expected: Message: "Email or password is wrong"
Where: just under "Password", in red, with a red circle and exclamation mark in front.
Not there: any inbox, or anything that says this person has a helpdesk elsewhere.

## TC-422 — Something that isn't an email address is refused
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type not-an-email as Email and a wrong password
2. Click "Sign in"

Expected: Message: "Email or password is wrong"
Where: just under "Password", in red, with a red circle and exclamation mark in front.
Stays the same: "Email" still says not-an-email.

## TC-423 — Capital letters and spaces in the email make no difference
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type two spaces, then your you+d1 address in capital letters, as Email
2. Type Password A
3. Click "Sign in"

Expected: On screen: your inbox opens, with the title "Inbox".

## TC-424 — A password manager can save and fill in your sign-in
Type: Manual only
By hand because: a real password manager.

Preconditions: A browser with a password manager, such as Safari's or 1Password, signed out, at https://qa-signin.chatnow.help/sign-in

Steps:
1. Type you+d1 and Password A, and click "Sign in"
2. Let the password manager save them
3. Sign out, and let it fill in both fields
4. Click "Sign in"

Expected: Step 2, on screen: your password manager's own box offers to save the password for qa-signin.chatnow.help.
Step 3, on screen: it fills in your email address and the password, shown as dots.
Step 4, on screen: your inbox opens.

## TC-425 — You stay signed in after closing the browser
Type: Playwright
Playwright: staff stay signed in after closing the browser

Preconditions: Window 1, signed in at qa-signin. Close any private windows first: they are signed out when they close

Steps:
1. Quit the browser completely, with all its windows
2. Open it again
3. Go to https://qa-signin.chatnow.help/inbox

Expected: On screen: your inbox, with the title "Inbox". This window is Window 1 again.
Not there: the "Sign in" page.

## TC-426 — A signed-out visitor is sent to sign in, whatever page they ask for
Type: Playwright
Playwright: signed-out visitors are sent to sign in, and a ticket's address leads on to that ticket

Preconditions: A new private window (Window 2)

Steps:
1. Go to https://qa-signin.chatnow.help/inbox
2. Go to https://qa-signin.chatnow.help/customers
3. Go to https://qa-signin.chatnow.help/settings
4. Go to https://qa-signin.chatnow.help/recent-sign-ins
5. Go to https://chatnow.help/inbox

Expected: Steps 1 to 4, on screen, every time: "Sign in", with empty "Email" and "Password" fields. The address becomes https://qa-signin.chatnow.help/sign-in.
Step 5, on screen: "Sign in", with a "Subdomain" field.
Not there: any ticket, customer, setting or sign-in, not even for a moment.

## TC-427 — A ticket's address leads to that ticket once you signed in
Type: Playwright
Playwright: signed-out visitors are sent to sign in, and a ticket's address leads on to that ticket

Preconditions: Window 1 is in the inbox of qa-signin

Steps:
1. In Window 1, click the sample ticket and copy the address
2. Open that address in Window 2
3. Type you+d1 and a wrong password, and click "Sign in"
4. Type Password A and click "Sign in"

Expected: Step 2, on screen: "Sign in", with empty "Email" and "Password" fields.
Step 3, message: "Email or password is wrong", in red under "Password".
Step 4, on screen: the same ticket opens, "SAMPLE: Unable to sign in after a password reset", not just the inbox.

## TC-428 — "Sign out" takes you to the sign-in page
Type: Playwright
Playwright: signing out closes the helpdesk in every tab, but not in another browser

Preconditions: TC-427 done. Window 2 is signed in

Steps:
1. In Window 2, open the same helpdesk in a second tab as well
2. In the first tab, click your initials, then "Sign out"

Expected: On screen: "Sign in", with empty "Email" and "Password" fields and no message.
The address is https://qa-signin.chatnow.help/sign-in.

## TC-429 — The browser's Back button doesn't bring the inbox back
Type: Playwright
Playwright: signing out closes the helpdesk in every tab, but not in another browser

Preconditions: TC-428 done, in the first tab

Steps:
1. Click the browser's Back button
2. Reload the page

Expected: Both times, on screen: "Sign in", with empty fields.
Not there: your inbox, or any ticket.

## TC-430 — Signing out closes your other tabs too
Type: Playwright
Playwright: signing out closes the helpdesk in every tab, but not in another browser

Preconditions: TC-428 done. The second tab still shows the helpdesk

Steps:
1. Go to the second tab and reload it

Expected: On screen: "Sign in", with empty "Email" and "Password" fields.

## TC-431 — Signing out in one browser leaves the other signed in
Type: Playwright
Playwright: signing out closes the helpdesk in every tab, but not in another browser

Preconditions: TC-428 done

Steps:
1. In Window 1, reload the inbox

Expected: On screen: your inbox, with the title "Inbox".
Not there: the "Sign in" page.

## TC-432 — Opening the sign-in page doesn't sign you out
Type: Playwright
Playwright: signing out closes the helpdesk in every tab, but not in another browser

Preconditions: Window 1 is signed in at qa-signin

Steps:
1. In Window 1, go to https://qa-signin.chatnow.help/sign-in
2. Go to https://qa-signin.chatnow.help/inbox

Expected: Step 1, on screen: "Sign in", with empty "Email" and "Password" fields.
Step 2, on screen: your inbox opens at once, without asking for your password.

## TC-433 — Four wrong passwords don't lock the account, and signing in starts the count again
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: Window 2, signed out. Window 1 stays signed in

Steps:
1. In Window 2, go to https://qa-signin.chatnow.help/sign-in. Type you+d1 and a wrong password, and click "Sign in". Do this 4 times in all
2. Type Password A and click "Sign in"
3. Sign out

Expected: Step 1, message, every time: "Email or password is wrong"
Step 2, on screen: your inbox opens.
Not there: anything about a locked account.

## TC-434 — The fifth wrong password in a row locks the account
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-433 done

Steps:
1. Type you+d1 and a wrong password, and click "Sign in". Do this 5 times in all

Expected: Tries 1 to 4, message: "Email or password is wrong", in red under "Password". The 4 wrong passwords of TC-433 don't count any more.
Try 5, message: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Try 5, where: in red, in a box with a thin red outline at the top of the card, above "Email". "Reset your password" is a link, bold and underlined.
Stays the same: your email is still filled in.
Goes away: the password you typed.

## TC-435 — The right password is refused too while the account is locked
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-434 done, and less than 15 minutes since its fifth wrong password

Steps:
1. Type Password A and click "Sign in"

Expected: Message: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Where: in red, in a box at the top of the card.
Stays the same: you are still on "Sign in".
Not there: your inbox.

## TC-436 — A lock doesn't sign out a browser that is already signed in
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-435 done, and less than 15 minutes since the fifth wrong password of TC-434

Steps:
1. In Window 1, reload the inbox

Expected: On screen: your inbox, with the title "Inbox".
Not there: the "Sign in" page.

## TC-437 — More tries during the lock don't send more emails
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-436 done, and less than 15 minutes since the fifth wrong password of TC-434

Steps:
1. In Window 2, type a wrong password and click "Sign in"
2. Type another wrong password and click "Sign in"
3. Wait two minutes and look in your inbox and your spam folder

Expected: Steps 1 and 2, message: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Step 3: there is one email with the subject "Your account was locked", not three.

## TC-438 — The lock email reaches your inbox, from the right sender
Type: Manual only
By hand because: a real inbox and its spam folder.

Preconditions: TC-434 done

Steps:
1. Open your inbox on your phone or computer
2. If the email isn't there, check the spam folder

Expected: Email, in the inbox and not in spam, within a few minutes of the lock:
- From: ChatNow, with the address accounts@chatnow.help
- Subject: "Your account was locked"
- To: your you+d1 address

## TC-439 — The lock email says what happened, and leads to your own helpdesk
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-438 done

Steps:
1. Open the email and read it
2. Click "Reset your password" in it

Expected: Email: "Someone entered the wrong password for your account 5 times, so we locked it for 15 minutes. If this wasn't you, reset your password:", then the link "Reset your password".
Step 2, on screen: the page "Forgot password", with an empty "Email" field. The address is https://qa-signin.chatnow.help/forgot-password.
Not there: your password.

## TC-440 — The lock ends by itself after 15 minutes
Type: Manual only
By hand because: a wait of 15 minutes.

Preconditions: 15 minutes or more since the fifth wrong password of TC-434, and no reset since

Steps:
1. In Window 2, go to https://qa-signin.chatnow.help/sign-in
2. Type you+d1 and Password A, and click "Sign in"

Expected: On screen: your inbox opens, with the title "Inbox". The tries in between didn't make the 15 minutes longer.

## TC-441 — "Your recent sign-ins" looks right and leads back to the inbox
Type: Playwright
Playwright: the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first

Preconditions: TC-440 done. Window 1 is in the inbox of qa-signin

Steps:
1. In Window 1, click your initials, then "Your recent sign-ins"
2. Read the page and the browser tab
3. Click "Back to inbox"

Expected: Step 2, on screen, from top to bottom:
- the link "Back to inbox", in violet and underlined
- the title "Your recent sign-ins"
- in grey: "Your last 10 sign-ins, failed sign-ins and sign-outs, newest first. Times are in Europe/London."
- a white box with a line for each event. A line has what happened in bold, with the date and time at the far right, and under it in grey an IP address, a dot and the browser
Browser tab: "Your recent sign-ins · ChatNow".
Step 3, on screen: your inbox.

## TC-442 — Each line says when, where and with which browser
Type: Playwright
Playwright: the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first

Preconditions: TC-441 done

Steps:
1. In Window 2, sign out
2. Type you+d1 and a wrong password, and click "Sign in"
3. Type Password A and click "Sign in"
4. Click your initials, then "Your recent sign-ins", and read the first three lines

Expected: Step 4, on screen, from the top: "Signed in", "Wrong password", "Signed out".
Each has today's date and the London time you did it, such as "31 Dec 2026, 09:05", then your own IP address and your browser, such as "Chrome on macOS".

## TC-443 — A locked account shows what was tried
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-442 done

Steps:
1. Read on, under the first three lines

Expected: On screen, from the fourth line: "Signed in" (TC-440), then "Sign-in refused: account locked" three times, then "Wrong password" three times.
Each has the date and time, your IP address and Window 2's browser.

## TC-444 — The page shows the last 10 events only
Type: Playwright
Playwright: five wrong passwords lock the account, even against the right password, until a password reset

Preconditions: TC-443 done

Steps:
1. Count the lines

Expected: On screen: 10 lines.
Not there: older ones, such as the 4 wrong passwords of TC-433, or a way to see more.

## TC-445 — Other people's failed sign-ins aren't in your list
Type: Playwright
Playwright: the avatar menu links to your recent sign-ins, which lists sign-ins, a wrong password and a sign-out, newest first

Preconditions: TC-444 done

Steps:
1. In Window 2, sign out
2. Type you+nobody and a wrong password, and click "Sign in"
3. Type you+d1 and Password A, and click "Sign in"
4. Open "Your recent sign-ins"

Expected: Step 4, on screen: the first two lines say "Signed in" and "Signed out".
Not there: a "Wrong password" line for step 2.

## TC-446 — A sign-in on your phone is listed with the phone's own browser
Type: Manual only
By hand because: a real phone's browser and mobile connection.

Preconditions: Your phone, on mobile data

Steps:
1. On the phone, go to https://qa-signin.chatnow.help/sign-in and sign in with you+d1 and Password A
2. On the computer, reload "Your recent sign-ins"

Expected: Step 2, on screen: the first line says "Signed in", with the phone's browser, such as "Safari on iOS" or "Chrome on Android", and another IP address than the lines from your computer.

## TC-447 — An email that has a helpdesk can open a second one
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: Window 1, signed in at qa-signin. No VPN

Steps:
1. In Window 1, go to https://chatnow.help/sign-up
2. Sign up with you+d1 again, a different password (Password B), workspace name QA Sign Two, subdomain qa-signtwo, and timezone New York (under America)
3. Open the link in the newest email in the same window
4. Go through "Set up your helpdesk" and close "Reply to a sample ticket"

Expected: Step 2, on screen: "Check your email", as at any sign-up.
Email: a second "Confirm your email address". Not there: an email or message that says you already have an account.
Step 4, on screen: the inbox of the second helpdesk, at https://qa-signtwo.chatnow.help/inbox. The menu under your initials says "QA Sign Two".

## TC-448 — Each helpdesk takes its own password only
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: TC-447 done. Window 2, signed out of qa-signin

Steps:
1. In Window 2, go to https://qa-signtwo.chatnow.help/sign-in
2. Type you+d1 and Password A, and click "Sign in"
3. Type Password B and click "Sign in"
4. Go to https://qa-signin.chatnow.help/sign-in, type you+d1 and Password B, and click "Sign in"
5. Type Password A and click "Sign in"

Expected: Steps 2 and 4, message: "Email or password is wrong", in red under "Password".
Step 3, on screen: the inbox of qa-signtwo.
Step 5, on screen: the inbox of qa-signin.

## TC-449 — You can be signed in at both, and sign out of one
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: TC-448 done. Window 2 is signed in at both

Steps:
1. In Window 2, go to https://qa-signtwo.chatnow.help/inbox
2. Click your initials, then "Sign out"
3. Go to https://qa-signin.chatnow.help/inbox

Expected: Step 2, on screen: "Sign in", at https://qa-signtwo.chatnow.help/sign-in.
Step 3, on screen: the inbox of qa-signin, without asking for a password.

## TC-450 — Being signed in at your helpdesk doesn't open someone else's
Type: Playwright
Playwright: a helpdesk's sign-in and session are for its own staff only

Preconditions: TC-449 done. Window 2 is signed in at qa-signin

Steps:
1. In Window 2, go to https://qa-confirm.chatnow.help/inbox
2. Go to https://qa-confirm.chatnow.help/recent-sign-ins
3. Go to https://qa-signin.chatnow.help/inbox

Expected: Steps 1 and 2, on screen: "Sign in", with empty fields, at https://qa-confirm.chatnow.help/sign-in.
Step 3, on screen: your own inbox still opens.
Not there: a ticket or a sign-in of qa-confirm.

## TC-451 — Each helpdesk lists its own sign-ins only
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: TC-450 done

Steps:
1. In Window 1, go to https://qa-signtwo.chatnow.help/recent-sign-ins

Expected: On screen, newest first: "Signed out", "Signed in", "Wrong password", "Signed in". That is TC-449, TC-448 (two lines) and TC-447.
Not there: the lines of qa-signin, such as "Sign-in refused: account locked".

## TC-452 — Times are in the helpdesk's own timezone
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: TC-451 done

Steps:
1. Read the grey text under the title
2. Compare the time of the first line with the clock

Expected: On screen: "Times are in America/New_York." at the end of the grey text. The time of the first line is New York's, 5 hours behind London (4 hours for a few weeks in March and in autumn).

## TC-453 — A lock at one helpdesk leaves the other open
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: 15 minutes or more since the last wrong password. Window 2, signed out at both

Steps:
1. In Window 2, go to https://qa-signtwo.chatnow.help/sign-in. Type you+d1 and a wrong password, and click "Sign in". Do this 5 times in all
2. Go to https://qa-signin.chatnow.help/sign-in
3. Type you+d1 and Password A, and click "Sign in"

Expected: Step 1, message at the fifth try: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Step 3, on screen: the inbox of qa-signin.
Not there: a message about a locked account at qa-signin.

## TC-454 — A new password at one helpdesk leaves the other as it was
Type: Playwright
Playwright: one email signs up at two workspaces, and each has its own password, its own lock and its own sign-ins

Preconditions: TC-453 done

Steps:
1. In Window 2, go to https://qa-signtwo.chatnow.help/forgot-password, type you+d1 and click "Send link"
2. Open the link in the "Reset your password" email in Window 2, type a new password (Password C) and click "Set new password"
3. Go to https://qa-signin.chatnow.help/inbox, sign out, and sign in with you+d1 and Password A

Expected: Step 2, on screen: the inbox of qa-signtwo, although the 15 minutes aren't over.
Step 3, on screen: the inbox of qa-signin opens without asking for a password. After signing out, Password A still opens it.

## TC-455 — Both sign-in pages fit a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: A phone in light mode, signed out ("More", then "Sign out")

Steps:
1. On the phone, go to https://chatnow.help/sign-in
2. Type qa-signin and tap "Continue"
3. Tap "Email"

Expected: On both pages: the logo, the title and the card, which is almost as wide as the phone, with every field, button and link in it. ".chatnow.help" fits next to what you type.
Step 3, on screen: the phone's keyboard for email addresses, with an @. The page doesn't zoom in.
Nothing is cut off or overlaps, and the page doesn't move sideways.

## TC-456 — You can sign in and out on a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: TC-455 done

Steps:
1. Type you+d1 and Password A, and tap "Sign in"
2. Tap "More", at the bottom right, then "Your recent sign-ins"
3. Tap "Back to inbox", then "More", then "Sign out"

Expected: Step 1, on screen: your inbox.
Step 2, on screen: a menu with your name, "QA Sign In", "Settings", "Your details", "Your recent sign-ins" and "Sign out". Then the list, with every line inside its box. The page doesn't move sideways.
Step 3, on screen: "Sign in", with empty fields.

## TC-457 — These pages look right in dark mode
Type: Playwright
Playwright: the sign-in pages and your recent sign-ins follow the device's dark mode, and the keyboard alone signs in and out

Preconditions: Your computer is switched to dark mode. Window 1, signed in at qa-signin

Steps:
1. Go to https://chatnow.help/sign-in
2. Go to https://qa-signin.chatnow.help/sign-in
3. Go to https://qa-nobody-here.chatnow.help/inbox
4. Go to https://qa-signin.chatnow.help/recent-sign-ins
5. Switch back to light mode

Expected: On every page: the background is almost black, and the card or box is a slightly lighter dark purple-grey, with a thin edge and no shadow. Titles and labels are nearly white, and the smaller text is light grey. Links and the logo's circle are light violet.
On the first two: the fields are dark with a thin grey edge, and the button is violet with white letters.
Not there: any white or light-coloured box.

## TC-458 — You can sign in and out with the keyboard only
Type: Playwright
Playwright: the sign-in pages and your recent sign-ins follow the device's dark mode, and the keyboard alone signs in and out

Preconditions: Window 2, signed out, in light mode. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Go to https://chatnow.help/sign-in. Press Tab until you reach "Create a helpdesk"
2. Go back to "Subdomain" with Shift + Tab, type qa-signin and press Enter
3. Press Tab until you reach "Create a helpdesk"
4. Go back to "Email" with Shift + Tab, type you+d1, press Tab, type Password A and press Enter
5. Press Tab until your initials have an outline, and press Enter
6. Go to "Sign out" with the down arrow key, and press Enter

Expected: Step 1, on screen: a clear violet outline moves in this order: "Subdomain", "Forgot your subdomain?", "Continue", "Create a helpdesk". Only one thing has it at a time.
Step 3, on screen: the outline moves in this order: "Email", "Password", "Sign in", "Forgot password?", "Create a helpdesk".
Step 4, on screen: your inbox.
Step 5, on screen: the menu opens.
Step 6, on screen: "Sign in", with empty fields.

## TC-459 — A blind person hears why they can't sign in
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, signed out, at https://qa-signin.chatnow.help/sign-in

Steps:
1. Press Tab until you reach "Email", and type you+d1
2. Press Tab, type a wrong password and press Enter

Expected: Step 1, you hear: "Email".
Step 2, you hear: "Password", and that what you type is hidden. After Enter you hear, by itself: "Email or password is wrong".

## TC-460 — The 21st try from one place is refused
Type: Playwright
Playwright: twenty failed sign-ins from one IP address refuse the next, but not other addresses

Preconditions: 15 minutes or more since the last wrong password. Window 2, signed out. Your phone isn't on your Wi-Fi

Steps:
1. In Window 2, go to https://qa-signin.chatnow.help/sign-in
2. Type you+nobody as Email and a wrong password, and click "Sign in". Do this 20 times in all, within 10 minutes. Note the time of the first try
3. Type you+d1 and Password A, and click "Sign in"

Expected: Step 2, message, every time: "Email or password is wrong"
Step 3, message: "That's too many tries for now. Try again in 15 minutes."
Step 3, where: in red, in a box with a thin red outline at the top of the card, above "Email".
Stays the same: you are still on "Sign in", also with the right password.

## TC-461 — Someone in another place can still sign in
Type: Playwright
Playwright: twenty failed sign-ins from one IP address refuse the next, but not other addresses

Preconditions: TC-460 done, and less than 15 minutes since its first try. The phone uses mobile data

Steps:
1. On the phone, go to https://qa-signin.chatnow.help/sign-in
2. Type you+d1 and Password A, and tap "Sign in"

Expected: On screen: your inbox.
Not there: "That's too many tries for now."

## TC-462 — You can sign in again after 15 minutes
Type: Manual only
By hand because: a wait of 15 minutes.

Preconditions: 15 minutes or more since the first try of TC-460

Steps:
1. In Window 2, type you+d1 and Password A, and click "Sign in"

Expected: On screen: your inbox.

## TC-463 — A preview remembers the subdomain you chose
Type: Manual only
By hand because: only a preview does this.

Preconditions: A preview's address. In a private window, sign up there twice and go through setup each time: QA Preview One (qa-preview1, you+d2) and QA Preview Two (qa-preview2, you+d3), each with its own password. Then close that window and open a new private one

Steps:
1. Open the preview and click "Sign in"
2. Type qa-preview1 and click "Continue"
3. Sign in with you+d2 and its password
4. Click your initials, then "Sign out"

Expected: Step 1, on screen: "Sign in", with a "Subdomain" field that ends in ".chatnow.help".
Step 2, on screen: "Email" and "Password". The address is still the preview's own.
Step 3, on screen: the inbox of QA Preview One.
Step 4, on screen: "Email" and "Password" again, not "Subdomain".

## TC-464 — "Use another subdomain" goes back to choosing one, and signs you out
Type: Manual only
By hand because: only a preview does this.

Preconditions: TC-463 done. Sign in again as in its step 3

Steps:
1. Go to the preview's address with /sign-in after it
2. Click "Use another subdomain", under "Forgot password?"
3. Type qa-preview1 and click "Continue"
4. Go to the preview's address with /inbox after it

Expected: Step 2, on screen: "Sign in", with an empty "Subdomain" field.
Step 3, on screen: "Email" and "Password".
Step 4, on screen: "Email" and "Password" again. You are signed out.
Only a preview has the link "Use another subdomain".

## TC-465 — Each helpdesk on a preview lets in its own staff only
Type: Manual only
By hand because: only a preview does this.

Preconditions: TC-464 done

Steps:
1. Go to the preview's address with /sign-in after it, and click "Use another subdomain"
2. Type qa-preview2 and click "Continue"
3. Sign in with you+d2 and its password (the owner of the other helpdesk)
4. Sign in with you+d3 and its password

Expected: Step 3, message: "Email or password is wrong"
Where: just under "Password", in red, with a red circle and exclamation mark in front.
Step 4, on screen: the inbox of QA Preview Two.

## TC-466 — "Enter your email and password" goes away as soon as you change either one
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in, freshly reloaded, both fields empty

Steps:
1. Click "Sign in"
2. Type one letter in "Password", without pressing the button

Expected: Step 1, message: "Enter your email and password", in red under "Email".
Step 2, goes away: the message, and the red outline round "Email".

## TC-467 — "Email or password is wrong" goes away as soon as you change the email
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Sign in with you+d1 as Email and a wrong password
2. Type one letter at the end of "Email", without pressing the button

Expected: Step 1, message: "Email or password is wrong", in red under "Password".
Step 2, goes away: the message, and the red outline round "Password".

## TC-468 — A refused subdomain keeps its capitals and spaces
Type: Playwright
Playwright: the main site's sign-in asks for your subdomain, refuses one with no helpdesk, and leads to that helpdesk's own sign-in page

Preconditions: https://chatnow.help/sign-in is open

Steps:
1. Type a space, then Nobody-Here, then another space as Subdomain
2. Click "Continue"

Expected: Message: "There's no helpdesk at this address", in red under "Subdomain".
Stays the same: the subdomain is as you typed it, with its capitals and both spaces. The cursor is in it.

## TC-469 — A refused email keeps its capitals
Type: Playwright
Playwright: signing in needs the right email and password, however the email is typed, and a double click signs in once

Preconditions: https://qa-signin.chatnow.help/sign-in is open

Steps:
1. Type you+nobody as Email in capital letters, and a wrong password
2. Click "Sign in"

Expected: Message: "Email or password is wrong", in red under "Password". The cursor is in "Password", which is empty.
Stays the same: the email is still in capital letters.

## TC-470 — A lock is told on the screen even when its email can't be sent
Type: Playwright
Playwright: the fifth wrong password says the account is locked even while no email can be sent

Preconditions: a verified account that isn't locked, on a computer running the app, signed out. Only there can you stop the emails: `chmod 555 .data/emails`, and `chmod 755 .data/emails` to let them go again

Steps:
1. Open the helpdesk's sign-in page, type your email and a wrong password, and click "Sign in". Do this 4 times
2. Stop the emails
3. Type a wrong password once more and click "Sign in"
4. Let the emails go again
5. Type the right password and click "Sign in"
6. Click "Reset your password" in the message

Expected: Step 3, message, after about two seconds: "This account is locked for 15 minutes after too many wrong passwords. Reset your password to sign in now."
Step 3, where: in red, in a box at the top of the card, above "Email".
Step 5: the same message.
Step 6, on screen: the page "Forgot password".
Not there: a message that something went wrong, or an email with the subject "Your account was locked".
