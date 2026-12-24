# #49 The new look on every screen, light and dark
Release: R1b · Requirements: baseline §1c, docs/DESIGN.md

Every screen outside the app (landing page, sign-up, sign-in, forgot password, reset password, the holding page, change email address) and
the empty inbox use ChatNow's look: a violet accent, rounded fields and pill buttons, Space Grotesk page titles and
Inter for everything else, both served by the app itself. The look follows the device's light or dark setting (there
is no switch yet). The pictures to compare with are on the sign-up canvas, rows "Combined design" and "States":
https://claude.ai/artifact/KM5etHbxf6jNkRA26qqemA. Colour values are in `docs/DESIGN.md`.

## TC-49-01 — The landing page and sign-in show the new look in dark mode, with fonts from our own domain
Type: Playwright
Playwright: the landing page and sign-in show the new look in dark mode, with fonts from our own domain

Preconditions: The device (or the browser's developer tools, Rendering → "prefers-color-scheme") set to dark.
The browser's network tab open.

Steps:
1. Open the landing page.
2. Click "Sign in".
3. In the network tab, filter by "Font".

Expected: Step 1 shows the ChatNow logo above the title "ChatNow", the sentence and the two buttons, on a near-black
page. Step 2 shows the logo, the centred title "Sign in" in Space Grotesk, and one dark card (#1C1829) with a thin
border on a darker page (#121019), asking for the Subdomain (#78); the "Continue" button is violet (#7C3AED) and
"Create a helpdesk" a light violet (#C4B5FD). Step 3 lists font files from the preview's own address only, none from fonts.googleapis.com or
fonts.gstatic.com.

## TC-49-02 — Every screen matches the canvas, light and dark, on a phone and a desktop
Type: Manual only

Preconditions: A desktop browser at about 1280 px wide, and a phone (or the browser's device toolbar at 375 px and
at 320 px). A fresh address qa+r{N}-tc4902@<test mailbox> for a new sign-up. Light mode first, then dark.

Steps:
1. Open the landing page, sign-up, sign-in, forgot password, a password reset link (send one from forgot password)
   the holding page (sign up) and "Change email address" on it, then verify and open the empty inbox.
2. Repeat on the phone width, then at 320 px wide.
3. Switch the device to dark mode and repeat step 1.

Expected: On each screen outside the app the logo sits above the centred title and one centred card with rounded
corners (a soft shadow in light, a thin border in dark); fields have rounded corners and a grey edge; the main
button is a violet pill with its label in the middle. The inbox keeps its old layout with the new colours and its
title in Space Grotesk. Nothing scrolls sideways at 320 px. Dark mode uses the dark values everywhere; nothing is
left light.

## TC-49-03 — Buttons show hover, pressed, focus and busy, and ignore a second press while busy
Type: Manual only

Preconditions: A desktop browser. The "Button states" artboard on the canvas open beside it.

Steps:
1. On sign-in, move the pointer over "Sign in", then press and hold it.
2. Reload, then press Tab until "Sign in" has focus.
3. Fill in a wrong password and click "Sign in" twice quickly.
4. Repeat steps 1 to 3 in dark mode.

Expected: Step 1: hover is a much darker violet with a soft glow; pressed is darker still and moves down 1 px.
Step 2: a violet ring with a small gap around the button, shown only for keyboard focus. Step 3: while the sign-in
runs, the button turns grey and reads "Signing in" with no spinner or dots, and the second click does nothing
(one "wrong password" answer, not two). Step 4: the same states in DESIGN.md's dark values.

## TC-49-04 — Password managers fill and paste into every field
Type: Manual only

Preconditions: A browser with a password manager (Safari's built-in, 1Password or similar) and a saved account.

Steps:
1. On sign-in, let the password manager fill the email and password.
2. On sign-up and on a password reset link, ask the password manager for a new strong password.
3. Copy a password from somewhere else and paste it into the password box on each screen.

Expected: Step 1 fills both fields. Step 2 offers a new password and fills it. Step 3 pastes on every screen.

## TC-49-05 — Every field shows the focus ring, light and dark
Type: Playwright
Playwright: each field on sign-up shows the violet focus ring when reached with Tab, light and dark

Preconditions: A desktop browser. The device set to light mode.

Steps:
1. Open sign-up and press Tab again and again, through every field to the last one.
2. Click in a text field with the mouse.
3. Set the device to dark mode and repeat step 1.

Expected: Step 1: each field you reach (Work email, Password, Workspace name, Subdomain, Timezone and Data region) gets
a violet ring with a small gap round it, and only one field has it at a time. Subdomain's ring goes round ".chatnow.help" too. Step 2:
a text field shows the ring when clicked as well, since you can type in it. Step 3: the same ring in a light violet.
