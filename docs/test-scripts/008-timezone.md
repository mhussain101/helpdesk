# #8 Timezone on sign-up
Release: R1 · Requirements: D74, Baseline §1a (timezone)

Sign-up asks for the workspace's timezone from a list of IANA timezones grouped by region (Africa, America, Asia…),
each shown as its place and today's offset from UTC, with the browser's own timezone already selected. If the
browser gives none, or says only UTC (as privacy modes do), the timezone Vercel guesses from the visitor's internet
address is selected instead, else UTC. The choice is saved on the workspace; nothing shows or uses it yet (business hours will, in Release 7).

## TC-8-01 — Sign-up pre-selects the browser's timezone and the owner can pick another
Type: Playwright
Playwright: sign-up pre-selects the browser's timezone and the owner can pick another

Preconditions: A fresh address qa+r{N}-tc801@<test mailbox>.

Steps:
1. Open sign-up.
2. Open Timezone and pick "New York" under America, fill in the email, a password and the workspace name, type
   "support" as the workspace address, and click "Create workspace".
3. Change the address to qa-r{N}-tc801 and click "Create workspace".

Expected: Step 1 shows Timezone set to your computer's own timezone, e.g. "London (UTC+00:00)" in winter or
"London (UTC+01:00)" in summer. The list is grouped under region headings, UTC first, names written with spaces,
not underscores. Step 2 shows "That address is reserved", and Timezone still says "New York (UTC-05:00)" (UTC-04:00
in summer). Step 3 shows the holding page.

## TC-8-02 — A phone and Safari pre-select their own timezone
Type: Manual only

Preconditions: An iPhone with Safari, and a Mac with Safari. On the Mac, System Settings → General → Date & Time
with "Set time zone automatically" off and the time zone set to Kolkata, India.

Steps:
1. Open sign-up on the phone and tap Timezone.
2. Open sign-up in Safari on the Mac.

Expected: Step 1 shows the phone's own timezone selected, the region headings show in the phone's picker, and the
list scrolls and picks with a finger. Step 2 shows "Kolkata (UTC+05:30)" or "Calcutta (UTC+05:30)" selected under
Asia (Safari and the server may use either name), and signing up with
it works. Afterwards set the Mac's time zone back.

## TC-8-03 — When the browser says only UTC, sign-up pre-selects the internet address's timezone
Type: Playwright
Playwright: when the browser says only UTC, sign-up pre-selects the timezone of the visitor's internet address

Preconditions: The Vercel preview (the guess comes from Vercel, so it does nothing locally). Firefox.

Steps:
1. In Firefox, open `about:config` and set `privacy.resistFingerprinting` to true.
2. Open sign-up on the preview.

Expected: Timezone shows the timezone where you are (from your internet address), not "UTC". On a VPN it shows the
VPN's location instead. Afterwards set `privacy.resistFingerprinting` back to false.
