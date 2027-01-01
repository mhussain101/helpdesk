# #223 Form fields: one shared layout, every state, and new date and checkbox fields
Release: R3 · Requirements: D61, D62

Every form field takes its label, box, help and error from one place (`src/components/fields.tsx`). The page
**/components** shows each field in each state (and since #224 every other shared component), for whoever is working on the
design: it needs no sign-in, works locally
and on Vercel previews, and is not found on the live site. No form uses the date field yet.

The unit tests check that each field's help or error is what a screen reader is told, that two of the same field on one
page share no ID, and that the page is not found when `VERCEL_ENV` is `production`.

## TC-223-01 — Every field in every state on the components page
Type: Playwright
Playwright: the components page shows every form field in each of its states, without signing in

Preconditions: The preview, in a private window on a computer, not signed in to ChatNow.

Steps:
1. Open the preview's address with /components at the end.
2. In each group, from Field to TimezoneField, look at the four samples: Normal, Error, Help text and Unavailable.
3. In each group, point at the Normal, the Error and the Unavailable sample.
4. Click the heading "Fields", then press Tab until you have been through the first few groups.
5. In DateField, click the day of the Normal sample. Type a date with the number keys, then press the up arrow.
6. In CheckboxField, press Tab until the Normal box has the ring, press Space, then click the word "Checkbox".
7. Switch the computer to dark mode and look through the page again.
8. In each group, change the Error sample: type a letter, pick something else or untick it. Reload, and pick another country in PhoneField's.

Expected: Step 1: the page "Components" opens, with the heading "Fields" and 11 groups. Step 2: Error has a thick red edge,
with a red alert icon and "This is an error message." under it; Help text has "This is help text." under it; Unavailable
has a grey fill and grey text. Step 3: Normal's edge gets darker; Error's stays red; Unavailable's doesn't change, and it
can't be typed in or changed. Step 4: each field gets a violet ring, and Unavailable ones are skipped. Step 5: the date
changes as you type, and the up arrow adds one to the part you are in. Step 6: Space unticks the box and the click ticks
it again, violet with a white tick. Step 7: everything is as easy to read in dark mode. Step 8: each message and
its red edge go at once.

## TC-223-02 — The forms people already use look and work as before
Type: Manual only

Preconditions: A verified account at qa+r{N}-tc22302@<test mailbox> with workspace name and subdomain qa-r{N}-tc22302. A
computer browser about 1360 px wide, then a phone.

Steps:
1. Sign in and open the sample ticket. Point at the Status, Priority and Assignee menus, the reply box and "Then set
   status to". Click "Internal note" and point at the box.
2. Click "Edit", clear the Subject and click "Save subject". Then click "Cancel".
3. Click "Send reply" with nothing typed.
4. Click "New ticket", then "Create ticket" with nothing typed. Close it.
5. Open Settings and look at Workspace and Email. Point at the fields and the switch.
6. Do steps 1 to 4 again on the phone.

Expected: Every field looks as it did, except that its edge gets darker under the pointer. Step 1: the note box is yellow.
Step 2: "Enter a subject" shows in red under the Subject box. Step 3: the reply box has a red edge and its message under
it. Step 4: the first empty field is selected, and each error is under its own field. Step 6: the menus are full width
and easy to tap, and nothing scrolls sideways.

## TC-223-03 — The date field and the checkbox on a phone and in Safari
Type: Manual only

Preconditions: The preview's /components page on an iPhone (Safari) and an Android phone (Chrome), and in Safari on a Mac.

Steps:
1. On each phone, go to DateField and tap the Normal sample. Pick another date.
2. On each phone, tap the word "Checkbox" beside the Normal sample in CheckboxField.
3. In Safari on the Mac, click the Normal date. Pick a date in the calendar, then type one with the number keys.
4. On the Mac, turn on VoiceOver and go through the four samples in DateField, then in CheckboxField.

Expected: Step 1: the phone's own date picker opens; the box is as wide and as high as the other fields, with the date on
the left. Step 2: the tick goes on and off. Step 3: both ways change the date. Step 4: VoiceOver says "Date" or
"Checkbox", then "This is an error message." on Error and "This is help text." on Help text, and that Unavailable is
dimmed.

## TC-223-04 — The components page is not on the live site
Type: Manual only

Preconditions: A release run, after the merge to the live site.

Steps:
1. Open https://chatnow.help/components.

Expected: A "not found" page (404), with none of the components.
