# Area 6: Forgot your subdomain
Release: R2 to R3b · Requirements: REQ-601 to REQ-606

"Send reminder" on the main site, for staff who don't know their helpdesk's address any more: asking with an email, the answer that is the same for
everyone, the email, one that names several helpdesks, and the limits. The same rows are in the owner's test sheet, in the tab "Run – 06 Forgot your subdomain", with the
setup they start from.

Integration tests (`src/features/auth/subdomain-reminder.test.ts`, `region-databases.test.ts`, `main-database.test.ts`) check what nobody can see or make by hand: when
each limit ends, that they are counted apart from those of "Check your email", what is kept of who asked and for how long, and a data region that can't be reached.

- REQ-601 (TC-601, TC-602, TC-603, TC-604, TC-605, TC-606, TC-607, TC-608, TC-609, TC-610, TC-611, TC-612, TC-613, TC-614): As a staff member who has forgotten my helpdesk's address, I want to ask for a reminder with only my email so that I can find my way back in.
- REQ-602 (TC-615, TC-616, TC-617, TC-618): As a staff member, I want the reminder to tell me my address and take me there so that I can sign in straight away.
- REQ-603 (TC-619, TC-620, TC-621, TC-622): As someone who works at several helpdesks with one email, I want the reminder to name them all so that I can choose the right one.
- REQ-604 (TC-623, TC-624, TC-625, TC-626, TC-627, TC-628): As a staff member, I want reminders to be limited so that nobody can fill my inbox or guess who has a helpdesk.
- REQ-605 (TC-629, TC-630, TC-631, TC-632): As a staff member, I want this page to work on any device so that I can get my address wherever I am.
- REQ-606 (TC-633, TC-634): As the owner trying a new version on its preview, I want reminders to work there too, where helpdesks have no address of their own.

## TC-601 — The "Forgot your subdomain?" link is under the Subdomain field and opens the reminder page
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: Private window, signed out

Steps:
1. Go to https://chatnow.help
2. Click "Sign in"
3. Read the page
4. Click "Forgot your subdomain?"

Expected: Step 3, on screen, from top to bottom:
- the ChatNow logo and the large title "Sign in", centred
- a white card with one field, "Subdomain", with ".chatnow.help" in grey inside its right-hand end
- just under the field, the link "Forgot your subdomain?", in violet and underlined
- a wide violet "Continue" button
- "New here? Create a helpdesk", where "Create a helpdesk" is a link
Step 4, on screen: the title "Send reminder". The address ends in /forgot-subdomain.

## TC-602 — The "Send reminder" page looks right and leads back to sign-in
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: "Send reminder" is open (TC-601)

Steps:
1. Read the page and the browser tab
2. Click "Back to sign in"
3. Press the browser's Back button

Expected: Step 1, on screen, from top to bottom:
- the ChatNow logo, centred
- the large title "Send reminder", centred
- a white card with rounded corners and a soft shadow
- in grey: "Fill in your email below and we'll send you a quick reminder of the unique web address you chose when setting up your account."
- an empty field with the label "Work email" above it
- a wide violet button, "Remind me", in white letters
- the link "Back to sign in", in violet and underlined
Step 1, browser tab: "Send reminder · ChatNow".
Step 2, on screen: the title "Sign in", with an empty "Subdomain" field.
Step 3, on screen: the title "Send reminder" again, with an empty "Work email" field.

## TC-603 — An empty email is refused
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: "Send reminder" is open, with nothing typed

Steps:
1. Leave "Work email" empty
2. Click "Remind me"

Expected: Message: "Enter a valid email address"
Where: just under the "Work email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: you are still on "Send reminder". No box appears at the top of the card.

## TC-604 — Something that isn't an email address is refused, and what you typed is kept
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: "Send reminder" is open

Steps:
1. Type not-an-email in "Work email"
2. Click "Remind me"

Expected: Message: "Enter a valid email address"
Where: just under the "Work email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says not-an-email, and you are still on "Send reminder".

## TC-605 — The message goes away as soon as you change the email
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-604 done, with the red message showing

Steps:
1. Click at the end of "Work email"
2. Type one more letter, without pressing the button

Expected: Step 2, goes away: the message "Enter a valid email address" and the red outline. The field has its thin grey edge again, with a violet ring around it while the cursor is in it.
Stays the same: what you typed.

## TC-606 — The cursor moves to the field that has the error, so it can be fixed straight away
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: "Send reminder", freshly reloaded

Steps:
1. Leave "Work email" empty
2. Click "Remind me" with the mouse
3. Without clicking anything, type abc

