# #8 Timezone on sign-up
Release: R1 · Requirements: D74, Baseline §1a (timezone)

Sign-up asks for the workspace's timezone from a list of IANA timezones, with the browser's own timezone already
selected. The choice is saved on the workspace; nothing shows or uses it yet (business hours will, in Release 7).

## TC-8-01 — Sign-up pre-selects the browser's timezone and the owner can pick another
Type: Playwright
Playwright: sign-up pre-selects the browser's timezone and the owner can pick another

Preconditions: A fresh address qa+r{N}-tc801@<test mailbox>.

Steps:
1. Open sign-up.
2. Pick "America/New York" from Timezone, fill in the email, a password and the workspace name, type "support" as
   the workspace address, and click "Create workspace".
3. Change the address to qa-r{N}-tc801 and click "Create workspace".

Expected: Step 1 shows Timezone set to your computer's own timezone (e.g. "Europe/London"), names written with
spaces, not underscores. Step 2 shows "That address is reserved", and Timezone still says "America/New York".
Step 3 shows the holding page.

## TC-8-02 — A phone and Safari pre-select their own timezone
Type: Manual only

Preconditions: An iPhone with Safari, and a Mac with Safari. On the Mac, System Settings → General → Date & Time
with "Set time zone automatically" off and the time zone set to Kolkata, India.

Steps:
1. Open sign-up on the phone and tap Timezone.
2. Open sign-up in Safari on the Mac.

Expected: Step 1 shows the phone's own timezone selected, and the list scrolls and picks with a finger. Step 2
shows "Asia/Kolkata" or "Asia/Calcutta" selected (Safari and the server may use either name), and signing up with
it works. Afterwards set the Mac's time zone back.
