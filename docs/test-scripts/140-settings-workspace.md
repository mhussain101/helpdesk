# #140 Settings: the Workspace page
Release: R3 · Requirements: baseline §1g, §1k

The owner gets Settings: a cog at the bottom of the rail, above the avatar (the first item under More on a phone). It
opens a full page with its own menu and no tickets on screen. Its Workspace page changes the workspace's name and
timezone, with sign-up's rules and errors, and shows the subdomain and the data region, which aren't fields. "Change
subdomain" beside the subdomain opens a dialog (#152). A new name also changes a sender name the owner never typed
themselves ("Acme Support"), so "Save changes" asks first (#153).
The new name shows at once in the avatar menu. Under 1024 px one pane shows at a time: the menu, then the page.

The integration tests cover the name's rules (2 to 60 characters, trimmed), the timezone's, that a save changes
nothing when either field is wrong, when it asks about the sender name, that it never touches another workspace, and that a staff member who isn't the
owner can neither see nor save the settings. That last one can't be tried by hand until a workspace can have a second
staff member (Release 4).

## TC-140-01 — The owner changes the workspace's name and timezone in Settings, and the avatar menu shows the name at once
Type: Playwright
Playwright: the owner changes the workspace's name and timezone in Settings, and the avatar menu shows the name at once

Preconditions: A verified account at qa+r{N}-tc14001@<test mailbox>, with workspace name and subdomain qa-r{N}-tc14001.
A computer browser about 1280 px wide.

Steps:
1. Sign in. Click the cog at the bottom of the rail, above your avatar.
2. Look at Subdomain and Data region, and try to click into their boxes.
3. Choose another Timezone. Empty Workspace name, type `x` and click "Save changes".
4. Type 61 letters as Workspace name and click "Save changes".
5. Type `qa-r{N} Renamed` as Workspace name and click "Save changes". Click "Cancel".
6. Click "Save changes" again, then "Proceed". Open the avatar menu.
7. Press Escape and reload the page.
8. Make the window about 800 px wide.
9. Make it about 375 px wide (a phone). Click "Back to inbox", then "More", then "Settings".
10. Click "Workspace". Then click "Settings" at the top of the page.

Expected: Step 1 opens a page with the cog highlighted; a menu with "Back to inbox", the title "Settings",
Workspace (highlighted) and Email; and the Workspace page beside it, with no tickets on screen. Step 2 shows
qa-r{N}-tc14001.chatnow.help, with a "Change subdomain" button beside it, and the data region chosen at sign-up, with
"Can't be changed" under it; neither box can be typed in. Step 3 shows "Enter your workspace name" under Workspace name, puts the cursor in it, and keeps the x and
the timezone you chose. Step 4 shows "Use 60 characters or fewer" and keeps what you typed. Step 5 opens "Change the
sender name too?" with "The name customers see on your emails will also change, from qa-r{N}-tc14001 Support to qa-r{N}
Renamed Support."; Cancel shuts it, keeps what you typed and doesn't say "Changes saved". Step 6 shows "Changes
saved" above the first field, and the avatar menu shows the new name. Step 7 still shows the new name and timezone, without
"Changes saved". Step 8 shows only the menu beside the rail. Step 9 opens the inbox, then a menu whose first item is
Settings, then the Settings menu filling the screen. Step 10 opens the Workspace page with a "Settings" link at the
top and a full-width "Save changes", then goes back to the menu.

## TC-140-02 — Settings on a real phone, and in dark mode
Type: Manual only

Preconditions: The account from TC-140-01. An iPhone with Safari and an Android phone with Chrome. A computer set to
dark mode in the system settings.

Steps:
1. On each phone, sign in, tap "More", then "Settings", then "Workspace".
2. Tap Timezone and choose another. Tap "Save changes".
3. On the computer in dark mode, sign in, open Settings, and click "Save changes" without changing the name.

Expected: Step 1 shows the page filling the screen, nothing cut off or scrolling sideways, and tapping a field doesn't
zoom the page in. Step 2 opens the phone's own picker with the region headings, then shows "Changes saved" at the top.
Step 3 shows dark panes with all text easy to read, Subdomain and Data region in darker boxes with a thin edge, and
"Changes saved" in green.