Expected: Step 2, message: "Enter a valid email address", in red under the "Work email" field. The cursor is now blinking in that field, which has a violet ring around its red outline.
Step 3, on screen: the letters abc appear in "Work email".

## TC-607 — An email that ChatNow already knows from a link is filled in
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: None

Steps:
1. Go to https://chatnow.help/sign-in?email=priya@example.com
2. Click "Forgot your subdomain?"

Expected: Step 2, on screen: the title "Send reminder", with priya@example.com already in "Work email".
Not there: a message, as nothing has been sent yet.

## TC-608 — Asking with your helpdesk's email shows the answer
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: "Send reminder" is open. An hour since your last try, or none yet. Uses 1 try.

Steps:
1. Type you+s1's full address in "Work email"
2. Click "Remind me"

Expected: Message: "If that email has a workspace, we've sent a reminder"
Where: in green, in a box with a thin green outline at the top of the card, above the grey text.
Stays the same: the title "Send reminder", the grey text, the field with your address still in it, "Remind me" and "Back to sign in".

## TC-609 — A mistake after the answer takes the answer away
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-608 done, with the green box showing

Steps:
1. Clear "Work email" and type not-an-email
2. Click "Remind me"

Expected: Message: "Enter a valid email address"
Where: just under the "Work email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Goes away: the green box, so the page never says yes and no at once.

## TC-610 — An email with no helpdesk gets the same answer and no email, so nobody can find out who has an account
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: "Send reminder" is open. Uses 1 try.

Steps:
1. Type you+s2's full address in "Work email"
2. Click "Remind me"
3. Wait 5 minutes, then check the inbox and spam folder for an email to you+s2

Expected: Step 2, message: "If that email has a workspace, we've sent a reminder"
Step 2, where: in green, in a box with a thin green outline at the top of the card, above the grey text. Nothing says that the address has no helpdesk.
Step 3, email: none from ChatNow to you+s2.

## TC-611 — Reloading the page starts again and sends nothing
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-610 done, with the green box showing

Steps:
1. Reload the page

Expected: On screen: the title "Send reminder", the grey text, an empty "Work email" field, "Remind me" and "Back to sign in".
Goes away: the green box.
Not there: a question from your browser about sending the form again.

## TC-612 — Someone who hasn't confirmed their email gets the same answer and no reminder
Type: Playwright
Playwright: an email with two workspaces asks for a reminder and one email names both

Preconditions: Setup, step 3: you+s5 signed up for qa-remind-wait and never opened the email. Uses 1 try.

Steps:
1. Type you+s5's full address in "Work email"
2. Click "Remind me"
3. Wait 5 minutes, then look for emails to you+s5

Expected: Step 2, message: "If that email has a workspace, we've sent a reminder"
Step 2, where: in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 3, email: only "Confirm your email address", from when you signed up. No reminder.

## TC-613 — Capital letters and spaces around the email make no difference
Type: Playwright
Playwright: a reminder goes once for a double click, at most once a minute and 3 times a day, whatever the email's capitals

Preconditions: "Send reminder" is open. A minute or more since TC-608. Uses 1 try.

Steps:
1. Type a space, then you+s1's full address in capitals, then another space
2. Click "Remind me"
3. Check your inbox

Expected: Step 2, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 3, email: a new one from ChatNow with the subject "Your helpdesk's address".

## TC-614 — A double click on "Remind me" sends only one email
Type: Playwright
Playwright: a reminder goes once for a double click, at most once a minute and 3 times a day, whatever the email's capitals

Preconditions: "Send reminder" is open. A minute or more since TC-613. Note how many "Your helpdesk's address" emails you have. Uses 1 try.

Steps:
1. Type you+s1's full address in "Work email"
2. Double-click "Remind me"
3. Wait 2 minutes, then count the emails again

Expected: Step 2, on screen: the button turns grey and its words change to "Sending reminder", with no spinner. This can be very quick. Then the button is violet and says "Remind me" again.
Step 2, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 3, email: exactly one more "Your helpdesk's address" email than before, not two.

## TC-615 — The reminder reaches the inbox, from the right sender
Type: Manual only
By hand because: A real inbox and its spam folder.

Preconditions: TC-608 done

Steps:
1. Open your inbox on your phone or computer
2. If the email isn't there, check the spam folder

Expected: Email, in the inbox and not in spam, within a few minutes:
- From: ChatNow, with the address accounts@chatnow.help
- Subject: "Your helpdesk's address"
- To: you+s1's full address

## TC-616 — The wording of the reminder
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-615 passed

Steps:
1. Open the newest "Your helpdesk's address" email
2. Read it

