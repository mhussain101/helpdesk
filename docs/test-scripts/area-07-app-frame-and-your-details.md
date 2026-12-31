# Area 7: App frame, avatar menu and Your details
Release: R2 to R3b · Requirements: REQ-701 to REQ-708

The bar at the side of every screen (the rail), the menu under your avatar, and "Your details", where you change your own name, phone number and the switch for emails
about tickets. The same rows are in the owner's test sheet, in the tab "Run – 07 App frame and Your details", with the setup they start from.
The rows call the rail "the bar", as the owner's sheet does.

Unit and integration tests check the rest: `src/features/app-frame/staff-name.test.ts` the initials of names with accents, in other alphabets or not given yet;
`src/features/your-details/your-details.test.ts` that a save changes only your own details, never your email, and nothing when any field is wrong; and
`src/lib/phone.test.ts` the numbers of other countries.

- REQ-701 (TC-701, TC-702, TC-703, TC-704, TC-705, TC-706): As a support person, I want the same bar at the side of every screen so that I can get round my helpdesk and see where I am.
- REQ-702 (TC-707, TC-708, TC-709, TC-710, TC-711): As a support person, I want one menu for everything about me so that I can check who I am signed in as, and sign out.
- REQ-703 (TC-712, TC-713, TC-714, TC-715, TC-716): As a support person, I want to look at my details and change my mind so that nothing changes until I say so.
- REQ-704 (TC-717, TC-718, TC-719, TC-720, TC-721, TC-722, TC-723, TC-724, TC-725, TC-726): As a support person, I want to correct my name so that my team sees who is answering.
- REQ-705 (TC-727, TC-728, TC-729, TC-730, TC-731, TC-732, TC-733, TC-734): As a support person, I want to give, change or remove my phone number so that it is right, and mine to share or not.
- REQ-706 (TC-735, TC-736, TC-737): As a support person, I want to say whether ChatNow emails me about tickets so that I hear about them, or have peace.
- REQ-707 (TC-738, TC-739, TC-740): As someone who works in more than one place, I want my details to be right in each of them so that nothing gets mixed up.
- REQ-708 (TC-741, TC-742, TC-743, TC-744, TC-745, TC-746, TC-747, TC-748, TC-749, TC-750, TC-751, TC-752): As a support person, I want the app to work on any device so that I can help customers wherever I am.

## TC-701 — The inbox and the bar at its side look right
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: Setup done. Window 1 shows the inbox of qa-confirm, full screen, with no ticket open

Steps:
1. Read the page from left to right, and the browser tab

Expected: On screen, from left to right, on a pale grey page:
- a narrow white bar. At its top the round violet ChatNow logo, then two icons: a tray (Inbox) and two people (Customers). At its bottom a cog (Settings) and a pale violet circle with your initials, "PS", in dark violet
- the tray is violet, on a pale grey square with a violet line on its left. The other icons are dark grey
- a white card with the large title "Inbox", and your tickets
- a wider white card that says "No ticket open." and "Choose one from the list."
Browser tab: "Inbox · ChatNow".
Not there: a bar across the top of the page.

## TC-702 — Each icon says its name when you point at it
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: The inbox is open

Steps:
1. Point at the tray, without clicking
2. Point at the two people
3. Point at the cog
4. Move the pointer away

Expected: Step 1, on screen: a small white label, "Inbox", to the right of the icon.
Step 2, on screen: "Customers".
Step 3, on screen: "Settings".
Step 4, goes away: the label.

## TC-703 — Customers opens from the bar, and is marked
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: The inbox is open

Steps:
1. Click the two people

Expected: On screen: a white card titled "Customers" with your customers, and a wider one that says "No customer open." and "Choose one from the list."
Where: the two people are now violet, on a pale grey square with a violet line on its left. The tray is dark grey, with no square.
Stays the same: the bar, with the same icons in the same places.
Browser tab: "Customers · ChatNow".

## TC-704 — Settings opens from the bar, and leads back to the inbox
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: Customers is open

Steps:
1. Click the cog
2. Click "Back to inbox", at the top left of the page

