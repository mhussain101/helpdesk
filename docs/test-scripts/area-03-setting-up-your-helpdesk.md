# Area 3: Setting up your helpdesk
Release: R2 · Requirements: REQ-301 to REQ-307

"Set up your helpdesk", the three steps a new owner goes through between confirming their email and the inbox: their name, an optional phone number and the team size.
The same rows are in the owner's test sheet, in the tab "Run – 03 Setting up your helpdesk", with the setup they start from.
TC-334's test also checks that the first and last steps fit, and "Opening your inbox", the longest words on a button.

Integration tests (`src/features/onboarding/onboarding.test.ts`, `src/lib/phone.test.ts`) check what nobody can see or make by hand: an account from before this
release goes through the steps once and never again, a staff member who isn't the owner gets no team size step, what is saved, and the United Kingdom when the
visitor's country isn't known.

- REQ-301 (TC-301, TC-302, TC-303, TC-304, TC-305, TC-306, TC-307, TC-308, TC-309): As a new owner, I want to give my name before I start so that my helpdesk shows who I am.
- REQ-302 (TC-310, TC-311, TC-312, TC-313, TC-314, TC-315, TC-316, TC-317, TC-318, TC-319, TC-320, TC-321, TC-322, TC-323, TC-343): As a new owner, I want to give my phone number or skip it so that it is right, and mine to share or not.
- REQ-303 (TC-324, TC-325): As a new owner, I want to stop halfway and carry on later so that I don't lose what I filled in.
- REQ-304 (TC-326, TC-327, TC-328, TC-329, TC-330, TC-331, TC-332, TC-333): As a new owner, I want to say how big my team is and then start so that I am in my inbox within a minute or two.
- REQ-305 (TC-334, TC-335, TC-336, TC-337, TC-338, TC-339): As a new owner, I want setup to work on any device so that I can do it wherever I am.
- REQ-306 (TC-340): As someone with two businesses, I want each helpdesk to have its own setup so that they stay apart.
- REQ-307 (TC-341, TC-342): As a blind person, I want to hear each question and mistake so that I can set up a helpdesk on my own.

## TC-301 — The first step looks right
Type: Playwright
Playwright: a new owner starts with their name, and nothing else in the helpdesk opens until setup is done

Preconditions: Setup done. Window 1 shows "Set up your helpdesk" for qa-confirm

Steps:
1. Read the page and the browser tab

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Set up your helpdesk", centred
- in a white card, in small grey letters: "Step 1 of 3", and under it a light grey bar, one third of it filled in dark grey
- the question "What's your name?", in bold
- two empty fields, "First name" and "Surname"
- a wide violet button, "Next"
- the link "Sign out", in violet and underlined
Browser tab: "Set up your helpdesk · ChatNow".
Not there: a "Back" button.

## TC-302 — The helpdesk stays closed until setup is done
Type: Playwright
Playwright: a new owner starts with their name, and nothing else in the helpdesk opens until setup is done

Preconditions: TC-301 done

Steps:
1. In Window 1, go to https://qa-confirm.chatnow.help/inbox
2. Go to https://qa-confirm.chatnow.help/customers
3. Go to https://qa-confirm.chatnow.help/settings
4. Go to https://qa-confirm.chatnow.help/recent-sign-ins

Expected: On screen, every time: "Set up your helpdesk" with "Step 1 of 3" and "What's your name?". The address ends in /onboarding/name.
Not there: the inbox, customers, settings or sign-ins.

## TC-303 — Later steps can't be opened early
Type: Playwright
Playwright: a new owner starts with their name, and nothing else in the helpdesk opens until setup is done

Preconditions: TC-302 done

Steps:
1. In Window 1, go to https://qa-confirm.chatnow.help/onboarding/phone
2. Go to https://qa-confirm.chatnow.help/onboarding/team-size

Expected: On screen, both times: "Step 1 of 3" and "What's your name?".

## TC-304 — Both names are needed
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: "What's your name?" is open, with both fields empty

Steps:
1. Click "Next"

Expected: Message under "First name": "Enter your first name"
Message under "Surname": "Enter your surname"
Where: each just under its field, in red, with a red circle and exclamation mark in front. Both fields have a thick red outline.
Stays the same: you are still on "Step 1 of 3".

## TC-305 — The cursor goes to the first field that needs a change
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: "What's your name?" is open, with both fields empty

Steps:
1. Click "Next"
2. Type the letter P, without clicking anywhere first

Expected: Step 1, where: the cursor is in "First name".
Step 2, on screen: the P is in "First name".

## TC-306 — A message goes away as soon as you change its field
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: Clear both fields and click "Next", so that both messages show