Expected: Email, from top to bottom:
- "You asked for a reminder of your helpdesk's address."
- "Your subdomain is qa-remind, so your helpdesk is at qa-remind.chatnow.help.", with the first qa-remind in bold
- a link with the words "Sign in"
- "If this wasn't you, you can ignore this email. Nothing has changed."
Look: plain black text on white, with an ordinary underlined link. It has no logo, picture or button.

## TC-617 — The link opens your own helpdesk's sign-in page, with your email filled in
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-615 passed. Private window, signed out

Steps:
1. In the private window, open the "Sign in" link from the email
2. Look at the address and the page
3. Type qa-remind's password and click "Sign in"

Expected: Step 2, address: it starts with https://qa-remind.chatnow.help/sign-in.
Step 2, on screen: the title "Sign in", your address already in "Email", an empty "Password" field, a violet "Sign in" button and "Forgot password?".
Step 3, on screen: qa-remind's inbox, with the title "Inbox".
Not there: a question about your subdomain. The link by itself doesn't sign you in.

## TC-618 — The reminder reads well and its link works on a phone
Type: Manual only
By hand because: A real phone, and a real email.

Preconditions: TC-615 passed. A phone

Steps:
1. On the phone, open the newest "Your helpdesk's address" email
2. Tap "Sign in"
3. Look at the address at the top of the browser

Expected: Step 1, on screen: the whole email fits the width of the phone, and nothing has to be zoomed.
Step 2, on screen: the ChatNow logo, the large title "Sign in", your address already in "Email", an empty "Password" field and a violet "Sign in" button.
Step 3, address: it starts with https://qa-remind.chatnow.help/ (your phone may shorten this to qa-remind.chatnow.help).

## TC-619 — One reminder names both helpdesks of the same email, in alphabetical order
Type: Playwright
Playwright: an email with two workspaces asks for a reminder and one email names both

Preconditions: Setup, step 3: you+s3 has qa-remind-b and then qa-remind-a, both in "UK (London)". An hour since TC-608. Uses 1 try.

Steps:
1. On "Send reminder", type you+s3's full address and click "Remind me"
2. Check your inbox and read the email

Expected: Step 1, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 2, email: one, not two, with the subject "Your helpdesks' addresses". From top to bottom:
- "You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks."
- "qa-remind-a.chatnow.help" in bold, with the link "Sign in" under it
- "qa-remind-b.chatnow.help" in bold, with the link "Sign in" under it
- "If this wasn't you, you can ignore this email. Nothing has changed."

## TC-620 — Each link opens its own helpdesk, with its own password
Type: Playwright
Playwright: an email with two workspaces asks for a reminder and one email names both

Preconditions: TC-619 done

Steps:
1. In the private window, open the first "Sign in" link
2. Type qa-remind-a's password and click "Sign in"
3. Open the second "Sign in" link
4. Type qa-remind-b's password and click "Sign in"

Expected: Step 1, on screen: the title "Sign in", your address already in "Email" and an empty "Password" field. The address starts with https://qa-remind-a.chatnow.help/.
Step 2, on screen: qa-remind-a's inbox, with the title "Inbox".
Step 3, on screen: the same page, but the address starts with https://qa-remind-b.chatnow.help/. You aren't signed in there yet.
Step 4, on screen: qa-remind-b's inbox, with the title "Inbox".

## TC-621 — The reminder names the new subdomain after a change
Type: Playwright
Playwright: after a change of subdomain, a reminder names the new one

Preconditions: TC-620 done, so the private window is signed in at qa-remind-a. A minute or more since TC-619. Uses 1 try.

Steps:
1. Go to https://qa-remind-a.chatnow.help/settings/workspace and click "Change subdomain"
2. In the box that opens, type qa-remind-z as "New subdomain" and qa-remind-a's password as "Your password", and click "Change subdomain"
3. Go to https://chatnow.help/forgot-subdomain, type you+s3's full address and click "Remind me"
4. Read the new email, and open the link under qa-remind-z.chatnow.help

Expected: Step 3, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 4, email: "Your helpdesks' addresses" names qa-remind-b.chatnow.help and then qa-remind-z.chatnow.help.
Step 4, on screen: the title "Sign in", with your address already in "Email". The address starts with https://qa-remind-z.chatnow.help/.
Not there: qa-remind-a, anywhere in the email.

## TC-622 — Helpdesks in two data regions send a reminder each
Type: Playwright
Playwright: one email signs up in the UK and in the EU, each verified through its own link, and a reminder comes from each region

Preconditions: Setup, step 3: you+s4 has qa-remind-uk in "UK (London)" and qa-remind-eu in "EU (Frankfurt)". Uses 1 try.