Expected: Step 1, on screen: "Settings" with its own menu, "Workspace" and "Email", and the page "Workspace". The cog is violet, on a pale grey square with a violet line on its left. The browser tab says "Settings · ChatNow".
Not there: your tickets.
Step 2, on screen: the inbox. The tray is marked again and the cog is not.

## TC-705 — Inbox stays marked while a ticket is open
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: The inbox is open, with at least one ticket

Steps:
1. Click a ticket in the list, such as "SAMPLE: Unable to sign in after a password reset"
2. Click the tray in the bar

Expected: Step 1, on screen: the ticket is in the wide card, beside the list. The tray is still violet, on its pale grey square.
Step 2, on screen: the wide card says "No ticket open." again.

## TC-706 — A narrower window shows one card at a time
Type: Playwright
Playwright: the rail takes you round the app and marks where you are

Preconditions: The inbox is open

Steps:
1. Make the window about 900 px wide: a bit under half of a large screen, or two thirds of a laptop's
2. Click a ticket
3. Click "Back to inbox", above the ticket
4. Make the window full screen again

Expected: Step 1, on screen: the bar at the side, and only the "Inbox" card beside it, as wide as the rest of the window.
Not there: "No ticket open."
Step 2, on screen: the ticket takes the place of the list, with "Back to inbox" at its top.
Step 3, on screen: the list again.
Step 4, on screen: both cards, side by side.

## TC-707 — The avatar menu says who you are and which helpdesk this is
Type: Playwright
Playwright: the avatar menu says who you are and which helpdesk this is, and shuts when you are done

Preconditions: The inbox is open, full screen

Steps:
1. Click your avatar, the circle with "PS" at the bottom left

Expected: On screen: a white card with rounded corners and a soft shadow, beside the avatar. From top to bottom:
- "Priya Shah" in bold, and your email address (you+b4) under it in grey
- a thin line, then "QA Confirm" in bold, and "qa-confirm.chatnow.help" under it in grey
- a thin line, then "Your details", "Your recent sign-ins" and "Sign out"
Not there: "Settings", which has its own icon.

## TC-708 — The menu shuts without choosing anything
Type: Playwright
Playwright: the avatar menu says who you are and which helpdesk this is, and shuts when you are done

Preconditions: The avatar menu is open

Steps:
1. Click the avatar again
2. Open the menu again, and click an empty part of the page
3. Open the menu again, and press Escape

Expected: Goes away, each time: the menu.
Stays the same, each time: you are still in the inbox, and nothing else opened.

## TC-709 — Your recent sign-ins opens from the menu
Type: Playwright
Playwright: the avatar menu says who you are and which helpdesk this is, and shuts when you are done

Preconditions: The inbox is open

Steps:
1. Click your avatar, then "Your recent sign-ins"
2. Click "Back to inbox"

Expected: Step 1, on screen: the large title "Your recent sign-ins" and a white card with your latest sign-ins, the newest first. The first one says "Signed in". The browser tab says "Your recent sign-ins · ChatNow".
Step 2, on screen: the inbox.

## TC-710 — The menu is the same on Customers and Settings
Type: Playwright
Playwright: the avatar menu says who you are and which helpdesk this is, and shuts when you are done

Preconditions: The inbox is open

Steps:
1. Click the two people, then your avatar
2. Click the cog, then your avatar
3. Press Escape, then click the tray

Expected: Steps 1 and 2, on screen: the same menu, with "Priya Shah", your email address, "QA Confirm", "qa-confirm.chatnow.help", "Your details", "Your recent sign-ins" and "Sign out".

## TC-711 — Sign out signs you out
Type: Playwright
Playwright: the avatar menu says who you are and which helpdesk this is, and shuts when you are done

Preconditions: The inbox is open

Steps:
1. Click your avatar, then "Sign out"
2. Press the browser's Back button, then reload the page
3. Sign in again with you+b4

Expected: Step 1, on screen: the sign-in page of qa-confirm.chatnow.help.
Step 2, on screen: the sign-in page. Not there: your tickets, after the reload.
Step 3, on screen: the inbox.

## TC-712 — Your details looks right
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: The inbox is open

Steps:
1. Click your avatar, then "Your details"

