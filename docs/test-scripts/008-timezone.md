# #8 Timezone on sign-up
Release: R1 · Requirements: D74, Baseline §1a (timezone)

Sign-up asks for the workspace's timezone from a list of IANA timezones grouped by region (Africa, America, Asia…),
each shown as its place and today's offset from UTC, with the browser's own timezone already selected. If the
browser gives none, or says only UTC (as privacy modes do), the timezone Vercel guesses from the visitor's internet
address is selected instead, else nothing: Timezone says "Choose a timezone" and the owner must pick one. UTC is
never on the list and never saved. The choice is saved on the workspace; nothing shows or uses it yet (business hours will, in Release 7).

## TC-8-01 — Sign-up pre-selects the browser's timezone and the owner can pick another
Type: Playwright
Playwright: sign-up pre-selects the browser's timezone and the owner can pick another

Preconditions: A fresh address qa+r{N}-tc801@<test mailbox>.

Steps:
1. Open sign-up.
2. Open Timezone and pick "New York" under America, fill in the email, a password and the workspace name, type
   "support" as the subdomain, and click "Create workspace".
3. Change the subdomain to qa-r{N}-tc801 and click "Create workspace".

Expected: Step 1 shows Timezone set to your computer's own timezone, e.g. "London (UTC+00:00)" in winter or
"London (UTC+01:00)" in summer. The list is grouped under region headings, A to Z, with no UTC, names written with
spaces, not underscores. Step 2 shows "That subdomain is reserved", and Timezone still says "New York (UTC-05:00)" (UTC-04:00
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

## TC-8-03 — When the browser says only UTC, sign-up pre-selects the internet address's timezone, else leaves it blank
Type: Playwright
Playwright: when the browser says only UTC, sign-up pre-selects the internet address's timezone, else leaves Timezone blank

Preconditions: Firefox, the Vercel preview (the guess comes from Vercel), and the app running locally with
`npm run dev` (no Vercel, so no guess).

Steps:
1. In Firefox, open `about:config` and set `privacy.resistFingerprinting` to true.
2. Open sign-up on the preview.
3. Open http://localhost:3000/sign-up, fill in everything but Timezone (pick any Data region), and click "Create workspace".
4. Pick a timezone and click "Create workspace".

Expected: Step 2 shows the timezone where you are (from your internet address), not "UTC". On a VPN it shows the
VPN's location instead. Step 3 shows Timezone as "Choose a timezone", with no UTC anywhere in the list, and after
the click "Choose a timezone from the list" under it. Step 4 shows the holding page. Afterwards set
`privacy.resistFingerprinting` back to false.
