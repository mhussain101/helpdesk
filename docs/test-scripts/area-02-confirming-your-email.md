# Area 2: Confirming your email
Release: R0 to R3b · Requirements: REQ-201 to REQ-209

What a new owner sees between signing up and "Set up your helpdesk": "Check your email", "Change email address", the email and its link.
The same rows are in the owner's test sheet, in the tab "Run – 02 Confirming your email", with the setup they start from.

- REQ-201 (TC-201, TC-202, TC-203, TC-204, TC-205): As a new owner, I want to ask for my confirmation email again so that I can carry on when it doesn't arrive.
- REQ-202 (TC-206, TC-207): As a new owner, I want a clear email from a sender I recognise so that I dare to click its link.
- REQ-203 (TC-208, TC-209, TC-210, TC-211, TC-212, TC-213, TC-214, TC-215, TC-216, TC-217, TC-218, TC-219, TC-220): As a new owner who mistyped my address, I want to correct it so that I don't have to sign up again.
- REQ-204 (TC-221, TC-222): As a new owner, I want one click in the email to open my helpdesk so that I can start.
- REQ-205 (TC-223, TC-224, TC-225, TC-226, TC-227, TC-228): As a new owner, I want to be reminded to confirm my email when I try to get in too early so that I know what is missing.
- REQ-206 (TC-229, TC-230, TC-231, TC-232, TC-233, TC-234): As a new owner, I want the link to work on any device, and to be told when it is too old, so that I always know what to do.
- REQ-207 (TC-235, TC-236): As a new owner, I want to be told when the email can't reach me so that I don't wait for nothing.
- REQ-208 (TC-237, TC-238, TC-239): As someone with two businesses, I want to open a helpdesk for each with one email address so that I don't need two mailboxes.
- REQ-209 (TC-240, TC-241, TC-242, TC-243, TC-244): As a new owner, I want these pages to work on any device so that I can confirm my email wherever I read it.

## TC-201 — You have to wait a minute before you can ask for the email again
Type: Playwright
Playwright: the owner can send the email again after a minute, up to 3 emails a day, and only the newest link works

Preconditions: Straight after signing up (setup, step 4)

Steps:
1. Look at the button "Send the email again" and the line under it
2. Wait until a minute has passed

Expected: Step 1, on screen: the button is grey and can't be pressed. Under it, in small grey letters: "You can send it again in 45 seconds.", with the number counting down. The last one says "1 second", not "1 seconds".
Step 2, on screen: the line is gone and the button is violet with white letters.

## TC-202 — "Send the email again" sends a new email
Type: Playwright
Playwright: the owner can send the email again after a minute, up to 3 emails a day, and only the newest link works

Preconditions: TC-201 done

Steps:
1. Click "Send the email again"
2. Check your inbox

Expected: Message: "We sent a new link. Links in earlier emails no longer work."
Where: above the button, in green, in a box with a thin green outline.
On screen: the button turned grey, said "Sending the email again" for a moment, and is grey again with a new countdown under it.
Email: a second "Confirm your email address" from ChatNow.

## TC-203 — Reloading the page doesn't get round the wait
Type: Playwright
Playwright: the owner can send the email again after a minute, up to 3 emails a day, and only the newest link works

Preconditions: Less than a minute after TC-202

Steps:
1. Reload the page

Expected: On screen: the button is still grey, and the countdown carries on from where it was.
Goes away: the green box.

## TC-204 — The page tells you when no more emails will be sent today
Type: Playwright
Playwright: the owner can send the email again after a minute, up to 3 emails a day, and only the newest link works

Preconditions: A minute or more after TC-202

Steps:
1. Click "Send the email again"
2. Reload the page
3. In Window 2, open the link in the first of the three emails

Expected: Step 1, message: "We sent a new link. Links in earlier emails no longer work.", in the green box. This was the third email.
Step 2, message: "We've sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder."
Step 2, where: in dark letters, in a box with a thin grey outline, where the button was.
Goes away: the button "Send the email again".
Stays the same: "Change email address", "Need help?" and "Sign out".
Step 3, message: "That link has expired or is no longer valid.", in red, on the "Sign in" page.

