# Area 12: Settings and business page
Release: R3 · Requirements: REQ-1201 to REQ-1210

Settings, Workspace, where the owner changes the workspace's name, timezone and subdomain; and what the subdomain opens: the business's own page, or
"There's no helpdesk at this address". Settings, Email is in `area-14-emails-out.md`.
The same rows are in the owner's test sheet, in the tab "Run – 12 Settings and business page", with the setup they start from.

Integration tests (`src/features/settings/`, `src/db/workspace-list.test.ts`, `src/features/workspaces/`) check what nobody can see or make by hand: a save changes nothing
when either field is wrong; a staff member who isn't the owner can neither see nor save the settings; two subdomain changes at once; the 90 and the 30 days, to the
moment; an old subdomain given up after 90 days; several staff members, each signed out and emailed; and a subdomain that gives only its own workspace's name
and database.

- REQ-1201 (TC-1201, TC-1202, TC-1203, TC-1204, TC-1205, TC-1206): As an owner, I want to find my helpdesk's settings so that I can check and change them.
- REQ-1202 (TC-1207, TC-1208, TC-1209, TC-1210, TC-1211, TC-1212, TC-1213, TC-1214, TC-1215, TC-1216): As an owner, I want to change my helpdesk's name and timezone so that both are right.
- REQ-1203 (TC-1217, TC-1218, TC-1219, TC-1220, TC-1221, TC-1222, TC-1223, TC-1224, TC-1225, TC-1226): As an owner, I want to know what else a new name changes so that customers never see a name I didn't choose.
- REQ-1204 (TC-1227, TC-1228, TC-1229, TC-1230, TC-1231, TC-1232): As an owner, I want Settings to work on any device so that I can change something wherever I am.
- REQ-1205 (TC-1233, TC-1234, TC-1235, TC-1236, TC-1237, TC-1238, TC-1239, TC-1240, TC-1241, TC-1242, TC-1243, TC-1244, TC-1245, TC-1246, TC-1247, TC-1248, TC-1249): As a customer, I want the business to have a page of its own so that I know where to ask for help.
- REQ-1206 (TC-1250, TC-1251, TC-1252, TC-1253, TC-1254, TC-1255, TC-1256, TC-1257, TC-1258, TC-1259, TC-1260, TC-1261, TC-1262, TC-1263, TC-1264, TC-1265, TC-1266): As an owner, I want to know if I can have a subdomain before I move so that I don't lose my address by mistake.
- REQ-1207 (TC-1267, TC-1268, TC-1269, TC-1270, TC-1271, TC-1272, TC-1297): As an owner, I want "Change subdomain" to work on any device so that I can use it wherever I am.
- REQ-1208 (TC-1273, TC-1274, TC-1275, TC-1276, TC-1277, TC-1278, TC-1279, TC-1280, TC-1281, TC-1282, TC-1283, TC-1284, TC-1285, TC-1286, TC-1287, TC-1288, TC-1289): As an owner, I want to move my helpdesk to another subdomain so that its address fits my business, and nobody gets lost.
- REQ-1209 (TC-1290, TC-1291, TC-1292, TC-1293): As an owner, I want wrong passwords to be stopped here too so that nobody at my computer can move my helpdesk.
- REQ-1210 (TC-1294, TC-1295, TC-1296): As the owner of ChatNow, I want previews to work with one address for every helpdesk so that I can check a change before it is live.

## TC-1201 — The cog opens Settings
Type: Playwright
Playwright: the cog opens Settings on the Workspace page, with what the helpdesk was set up with

Preconditions: Setup done. Window 1 shows the inbox of qa-settings

Steps:
1. In the narrow bar on the left, point at the cog, above the circle PS
2. Click the cog

Expected: Step 1, on screen: a small white label beside the cog says "Settings".
Step 2, on screen: the cog has a grey fill and a violet line on its left. Beside it are two white panes: a narrow one titled "Settings", and a wide one titled "Workspace".
Browser tab: "Settings · ChatNow".
Not there: any ticket.

## TC-1202 — The Workspace page shows what you chose at sign-up
Type: Playwright
Playwright: the cog opens Settings on the Workspace page, with what the helpdesk was set up with

Preconditions: TC-1201 done

Steps:
1. Read the wide pane from top to bottom

Expected: On screen, from top to bottom:
- the title "Workspace"
- "Workspace name", a field with QA Settings
- "Subdomain", a grey box with qa-settings in bold and .chatnow.help in grey. Beside it is a white button with a violet edge, "Change subdomain"
- "Data region", a grey box with "UK (London)", and under it in small letters "Can't be changed"
- "Timezone", a list set to "London (UTC+00:00)", or +01:00 in summer
- a white box with a thin edge: "Files: 0 MB of 1 GB used"
- a violet button, "Save changes"

## TC-1203 — The subdomain and the data region can't be typed in
Type: Playwright
Playwright: the cog opens Settings on the Workspace page, with what the helpdesk was set up with

Preconditions: TC-1201 done

Steps:
1. Click in the box under "Subdomain" and type abc
2. Click in the box under "Data region" and type abc

Expected: Stays the same: both boxes. No cursor shows in them, and no violet outline.

## TC-1204 — The menu of Settings leads to its pages and back to the inbox
Type: Playwright
Playwright: the cog opens Settings on the Workspace page, with what the helpdesk was set up with

Preconditions: TC-1201 done

Steps:
1. Look at the narrow pane
2. Click "Email"
3. Click "Workspace"
4. Click "Back to inbox"

Expected: Step 1, on screen: the link "Back to inbox" with an arrow in front, the title "Settings", then "Workspace" and "Email". "Workspace" has a grey fill and a violet line on its left.
Step 2, on screen: the wide pane is titled "Email". Now "Email" has the grey fill and the violet line.
Step 3, on screen: the wide pane is titled "Workspace" again.
Step 4, on screen: the inbox.

## TC-1205 — Settings can't be opened signed out
Type: Playwright
Playwright: Settings opens only for the helpdesk's own staff

Preconditions: Window 2 is not signed in to qa-settings

Steps:
1. In Window 2, go to https://qa-settings.chatnow.help/settings
2. Go to https://qa-settings.chatnow.help/settings/workspace