Expected: Where: a white panel slides over the right side of the page, from top to bottom. The rest of the page is dimmed.
On screen, from top to bottom:
- the title "Your details" in bold, and a cross (X) at the top right
- "First name" with Priya, and the cursor in it
- "Surname" with Shah
- "Phone number", with "Optional" in grey on the right: a box with the British flag and "+44", and an empty field beside it
- a switch, off, with "Email me about new tickets and customer replies" and "· Off" after it
- at the bottom, two rounded buttons: "Cancel", violet letters in a violet outline, and "Save changes", white letters on violet
Not there: your email address, your password or your team size.

## TC-713 — Your details opens over the page you are on
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is shut. Click a ticket in the inbox, so that it is open

Steps:
1. Click your avatar, then "Your details"
2. Click the cross (X)

Expected: Step 1, on screen: the panel "Your details", over the same ticket.
Step 2, on screen: the same ticket, still open.

## TC-714 — Cancel keeps nothing
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open

Steps:
1. Change "Surname" to Changed, and type 020 7946 0000 as the number
2. Click "Cancel"
3. Click your avatar, then "Your details"

Expected: Step 2, goes away: the panel. Your avatar still says "PS".
Step 3, on screen: Priya, Shah and an empty number, as before.

## TC-715 — The cross and Escape keep nothing either
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open

Steps:
1. Change "Surname" to Changed, and click the cross (X)
2. Open "Your details" again
3. Change "Surname" to Changed, and press Escape
4. Open "Your details" again

Expected: Steps 1 and 3, goes away: the panel. Your avatar still says "PS".
Steps 2 and 4, on screen: "Surname" says Shah.

## TC-716 — Clicking beside the panel doesn't lose what you typed
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open

Steps:
1. Change "Surname" to Changed
2. Click the dimmed page, left of the panel
3. Click "Cancel"

Expected: Step 2, stays the same: the panel is still open, and "Surname" still says Changed. Nothing on the dimmed page opens.
Step 3, goes away: the panel.

## TC-717 — Both names are needed
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open

Steps:
1. Empty "First name" and "Surname"
2. Click "Save changes"

Expected: Message under "First name": "Enter your first name"
Message under "Surname": "Enter your surname"
Where: each just under its field, in red, with a red circle and exclamation mark in front. Both fields have a thick red outline.
Stays the same: the panel is still open, and your avatar still says "PS".

## TC-718 — The cursor goes to the first field that needs a change
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open, with both names empty

Steps:
1. Click "Save changes", then type Priya without clicking anywhere first
2. Click "Save changes", then type Shah without clicking anywhere first

Expected: Step 1, on screen: Priya is in "First name".
Step 2, on screen: Shah is in "Surname".

## TC-719 — A message goes away as soon as you change its field
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open. Empty both names and click "Save changes", so that both messages show

Steps:
1. Type one letter in "First name", without pressing the button

Expected: Goes away: "Enter your first name" and the red outline of that field.
Stays the same: "Enter your surname", with its red outline.

## TC-720 — Spaces alone are not a name
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open

Steps:
1. Type three spaces in "First name" and Shah in "Surname"
2. Click "Save changes"

Expected: Message: "Enter your first name"
Where: under "First name", in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: Shah is still in "Surname". The panel is still open.

## TC-721 — A name longer than 50 characters is refused
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open

Steps:
1. Paste this in both "First name" and "Surname" (51 characters): Maximilian Alexander Bartholomew Christopher Edward
2. Click "Save changes"

Expected: Message: "Use 50 characters or fewer"
Where: under each of the two fields, in red, with a red circle and exclamation mark in front. Both fields have a thick red outline.
Stays the same: what you pasted is still in both fields. The panel is still open.

## TC-722 — A name of exactly 50 characters is saved, and fits
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open, with the 51 characters in both fields

Steps:
1. Delete the last letter of both fields, so that each ends in "Edwar"
2. Click "Save changes"
3. Click your avatar

Expected: Step 2, goes away: the panel. Your avatar says "MM".
Step 3, on screen: the whole name, on several lines, inside the menu's card. Nothing sticks out of it or is cut off.

## TC-723 — A new name shows at once, without the spaces around it
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: TC-722 done

Steps:
1. Click "Your details" in the menu
2. Type Aisha with a space before and after it in "First name", and Khan the same way in "Surname"
3. Click "Save changes"
4. Click your avatar, then "Your details"