Steps:
1. Type one letter in "First name", without pressing the button

Expected: Goes away: "Enter your first name" and the red outline of that field.
Stays the same: "Enter your surname", with its red outline.

## TC-307 — A name of only spaces is refused
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: "What's your name?" is open

Steps:
1. Clear "First name" and type three spaces in it
2. Type Shah as Surname
3. Click "Next"

Expected: Message: "Enter your first name"
Where: just under "First name", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: "Surname" still says Shah, and has no message.

## TC-308 — A name of 51 characters is refused
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: TC-307 done, with Shah in "Surname"

Steps:
1. Clear "First name" and type exactly: Maximilian Alexander Bartholomew Christopher Edward
2. Click "Next"

Expected: Message: "Use 50 characters or fewer"
Where: just under "First name", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: both fields still have what you typed.

## TC-309 — A name of 50 characters is accepted
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: TC-308 done

Steps:
1. Delete the last letter of "First name", so that it ends in Edwar
2. Click "Next"

Expected: On screen: the button turns grey and says "Saving" for a moment. Then "Step 2 of 3", and the question "Thanks, Maximilian Alexander Bartholomew Christopher Edwar. What's your phone number?", over several lines.
The name stays inside the card, and the page doesn't move sideways.

## TC-310 — The phone step looks right and greets you by your first name
Type: Playwright
Playwright: the phone step greets the owner by name, with the country they are in already chosen

Preconditions: TC-309 done

Steps:
1. Click "Back"
2. Replace "First name" with Priya, with two spaces before it
3. Type two spaces after Shah in "Surname"
4. Click "Next" and read the page

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Set up your helpdesk", centred
- in a white card, in small grey letters: "Step 2 of 3", and under it a light grey bar, two thirds of it filled in dark grey
- the question "Thanks, Priya. What's your phone number?", in bold
- "Phone number", with "Optional" in grey at the far right
- a box with a small flag, a code such as "+44" and an arrow, and next to it an empty field for the number
- "Back" and "Skip" with a violet outline, and "Next" in violet
- the link "Sign out", in violet and underlined

## TC-311 — "Back" shows your names again, without the extra spaces
Type: Playwright
Playwright: both names are needed, with at most 50 characters each, and lose the spaces around them

Preconditions: TC-310 done

Steps:
1. Click "Back"
2. Click into each field and look for a space before or after the name
3. Click "Next"

Expected: Step 1, on screen: "Step 1 of 3", with Priya in "First name" and Shah in "Surname".
Step 2, not there: the spaces you typed.
Step 3, on screen: "Step 2 of 3" again.

## TC-312 — Your own country is already chosen
Type: Playwright
Playwright: the phone step greets the owner by name, with the country they are in already chosen

Preconditions: Your VPN is off. "What's your phone number?" is open, with an empty number

Steps:
1. Look at the box with the flag, without clicking it

Expected: On screen: the flag and code of the country you are in now. In the United Kingdom, that is the British flag and "+44".

## TC-313 — The list names every country with its code
Type: Playwright
Playwright: the phone step greets the owner by name, with the country they are in already chosen

Preconditions: TC-312 done

Steps:
1. Click the box with the flag, and scroll through the list
2. Choose "Germany (+49)"
3. Choose "United Kingdom (+44)"

Expected: Step 1, on screen: country names in alphabetical order, each with its code, from "Afghanistan (+93)" to "Zimbabwe (+263)".
Step 2, on screen: the box shows the German flag and "+49".
Step 3, on screen: the box shows the British flag and "+44".
Not there, with the list closed: the country's name.

## TC-314 — A number that is too short is refused
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: The British flag is chosen (TC-313)

Steps:
1. Type 12345 as the number
2. Click "Next"

Expected: Message: "Enter a valid phone number"
Where: just under the box and the number, in red, with a red circle and exclamation mark in front. The number's field has a thick red outline. The box with the flag has none.
Stays the same: 12345 is still there, and you are still on "Step 2 of 3".

## TC-315 — The cursor goes to the number after it is refused
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: 12345 is in the number's field

Steps:
1. Click "Next"
2. Type 6, without clicking anywhere first

Expected: Step 1, where: the cursor is in the number's field.
Step 2, on screen: there is a 6 in the number's field.

## TC-316 — The message goes away when you change the number or the country
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: 12345 is in the number's field, with the British flag. Click "Next", so that the message shows

Steps:
1. Type one more digit in the number, without pressing the button
2. Click "Next", so that the message is back
3. Choose "Germany (+49)", without pressing the button
4. Choose "United Kingdom (+44)" again

