# #46 Email typo suggestion on sign-up and change email
Release: R1b · Requirements: D67

The email field on sign-up and on change email helps with the part after the @, and never blocks submitting.
From the third letter after the @, the rest of a listed provider's domain shows in grey inside the field (as far
as the providers starting that way agree: "@hot" shows "mail", because hotmail ends in .com or .co.uk); Tab, or the
right arrow at the end, fills it in, and Escape hides it. A finished domain one letter off a listed provider (two
for names of six letters or more, such as hotmail and outlook) shows "Did you mean gmail.com?" under the field;
clicking the domain fixes it. The part before the @ is never changed. Owner's decisions, 21 Dec 2026 (baseline §1b).

## TC-46-01 — The email field finishes a provider's domain and offers to fix a typo, on sign-up and change email, without blocking
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo, on sign-up and change email, without blocking

Preconditions: Signed out. A fresh name for the part before the @, e.g. qa-r{N}-tc4601. Workspace name
qa-r{N}-tc4601. Use the `.con` typo below, not a real misspelt domain such as gmial.com: a step submits it, and
`.con` can't deliver to anyone.

Steps:
1. Open the sign-up page. In "Work email" type `qa-r{N}-tc4601@gm`, then `a`.
2. Press Tab.
3. Replace the address with `qa-r{N}-tc4601@hot`, then press the right arrow.
4. Replace the address with `qa-r{N}-tc4601@gmail.con`.
5. Click "gmail.com" in the line under the field.
6. Type `qa-r{N}-tc4601@gmail.con` again, fill in the rest of the form and click "Create workspace".
7. Click "Change email address".
8. Click "gmail.com" under the field, then "Save and send email".

Expected: Step 1 shows nothing extra after `@gm`, then "il.com" in grey after `@gma`. Step 2 fills the field with
`qa-r{N}-tc4601@gmail.com` and the cursor stays in it. Step 3 shows "mail" in grey after `@hot` (no ending), and
the right arrow makes it `@hotmail`. Step 4 shows "Did you mean gmail.com?" under the field, with gmail.com as a
link. Step 5 changes the field to `qa-r{N}-tc4601@gmail.com` and the line goes. Step 6 is not blocked: "Check your
email" shows `qa-r{N}-tc4601@gmail.con`. Step 7 opens the field with that address and the same "Did you mean
gmail.com?" line. Step 8 returns to "Check your email" showing `qa-r{N}-tc4601@gmail.com`.

## TC-46-02 — Company domains and listed providers get no suggestion
Type: Manual only

Preconditions: The sign-up page open.

Steps:
1. In "Work email", type each of these in turn: `priya@acme.com`, `priya@hey.com`, `priya@msn.com`,
   `priya@skype.com`, `priya@gmail.com`, `priya@hotmail.co.uk`, `priya@northwind.example`.
2. Type `priya@gma`, then click just before the @ and type `x`.
3. Click at the end of the field.

Expected: Step 1 shows no grey text after a finished address and no "Did you mean" line for any of them. In step 2
the grey "il.com" goes as soon as the cursor leaves the end, and the field reads `priyax@gma`. Step 3 shows "il.com"
in grey again.

## TC-46-03 — On a phone, the typo line is easy to tap and the grey text doesn't get in the way
Type: Manual only

Preconditions: A phone (iPhone Safari and Android Chrome if you have both), on the sign-up page.

Steps:
1. Type `qa@gma` in "Work email" with the phone's keyboard.
2. Keep typing until the address reads `qa@gmail.con`.
3. Tap "gmail.com" under the field.

Expected: Step 1 shows "il.com" in grey after what you typed, lined up with your text and not over it, and the page
doesn't zoom in. Step 2 shows "Did you mean gmail.com?". Step 3 changes the field to `qa@gmail.com`.

## TC-46-04 — A screen reader hears the suggestions
Type: Manual only

Preconditions: VoiceOver (Mac or iPhone) or NVDA on, on the sign-up page.

Steps:
1. In "Work email", type `qa@gma`.
2. Press Tab.
3. Delete the last letter and type `n`, so the address reads `qa@gmail.con`.

Expected: Step 1 is announced as "qa@gmail.com suggested. Press Tab to accept." Step 2 fills in the address. Step 3
announces "Did you mean gmail.com?", and the link "gmail.com" can be reached and pressed from the keyboard.