## TC-205 — You can ask a person for help from this page
Type: Manual only
By hand because: A real email program, and the real support mailbox.

Preconditions: "Check your email" is open. An email program is set up on this computer

Steps:
1. Click "support@chatnow.help"
2. Send that email with the subject TC-205 test
3. Check the mailbox that support@chatnow.help goes to

Expected: Step 1, on screen: your email program opens a new email to support@chatnow.help.
Step 3, email: it arrives within a few minutes, and not in spam.

## TC-206 — The confirmation email reaches the inbox, from the right sender
Type: Manual only
By hand because: A real inbox and its spam folder.

Preconditions: Setup done

Steps:
1. Open your inbox on your phone or computer
2. If the email isn't there, check the spam folder

Expected: Email, in the inbox and not in spam, within a few minutes of signing up:
- From: ChatNow, with the address accounts@chatnow.help
- Subject: "Confirm your email address"
- To: your address with +b1

## TC-207 — The wording of the confirmation email
Type: Playwright
Playwright: the confirmation email says what it is for, and its link verifies in another browser, which still needs the password

Preconditions: TC-206 passed

Steps:
1. Open the newest email
2. Read it, but don't click its link

Expected: Email, from top to bottom:
- "Thanks for signing up to ChatNow, the shared inbox for your team's customer emails. Before we open your helpdesk, we need to know that this email address is yours."
- a link with the words "Confirm your email address"
- "The link works for 24 hours. If you didn't sign up, you can ignore this email: nothing will be opened in your name."
- "Questions? Write to support@chatnow.help and we'll help."
Look: plain black text on white, with an ordinary underlined link. It has no logo, picture or button.

## TC-208 — The "Change email address" page looks right
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Check your email" is open in Window 1

Steps:
1. Click "Change email address"
2. Read the page and the browser tab

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Change email address", centred
- in a white card, in grey: "We'll send a new link to this address. Links in earlier emails will stop working."
- the field "Email address", with your address with +b1 already in it
- a wide violet button, "Save and send email"
- the link "Back", in violet and underlined
Browser tab: "Change email address · ChatNow".

## TC-209 — "Back" changes nothing
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Change email address" is open

Steps:
1. Replace the address with wrong@example.com
2. Click "Back"

Expected: On screen: the title "Check your email", still with your address with +b1 in bold.
Email: no new one.

## TC-210 — An empty address is refused
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Change email address" is open

Steps:
1. Clear the field
2. Click "Save and send email"

Expected: Message: "Enter a valid email address"
Where: just under the "Email address" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: you are still on "Change email address".

## TC-211 — Something that isn't an email address is refused
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Change email address" is open

Steps:
1. Replace the address with not-an-email
2. Click "Save and send email"

Expected: Message: "Enter a valid email address"
Where: just under the "Email address" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says not-an-email.

## TC-212 — Saving the address you already have is refused
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Change email address" is open

Steps:
1. Type your address with +b1
2. Click "Save and send email"

Expected: Message: "This is the address we already have. Change it, or go back and send the email again."
Where: just under the "Email address" field, in red, with a red circle and exclamation mark in front. It may take two lines. The field has a thick red outline.
Email: no new one.

## TC-213 — The message goes away as soon as you change the address
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: Straight after TC-212, with the message showing

Steps:
1. Type one more letter in the field, without pressing the button

Expected: On screen: the red message and the red outline are gone.

## TC-214 — A likely typing mistake is pointed out here too
Type: Playwright
Playwright: change email finishes a provider's domain and offers to fix a typo in the address it opens with

Preconditions: "Change email address" is open

Steps:
1. Replace the address with priya@gma
2. Replace it with priya@gmail.con
3. Click "gmail.com" in the line under the field

Expected: Step 1, on screen: "il.com" in grey, straight after what you typed.
Step 2, message: "Did you mean gmail.com?", in small grey letters just under the field, with "gmail.com" in violet and underlined. The field has no red outline.
Step 3, on screen: the field says priya@gmail.com and the line is gone. Don't save it.

## TC-215 — A new address is saved, and gets the email
Type: Playwright
Playwright: a new owner who mistyped their email can change it on the holding page and verify from the new address

