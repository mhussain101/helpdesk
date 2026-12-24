# #80 The app frame: rail, avatar menu and phone bar
Release: R2 · Requirements: baseline §1d, WS-01

The inbox becomes the app's frame (docs/DESIGN.md "The app (Release 2)"). On a computer: the 72 px rail on the left
(the ChatNow mark, Inbox, Customers (#82), and at the bottom the owner's Settings cog (#140) and your avatar), the list pane titled "Inbox" and the main pane. From 768 px
to 1023 px only the list pane shows beside the rail; under 768 px there is no rail but a 64 px bottom bar with Inbox,
Customers and More. The avatar shows your initials and opens a menu with your name and email, the workspace name and subdomain,
"Your details" (#81), "Your recent sign-ins" and "Sign out"; on a phone, More opens the same menu, with Settings first for the owner. It replaces the old inbox header.

The unit tests cover the initials (capitals, accented letters, letters outside the basic alphabet).

## TC-80-01 — The inbox is the app's frame: a rail and avatar menu on a computer, a bottom bar with More on a phone
Type: Playwright
Playwright: the inbox is the app's frame: a rail and avatar menu on a computer, a bottom bar with More on a phone

Preconditions: A verified account at qa+r{N}-tc8001@<test mailbox> whose first name and surname were given as Priya
and Shah, with workspace name qa-r{N}-tc8001 and the same subdomain. A computer browser whose window you can resize
(or its developer tools' device view).

Steps:
1. Open sign-in, sign in, and look at the inbox with the window about 1280 px wide.
2. Point at the Inbox icon in the rail.
3. Click in the page, then press Tab until the avatar (PS) has a focus ring. Press Enter.
4. Press the up arrow, then the down arrow, then Escape.
5. Press the down arrow twice, then Enter. On "Your recent sign-ins", click "Back to inbox".
6. Make the window about 800 px wide.
7. Make it about 375 px wide (a phone). Click "More", then "Sign out".

Expected: Step 1 shows the rail with the ChatNow mark, the Inbox icon highlighted, the Customers icon under it, and the
Settings cog and "PS" at the bottom; the list
pane titled "Inbox" with the sample ticket ("SAMPLE: Unable to sign in after a password reset", #90) in it; and the
main pane with "No ticket open." and "Choose one from the list." There is no header across the top. Step 2 shows the
tooltip "Inbox". Step 3 opens a menu showing Priya Shah, the email, qa-r{N}-tc8001 and qa-r{N}-tc8001.chatnow.help,
with "Your details" focused. Step 4 moves focus round to "Sign out", then round again to "Your details", then closes
the menu with the focus ring back on the avatar. Step 5 opens "Your recent sign-ins", then the
inbox again. Step 6 shows only the list pane beside the rail. Step 7 shows no rail but a bottom bar with Inbox
(highlighted), Customers and More; More opens the same items under Settings, and Sign out opens the sign-in page.

## TC-80-02 — The frame on a real phone
Type: Manual only

Preconditions: The account from TC-80-01 (or any verified account). An iPhone with Safari and an Android phone with
Chrome, each in its light setting.

Steps:
1. On each phone, open sign-in, sign in, and look at the inbox.
2. Tap "More". Tap outside the menu.
3. Tap "More", then "Your recent sign-ins". Tap "Back to inbox".
4. Turn the phone sideways, then back.

Expected: Step 1 shows the "Inbox" title and the list of tickets filling the screen, and the bottom bar with Inbox,
Customers and More above the phone's home bar, nothing cut off or scrolling sideways. Step 2 opens the menu above the bar with your
name, email, workspace name and subdomain, "Settings", "Your details", "Your recent sign-ins" and "Sign out", each easy to tap; tapping outside
closes it. Step 3 opens your recent sign-ins, then the inbox. Step 4: sideways (wider than 768 px) the rail replaces
the bottom bar; back upright, the bottom bar returns.

## TC-80-03 — The frame in dark mode
Type: Manual only

Preconditions: The account from TC-80-01. A computer and a phone, each set to dark mode in the system settings.

Steps:
1. On the computer, open sign-in, sign in, and look at the inbox about 1280 px wide.
2. Open the avatar menu.
3. On the phone, sign in and tap "More".

Expected: Step 1 shows a dark page with the rail and both panes as slightly lighter dark cards with thin borders, the
Inbox icon and the avatar's letters in light violet, and all text easy to read. Step 2's menu is a dark card with a
thin border, its text easy to read. Step 3 shows the same on the phone, with the bottom bar dark.