Expected: On screen, both times: the page "Sign in", with the fields "Email" and "Password".
Not there: the workspace's name, or anything else from Settings.

## TC-1206 — Another helpdesk's owner can't see your settings
Type: Playwright
Playwright: Settings opens only for the helpdesk's own staff

Preconditions: Window 2 is signed in at qa-rival (setup, step 3)

Steps:
1. In Window 2, go to https://qa-rival.chatnow.help/settings
2. Go to https://qa-settings.chatnow.help/settings

Expected: Step 1, on screen: Settings, with QA Rival as Workspace name and qa-rival as Subdomain.
Step 2, on screen: the page "Sign in". Being signed in at qa-rival doesn't open qa-settings.

## TC-1207 — The workspace needs a name
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Clear "Workspace name"
2. Click "Save changes"

Expected: Message: "Enter your workspace name"
Where: just under "Workspace name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: "Changes saved".

## TC-1208 — A name of only spaces is refused
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Clear "Workspace name" and type three spaces in it
2. Click "Save changes"

Expected: Message: "Enter your workspace name"
Where: just under "Workspace name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: "Changes saved".

## TC-1209 — A name of 2 characters is refused, and nothing you typed is lost
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Choose "Tokyo (UTC+09:00)" as Timezone
2. Clear "Workspace name" and type QA
3. Click "Save changes"

Expected: Message: "Use at least 3 characters"
Where: just under "Workspace name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: "Workspace name" still says QA, and "Timezone" still says "Tokyo (UTC+09:00)".
Not there: "Changes saved".

## TC-1210 — The message goes away as soon as you change the name
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: TC-1209 done, with "Use at least 3 characters" on screen

Steps:
1. Type an X after QA, without clicking "Save changes"

Expected: Goes away: "Use at least 3 characters", its red icon and the thick red outline.

## TC-1211 — A name of 61 characters is refused
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Clear "Workspace name" and type exactly: The Extraordinarily Long Named Trading Company of London Ltds
2. Click "Save changes"

Expected: Message: "Use 60 characters or fewer"
Where: just under "Workspace name", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you typed.
Not there: "Changes saved".

## TC-1212 — Nothing is saved until a save is accepted
Type: Playwright
Playwright: a workspace name needs 3 to 60 characters, and a refusal keeps what was typed

Preconditions: TC-1211 done

Steps:
1. Reload the page

Expected: On screen: "Workspace name" says QA Settings and "Timezone" says London again.
Not there: any message.

## TC-1213 — The timezones are easy to find in the list
Type: Playwright
Playwright: the timezone is saved without a question, and the times in the helpdesk follow it

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Click the list under "Timezone"
2. Look through the list, then close it with Escape

Expected: On screen: places under the headings Africa, America, Antarctica, Arctic, Asia, Atlantic, Australia, Europe, Indian and Pacific. Each has its difference from UTC, such as "Tokyo (UTC+09:00)".
"London" is chosen.

## TC-1214 — A new timezone is saved without a question
Type: Playwright
Playwright: the timezone is saved without a question, and the times in the helpdesk follow it

Preconditions: Window 1 shows Settings, Workspace for qa-settings. The name is QA Settings

Steps:
1. Choose "Tokyo (UTC+09:00)" as Timezone
2. Click "Save changes"

Expected: Message: "Changes saved"
Where: in a box with a thin green edge above "Workspace name", in green letters.
Stays the same: "Workspace name" still says QA Settings, and "Timezone" says "Tokyo (UTC+09:00)".
Not there: the question "Change the sender name too?"

## TC-1215 — Times in the helpdesk follow the timezone
Type: Playwright
Playwright: the timezone is saved without a question, and the times in the helpdesk follow it

Preconditions: TC-1214 done

Steps:
1. Click "Back to inbox"
2. Look at the time under the ticket "Where is my parcel"

Expected: On screen: the date and time are those in Tokyo: 9 hours later than your email was sent, or 8 hours in British summer time.

## TC-1216 — The change is kept, and "Changes saved" doesn't come back
Type: Playwright
Playwright: the timezone is saved without a question, and the times in the helpdesk follow it

Preconditions: TC-1215 done

Steps:
1. Click the cog
2. Reload the page
3. Choose "London" as Timezone again and click "Save changes"

Expected: Steps 1 and 2, on screen: "Timezone" says "Tokyo (UTC+09:00)".
Steps 1 and 2, not there: "Changes saved".
Step 3, message: "Changes saved", in green in a box above "Workspace name".

## TC-1217 — A new name asks about the sender name first
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Clear "Workspace name" and type QA Renamed
2. Click "Save changes"

Expected: On screen: the page goes darker, and a white card opens over it:
- the title "Change the sender name too?"
- "The name customers see on your emails will also change, from QA Settings Support to QA Renamed Support.", with both names in bold
- a violet button "Proceed", and "Cancel" in violet letters
Not there: "Changes saved".

## TC-1218 — "Cancel" saves nothing and keeps what you typed
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1217 done, with the question open

Steps:
1. Click "Cancel"
2. Click the circle PS at the bottom left, and look at the name in the menu
3. Press Escape

Expected: Step 1, goes away: the question.
Step 1, stays the same: "Workspace name" still says QA Renamed.
Step 2, on screen: the menu still says QA Settings.
Not there: "Changes saved".

## TC-1219 — Escape does the same as "Cancel"
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1218 done

Steps:
1. Click "Save changes"
2. Press Escape

Expected: Goes away: the question.
Stays the same: "Workspace name" still says QA Renamed. "Save changes" has a violet outline round it.
Not there: "Changes saved".

## TC-1220 — You can save with Enter, and "Proceed" saves the name
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1219 done

Steps:
1. Click in "Workspace name" and press Enter
2. Click "Proceed"

Expected: Step 1, on screen: the question "Change the sender name too?", from QA Settings Support to QA Renamed Support.
Step 2, on screen: the button turns grey and says "Saving" for a moment. Then the question goes.
Step 2, message: "Changes saved", in green in a box above "Workspace name".

## TC-1221 — The new name shows in the menu at once
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1220 done. Don't reload the page

Steps:
1. Click the circle PS at the bottom left
2. Read the menu, then press Escape

Expected: On screen: the menu says QA Renamed, with qa-settings.chatnow.help under it.
Not there: QA Settings.