Preconditions: "Change email address" is open

Steps:
1. Replace the address with you+b2
2. Click "Save and send email"
3. Check your inbox

Expected: Step 2, on screen: the button turns grey and says "Saving and sending email" for a moment. Then the title "Check your email" shows, with your address with +b2 in bold.
Step 2, on screen: the button "Send the email again" is back, grey, with a countdown under it.
Step 3, email: "Confirm your email address", sent to your address with +b2.

## TC-216 — Capitals and a space around the address do no harm
Type: Playwright
Playwright: the address can be changed three times, typed in capitals or with a space after it, and then no more

Preconditions: "Check your email" is open in Window 1

Steps:
1. Click "Change email address"
2. Replace the address with you+b3, all in capitals and with a space after it
3. Click "Save and send email"

Expected: On screen: the title "Check your email", with your address with +b3 in bold, in small letters only.
Not there: a red message.

## TC-217 — Links sent to the earlier addresses stop working
Type: Playwright
Playwright: a confirmation link that was replaced or cut short is refused in red, and the good one confirms in green

Preconditions: TC-216 done

Steps:
1. In Window 2, open the link in the newest email that was sent to you+b1

Expected: Message: "That link has expired or is no longer valid."
Where: in red, in a box with a thin red outline, at the top of the card.
On screen: the title "Sign in", with a "Subdomain" field. The address starts with https://chatnow.help/sign-in.

## TC-218 — The address can be changed three times and no more
Type: Playwright
Playwright: the address can be changed three times, typed in capitals or with a space after it, and then no more

Preconditions: TC-215 and TC-216 done: two changes so far

Steps:
1. In Window 1, click "Change email address"
2. Replace the address with you+b4
3. Click "Save and send email"

Expected: On screen: the title "Check your email", with your address with +b4 in bold.
Message: "You've changed the address 3 times. To use another address, sign up again."
Where: in grey, where the button "Change email address" was.
Goes away: the button "Change email address".
Email: "Confirm your email address", sent to your address with +b4.

## TC-219 — The page can't be opened another way after three changes
Type: Playwright
Playwright: the address can be changed three times, typed in capitals or with a space after it, and then no more

Preconditions: TC-218 done

Steps:
1. In Window 1, go to https://chatnow.help/change-email

Expected: On screen: the title "Check your email", with your address with +b4 in bold and "You've changed the address 3 times. To use another address, sign up again."
Not there: the "Email address" field.

## TC-220 — Too many emails from one place are refused
Type: Playwright
Playwright: from one IP address, the holding page's 6th email-sending press in an hour is refused, but not elsewhere

Preconditions: TC-202, TC-204, TC-215, TC-216 and TC-218 all done within the last hour: five emails. A minute or more after TC-218

Steps:
1. In Window 1, click "Send the email again"

Expected: Message: "That's too many tries for now. Try again in an hour."
Where: in red, in a box with a thin red outline, above the button.
Stays the same: the button is still violet, with no countdown.
Email: no new one.

## TC-221 — The emailed link opens your helpdesk in the browser you signed up in
Type: Playwright
Playwright: a new owner can sign up, verify, sign out and sign back in

Preconditions: TC-218 done

Steps:
1. Copy the link from the newest email, sent to you+b4. In most email programs: right-click "Confirm your email address" and copy the link
2. In Window 1, open a new tab, paste the link and press Enter

Expected: On screen: the title "Set up your helpdesk". You didn't have to type your password.
The address starts with https://qa-confirm.chatnow.help/. Stop here: area 3 carries on from this page.

## TC-222 — The page you left open doesn't send another email after you confirmed
Type: Playwright
Playwright: a holding page left open after the link was used sends no email, and asks which helpdesk

Preconditions: TC-221 done. "Check your email" is still open in the first tab of Window 1

Steps:
1. In that tab, without reloading, click "Send the email again"
2. Check your inbox

Expected: Step 1, on screen: the title "Sign in", with a "Subdomain" field.
Step 2, email: no new one.