Expected: Steps 1 and 3, goes away: "Enter a valid phone number" and the red outline.

## TC-317 — A number is refused when it belongs to another country
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: The British flag is chosen

Steps:
1. Replace the number with 030 1234567, which is a number in Berlin
2. Click "Next"

Expected: Message: "Enter a valid phone number"
Where: just under the box and the number, in red, with a red circle and exclamation mark in front. The number's field has a thick red outline.
Stays the same: 030 1234567 is still there, and you are still on "Step 2 of 3".

## TC-318 — The same number is accepted once its country is chosen
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: TC-317 done

Steps:
1. Choose "Germany (+49)"
2. Click "Next"

Expected: On screen: "Step 3 of 3", and the question "How many people will answer customers at QA Confirm?".

## TC-319 — "Back" shows your number again, as it is written in its own country
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: TC-318 done

Steps:
1. Click "Back"

Expected: On screen: "Step 2 of 3", with the German flag, "+49" and the number 030 1234567.
Not there: a red message.

## TC-320 — "Skip" goes on without a number, whatever you typed
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: TC-319 done

Steps:
1. Replace the number with 12345
2. Click "Skip"
3. Click "Back"

Expected: Step 2, on screen: "Step 3 of 3", without any message about the number.
Step 3, on screen: an empty number, with the flag and code of the country you are in. The German number is gone.

## TC-321 — "Next" without a number goes on too
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: TC-320 done, with an empty number

Steps:
1. Click "Next"

Expected: On screen: "Step 3 of 3".
Not there: a red message.

## TC-322 — The country follows where you are, not where you signed up
Type: Manual only
By hand because: a real connection from another country. The browser tests only pretend to be in one.

Preconditions: TC-321 done, so no number is saved. A VPN

Steps:
1. Set your VPN to France
2. In Window 1, open a new tab and go to https://qa-confirm.chatnow.help/onboarding/phone
3. Close that tab and turn the VPN off

Expected: Step 2, on screen: the French flag and "+33", with an empty number.

## TC-323 — A number typed with its country code is fine too
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: TC-321 done. Window 1 shows "Step 3 of 3", and the VPN is off

Steps:
1. Click "Back"
2. Choose "United Kingdom (+44)"
3. Type +44 20 7946 0000 as the number and click "Next"
4. Click "Back"

Expected: Step 3, on screen: "Step 3 of 3".
Step 4, on screen: the British flag, "+44" and the number 020 7946 0000. The code isn't there twice.

## TC-324 — You can sign out halfway, and nobody can carry on without signing in
Type: Playwright
Playwright: setup left halfway carries on in another browser at the first unfinished step, with the answers kept

Preconditions: TC-323 done

Steps:
1. In Window 1, click "Next"
2. On "Step 3 of 3", click "Sign out"
3. Go to https://qa-confirm.chatnow.help/onboarding/phone

Expected: Step 2, on screen: the title "Sign in", with empty "Email" and "Password" fields. The address is https://qa-confirm.chatnow.help/sign-in.
Step 3, on screen: the title "Sign in" again. Your name and number don't show.

## TC-325 — You carry on where you stopped, in another browser, with your answers kept
Type: Playwright
Playwright: setup left halfway carries on in another browser at the first unfinished step, with the answers kept

Preconditions: TC-324 done

Steps:
1. In Window 2, go to https://qa-confirm.chatnow.help/sign-in
2. Sign in with you+b4 and its password
3. Click "Back"
4. Click "Back" again

Expected: Step 2, on screen: "Step 3 of 3" and "How many people will answer customers at QA Confirm?".
Step 3, on screen: the British flag, "+44" and the number 020 7946 0000.
Step 4, on screen: Priya in "First name" and Shah in "Surname".

## TC-326 — The last step looks right, and waits for an answer
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-325 done

Steps:
1. In Window 1, sign in with you+b4 and its password
2. Read the page
3. Click "Go to your inbox"

Expected: Step 2, on screen, from top to bottom:
- the ChatNow logo and the large title "Set up your helpdesk", centred
- in a white card, in small grey letters: "Step 3 of 3", and under it a bar that is completely filled in dark grey
- the question "How many people will answer customers at QA Confirm?", in bold
- five round-ended choices: "1", "2–5", "6–10", "11–25" and "26+". None is chosen
- "Back" with a violet outline, and "Go to your inbox" in grey
- the link "Sign out", in violet and underlined
Step 3: nothing happens.

## TC-327 — You can choose one size, and change your mind
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-326 done

Steps:
1. Click "6–10"
2. Click "2–5"