Expected: Step 3, goes away: the panel. Your avatar says "AK", without reloading the page.
Step 4, on screen: the menu says "Aisha Khan". In the panel, "First name" is Aisha and "Surname" is Khan, with no spaces around them.

## TC-724 — Your new name shows on your tickets too
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: TC-723 done. The panel is shut. The inbox has a ticket assigned to you, such as the sample ticket

Steps:
1. Look at that ticket in the list
2. Click it, and look at "Assignee" at its top

Expected: Step 1, on screen: Aisha Khan, at the end of the ticket's second line.
Step 2, on screen: "Assignee" says Aisha Khan.
Not there: Maximilian or Priya.

## TC-725 — Your initials are capitals, whatever you type
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open

Steps:
1. Change "First name" to priya and "Surname" to shah, without capitals
2. Click "Save changes"
3. Click your avatar

Expected: Step 2, on screen: your avatar says "PS".
Step 3, on screen: "priya shah", as you typed it.

## TC-726 — Pressing the button twice saves once
Type: Playwright
Playwright: a name in Your details is needed, has at most 50 characters, and shows everywhere once saved

Preconditions: "Your details" is open

Steps:
1. Change the names to Priya and Shah
2. Double-click "Save changes", and look at the button

Expected: Step 2, on screen: for a moment the button is grey and says "Saving". Then the panel shuts, and your avatar says "PS".
Not there: an error, or a second panel.

## TC-727 — A number that is too short is refused
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open, with the British flag

Steps:
1. Type 12345 as the number
2. Click "Save changes"

Expected: Message: "Enter a valid phone number"
Where: under the number, in red, with a red circle and exclamation mark in front. The number's field has a thick red outline, and the cursor is in it. The box with the flag has no red outline.
Stays the same: 12345 is still there. The panel is still open.

## TC-728 — A message about the number goes away as soon as you change it
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Enter a valid phone number" shows

Steps:
1. Type one more digit, without pressing the button
2. Click "Save changes", so that the message shows again
3. Choose Germany in the box with the flag, without pressing the button

Expected: Steps 1 and 3, goes away: "Enter a valid phone number" and the red outline.

## TC-729 — A number has to belong to the country you chose
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open. If the flag isn't the British one, choose the United Kingdom (+44)

Steps:
1. Type 030 1234567 as the number, which is a number in Berlin
2. Click "Save changes"

Expected: Message: "Enter a valid phone number"
Where: under the number, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: 030 1234567 is still there, and so is the British flag.

## TC-730 — The country you chose stays after a refused save
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open, with the British flag

Steps:
1. In the box with the flag, choose Germany (+49)
2. Type 12345 as the number, and click "Save changes"
3. Without touching the flag, change the number to 030 1234567 and click "Save changes"
4. Click "Cancel" if the panel is still open

Expected: Step 2, message: "Enter a valid phone number". Stays the same: the German flag and "+49".
Step 3, goes away: the panel. The number is saved.

## TC-731 — A mistake in one field saves none of them
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: Open "Your details". Check that the names are Priya and Shah

Steps:
1. Change "Surname" to Changed, choose the United Kingdom, and type 12345 as the number
2. Click "Save changes"
3. Click "Cancel", then open "Your details" again

Expected: Step 2, message under the number: "Enter a valid phone number". Stays the same: Changed is still in "Surname".
Step 3, on screen: "Surname" says Shah. 12345 is gone. Your avatar still says "PS".

## TC-732 — A number typed with its country code is saved, and shown the way it is written there
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open

Steps:
1. Choose the United Kingdom, and type +44 20 7946 0000 as the number
2. Click "Save changes"
3. Open "Your details" again

Expected: Step 2, goes away: the panel.
Step 3, on screen: the British flag, "+44", and 020 7946 0000.

## TC-733 — A number from another country is saved with that country
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open, with 020 7946 0000

Steps:
1. Choose Germany (+49), and change the number to 030 1234567
2. Click "Save changes"
3. Reload the page, and open "Your details" again

Expected: Step 1, on screen: the German flag and "+49" as soon as you choose it. The list named the countries in full, such as "Germany (+49)".
Step 2, goes away: the panel.
Step 3, on screen: the German flag, "+49", and 030 1234567.