Steps:
1. On "Send reminder", type you+s4's full address and click "Remind me"
2. Check your inbox

Expected: Step 1, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text. Nothing says that there will be two emails.
Step 2, email: two, both with the subject "Your helpdesk's address". One says "Your subdomain is qa-remind-uk, so your helpdesk is at qa-remind-uk.chatnow.help." and the other "Your subdomain is qa-remind-eu, so your helpdesk is at qa-remind-eu.chatnow.help."

## TC-623 — Asking twice within a minute sends nothing new, and asking after it does
Type: Playwright
Playwright: a reminder goes once for a double click, at most once a minute and 3 times a day, whatever the email's capitals

Preconditions: Straight after TC-622, with you+s4 still in "Work email". Uses 2 tries.

Steps:
1. Click "Remind me" again within a minute
2. Wait 2 minutes, then count the "Your helpdesk's address" emails to you+s4
3. Click "Remind me" once more, and check your inbox

Expected: Steps 1 and 3, message, both times: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text. Nothing says that you have to wait, as that would tell a stranger that the address has a helpdesk.
Step 2, email: still the two from TC-622.
Step 3, email: two more, one for each helpdesk.

## TC-624 — Mistakes don't use up your tries
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: "Send reminder" is open. An hour since TC-619. Uses 1 try.

Steps:
1. Type not-an-email in "Work email" and click "Remind me" 6 times, waiting each time until the button is violet
2. Type you+s2's full address and click "Remind me"

Expected: Step 1, message, every time: "Enter a valid email address", in red under the field.
Step 2, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Not there: "That's too many tries for now. Try again in an hour."

## TC-625 — An address gets at most 3 reminders in 24 hours
Type: Playwright
Playwright: a reminder goes once for a double click, at most once a minute and 3 times a day, whatever the email's capitals

Preconditions: TC-608, TC-613 and TC-614 done in the last 24 hours: three reminders to you+s1. Uses 1 try.

Steps:
1. On "Send reminder", type you+s1's full address and click "Remind me"
2. Wait 5 minutes, then count the "Your helpdesk's address" emails to you+s1

Expected: Step 1, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text. Nothing says that the limit is reached.
Step 2, email: still three. No fourth one.

## TC-626 — The 6th try in an hour is refused, whoever's email it is
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: TC-624 and TC-625 done within the hour: 2 tries used. Uses the other 3, and blocks "Remind me" on this connection for an hour

Steps:
1. On "Send reminder", type you+s2's full address and click "Remind me" 3 times, waiting for the green box each time
2. Click "Remind me" a 4th time
3. Type you+s1's full address and click "Remind me"

Expected: Step 1, message, every time: "If that email has a workspace, we've sent a reminder", in green.
Steps 2 and 3, message, both times: "That's too many tries for now. Try again in an hour."
Steps 2 and 3, where: in red, in a box with a thin red outline at the top of the card, where the green box was.
Stays the same: the address you typed is still in "Work email", and "Remind me" is still violet.
Goes away: the green box.

## TC-627 — The limit doesn't stop people on another internet connection
Type: Playwright
Playwright: a forgotten subdomain is emailed to its staff, with one answer for every email and 5 tries an hour

Preconditions: Straight after TC-626. A phone, with Wi-Fi switched off so that it uses mobile data

Steps:
1. On the phone, go to https://chatnow.help/forgot-subdomain
2. Type you+s2's full address and tap "Remind me"

Expected: Message: "If that email has a workspace, we've sent a reminder"
Where: in green, in a box with a thin green outline at the top of the card, above the grey text.
Not there: "That's too many tries for now. Try again in an hour."

## TC-628 — You can ask again after an hour
Type: Manual only
By hand because: The hour has to pass.

Preconditions: An hour or more since TC-624. Uses 1 try.

Steps:
1. On the computer, go to https://chatnow.help/forgot-subdomain
2. Type you+s2's full address and click "Remind me"

Expected: Message: "If that email has a workspace, we've sent a reminder"
Where: in green, in a box with a thin green outline at the top of the card, above the grey text.
Not there: "That's too many tries for now. Try again in an hour."

## TC-629 — The page fits a phone
Type: Manual only
By hand because: How it looks on a real phone, and the phone's own keyboard.

Preconditions: A phone in light mode, on Wi-Fi or mobile data. Uses 1 try.

Steps:
1. On the phone, go to https://chatnow.help/forgot-subdomain and read the page
2. Type you+s2's full address and tap "Remind me"