Expected: Step 1, on screen: "6–10" has a thicker, violet edge. "Go to your inbox" turns violet.
Step 2, on screen: now only "2–5" has the violet edge. "6–10" looks like the others again.

## TC-328 — Your choice is still there after "Back" and "Next"
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-327 done

Steps:
1. Click "Back"
2. Click "Next"

Expected: Step 2, on screen: "Step 3 of 3", with "2–5" still chosen and "Go to your inbox" in violet.

## TC-329 — A double click opens the inbox once, with one sample ticket
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-328 done

Steps:
1. Double-click "Go to your inbox"
2. On the sheet that opens, click "Close"
3. Read the list of tickets

Expected: Step 1, on screen: the button turns grey and says "Opening your inbox" for a moment. Then the inbox opens, with the sheet "Reply to a sample ticket" over it. Area 10 tests that sheet.
Step 3, on screen: one ticket, "SAMPLE: Unable to sign in after a password reset" (it may be cut short with …), number #1, with the label "New". Under the list: "1–1 of 1".
Not there: a second sample ticket, or an error.

## TC-330 — The helpdesk shows your name
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-329 done

Steps:
1. Look at the circle at the bottom left
2. Look at the small line under the sample ticket's subject

Expected: Step 1, on screen: your initials, "PS".
Step 2, on screen: "#1 · Sample customer · Priya Shah". The ticket is yours.

## TC-331 — Setup never opens again
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-329 done

Steps:
1. In Window 1, click the browser's Back button
2. Go to https://qa-confirm.chatnow.help/onboarding
3. Go to https://qa-confirm.chatnow.help/onboarding/team-size

Expected: On screen, every time: the inbox.
Not there: "Set up your helpdesk", or the sheet "Reply to a sample ticket".

## TC-332 — The other browser knows that setup is done
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-329 done. Window 2 still shows "What's your name?" for qa-confirm (TC-325)

Steps:
1. In Window 2, reload the page

Expected: On screen: the inbox, with the sample ticket.
Not there: "Set up your helpdesk", or the sheet "Reply to a sample ticket".

## TC-333 — Signing in goes straight to the inbox from now on
Type: Playwright
Playwright: choosing a team size opens the inbox once, with one sample ticket, and setup never comes back

Preconditions: TC-331 done

Steps:
1. In Window 1, click the circle "PS" at the bottom left, then "Sign out"
2. Sign in with you+b4 and its password

Expected: Step 2, on screen: the inbox.
Not there: "Set up your helpdesk", or the sheet "Reply to a sample ticket".

## TC-334 — The phone step fits a narrow or zoomed-in window
Type: Playwright
Playwright: every step of setup fits a narrow window

Preconditions: Chrome on a computer. In it, https://qa-other.chatnow.help/onboarding is open at "What's your name?" (sign in with you+b5 if it asks)

Steps:
1. Type Sam as First name and Lee as Surname, and click "Next"
2. Make the window as narrow as it goes
3. Zoom in to 150% (Cmd and +)
4. Look at the three buttons, then zoom back to 100% (Cmd and 0)

Expected: Step 3, on screen: "Back", "Skip" and "Next" are all inside the white card, with "Next" on a line of its own under the other two. There is as much space to the right of "Next" as to the left of "Back".
Nothing is cut off, and the page doesn't move sideways.

## TC-335 — The three steps look right in dark mode
Type: Playwright
Playwright: setup follows the device's dark mode, and works with the keyboard alone

Preconditions: qa-other is at "Step 2 of 3" (TC-334), or at https://qa-other.chatnow.help/onboarding/phone. Your computer is switched to dark mode

Steps:
1. Look at "Step 2 of 3" for qa-other
2. Click "Skip" and look at "Step 3 of 3"
3. Click "Back" twice and look at "Step 1 of 3"
4. Switch back to light mode

Expected: On every step: the background is almost black, and the card is a slightly lighter dark purple-grey with a thin edge. The title and the question are nearly white, and the smaller text is light grey. The bar is light grey on dark grey. "Sign out", the outlines of "Back" and "Skip", and the logo's circle are light violet.
All text is easy to read, also on the grey "Go to your inbox".
Not there: any white or light-coloured box.

## TC-336 — You can do the whole setup with the keyboard only
Type: Playwright
Playwright: setup follows the device's dark mode, and works with the keyboard alone

Preconditions: TC-335 done, at "Step 1 of 3" for qa-other, in light mode. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Reload the page. Press Tab again and again until you reach "Sign out"
2. Go back to "Next" with Shift + Tab, and press Enter
3. Press Tab again and again until you reach "Sign out"
4. Go back to the number's field with Shift + Tab, type 020 7946 0000 and press Enter
5. Press Tab until a size has an outline. Press Space, then the right arrow key
6. Press Tab until you reach "Go to your inbox", and press Enter

