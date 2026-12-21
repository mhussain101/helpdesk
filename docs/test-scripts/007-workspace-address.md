# #7 Choose your workspace address
Release: R1 · Requirements: TEN-01, D81, Baseline §1a (workspace address)

Sign-up asks for a workspace address, with the app's domain inside the field after it (#50). It fills in from the workspace name
until the owner edits it, and says while they type whether it's available or why not, with an "Available" or "Taken" pill on the label row (#50). If someone else takes it
before they submit, the form says "That address is taken" and keeps everything typed.

## TC-7-01 — The owner chooses their workspace address and sees it in the inbox
Type: Playwright
Playwright: the owner chooses their workspace address and sees it in the inbox

Preconditions: A fresh address qa+r{N}-tc701@<test mailbox>, and a second one qa+r{N}-tc701b@<test mailbox>.
Two windows, one of them private.

Steps:
1. In the first window open sign-up, fill in the email and a password, and type the workspace name "Northwind Help Team".
2. Change the workspace address to "Support", then to "support", then to qa-r{N}-tc701.
3. Change the workspace name to "Northwind Help".
4. In the private window, sign up with the second email and workspace address qa-r{N}-tc701.
5. Back in the first window, click "Create workspace".
6. Change the address to qa-r{N}-tc701-2, click "Create workspace", and open the verification link.

Expected: Step 1 fills in the address "northwind-help-team", with the app's domain after it (".chatnow.help" on a
preview and in production). Step 2 shows "Use only lowercase letters, numbers and hyphens", then "That address is
reserved", then "qa-r{N}-tc701.chatnow.help is available" with a green "Available" pill beside the label. Step 3 leaves the address
as typed. Step 5 shows "That address is taken" under the address and a red "Taken" pill beside the label, with the
cursor in the address, and the email, password and workspace name still filled
in. Step 6 shows "… is available", then the holding page, and the inbox header shows qa-r{N}-tc701-2.chatnow.help.
Nowhere does the page say "subdomain".

## TC-7-02 — Every rule has its own message
Type: Manual only

Preconditions: The sign-up page on the preview.

Steps:
1. Type each of these as the workspace address: "ab", 31 letters, "-acme", "acme-", "admin", "www", "staging",
   and the address of a workspace that already exists.

Expected: In order: "Use at least 3 characters", "Use 30 characters or fewer", "Don't start or end with a hyphen"
(twice), "That address is reserved" (three times), "That address is taken" (with the red "Taken" pill; the other messages
have no pill). A screen reader (VoiceOver) reads each
message out as it changes.