## TC-1222 — The sender name changed too
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1220 done

Steps:
1. In the menu of Settings, click "Email"
2. Look at "Sender name"
3. Click "Workspace"
4. Click the cog

Expected: Step 2, on screen: "Sender name" says QA Renamed Support.
Steps 3 and 4, on screen: "Workspace name" says QA Renamed.
Steps 3 and 4, not there: "Changes saved".

## TC-1223 — A name of 3 characters is accepted, without the spaces around it
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1222 done

Steps:
1. Clear "Workspace name" and type two spaces, QAB, and two spaces
2. Click "Save changes"
3. Click "Proceed"

Expected: Step 2, on screen: the question names QA Renamed Support and QAB Support, without extra spaces.
Step 3, message: "Changes saved", in green in a box above "Workspace name".
Step 3, on screen: the field says QAB, without the spaces.

## TC-1224 — A name of 60 characters is accepted
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1223 done

Steps:
1. Clear "Workspace name" and type exactly: The Extraordinarily Long Named Trading Company of London Ltd
2. Click "Save changes"
3. Click "Proceed"

Expected: Step 2, on screen: the whole name fits in the question, over more than one line. Nothing sticks out of the white card.
Step 3, message: "Changes saved", in green in a box above "Workspace name".

## TC-1225 — Double clicks save once, without an error
Type: Playwright
Playwright: a new workspace name asks about the sender name first, then shows at once

Preconditions: TC-1224 done

Steps:
1. Clear "Workspace name" and type QA Settings
2. Double-click "Save changes"
3. Double-click "Proceed"

Expected: Step 2, on screen: one question, from the long name to QA Settings Support.
Step 3, message: one "Changes saved", in green in a box above "Workspace name".
Step 3, on screen: "Workspace name" says QA Settings.
Not there: a second question, or an error.

## TC-1226 — A sender name you typed yourself is left alone
Type: Playwright
Playwright: a sender name the owner typed stays when the workspace is renamed, without a question

Preconditions: TC-1225 done

Steps:
1. Click "Email", clear "Sender name", type The QA team and click "Save changes"
2. Click "Workspace", clear "Workspace name", type QA Settings Ltd and click "Save changes"
3. Click "Email" and look at "Sender name"
4. Click "Workspace", change the name back to QA Settings and click "Save changes"

Expected: Steps 2 and 4, message: "Changes saved", in green in a box above "Workspace name", straight away.
Steps 2 and 4, not there: the question "Change the sender name too?"
Step 3, on screen: "Sender name" still says The QA team.

## TC-1227 — A narrow window shows one part of Settings at a time
Type: Playwright
Playwright: Settings shows one pane at a time in a narrow window, and fits 320 px

Preconditions: Window 1 shows https://qa-settings.chatnow.help/settings

Steps:
1. Make the window about 800 px wide, so that only one white pane is left
2. Click "Workspace"
3. Click "Settings", at the top of the page
4. Make the window wide again

Expected: Step 1, on screen: only the menu of Settings, beside the bar on the left. "Workspace" and "Email" each have an arrow on the right.
Step 2, on screen: only the Workspace page. At the top is the link "Settings" with an arrow in front, and under it the large title "Workspace".
Step 3, on screen: the menu again.
Step 4, on screen: the menu and the Workspace page side by side.

## TC-1228 — Settings fits a window as narrow as a small phone
Type: Playwright
Playwright: Settings shows one pane at a time in a narrow window, and fits 320 px

Preconditions: Chrome on a computer. Press Cmd + Option + I, click the small phone and tablet picture ("Toggle device toolbar") and set the width to 320. The inbox of qa-settings is open

Steps:
1. Click "More", at the bottom
2. Click "Settings"
3. Click "Workspace"
4. Scroll down to the end

Expected: Step 1, on screen: a menu that starts with "Settings", then "Your details", "Your recent sign-ins" and "Sign out".
Step 2, on screen: the menu of Settings fills the screen.
Step 3, on screen: the Workspace page. "Change subdomain" is under the box with the subdomain.
Step 4, on screen: "Save changes" is as wide as the fields.
Nothing is cut off, and the page doesn't move sideways.

## TC-1229 — Settings looks right in dark mode
Type: Playwright
Playwright: Settings follows the device's dark mode, and works with the keyboard alone

Preconditions: Window 1 shows Settings, Workspace for qa-settings. Your computer is switched to dark mode

Steps:
1. Look at the page
2. Click "Save changes" without a change
3. Switch back to light mode

Expected: Step 1, on screen: the background is almost black, and the panes are a slightly lighter dark purple-grey with a thin edge. The boxes of "Subdomain" and "Data region" are darker than the pane. Titles and names are nearly white. "Back to inbox" and "Change subdomain" are light violet.
Step 2, message: "Changes saved", in light green in a box with a green edge.
All text is easy to read.
Not there: any white or light-coloured box.

## TC-1230 — You can use Settings with the keyboard only
Type: Playwright
Playwright: Settings follows the device's dark mode, and works with the keyboard alone

Preconditions: Window 1 shows Settings, Workspace for qa-settings, in light mode, after TC-1226, so that a new name asks nothing. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Click in "Workspace name", then press Tab three times
2. Go back to "Workspace name" with Shift + Tab, add the word Two and press Enter
3. Reload the page, and change the name back to QA Settings if it says QA Settings Two

Expected: Step 1, on screen: a clear violet outline moves from "Workspace name" to "Change subdomain", "Timezone" and "Save changes". It skips the boxes of "Subdomain" and "Data region".
Step 2, message: "Changes saved". Enter did the same as "Save changes".

## TC-1231 — Settings works on a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: A phone in light mode, signed in at qa-settings

Steps:
1. Tap "More", "Settings", then "Workspace"
2. Tap "Workspace name"
3. Tap "Timezone", choose another, and tap "Save changes"
4. Choose London again and tap "Save changes"

Expected: Step 1, on screen: the page fills the screen. Nothing is cut off, and the page doesn't move sideways.
Step 2: the page doesn't zoom in.
Step 3, on screen: the phone's own list opens, with the headings such as Europe. Then "Changes saved" shows at the top, in green.

## TC-1232 — A blind person can change the name
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). Safari shows https://qa-settings.chatnow.help/settings/workspace, after TC-1226, so that a new name asks nothing