Expected: Step 1, on screen: a clear violet outline moves in this order: "First name", "Surname", "Next", "Sign out".
Step 3, on screen: the outline moves in this order: the box with the flag, the number, "Back", "Skip", "Next", "Sign out".
Step 4, on screen: "Step 3 of 3". Enter did the same as "Next".
Step 5, on screen: Space chooses "1", and the arrow key moves the choice to "2–5".
Step 6, on screen: the inbox, with the sheet "Reply to a sample ticket".

## TC-337 — The first two steps fit a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: A phone in light mode, with qa-twin2 at "What's your name?" (setup, step 2)

Steps:
1. Tap "First name" and type Priya
2. Type Shah as Surname and tap "Next"
3. Look at "Step 2 of 3"

Expected: On both steps: the logo, the title and the whole card are on the screen, and every button can be tapped easily. "Back", "Skip" and "Next" are inside the card. On a small phone, "Next" is on a line of its own under the other two.
Tapping a field doesn't zoom in. Nothing is cut off, and the page doesn't move sideways.

## TC-338 — The phone's own list and number keys open
Type: Manual only
By hand because: a real phone's own list and keys.

Preconditions: TC-337 done, at "Step 2 of 3"

Steps:
1. Tap the box with the flag, choose another country, then choose your own again
2. Tap the number's field
3. Type your own number as you would write it at home, and tap "Next"
4. Tap "Back"

Expected: Step 1, on screen: the phone's own list opens, with names such as "United Kingdom (+44)". Closed, the box shows only the flag and the code.
Step 2, on screen: the keys of a phone, with digits, not letters.
Step 3, on screen: "Step 3 of 3".
Step 4, on screen: your number as you would write it at home, without the country code.

## TC-339 — You can finish setup on a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: TC-338 done

Steps:
1. Tap "Next"
2. Look at "Step 3 of 3", and tap "1"
3. Tap "Go to your inbox"

Expected: Step 2, on screen: the five sizes fit, over one or two lines. "1" gets a violet edge, and "Go to your inbox" turns violet. The page doesn't move sideways.
Step 3, on screen: the inbox, with "Reply to a sample ticket" over it.

## TC-340 — A second helpdesk with the same email asks its own questions
Type: Playwright
Playwright: a second helpdesk with the same email is set up on its own, from the first step

Preconditions: TC-339 done: qa-twin2 is set up. qa-twin1 has the same email address, and is confirmed but not set up

Steps:
1. In Window 2, go to https://qa-twin1.chatnow.help/sign-in
2. Sign in with you+b7 and its password

Expected: On screen: "Set up your helpdesk" with "Step 1 of 3", and empty "First name" and "Surname" fields.
Not there: the name you gave on the phone.

## TC-341 — A blind person can fill in the phone step
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, sign in at https://qa-twin1.chatnow.help/sign-in with you+b7, give any two names and go to "Step 2 of 3"

Steps:
1. Press Tab until you reach the box with the flag
2. Press the down arrow key, go through the countries with the arrow keys, and press Enter on "France (+33)"
3. Press Tab once more
4. Type 12345 and press Enter

Expected: Step 1, you hear: "Country", the full name of the country, such as "United Kingdom (+44)", and "Phone number".
Step 2, you hear: the name and code of each country you pass, and then of the one you chose. The box shows the French flag and "+33".
Step 3, you hear: "Number".
Step 4, you hear, by itself: "Enter a valid phone number".

## TC-342 — A blind person can choose a team size
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-341 done, with VoiceOver on

Steps:
1. Go to "Skip" with Tab and press Space
2. Press Tab until you reach the sizes
3. Press Space, then the right arrow key
4. Go to "Go to your inbox" with Tab and press Enter

Expected: Step 2, you hear: "Team size", "1", and that it is one of five choices (radio buttons).
Step 3, you hear: that "1" is chosen, then "2–5".
Step 4, on screen: the inbox, with the sheet "Reply to a sample ticket".

## TC-343 — A refused number is still there when you come back, and the cursor stays where it is
Type: Playwright
Playwright: a phone number has to be valid for its country, and is shown again the way it is written there

Preconditions: Step 2 of 3 is open, with the British flag chosen

Steps:
1. Type 030 1234567 as the number, and click "Next"
2. Click "Back", then "Next"

Expected: Step 1: "Enter a valid phone number" is in red under the number, and the cursor is in it.
Step 2, on screen: step 2 of 3 again, with 030 1234567 and its message. The cursor isn't in the number.
