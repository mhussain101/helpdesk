# #50 The new sign-up page
Release: R1b · Requirements: baseline §1c, docs/DESIGN.md

Sign-up is the one split page: a deep violet panel that says what ChatNow does, beside the form on a desktop and
between the title and the form on a phone. The workspace address shows ".chatnow.help" inside the field, cuts a long
name off before it, and writes the full address out below. An outlined "Available" or "Taken" pill sits on the label
row. Pictures to compare with: the sign-up canvas, rows "Combined design" and "States"
(https://claude.ai/artifact/KM5etHbxf6jNkRA26qqemA).

## TC-50-01 — The sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: A desktop browser about 1280 px wide, in light mode; the browser's device toolbar (375 px) and its
Rendering → "prefers-color-scheme: dark" for step 3.

Steps:
1. Open sign-up.
2. Type qa-r{N}-tc5001 as the workspace address.
3. Switch to 375 px wide and dark mode, reload, and type a 29-character address such as qa-r{N}-tc5001-abcdefghijklm.

Expected: Step 1 shows the deep violet panel on the left (480 px) with the white ChatNow logo, "Every customer
conversation in one place" and three ticked lines: "**Email**, **web form** and **live chat** in one shared inbox",
"Connects to your own product with **webhooks**", "Your data hosted **in the EU**". On the right, "Already with us?
Sign in" at the top right, the centred title "Let's set up your helpdesk" with no line under it, then the form's card.
Step 2 shows a green outlined "Available" pill with a tick at the right of the "Workspace address" label, and
"qa-r{N}-tc5001.chatnow.help is available" under the field. Step 3 shows the logo and "Already with us? Sign in" on
one row, the title, the panel as a rounded card (still deep violet), then the form; the long address is cut off
before ".chatnow.help", which stays inside the field, the full address is written out below, and the pill is light
green (#86EFAC) on a dark green fill (#0F2A1A).

## TC-50-02 — The sign-up page on a real phone
Type: Manual only

Preconditions: An iPhone with Safari and an Android phone with Chrome, each in light mode then dark mode. A fresh
address qa+r{N}-tc5002@<test mailbox>.

Steps:
1. Open sign-up on each phone, scroll the whole page, then turn the phone sideways.
2. Tap into each field in turn, and type a long workspace name such as "Northwind Customer Support EU".
3. Finish the sign-up.

Expected: Step 1: the logo and "Already with us? Sign in" share the top row, the title is centred, the violet panel
sits between the title and the form, and nothing scrolls sideways in either direction. Step 2: the page does not zoom
in on any field, ".chatnow.help" stays inside the address field with the name cut off before it, and the full
address shows below with the "Available" pill. Step 3 shows the holding page.
