# #77 Onboarding: name, phone and team size
Release: R2 · Requirements: baseline §1e, §1j (phone numbers)

After verifying their email, a staff member goes through "Set up your helpdesk" before the app opens: their name, an
optional phone number (a country and a number checked against that country's format) and, for the owner, how many
people will answer customers. Until it is finished every app page sends them to their first unfinished step. Every
login that hasn't finished it goes through it once, including those from before this release.

The integration tests cover the rest: each rule's message, trimming, the number stored in one international form, a
staff member who isn't the owner (no team size step), and that an account onboarded once never goes through it again.

## TC-77-01 — A new owner sets up their helpdesk in three steps before the inbox opens
Type: Playwright
Playwright: a new owner sets up their helpdesk in three steps before the inbox opens

Preconditions: A fresh address qa+r{N}-tc7701@<test mailbox>, workspace name qa-r{N}-tc7701. A second browser or a
private window. The second browser needs a VPN set to France for the dropdown check in step 5; without one, it shows
the country you are in.

Steps:
1. Sign up with the address and open the verification link in the same browser.
2. Go to /inbox, then /recent-sign-ins, then /onboarding/team-size.
3. Click "Next" with both names empty. Then type 51 letters as First name and "  Shah  " as Surname, and click "Next".
4. Type "  Priya " as First name and click "Next".
5. In the second browser, sign in with the same email and password.
6. Back in the first browser, type 12345 as the number and press Enter.
7. Type 030 1234567 and click "Next". Then choose "Germany (+49)" and click "Next".
8. Look at "Go to your inbox", then click "Back" twice.
9. Click "Next" twice, click "6–10", then "Go to your inbox".
10. Go to /onboarding/name. In the second browser, go to /inbox.

Expected: Step 1 opens "Set up your helpdesk" with "Step 1 of 3", "What's your name?", First name and Surname, "Next",
"Sign out" and no "Back". Step 2 returns to step 1 each time. Step 3 shows "Enter your first name" and "Enter your
surname", then "Use 50 characters or fewer" under First name. Step 4 shows "Step 2 of 3", "Thanks, Priya. What's your
phone number?", "Optional", a country dropdown showing the British flag and "+44", with no country name, the number
field, "Back", "Skip" and "Next". Step 5 opens the same phone step there, with the French flag and "+33". Step 6 shows
"Enter a valid phone number" and stays on the step. Step 7 shows the same message for the United Kingdom, then opens
"Step 3 of 3", "How many people will answer customers at qa-r{N}-tc7701?" with 1, 2–5, 6–10, 11–25 and 26+. Step 8:
"Go to your inbox" is greyed out until a size is chosen; Back shows the German flag, "+49" and "030 1234567", then
"Priya" and "Shah". Step 9 opens the inbox, with "Reply to a sample ticket" over it (#90): click "Close". Step 10
opens the inbox in both browsers.

## TC-77-02 — The phone field works on a real phone, and Skip saves no number
Type: Manual only

Preconditions: An iPhone with Safari (or an Android phone with Chrome), with no VPN. A fresh address you can read on
the phone, qa+r{N}-tc7702@<test mailbox>, workspace name qa-r{N}-tc7702.

Steps:
1. On the phone, sign up and tap the verification link.
2. Enter a first name and surname and tap "Next".
3. Tap the country dropdown, pick another country, then pick your own again.
4. Tap the number field and type your own number the way you'd write it at home. Tap "Next".
5. Tap "Back", clear the number and tap "Skip".
6. Choose a team size and tap "Go to your inbox".

Expected: Every step fits the screen without sideways scrolling, and every button can be tapped. Step 3 opens the
phone's own list of countries, each named with its calling code, and starts on the country you are in; closed, the
field shows only that country's flag and code. Step 4 brings up the phone keypad and goes on to the team size step.
Step 5 shows your number as you would write it at home, without the country code, then goes on to the team size step.
Step 6 opens the inbox.

## TC-77-03 — The phone field and team size buttons work by keyboard and with a screen reader
Type: Manual only

Preconditions: A Mac with VoiceOver (Cmd+F5). A fresh sign-up, verified, on the phone step of "Set up your helpdesk".

Steps:
1. With VoiceOver on, press Tab until the country dropdown has focus, then Tab once more.
2. Type 12345 and press Enter.
3. Clear the number, press Shift+Tab to the dropdown, and choose another country with the arrow keys. Tab to "Skip" and
   press Space.
4. On the team size step, press Tab to reach the sizes, use the arrow keys to choose one, then Tab to "Go to your inbox"
   and press Enter.

Expected: Step 1 reads "Country" with the chosen country by name, and shows a violet ring round the flag and code;
then "Number", each inside "Phone number". Step 2 reads out "Enter a valid phone number". Step 3 goes on to the team
size step. Step 4 reads each size as a choice, and opens the inbox.

## TC-77-04 — An account from before this release goes through onboarding once, and never again
Type: Manual only

Preconditions: The PR's Vercel preview, and the email and password of an owner who signed up before this PR (the
preview's branch holds a copy of production's accounts). Not before #220 has moved the logins from before #215: until then they can't
sign in.

Steps:
1. On the preview, sign in as that owner.
2. Go through the steps (any names, Skip, any team size).
3. Sign out and sign in again.

Expected: Step 1 opens "Set up your helpdesk" at "Step 1 of 3", not the inbox. Step 2 ends in the inbox with the
workspace as before and, if it had no tickets yet, "Reply to a sample ticket" over it (#90). Step 3 opens the inbox straight away.