Steps:
1. Go to "Workspace name", clear it and press Enter
2. Type QA Settings Ltd and press Enter
3. Change the name back to QA Settings and press Enter

Expected: Step 1, you hear: "Workspace name", that it can be edited, and by itself "Enter your workspace name".
Steps 2 and 3, you hear, by itself: "Changes saved".

## TC-1233 — A visitor gets the business's page
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: Window 2 is not signed in to qa-settings

Steps:
1. In Window 2, go to https://qa-settings.chatnow.help
2. Read the page and the browser tab

Expected: On screen, from top to bottom:
- at the top right, a white button with a violet edge, "Sign in"
- in the middle, the large title "QA Settings", under it in grey "How can we help?", and a violet button "Contact us"
- at the bottom, in small letters, "Powered by ChatNow", with ChatNow in violet and underlined
Browser tab: "QA Settings".
Not there: the ChatNow logo, or a ticket.

## TC-1234 — "Contact us" opens the business's form
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1233 done

Steps:
1. Click "Contact us"
2. Click "QA Settings", at the top left

Expected: Step 1, on screen: the title "Contact QA Settings", with a form under it. At the top left is "QA Settings". Area 13 tests the form.
Step 2, on screen: the page with "How can we help?" again.

## TC-1235 — "Sign in" leads staff to their inbox
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1234 done, in Window 2

Steps:
1. Click "Sign in"
2. Click "Sign in here", after "Agent?" near the bottom
3. Sign in with you+s1 and its password

Expected: Step 1, on screen: the customers' page "Sign in", with "QA Settings" at the top left. The address is https://qa-settings.chatnow.help/portal/sign-in.
Step 2, on screen: the page "Sign in" for staff. The address is https://qa-settings.chatnow.help/sign-in.
Step 3, on screen: the inbox of qa-settings.

## TC-1236 — Staff who are signed in get their inbox instead of the page
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1235 done

Steps:
1. In Window 2, go to https://qa-settings.chatnow.help

Expected: On screen: the inbox. The address ends in /inbox.
Not there: "How can we help?".

## TC-1237 — The page is back once you sign out
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1236 done

Steps:
1. Click the circle PS, then "Sign out"
2. Go to https://qa-settings.chatnow.help

Expected: Step 1, on screen: the page "Sign in".
Step 2, on screen: the title "QA Settings" with "How can we help?".

## TC-1238 — Staff of another helpdesk see the page as any visitor
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1237 done. Window 2 is still signed in at qa-rival

Steps:
1. In Window 2, go to https://qa-rival.chatnow.help
2. Go to https://qa-settings.chatnow.help

Expected: Step 1, on screen: the inbox of qa-rival.
Step 2, on screen: the title "QA Settings" with "How can we help?".
Not there: a ticket of qa-settings.

## TC-1239 — "ChatNow" leads to ChatNow's own page
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: TC-1238 done

Steps:
1. Click "ChatNow", at the bottom

Expected: On screen: the page "ChatNow" at https://chatnow.help, with the buttons "Create your helpdesk" and "Sign in".
Browser tab: "ChatNow".

## TC-1240 — A new name shows on the page
Type: Playwright
Playwright: the business's page shows a new name, however long, and never as HTML

Preconditions: TC-1226 done, so that a new name asks nothing

Steps:
1. In Window 1, change "Workspace name" to QA Settings Ltd and click "Save changes"
2. In Window 2, go to https://qa-settings.chatnow.help

Expected: Step 2, on screen: the title "QA Settings Ltd".
Browser tab: "QA Settings Ltd".
Not there: the old name by itself.

## TC-1241 — A long name fits on the page
Type: Playwright
Playwright: the business's page shows a new name, however long, and never as HTML

Preconditions: TC-1240 done

Steps:
1. In Window 1, change "Workspace name" to: The Extraordinarily Long Named Trading Company of London Ltd
2. Click "Save changes"
3. In Window 2, reload the page and make the window as narrow as it goes

Expected: Step 3, on screen: the whole name, over several lines, in the middle. "Sign in" is still at the top right, and "Contact us" and "Powered by ChatNow" are under the name.
Nothing is cut off, and the page doesn't move sideways.

## TC-1242 — Code in a name shows as plain text
Type: Playwright
Playwright: the business's page shows a new name, however long, and never as HTML

Preconditions: TC-1241 done

Steps:
1. In Window 1, change "Workspace name" to: <b>QA</b> & Sons
2. Click "Save changes"
3. In Window 2, reload the page
4. In Window 1, change the name back to QA Settings and click "Save changes"

Expected: Step 3, on screen: the title "<b>QA</b> & Sons", with the signs as you typed them. The browser tab says the same.

## TC-1243 — An address that nobody has says so
Type: Playwright
Playwright: there is no helpdesk at an address that nobody has, that is reserved, or whose sign-up isn't finished

Preconditions: Window 2 is open

Steps:
1. In Window 2, go to https://qa-nobody-here.chatnow.help
2. Click "Go to chatnow.help"

Expected: Step 1, on screen: the ChatNow logo, the title "There's no helpdesk at this address", and in a white card the link "Go to chatnow.help".
Browser tab: "No helpdesk here · ChatNow".
Step 2, on screen: the page "ChatNow", with "Create your helpdesk".

## TC-1244 — A reserved address opens no helpdesk
Type: Playwright
Playwright: there is no helpdesk at an address that nobody has, that is reserved, or whose sign-up isn't finished

Preconditions: Window 2 is open

Steps:
1. In Window 2, go to https://support.chatnow.help

Expected: On screen: the title "There's no helpdesk at this address", with the link "Go to chatnow.help".

## TC-1245 — A helpdesk whose email isn't confirmed has no page yet
Type: Playwright
Playwright: there is no helpdesk at an address that nobody has, that is reserved, or whose sign-up isn't finished

Preconditions: The sign-up for qa-unfinished is not confirmed (setup, step 4)

Steps:
1. In Window 2, go to https://qa-unfinished.chatnow.help

Expected: On screen: the title "There's no helpdesk at this address", with the link "Go to chatnow.help".
Not there: the name QA Unfinished.

## TC-1246 — The business's page looks right in dark mode
Type: Playwright
Playwright: the business's page follows the device's dark mode, fits 320 px and works with the keyboard alone