## TC-223 — The inbox stays closed until you confirm
Type: Playwright
Playwright: a new owner can sign up, verify, sign out and sign back in

Preconditions: In Window 1, sign up again at https://chatnow.help/sign-up with you+b5, workspace name QA Other and subdomain qa-other. Don't open the email's link

Steps:
1. In Window 1, go to https://chatnow.help/inbox

Expected: On screen: the title "Check your email", with your address with +b5 in bold.
Not there: an inbox.

## TC-224 — Wrong passwords don't lock a helpdesk that isn't confirmed yet
Type: Playwright
Playwright: before verifying, wrong passwords never lock, the right one opens the holding page, and Forgot password sends nothing

Preconditions: TC-223 done, and the link in the email to you+b5 not opened

Steps:
1. In Window 2, go to https://qa-other.chatnow.help/sign-in
2. Type your address with +b5 and a wrong password, and click "Sign in"
3. Do that 6 times in all

Expected: Message, every time: "Email or password is wrong"
Where: just under the "Password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Not there, also after the 5th and 6th time: a box that says the account is locked.
Email: none that says your account was locked.

## TC-225 — The right password brings you to "Check your email", not to the inbox
Type: Playwright
Playwright: before verifying, wrong passwords never lock, the right one opens the holding page, and Forgot password sends nothing

Preconditions: Straight after TC-224

Steps:
1. In Window 2, type your address with +b5 and the right password
2. Click "Sign in"

Expected: On screen: the title "Check your email", with your address with +b5 in bold, "The link works for 24 hours.", the buttons "Send the email again" and "Change email address", and "Sign out".
No red message, although you got the password wrong 6 times.

## TC-226 — You can sign out of "Check your email"
Type: Playwright
Playwright: the holding page offers a support email, signed in or out, and its Sign out leads to an empty sign-in page

Preconditions: TC-225 done

Steps:
1. In Window 2, click "Sign out"

Expected: On screen: the title "Sign in", with empty "Email" and "Password" fields. The address starts with https://qa-other.chatnow.help/sign-in.

## TC-227 — Forgot password sends nothing before you confirm
Type: Playwright
Playwright: before verifying, wrong passwords never lock, the right one opens the holding page, and Forgot password sends nothing

Preconditions: TC-226 done

Steps:
1. In Window 2, click "Forgot password?"
2. Type your address with +b5 and click "Send link"
3. Wait 5 minutes, then check your inbox and spam folder

Expected: Step 2, message: "If an account exists for that email, we've sent a link.", under the title "Check your email".
Step 3, email: no "Reset your password".

## TC-228 — A stranger can't send or change anything on this page
Type: Playwright
Playwright: the holding page only asks a signed-out visitor to sign in, and offers nothing to send or change

Preconditions: Window 2, signed out

Steps:
1. In Window 2, go to https://chatnow.help/check-email?email=someone@example.com
2. Read the page
3. Click "Sign in to continue"
4. Go to https://chatnow.help/change-email

Expected: Step 2, on screen: the title "Check your email", "We sent a link to", "someone@example.com" in bold, "The link works for 24 hours.", "Need help? Email support@chatnow.help" and the link "Sign in to continue".
Not there: "Send the email again", "Change email address" or "Sign out".
Step 3, on screen: the title "Sign in", with a "Subdomain" field.
Step 4, on screen: the title "Sign in" again, not "Change email address".

## TC-229 — The link works in another browser, which then asks for your password
Type: Playwright
Playwright: the confirmation email says what it is for, and its link verifies in another browser, which still needs the password

Preconditions: TC-227 done. Window 2 is signed out

Steps:
1. Copy the link from the email to you+b5
2. Open it in Window 2

Expected: Message: "Email address verified"
Where: in green, in a box with a thin green outline, at the top of the card.
On screen: the title "Sign in", with your address with +b5 already in "Email", and "Password" empty. The address starts with https://qa-other.chatnow.help/sign-in.
Not there: your helpdesk. Opening the link is not enough in another browser.

## TC-230 — You can sign in straight after confirming
Type: Playwright
Playwright: the confirmation email says what it is for, and its link verifies in another browser, which still needs the password

Preconditions: TC-229 page is open in Window 2