## TC-734 — Emptying the number removes it
Type: Playwright
Playwright: a phone number in Your details is checked for its country, and shown again the way it is written there

Preconditions: "Your details" is open, with 030 1234567

Steps:
1. Empty the number
2. Click "Save changes"
3. Reload the page, and open "Your details" again

Expected: Step 2, goes away: the panel, with no error.
Step 3, on screen: an empty number. The flag is your own country's again.

## TC-735 — The switch says in words whether it is on
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open, with the switch off

Steps:
1. Click the switch
2. Click the words "Email me about new tickets and customer replies"
3. Click the switch again

Expected: Step 1, on screen: the switch turns violet, with a white tick, and its white knob is on the right. The words end in "· On".
Step 2, on screen: the switch is white with a grey edge and a grey knob on the left. The words end in "· Off".
Step 3, on screen: on again, with "· On".
Not there: a message, or a panel that shuts by itself.

## TC-736 — The switch is only saved by Save changes
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open, with the switch on but not saved

Steps:
1. Click "Cancel", then open "Your details" again
2. Turn the switch on and click "Save changes"
3. Reload the page, and open "Your details" again
4. Turn the switch off and click "Save changes"

Expected: Step 1, on screen: the switch is off, with "· Off".
Step 3, on screen: the switch is on, with "· On".
Step 4, goes away: the panel.

## TC-737 — The switch stays as you set it after a refused save
Type: Playwright
Playwright: Your details opens over the page you are on, and keeps nothing until you save

Preconditions: "Your details" is open, with the switch off

Steps:
1. Turn the switch on, and empty "First name"
2. Click "Save changes"
3. Type Priya in "First name", and click "Save changes"
4. Open "Your details" again
5. Turn the switch off, and click "Save changes"

Expected: Step 2, message: "Enter your first name". Stays the same: the switch is violet with its knob on the right, and the words end in "· On".
Step 4, on screen: the switch is on, with "· On".

## TC-738 — New details show in your other browser too
Type: Playwright
Playwright: new details show in your other browser, and saving after signing out in another tab asks you to sign in

Preconditions: Window 1 shows the inbox. In Window 2 (another browser), sign in at https://qa-confirm.chatnow.help/sign-in with you+b4. Its avatar says "PS"

Steps:
1. In Window 1, open "Your details", change the names to Aisha and Khan, and click "Save changes"
2. In Window 2, reload the page and click the avatar

Expected: Step 2, on screen: the avatar says "AK", and the menu says "Aisha Khan".

## TC-739 — Saving after you signed out in another tab asks you to sign in
Type: Playwright
Playwright: new details show in your other browser, and saving after signing out in another tab asks you to sign in

Preconditions: Window 1 shows the inbox

Steps:
1. In Window 1, open "Your details" and change "Surname" to Lost. Don't save
2. In a second tab of Window 1, open https://qa-confirm.chatnow.help/inbox, click your avatar, then "Sign out"
3. Back in the first tab, click "Save changes"
4. Sign in again with you+b4, and click your avatar

Expected: Step 3, on screen: the sign-in page.
Step 4, on screen: "Aisha Khan". Not there: Lost, which was not saved.

## TC-740 — Another helpdesk with the same email keeps its own name for you
Type: Playwright
Playwright: each helpdesk with the same email keeps its own name for you

Preconditions: qa-twin1 and qa-twin2 are set up with you+b7 (areas 2 and 3)

Steps:
1. In Window 2, sign in at https://qa-twin1.chatnow.help/sign-in with you+b7. Note your name in the avatar menu
2. Sign in at https://qa-twin2.chatnow.help/sign-in with you+b7. Open "Your details", change the names to Other and Name, and click "Save changes"
3. Go to https://qa-twin1.chatnow.help/inbox and click your avatar

Expected: Step 2, on screen: the avatar of qa-twin2 says "ON".
Step 3, on screen: the name you noted in step 1, and "qa-twin1.chatnow.help". Not there: Other Name.

## TC-741 — The bar moves to the bottom on a narrow screen
Type: Playwright
Playwright: on a phone the bar at the bottom and More take the rail's place, down to 320 px wide

Preconditions: Window 1 shows the inbox. In "Your details", change the names back to Priya and Shah