Preconditions: Window 2 shows https://qa-settings.chatnow.help, signed out. Your computer is switched to dark mode

Steps:
1. Look at the page
2. Switch back to light mode

Expected: On screen: the background is almost black. The name is nearly white, and "How can we help?" is light grey. "Contact us" is violet with white letters. "Sign in" and "ChatNow" are light violet.
Not there: any white or light-coloured box.

## TC-1247 — The business's page fits when you zoom in to 200%
Type: Playwright
Playwright: the business's page follows the device's dark mode, fits 320 px and works with the keyboard alone

Preconditions: Window 2 shows https://qa-settings.chatnow.help, signed out, on a computer

Steps:
1. Make the window about half as wide as your screen
2. Zoom in to 200% (Cmd and +)
3. Zoom back to 100% (Cmd and 0)

Expected: Step 2, on screen: "Sign in" at the top right, the name, "How can we help?", "Contact us" and "Powered by ChatNow" are all there, if you scroll down.
Nothing is cut off, and the page doesn't move sideways.

## TC-1248 — You can use the business's page with the keyboard only
Type: Playwright
Playwright: the business's page follows the device's dark mode, fits 320 px and works with the keyboard alone

Preconditions: Window 2 shows https://qa-settings.chatnow.help, signed out, in light mode

Steps:
1. Reload the page and press Tab three times
2. Go back to "Contact us" with Shift + Tab and press Enter

Expected: Step 1, on screen: a clear violet outline moves in this order: "Sign in", "Contact us", "ChatNow".
Step 2, on screen: "Contact QA Settings".

## TC-1249 — The business's page looks right on a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: A phone that is not signed in to qa-settings

Steps:
1. On the phone, open https://qa-settings.chatnow.help
2. Look at it in light mode, then in dark mode
3. Tap "Contact us"

Expected: Steps 1 and 2, on screen: "Sign in" at the top right, the name and "Contact us" in the middle, and "Powered by ChatNow" at the bottom, all easy to read and to tap. Nothing is cut off, and the page doesn't move sideways.
Step 3, on screen: "Contact QA Settings".

## TC-1250 — "Change subdomain" says what will happen first
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Click "Change subdomain"

Expected: On screen: the page goes darker, and a white card opens over it:
- the title "Change subdomain"
- "Your helpdesk moves to the new address straight away. Everyone is signed out and signs in there. The old address takes people to the new one for 90 days, and your helpdesk's email address changes with it."
- "New subdomain", an empty field with ".chatnow.help" at its end and the cursor in it
- "Your password", an empty field
- a violet button "Change subdomain", and "Cancel" in violet letters

## TC-1251 — Escape and "Cancel" change nothing
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: TC-1250 done

Steps:
1. Type qa-moved and press Escape
2. Press Enter
3. Click "Cancel"

Expected: Step 1, goes away: the card. The button "Change subdomain" on the page has a violet outline round it.
Step 2, on screen: the card opens again, and "New subdomain" is empty.
Step 3, goes away: the card.
Stays the same: "Subdomain" still says qa-settings.chatnow.help.

## TC-1252 — A free subdomain shows as available
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Type qa-moved as New subdomain, and wait a second

Expected: On screen: at the right above the field, a green label with a tick, "Available". Under the field: "qa-moved.chatnow.help is available", with the address in bold.

## TC-1253 — Your own subdomain is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain", type qa-settings, and wait a second

Expected: Message: "That's already your subdomain"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: the label "Available" or "Taken".

## TC-1254 — Another helpdesk's subdomain is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain", type qa-rival, and wait a second

Expected: Message: "That subdomain is taken"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
On screen: at the right above the field, a red label "Taken".

## TC-1255 — The subdomain of an unfinished sign-up is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain"). The sign-up for qa-unfinished is not confirmed

Steps:
1. Clear "New subdomain", type qa-unfinished, and wait a second

Expected: Message: "That subdomain is taken"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
On screen: at the right above the field, a red label "Taken".

## TC-1256 — A subdomain of 2 characters is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain" and type qa

Expected: Message, while you type: "Use at least 3 characters"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.

## TC-1257 — A subdomain of 31 characters is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain" and type exactly: qa-settings-with-a-long-name-xy

Expected: Message, while you type: "Use 30 characters or fewer"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: the field still has all you typed.

## TC-1258 — A subdomain of 30 characters is accepted
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: TC-1257 done

Steps:
1. Delete the last letter, and wait a second

Expected: Goes away: "Use 30 characters or fewer".
On screen: a green label with a tick, "Available", and under the field "qa-settings-with-a-long-name-x.chatnow.help is available". Nothing sticks out of the card.

## TC-1259 — Capitals, spaces and other signs are refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain" and type QA-Moved
2. Clear it and type qa moved
3. Clear it and type qa_moved

Expected: Message, every time: "Use only lowercase letters, numbers and hyphens"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.

## TC-1260 — A hyphen at the start or the end is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain" and type -moved
2. Clear it and type moved-

Expected: Message, both times: "Don't start or end with a hyphen"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.

## TC-1261 — A reserved subdomain is refused
Type: Playwright
Playwright: Change subdomain says, as it is typed, whether the owner can have a subdomain

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Clear "New subdomain" and type support

Expected: Message: "That subdomain is reserved"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Not there: the label "Available" or "Taken".

## TC-1262 — Both fields are needed
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain"), with both fields empty

Steps:
1. Click the violet button "Change subdomain"

Expected: Message under "New subdomain": "Use at least 3 characters"
Message under "Your password": "Enter your password"
Where: each just under its field, in red, with a red circle and exclamation mark in front. Both fields have a thick red outline, and the cursor is in "New subdomain".
Stays the same: the card is still open.

## TC-1263 — Your password is needed
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Type qa-moved as New subdomain, and leave "Your password" empty
2. Click the violet button "Change subdomain"

Expected: Message: "Enter your password"
Where: just under "Your password", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: "New subdomain" still says qa-moved.

## TC-1264 — A wrong password is refused
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain"), with qa-moved as New subdomain

Steps:
1. Type wrong-password-1 as Your password
2. Click the violet button "Change subdomain"

Expected: Message: "That password is wrong"
Where: just under "Your password", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Stays the same: "New subdomain" still says qa-moved, and the card is still open.