Steps:
1. Type your password
2. Click "Sign in"

Expected: On screen: the title "Set up your helpdesk". Stop here.

## TC-231 — Clicking the same link again does no harm
Type: Playwright
Playwright: the confirmation email says what it is for, and its link verifies in another browser, which still needs the password

Preconditions: TC-229 done less than 24 hours ago

Steps:
1. Open a new private window
2. Open the link from the email to you+b5 again

Expected: Message: "Email address verified", in the green box.
On screen: the title "Sign in", with your address with +b5 in "Email".
Not there: a message that the link has expired.

## TC-232 — A link that was cut short is refused
Type: Playwright
Playwright: a confirmation link that was replaced or cut short is refused in red, and the good one confirms in green

Preconditions: The link from any "Confirm your email address" email

Steps:
1. Paste the link in the address bar of Window 2
2. Delete its last 5 characters and press Enter

Expected: Message: "That link has expired or is no longer valid."
Where: in red, in a box with a thin red outline, at the top of the card.
On screen: the title "Sign in", with a "Subdomain" field.

## TC-233 — A link stops working after 24 hours
Type: Manual only
By hand because: The link has to be 24 hours old.

Preconditions: The email to you+a1 from area 1 (TC-163), if its link was never opened and it is more than 24 hours old but less than 7 days. Otherwise do this row tomorrow

Steps:
1. In Window 2, open the link in that email

Expected: Message: "That link has expired or is no longer valid."
Where: in red, in a box with a thin red outline, at the top of the card.
On screen: the title "Sign in", with a "Subdomain" field.

## TC-234 — You can get a new link after the old one expired
Type: Manual only
By hand because: It carries on from TC-233, whose link is 24 hours old.

Preconditions: TC-233 done

Steps:
1. In Window 2, go to https://qa-signup.chatnow.help/sign-in
2. Sign in with your address with +a1 and its password
3. Click "Send the email again"
4. Open the link in the new email in Window 2

Expected: Step 2, on screen: the title "Check your email", with your address with +a1 in bold and a violet button "Send the email again".
Step 3, message: "We sent a new link. Links in earlier emails no longer work.", in the green box.
Step 4, message: "Email address verified", in the green box, under the title "Sign in".

## TC-235 — The open page says that the email couldn't be delivered
Type: Playwright
Playwright: a sign-up email that bounces says so on the open page, until it is sent again or the address is changed

Preconditions: On the preview, sign up with you+b6, workspace name QA Bounce and subdomain qa-bounce. Keep "Check your email" open and in view, side by side with a second window

Steps:
1. In the second window, open the preview's address with /test-email after it
2. Under "Bounce a sign-up email", type your address with +b6 and click "Bounce the sign-up email". Do this within 3 minutes of signing up
3. Watch "Check your email" for 15 seconds, without touching it

Expected: Step 3, message: "Our email to", your address with +b6 in bold, then "couldn't be delivered. Check the address is right, or use a different one."
Step 3, where: in red, in a box with a thin red outline, at the top of the card. It comes by itself, without reloading.
Goes away: "We sent a link to" and "The link works for 24 hours."
Stays the same: "Send the email again" and "Change email address".

## TC-236 — The message goes once you ask for the email again
Type: Playwright
Playwright: a sign-up email that bounces says so on the open page, until it is sent again or the address is changed

Preconditions: TC-235 done, a minute or more after signing up

Steps:
1. Click "Send the email again"

Expected: Goes away: the red box.
On screen: "We sent a link to", your address with +b6 and "The link works for 24 hours." are back.
Message: "We sent a new link. Links in earlier emails no longer work.", in the green box.

## TC-237 — One email address can sign up for two helpdesks
Type: Playwright
Playwright: one email signs up for two helpdesks in one browser, confirms one without the other, and shares its 3 emails a day

Preconditions: Window 1

Steps:
1. Sign up at https://chatnow.help/sign-up with you+b7, workspace name QA Twin One and subdomain qa-twin1
2. Sign up again with the same address, workspace name QA Twin Two and subdomain qa-twin2
3. Check your inbox

