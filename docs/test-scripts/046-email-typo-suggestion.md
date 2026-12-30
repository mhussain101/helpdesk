# #46 Email typo suggestion on sign-up and change email
Release: R1b · Requirements: D67

The email field on sign-up and on change email helps with the part after the @, and never blocks submitting.
From the third letter after the @, the rest of a listed provider's domain shows in grey inside the field (as far
as the providers starting that way agree: "@hot" shows "mail", because hotmail ends in .com or .co.uk); Tab, or the
right arrow at the end, fills it in, and Escape hides it. A finished domain one letter off a listed provider (two
for names of six letters or more, such as hotmail and outlook) shows "Did you mean gmail.com?" under the field;
clicking the domain fixes it. The part before the @ is never changed. Owner's decisions, 21 Dec 2026 (baseline §1b).
On sign-up, area 1 checks it (TC-117 to TC-126, TC-173, TC-182).

## TC-46-01 — "Change email address" gives the same help, for the address it opens with
Type: Playwright
Playwright: change email finishes a provider's domain and offers to fix a typo in the address it opens with

Preconditions: Signed out. A fresh name for the part before the @, e.g. qa-r{N}-tc4601. Use the `.con` typo below, not a real
misspelt domain such as gmial.com: `.con` can't deliver to anyone.

Steps:
1. Sign up with the address `qa-r{N}-tc4601@gmail.con`.
2. Click "Change email address".
3. Replace the address with `qa-r{N}-tc4601@gma`.
4. Type `qa-r{N}-tc4601@gmail.con` again and click "gmail.com" under the field.
5. Click "Save and send email".

Expected: Step 1 is not blocked: "Check your email" shows the address. Step 2 opens the field with that address and "Did you mean
gmail.com?" under it. Step 3 shows "il.com" in grey after what you typed. Step 4 changes the field to `qa-r{N}-tc4601@gmail.com`.
Step 5 returns to "Check your email" showing that address.