Expected: Step 1, on screen: the logo, the title "Send reminder" on one line, and the card almost as wide as the phone, with the grey text, the "Work email" field, the violet "Remind me" button and "Back to sign in".
Step 2, on screen: the phone's keyboard has an @ key. Then the green box shows "If that email has a workspace, we've sent a reminder", on two lines if it needs them.
Nothing is cut off, nothing overlaps and the page doesn't move sideways. The screen doesn't zoom in when you tap the field.

## TC-630 — The page fits a very narrow window
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: A computer. Uses 1 try.

Steps:
1. Go to https://chatnow.help/forgot-subdomain, type you+s2's full address and click "Remind me"
2. Make the browser window as narrow as it goes, or zoom in to 300%

Expected: On screen: the green box, the grey text, the field, the "Remind me" button and "Back to sign in" are all inside the white card, with space on both sides. Long lines go on to the next line.
Not there: a scroll bar at the bottom, or anything cut off.

## TC-631 — The page looks right in dark mode
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: Phone or computer switched to dark mode. Uses 1 try.

Steps:
1. Go to https://chatnow.help/forgot-subdomain
2. Type you+s2's full address and click "Remind me"

Expected: On screen:
- the background is almost black
- the card is a slightly lighter dark purple-grey, with a thin edge and no shadow
- the title and "Work email" are nearly white; the text above the field is light grey
- the field is dark with a thin grey edge
- the button is violet with white letters
- the logo's circle and the link are light violet
- after step 2, the box at the top has light green words and a thin light green outline
Not there: any white or light-coloured box.

## TC-632 — The page works with the keyboard only
Type: Playwright
Playwright: the reminder page refuses an empty email, works with the keyboard alone, and fits a narrow window and dark mode

Preconditions: A computer. "Send reminder", freshly reloaded. Uses 1 try.

Steps:
1. Press Tab until "Work email" is outlined, and type you+s2's full address
2. Press Tab until "Remind me" is outlined
3. Press Enter

Expected: Steps 1 and 2, on screen: a clear violet outline, with a small gap, moves from "Work email" to "Remind me" as you press Tab. Only one thing has the outline at a time.
Step 3, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.

## TC-633 — A preview's reminder names the subdomain, and its link asks for it
Type: Manual only
By hand because: Only a real preview has no subdomains, and the email is a real one.

Preconditions: The preview link on the newest open pull request on GitHub that isn't called "Batch …", opened in a new private window. On it, sign up with you+s6, workspace name QA Preview and subdomain qa-prev-c, confirm the email and finish setup. Then close every private window and open a new one

Steps:
1. On the preview, click "Sign in", then "Forgot your subdomain?"
2. Type you+s6's full address and click "Remind me"
3. Open the email "Your helpdesk's address" and read it
4. Open its "Sign in" link in the private window
5. Type qa-prev-c and click "Continue"
6. Type the password and click "Sign in"

Expected: Step 2, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 3, email, in the inbox and not in spam: "You asked for a reminder of your helpdesk's address.", "Your subdomain is qa-prev-c.", the link "Sign in", and "If this wasn't you, you can ignore this email. Nothing has changed." It names no web address.
Step 4, on screen: the preview's "Sign in" page, with an empty "Subdomain" field.
Step 5, on screen: the title "Sign in", with your address already in "Email".
Step 6, on screen: the inbox.

## TC-634 — A preview's reminder names both helpdesks of one email
Type: Manual only
By hand because: Only a real preview has no subdomains, and the email is a real one.

Preconditions: The same preview. On it, sign up twice with you+s7 and the same data region, with subdomain qa-prev-b first and qa-prev-a second, each with its own password. Confirm both. Then close every private window and open a new one

Steps:
1. On the preview, click "Sign in", then "Forgot your subdomain?"
2. Type you+s7's full address and click "Remind me"
3. Open the email "Your helpdesks' addresses", on a computer and on a phone
4. Open its first "Sign in" link in the private window
5. Type qa-prev-a and click "Continue"
6. Type qa-prev-a's password and click "Sign in"

Expected: Step 2, message: "If that email has a workspace, we've sent a reminder", in green, in a box with a thin green outline at the top of the card, above the grey text.
Step 3, email, one only, in the inbox and not in spam: "You asked for a reminder of your helpdesk's address. This email address signs in at 2 helpdesks.", then "qa-prev-a" and "qa-prev-b", in that order, each in bold with the link "Sign in" under it, then "If this wasn't you, you can ignore this email. Nothing has changed." It fits the phone.
Step 4, on screen: the preview's "Sign in" page, with an empty "Subdomain" field.
Step 5, on screen: the title "Sign in", with your address already in "Email".
Step 6, on screen: qa-prev-a's inbox.