Steps:
1. Make the window as narrow as it goes (under 768 px)
2. Click "Customers" at the bottom, then "Inbox"

Expected: Step 1, on screen: "Inbox" and your tickets fill the window. At the bottom is a white bar with three icons and their names: "Inbox", in bold violet, "Customers" and "More".
Not there: the bar at the side, the cog and your avatar.
Step 2, on screen: "Customers" opens and its name is in bold violet. Then the inbox again.

## TC-742 — More holds the menu, with Settings first
Type: Playwright
Playwright: on a phone the bar at the bottom and More take the rail's place, down to 320 px wide

Preconditions: The window is narrow

Steps:
1. Click "More"
2. Click "Settings", then "More" again
3. Press Escape, then click "Inbox"
4. Click "More", then "Sign out". Then sign in again with you+b4

Expected: Step 1, on screen: a white card above the bar, with "Priya Shah" and your email address, "QA Confirm" and "qa-confirm.chatnow.help", then "Settings", "Your details", "Your recent sign-ins" and "Sign out".
Step 2, on screen: Settings opens. In the menu, "Settings" now has a pale grey background and a violet line on its left.
Step 3, on screen: the inbox.
Step 4, on screen: the sign-in page. Then the inbox again, with the bar at the bottom.

## TC-743 — Your details fills a narrow window
Type: Playwright
Playwright: on a phone the bar at the bottom and More take the rail's place, down to 320 px wide

Preconditions: The window is narrow

Steps:
1. Click "More", then "Your details"
2. Click the cross (X) at the top right

Expected: Step 1, on screen: "Your details" fills the whole window, with the same fields. At the bottom "Save changes" is as wide as the fields, with "Cancel" under it, as wide.
Step 2, on screen: the inbox, with the bar at the bottom.

## TC-744 — Nothing is cut off on the smallest screens
Type: Playwright
Playwright: on a phone the bar at the bottom and More take the rail's place, down to 320 px wide

Preconditions: Chrome's phone view is on: press F12 (on a Mac Cmd + Option + I), then the phone icon at the top left of that panel, and type 320 as the width

Steps:
1. Look at the inbox, and try to scroll sideways
2. Click "More"
3. Click "Your details", and scroll down
4. Click "Cancel", and leave the phone view

Expected: Steps 1 to 3, on screen: every word, field and button is inside the window. Nothing is cut off or on top of something else, and nothing scrolls sideways.

## TC-745 — The app follows dark mode
Type: Playwright
Playwright: the frame, the menu and Your details follow dark mode, and work with the keyboard alone

Preconditions: Set your computer to dark mode. Window 1 shows the inbox, full screen

Steps:
1. Look at the page
2. Click your avatar
3. Click "Your details"
4. Click "Cancel", make the window as narrow as it goes, and click "More"
5. Make the window full screen again, and set your computer back to light mode

Expected: Step 1, on screen: a very dark page. The bar and the two cards are a little lighter, with thin edges. The tray is light violet, and so are the letters "PS".
Step 2, on screen: the menu is a dark card with a thin edge, and its words are nearly white or light grey.
Step 3, on screen: the panel is dark too, with a thin edge on its left. "Cancel" is light violet, and "Save changes" is white on violet.
Step 4, on screen: the bar at the bottom and the menu above it are dark too.
Not there: a white box, or words that are hard to read.

## TC-746 — The bar and the menu work with the keyboard alone
Type: Playwright
Playwright: the frame, the menu and Your details follow dark mode, and work with the keyboard alone

Preconditions: Window 1 shows the inbox, in light mode. In Safari, first turn on Settings > Advanced > "Press Tab to highlight each item"

Steps:
1. Reload the page, and press Tab until the tray has a violet outline
2. Press Tab until your avatar has it, and press Enter
3. Press the up arrow, then the down arrow
4. Press Escape
5. Press the down arrow, which opens the menu too. Press it again, then Enter

Expected: Step 1, on screen: the label "Inbox" beside the tray as well.
Step 2, on screen: the menu opens, with the outline round "Your details".
Step 3, on screen: the outline goes to "Sign out", then back to "Your details".
Step 4, goes away: the menu. The outline is round your avatar again.
Step 5, on screen: "Your recent sign-ins".