## TC-1265 — The password's message goes away as soon as you change it
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: TC-1264 done, with "That password is wrong" on screen

Steps:
1. Clear "Your password" and type one letter, without clicking the button

Expected: Goes away: "That password is wrong", its red icon and the thick red outline.
Stays the same: "New subdomain" still says qa-moved.

## TC-1266 — A taken subdomain is refused with the right password too
Type: Playwright
Playwright: Change subdomain can be shut without a change, and needs a free subdomain and the owner's password

Preconditions: Window 1 shows "Change subdomain" for qa-settings (Settings, Workspace, then "Change subdomain")

Steps:
1. Type qa-rival as New subdomain, and your right password
2. Click the violet button "Change subdomain"
3. Click "Cancel"

Expected: Step 2, message: "That subdomain is taken"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Step 3, stays the same: "Subdomain" still says qa-settings.chatnow.help, and you are still signed in.

## TC-1267 — "Change subdomain" looks right in dark mode
Type: Playwright
Playwright: Change subdomain follows the device's dark mode, fits 320 px and keeps the keyboard inside

Preconditions: Window 1 shows Settings, Workspace for qa-settings. Your computer is switched to dark mode

Steps:
1. Click "Change subdomain"
2. Type qa-moved as New subdomain, and wait a second
3. Click "Cancel", and switch back to light mode

Expected: On screen: the card is dark purple-grey with a thin edge, on a darker page. The title and the text are nearly white, and "Cancel" is light violet. "Available" is easy to read.
Not there: any white box.

## TC-1268 — "Change subdomain" fits a window as narrow as a small phone
Type: Playwright
Playwright: Change subdomain follows the device's dark mode, fits 320 px and keeps the keyboard inside

Preconditions: Chrome on a computer, at a width of 320 as in TC-1228. Settings, Workspace is open

Steps:
1. Click "Change subdomain"
2. Scroll down in the card
3. Click "Cancel"

Expected: Steps 1 and 2, on screen: the whole card is inside the window, with a gap at both sides. Both fields, "Change subdomain" and "Cancel" are inside the card.
The page doesn't move sideways.

## TC-1269 — You can use "Change subdomain" with the keyboard only
Type: Playwright
Playwright: Change subdomain follows the device's dark mode, fits 320 px and keeps the keyboard inside

Preconditions: Window 1 shows Settings, Workspace for qa-settings, on a computer in light mode

Steps:
1. Press Tab until "Change subdomain" has an outline, and press Enter
2. Press Tab three times
3. Press Tab a few more times, then press Escape

Expected: Step 1, on screen: the card opens, with the cursor in "New subdomain".
Step 2, on screen: a clear violet outline moves to "Your password", "Change subdomain" and "Cancel".
Step 3, on screen: the outline never moves to the page behind the card. Escape shuts it, and the button "Change subdomain" on the page has the outline.

## TC-1270 — "Change subdomain" works on a phone
Type: Manual only
By hand because: how it looks on a real phone.

Preconditions: A phone, signed in at qa-settings, with Settings, Workspace open

Steps:
1. Tap "Change subdomain"
2. Tap "New subdomain", then "Your password"
3. Scroll in the card while the keyboard is open
4. Tap "Cancel"
5. Do it again in dark mode

Expected: Step 1, on screen: the card fits the screen, with a gap at both sides.
Step 2: the page doesn't zoom in. The keyboard starts with a small letter.
Step 3, on screen: you can reach "Change subdomain" with the keyboard open.
Step 5, on screen: all text is easy to read, and the card has a thin edge.

## TC-1271 — Your saved password goes into the right field
Type: Manual only
By hand because: only a real password manager shows what it offers.

Preconditions: A phone or browser that has saved the password of you+s1 for qa-settings. Settings, Workspace is open

Steps:
1. Open "Change subdomain"
2. Tap or click "New subdomain"
3. Tap or click "Your password", and choose the saved password
4. Click "Cancel"

Expected: Step 2, not there: an offer to fill in your email or password.
Step 3, on screen: the password of you+s1 is offered, and fills in "Your password" only.

## TC-1272 — A blind person can use "Change subdomain"
Type: Manual only
By hand because: only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). Safari shows https://qa-settings.chatnow.help/settings/workspace

Steps:
1. Go to "Change subdomain" and press Enter
2. Type qa-moved and wait
3. Clear the field and type support
4. Press Tab until you have been round the card, then press Escape

Expected: Step 1, you hear: "Change subdomain", that it is a dialog, and "New subdomain".
Step 2, you hear, by itself: that qa-moved.chatnow.help is available.
Step 3, you hear, by itself: "That subdomain is reserved".
Step 4, you hear: only what is in the card, never the page behind it.

## TC-1273 — The helpdesk moves at once, also with a double click
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: Window 2 is signed in at qa-settings too, as you+s1. In Window 1, open the ticket "Where is my parcel", copy its address and keep it for TC-1277. Then open "Change subdomain"

Steps:
1. Type qa-moved as New subdomain, and your password
2. Double-click the violet button "Change subdomain"

Expected: On screen: the button turns grey and says "Changing subdomain" for a moment, and "Cancel" turns grey too. Then the page "Sign in" at https://qa-moved.chatnow.help.
Message: "Your subdomain is now qa-moved. Sign in to carry on."
Where: in a box with a thin green edge above "Email", in green letters.
Not there: an error.

## TC-1274 — Every other browser is signed out
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1273 done. Window 2 still shows the inbox of qa-settings

Steps:
1. In Window 2, reload the page

Expected: On screen: the page "Sign in". The address starts with https://qa-moved.chatnow.help.
Not there: a ticket.

## TC-1275 — Staff are told by email
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1273 done

Steps:
1. Open the inbox of you+s1
2. Read the newest email

Expected: Email: from ChatNow, with the subject "QA Settings's helpdesk has a new address". It says:
- "Priya Shah changed the subdomain from qa-settings to qa-moved."
- "Sign in at qa-moved.chatnow.help. The old address takes you there for 90 days."
- "Your helpdesk's email address is now qa-moved@mail.chatnow.help. The old one keeps receiving for 90 days."
Only one such email came.

## TC-1276 — The old address leads to the same page at the new one
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1273 done. Window 2 is not signed in