Expected: Steps 1 and 2, on screen, both times: the title "Check your email", with your address with +b7 in bold.
Not there: any message that the address is already in use.
Step 3, email: two "Confirm your email address" emails.

## TC-238 — Confirming one helpdesk leaves the other as it is
Type: Playwright
Playwright: one email signs up for two helpdesks in one browser, confirms one without the other, and shares its 3 emails a day

Preconditions: TC-237 done, neither link opened yet

Steps:
1. In Window 2, open the link in the older of the two emails
2. In Window 2, go to https://qa-twin2.chatnow.help/sign-in and sign in with you+b7 and its password

Expected: Step 1, message: "Email address verified", in the green box. The address starts with https://qa-twin1.chatnow.help/. The newer email didn't stop this link, as it is for the other helpdesk.
Step 2, on screen: the title "Check your email": this helpdesk still waits for its own link.

## TC-239 — The most emails in a day counts both helpdesks together
Type: Playwright
Playwright: one email signs up for two helpdesks in one browser, confirms one without the other, and shares its 3 emails a day

Preconditions: TC-238 done, and an hour or more since TC-220

Steps:
1. In Window 1, on "Check your email", click "Send the email again"
2. Reload the page

Expected: Step 1, message: "We sent a new link. Links in earlier emails no longer work.", in the green box. This is the third email to this address.
Step 2, message: "We've sent 3 emails to this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder.", in the box with a grey outline.

## TC-240 — Both pages fit a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: A phone in light mode. qa-twin2 is not confirmed yet

Steps:
1. On the phone, go to https://qa-twin2.chatnow.help/sign-in and sign in with you+b7 and its password
2. Tap "Change email address"
3. Tap "Back"

Expected: Step 1, on screen: the logo, the title "Check your email", and the card with your whole address, the grey box about 3 emails, "Change email address", "Need help?" and "Sign out".
Step 2, on screen: the title "Change email address", the field with your address, the violet button and "Back". Tapping the field doesn't zoom in, and the keyboard has an @ key.
On both: nothing is cut off, and the page doesn't move sideways.

## TC-241 — The emailed link works on a phone
Type: Manual only
By hand because: A real phone, and a real email.

Preconditions: TC-240 done

Steps:
1. On the phone, open the newest email to you+b7 and tap "Confirm your email address"
2. Type your password and tap "Sign in"

Expected: Step 1, message: "Email address verified", in the green box, with your address already in "Email".
Step 2, on screen: the title "Set up your helpdesk". Its address starts with https://qa-twin2.chatnow.help/ (your phone may shorten this).

## TC-242 — Both pages look right in dark mode
Type: Playwright
Playwright: the holding page and Change email address follow the device's dark mode, and work with the keyboard alone

Preconditions: Computer or phone switched to dark mode. In a new private window, sign up with you+b8, workspace name QA Dark and subdomain qa-dark-2

Steps:
1. Look at "Check your email"
2. Click "Change email address"

Expected: On both pages: the background is almost black, and the card is a slightly lighter dark purple-grey with a thin edge. The title and your address are nearly white, and the smaller text is light grey. The links and the logo's circle are light violet.
All text is easy to read, also on the grey button that counts down.
Not there: any white or light-coloured box.

## TC-243 — Both pages work with the keyboard only
Type: Playwright
Playwright: the holding page and Change email address follow the device's dark mode, and work with the keyboard alone

Preconditions: A computer. "Check your email" from TC-242, a minute or more after signing up. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab again and again until you reach "Sign out"
2. Go back to "Change email address" with Shift + Tab, and press Enter
3. In the field, press Enter without changing the address

Expected: Step 1, on screen: a clear violet outline moves in this order: "Send the email again", "Change email address", "support@chatnow.help", "Sign out".
Step 3, message: "This is the address we already have. Change it, or go back and send the email again.", in red under the field.

## TC-244 — A blind person hears what happened
Type: Manual only
By hand because: Only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). "Check your email" from TC-242, an hour or more after TC-220

Steps:
1. Move to "Send the email again" and press it with Control + Option + Space

Expected: You hear, by itself: "We sent a new link. Links in earlier emails no longer work."
