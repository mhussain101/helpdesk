# #81 "Your details" in the avatar menu
Release: R2 · Requirements: baseline §1e

"Your details", the first item in the avatar menu (under More on a phone), opens a side sheet where a staff member
changes their own first name, surname and phone, with the same fields, rules and errors as onboarding. The email
isn't editable there and the team size isn't shown. Its last field, the switch for emails about tickets, has its own
script (#154). Saving shuts the sheet and the avatar's initials and the menu
show the new name at once. Cancel, Close and Escape change nothing.

The integration tests cover the rules (trimming, 50 characters, the phone checked for its country), that a save
changes nothing when any field is wrong, that clearing the phone removes it, and that a save changes only the
signed-in person's own details, never anyone else's.

## TC-81-01 — A staff member changes their name and phone in Your details, and the avatar shows them at once
Type: Playwright
Playwright: a staff member changes their name and phone in Your details, and the avatar shows them at once

Preconditions: A verified account at qa+r{N}-tc8101@<test mailbox> whose first name and surname were given as Priya
and Shah in onboarding, with the phone skipped, and workspace name and subdomain qa-r{N}-tc8101. A computer browser
about 1280 px wide.

Steps:
1. Sign in. Open the avatar menu (PS) and click "Your details".
2. Empty First name, type `030 1234567` as the number with United Kingdom chosen, and click "Save changes".
3. Type 51 letters as First name and click "Save changes".
4. Enter Aisha as First name, Khan as Surname and `020 7946 0000` as the number. Click "Save changes".
5. Open the avatar menu, then "Your details" again. Choose Germany, type `030 1234567` and click "Save changes".
   Open "Your details" again.
6. Change Surname to anything, and click "Cancel". Open "Your details" again, change Surname, and press Escape.
7. Open "Your details", empty the number and click "Save changes". Reload the page and open "Your details".
8. Make the window about 375 px wide (a phone). Click "More", then "Your details". Click "Close".

Expected: Step 1 opens a 480 px sheet from the right titled "Your details", over a dimmed page, with the cursor in
First name: First name Priya, Surname Shah, and Phone number (Optional) with the British flag and "+44", and no
number. There is no email field and nothing about team size. Step 2 shows "Enter your first name" under First name and
"Enter a valid phone number" under the number, keeps what you typed, and puts the cursor in First name. Step 3 shows
"Use 50 characters or fewer". Step 4 shuts the sheet; the avatar now shows AK, and its menu shows Aisha Khan. Step 5
opens with the British flag, +44 and 020 7946 0000; after saving, it opens with the German flag, +49 and 030 1234567.
Step 6 shuts the sheet each time and the surname stays Khan. Step 7: after the reload the number is empty. Step 8
opens the same sheet full screen, with Aisha as First name; Close shuts it.

## TC-81-02 — Your details on a real phone, and in dark mode
Type: Manual only

Preconditions: The account from TC-81-01. An iPhone with Safari and an Android phone with Chrome. A computer set to
dark mode in the system settings.

Steps:
1. On each phone, sign in, tap "More", then "Your details".
2. Tap the number field, type a number, and tap "Save changes".
3. On the computer in dark mode, sign in and open "Your details" from the avatar menu.

Expected: Step 1 opens the sheet full screen with Close at the top right, and Save changes full width at the bottom
with Cancel under it, nothing cut off or scrolling sideways. Step 2 brings up the phone keypad for the number; after
saving, the sheet shuts and More shows your name. Step 3 shows a dark sheet with a thin border on its left over a
darker page, all text easy to read.