Steps:
1. In Window 2, go to https://qa-settings.chatnow.help
2. Go to https://qa-settings.chatnow.help/contact?from=old

Expected: Step 1, on screen: the title "QA Settings" with "How can we help?". The address is https://qa-moved.chatnow.help.
Step 2, on screen: "Contact QA Settings". The address is https://qa-moved.chatnow.help/contact?from=old.

## TC-1277 — An old link to a ticket still opens it
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1276 done. You kept the ticket's address (TC-1273)

Steps:
1. In Window 2, go to the address you kept, which starts with https://qa-settings.chatnow.help
2. Sign in with you+s1 and its password

Expected: Step 1, on screen: the page "Sign in" at https://qa-moved.chatnow.help.
Step 2, on screen: the ticket "Where is my parcel".

## TC-1278 — The link in the email opens the new address
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1275 done. Window 1 is not signed in

Steps:
1. In the email, click "qa-moved.chatnow.help", and open it in Window 1
2. Sign in with you+s1 and its password

Expected: Step 1, on screen: the page "Sign in" at https://qa-moved.chatnow.help/sign-in.
Step 2, on screen: the inbox, with the same tickets as before.

## TC-1279 — The helpdesk shows its new address everywhere
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1278 done

Steps:
1. Click the circle PS and read the menu
2. Press Escape and click the cog
3. Click "Email" and look at "Your helpdesk's email address"

Expected: Step 1, on screen: QA Settings, with qa-moved.chatnow.help under it.
Step 2, on screen: "Subdomain" says qa-moved.chatnow.help.
Step 3, on screen: qa-moved@mail.chatnow.help.
Not there: qa-settings.chatnow.help.

## TC-1280 — Your recent sign-ins say why you were signed out
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1278 done

Steps:
1. Click the circle PS, then "Your recent sign-ins"
2. Read the lines from the top

Expected: On screen: your new sign-ins, "Signed in", and under them "Signed out: subdomain changed" for each browser that was signed in.

## TC-1281 — A stranger can't take the old subdomain
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1273 done

Steps:
1. In Window 2, go to https://chatnow.help/sign-up
2. Type qa-settings as Subdomain, and wait a second

Expected: Message: "That subdomain is taken"
Where: just under "Subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
On screen: at the right above the field, a red label "Taken".

## TC-1282 — Another helpdesk can't take the old subdomain
Type: Playwright
Playwright: the owner changes the subdomain: everyone signs in at the new one, and the old one keeps leading there

Preconditions: TC-1273 done. Window 2 is signed in at qa-rival

Steps:
1. In Window 2, go to https://qa-rival.chatnow.help/settings/workspace
2. Click "Change subdomain"
3. Type qa-settings as New subdomain, and wait a second
4. Click "Cancel"

Expected: Step 3, message: "That subdomain is taken"
Where: just under "New subdomain", in red, with a red circle and exclamation mark in front. The field has a thick red outline, and the cursor is in it.
Step 3, on screen: at the right above the field, a red label "Taken".

## TC-1283 — A new email to the old address still arrives
Type: Playwright
Playwright: emails to the old subdomain still arrive, and replies come from the new one

Preconditions: TC-1278 done. You have your own mailbox, without a +

Steps:
1. From your own address, send an email to qa-settings@mail.chatnow.help with the subject Old address and the message Does this arrive?
2. Wait a minute and look at the inbox of qa-moved in Window 1
3. Look at your own mailbox

Expected: Step 2, on screen: a new ticket, "Old address", with your name.
Step 3, email: a receipt for it, from The QA team <qa-moved@mail.chatnow.help>, the new address.

## TC-1284 — A customer's answer to an old email joins its ticket
Type: Playwright
Playwright: emails to the old subdomain still arrive, and replies come from the new one

Preconditions: TC-1283 done. Your own mailbox has the receipt for "Where is my parcel", from qa-settings@mail.chatnow.help (setup, step 5)

Steps:
1. In your own mailbox, answer that receipt with: It is still not here.
2. Wait a minute, and open the ticket "Where is my parcel" in Window 1

Expected: Step 2, on screen: your answer, "It is still not here.", is the newest message in the ticket.
Not there: a new ticket for it in the inbox.

## TC-1285 — Replies come from the new address
Type: Playwright
Playwright: emails to the old subdomain still arrive, and replies come from the new one

Preconditions: TC-1284 done

Steps:
1. In the ticket "Where is my parcel", type this reply: We are looking for it.
2. Click "Send reply"
3. Look at your own mailbox

Expected: Step 3, email: from The QA team <qa-moved@mail.chatnow.help>, with "We are looking for it." at the top.
Not there: qa-settings as the sender's address.

## TC-1286 — You can switch back
Type: Playwright
Playwright: a second change leads the first two subdomains on, and a third is refused until its date

Preconditions: TC-1285 done. Window 1 shows Settings, Workspace for qa-moved

Steps:
1. Click "Change subdomain"
2. Type qa-settings as New subdomain, and your password
3. Click the violet button "Change subdomain"
4. Sign in with you+s1 and its password

Expected: Step 2, on screen: a green label with a tick, "Available". The subdomain you left is yours to take back.
Step 3, on screen: the page "Sign in" at https://qa-settings.chatnow.help.
Step 3, message: "Your subdomain is now qa-settings. Sign in to carry on.", in green in a box above "Email".
Step 4, on screen: the inbox, with the same tickets as before.

## TC-1287 — The subdomain in between leads back too
Type: Playwright
Playwright: a second change leads the first two subdomains on, and a third is refused until its date

Preconditions: TC-1286 done

Steps:
1. In Window 2, go to https://qa-moved.chatnow.help/contact

Expected: On screen: "Contact QA Settings". The address is https://qa-settings.chatnow.help/contact.

## TC-1288 — A third change is refused, with the day you can try again
Type: Playwright
Playwright: a second change leads the first two subdomains on, and a third is refused until its date

Preconditions: TC-1286 done. Window 1 shows Settings, Workspace for qa-settings

Steps:
1. Click "Change subdomain"

Expected: On screen: a white card with the title "Change subdomain", a box with a thin edge, and the button "Close".
Message, in the box: "You've changed the subdomain twice in 30 days. You can change it again on …", with the day that is 30 days after TC-1273, such as 30 Jan 2027.
Not there: the fields "New subdomain" and "Your password".