## TC-747 — Your details works with the keyboard alone
Type: Playwright
Playwright: the frame, the menu and Your details follow dark mode, and work with the keyboard alone

Preconditions: The inbox is open

Steps:
1. Press Tab until your avatar has a violet outline. Press Enter twice
2. Press Tab six times, slowly
3. Press Shift + Tab until the cursor is in "Surname", and press Enter

Expected: Step 1, on screen: "Your details" opens, with the cursor in "First name".
Step 2, on screen: the violet outline goes to "Surname", the box with the flag, the number, the switch, "Save changes" and "Cancel", in that order. It never goes to the dimmed page.
Step 3, goes away: the panel, which is saved. The outline is round your avatar.

## TC-748 — The app fits a real phone
Type: Manual only
By hand because: only a real phone shows its home line, its size and what turning it does.

Preconditions: An iPhone with Safari, and an Android phone with Chrome too if you have one. On each, sign in at https://qa-confirm.chatnow.help/sign-in with you+b4

Steps:
1. Look at the inbox
2. Tap "More", then tap outside the menu
3. Tap "More", then "Your recent sign-ins", then "Back to inbox"
4. Turn the phone on its side, then upright again

Expected: Step 1, on screen: "Inbox" and your tickets fill the screen. The bar with "Inbox", "Customers" and "More" is above the phone's own home line, with nothing cut off.
Step 2, on screen: the menu opens above the bar, each line easy to tap. Then it shuts.
Step 3, on screen: your recent sign-ins, then the inbox.
Step 4, on screen: on its side, most phones are wide enough for the bar at the side. Upright, the bar is at the bottom again.

## TC-749 — Your details works on a real phone
Type: Manual only
By hand because: only a real phone shows its own keypad, and whether it zooms in.

Preconditions: Each phone from TC-748

Steps:
1. Tap "More", then "Your details"
2. Tap the number
3. Type 020 7946 0000 and tap "Save changes"
4. Set the phone to dark mode, and open "Your details" again
5. Empty the number, tap "Save changes", and set the phone back to light mode

Expected: Step 1, on screen: the panel fills the screen, with the cross at the top right, and "Save changes" and "Cancel" at the bottom, as wide as the fields.
Step 2, on screen: the phone's number pad, not its letters. The page doesn't zoom in, and you can still see the number.
Step 3, goes away: the panel.
Step 4, on screen: the same panel, dark, with every word easy to read, and 020 7946 0000 in it.

## TC-750 — The flag is of the country you are in while no number is saved
Type: Manual only
By hand because: a real connection from another country. The browser tests only pretend to be in one.

Preconditions: No number is saved. A VPN

Steps:
1. Set your VPN to France
2. In Window 1, reload the page and open "Your details"
3. Click "Cancel", turn the VPN off, and reload the page

Expected: Step 2, on screen: the French flag and "+33", with an empty number.

## TC-751 — A blind person can use the bar and the menu
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). In Safari, sign in at https://qa-confirm.chatnow.help/sign-in with you+b4

Steps:
1. Press Tab until you hear "Inbox", then again for each icon
2. On your avatar, press Space
3. Press the down arrow twice, then Escape

Expected: Step 1, you hear: "Inbox", and that it is the current page. Then "Customers" and "Settings", each a link. Then "Your account: Priya Shah".
Step 2, you hear: the menu "Your account", and "Your details".
Step 3, you hear: "Your recent sign-ins", "Sign out", then "Your account: Priya Shah" again.

## TC-752 — A blind person can change their details
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: TC-751 done, with VoiceOver on

Steps:
1. Open "Your details" from the menu
2. Empty "First name", go to "Save changes" with Tab, and press Space
3. Type Priya, and press Tab until you reach the switch
4. Press Space twice
5. Go to "Save changes" and press Space. Turn VoiceOver off

Expected: Step 1, you hear: "Your details", "First name" and Priya.
Step 2, you hear: "First name" again, that it is not valid, and "Enter your first name".
Step 3, you hear: the name of each field, "Country" and "Number" too, then "Email me about new tickets and customer replies", that it is a switch, and that it is off.
Step 4, you hear: on, then off.
Step 5, you hear: "Your account: Priya Shah".