## TC-1289 — "Close" takes you back to the page
Type: Playwright
Playwright: a second change leads the first two subdomains on, and a third is refused until its date

Preconditions: TC-1288 done

Steps:
1. Click "Close"

Expected: Goes away: the card.
Stays the same: "Subdomain" says qa-settings.chatnow.help.

## TC-1290 — The fifth wrong password locks the account
Type: Playwright
Playwright: 5 wrong passwords in Change subdomain lock the account, and the owner stays signed in

Preconditions: Window 2 shows "Change subdomain" for qa-rival, where nobody has typed a wrong password in the last 15 minutes

Steps:
1. Type qa-rival-two as New subdomain
2. Type wrong-password-1 as Your password, and click the violet button "Change subdomain"
3. Do step 2 four more times

Expected: Steps 2 and 3, the first four times: "That password is wrong", in red under "Your password".
The fifth time, message: "This account is locked for 15 minutes after too many wrong passwords."
Where: in a box with a thin red edge above "New subdomain", in red letters.
Goes away: "That password is wrong".
Stays the same: "New subdomain" still says qa-rival-two.

## TC-1291 — The right password doesn't help while the account is locked
Type: Playwright
Playwright: 5 wrong passwords in Change subdomain lock the account, and the owner stays signed in

Preconditions: TC-1290 done, less than 15 minutes ago

Steps:
1. Type your right password, and click the violet button "Change subdomain"
2. Click "Cancel"
3. Click "Back to inbox"

Expected: Step 1, message: "This account is locked for 15 minutes after too many wrong passwords.", in red in a box above "New subdomain".
Step 2, stays the same: "Subdomain" still says qa-rival.chatnow.help.
Step 3, on screen: the inbox. You are still signed in.

## TC-1292 — You are told about the lock by email
Type: Playwright
Playwright: 5 wrong passwords in Change subdomain lock the account, and the owner stays signed in

Preconditions: TC-1290 done

Steps:
1. Open the inbox of you+s2
2. Read the newest email

Expected: Email: from ChatNow, with the subject "Your account was locked". It says "Someone entered the wrong password for your account 5 times, so we locked it for 15 minutes. If this wasn't you, reset your password:", with a link that starts with https://qa-rival.chatnow.help/forgot-password.
Only one such email came.

## TC-1293 — The wrong passwords are in your recent sign-ins
Type: Playwright
Playwright: 5 wrong passwords in Change subdomain lock the account, and the owner stays signed in

Preconditions: TC-1291 done

Steps:
1. In Window 2, click the circle PS, then "Your recent sign-ins"

Expected: On screen: five lines "Wrong password" at the top, each with the time and your browser.
Not there: a sixth line for the right password you typed while the account was locked.

## TC-1294 — A preview's page is that of the helpdesk you chose last
Type: Manual only
By hand because: it needs a preview, where the browser remembers one subdomain for every helpdesk. The browser tests run with real subdomains.

Preconditions: A preview (its address is in a pull request). On it, sign up for QA One (qa-one, you+s4) and QA Two (qa-two, you+s5), and open the link in each email. Then open a new private window

Steps:
1. In the private window, open the preview's address
2. Click "Sign in", type qa-one as Subdomain and click "Continue". Open the preview's address again, and click "Contact us"
3. Click "Sign in", then "Sign in here" near the bottom, then "Use another subdomain". Type qa-two, click "Continue", and open the preview's address again
4. Click "Sign in", then "Sign in here", sign in with you+s5, and open the preview's address again

Expected: Step 1, on screen: the page "ChatNow", with "Create your helpdesk".
Step 2, on screen: the title "QA One" with "How can we help?", then "Contact QA One".
Step 3, on screen: the title "QA Two" with "How can we help?".
Step 4, on screen: the inbox of QA Two.

## TC-1295 — "There's no helpdesk at this address" leads back to the sign-in page on a preview
Type: Manual only
By hand because: it needs a preview, where the browser remembers one subdomain for every helpdesk. The browser tests run with real subdomains.

Preconditions: A preview. On it, sign up for QA Three (qa-three, you+s4) and don't open the link in the email. Then open a new private window

Steps:
1. In the private window, open the preview's address with /sign-in after it, type qa-three as Subdomain and click "Continue"
2. Open the preview's address, without anything after it
3. Click the link that starts with "Go to"
4. Click "Use another subdomain"

Expected: Step 1, on screen: the page "Sign in", with "Email" and "Password".
Step 2, on screen: the title "There's no helpdesk at this address".
Step 3, on screen: the page "Sign in" again.
Step 4, on screen: the field "Subdomain".

## TC-1296 — A browser that remembers the old subdomain still finds the helpdesk on a preview
Type: Manual only
By hand because: it needs a preview, where the browser remembers one subdomain for every helpdesk. The browser tests run with real subdomains.

Preconditions: A preview, signed in to QA One as you+s4 in two browsers (TC-1294)

Steps:
1. In the first browser, change the subdomain to qa-one-b in Settings, Workspace
2. In the second browser, open the preview's address with /contact after it
3. Open the preview's address with /sign-in after it, sign in, and click the circle PS

Expected: Step 1, on screen: the page "Sign in", with "Your subdomain is now qa-one-b. Sign in to carry on." in green.
Step 1, not there: a question for the subdomain.
Step 2, on screen: "Contact QA One".
Step 3, on screen: the inbox. The menu says qa-one-b.chatnow.help.

## TC-1297 — "Change subdomain" left with Back is there again after Forward
Type: Playwright
Playwright: Change subdomain is as it was left after Back and Forward, over a dimmed page, and still shuts

Preconditions: Settings is open. In its menu, click "Email", then "Workspace"

Steps:
1. Click "Change subdomain", and type half-typed as New subdomain
2. Press the browser's Back button, and click in the field "Sender name"
3. Press the browser's Forward button
4. Press the Escape key

Expected: Step 2, on screen: the page "Email", without the card. The cursor is in "Sender name".
Step 3, on screen: the page "Workspace" is dimmed, with "Change subdomain" over it. half-typed is still there.
Step 4, on screen: the card is gone, and the button "Change subdomain" has a thick violet outline around it.
