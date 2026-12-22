# #9 Password rule
Release: R1 · Requirements: Baseline §1a (password, replaces D73)

A new password, on sign-up and on password reset, needs at least 10 characters, with no rules about capitals,
numbers or symbols. The rule is listed under the password box: from the first key a red X until it is met, then a green tick. A password found in
a data breach is refused with "This password has appeared in a data breach. Choose a different password", whether
or not the email already has an account (so the answer never reveals who has one). That check is not listed as a
rule: it is extra protection. On Vercel it asks Have I Been Pwned, sending only the first 5 characters of the
password's SHA-1 hash; if the service is down, the length rule alone applies. Locally and in CI a fixed list stands
in: `password1234`, `qwertyuiop`, `1234567890`, `iloveyou123`.

## TC-9-01 — Sign-up lists the password rule, ticks it once met, and refuses a short or leaked password
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: A fresh address qa+r{N}-tc901@<test mailbox>.

Steps:
1. Open sign-up.
2. Type `nine-char` as the password, then add `!` so it reads `nine-char!`.
3. Fill in the email, workspace name qa-r{N}-tc901 and subdomain qa-r{N}-tc901. Change the password to `nine-char`
   and click "Create workspace".
4. Change the password to `password1234` and click "Create workspace".
5. Change the password to one of your own of 10 or more characters and click "Create workspace".

Expected: Step 1 shows "At least 10 characters" under the password box in grey with an empty circle. Step 2 shows
a red X and red text from the first key until the 10th character, then a green tick and green text (#49). Step 3 says "Use at least 10 characters" under the password
box. Step 4 says "This password has appeared in a data breach. Choose a different password". Step 5 shows the
holding page.

## TC-9-02 — The real breach check works on the preview, and asks only for a hash prefix
Type: Manual only

Preconditions: The Vercel preview (only Vercel asks Have I Been Pwned). Fresh addresses
qa+r{N}-tc902a@<test mailbox> and qa+r{N}-tc902b@<test mailbox>.

Steps:
1. Sign up with the first address and the password `Summer2024!!`, which is in Have I Been Pwned's list but not on
   the local fixed list.
2. Sign up with the second address and a long random password from a password manager.
3. In Vercel → the deployment → Logs (or the browser's network panel), check that no request carries the password.

Expected: Step 1 says "This password has appeared in a data breach. Choose a different password". Step 2 shows the
holding page. Step 3 finds the password nowhere: only the server talks to api.pwnedpasswords.com, with 5 characters
of a hash.

## TC-9-03 — The ticking rule reads well on a phone and with a screen reader
Type: Manual only

Preconditions: An iPhone with Safari; a Mac with VoiceOver (Cmd+F5).

Steps:
1. On the phone, open sign-up and type a password of 10 or more characters.
2. On the Mac with VoiceOver on, open sign-up, move to the password box and type 10 characters.
3. Open a password reset link and type a new password.

Expected: Step 1 shows the red X turn into a green tick at the 10th character, and the list is readable without zooming;
on the new sign-up page (#50) the list sits under the password box inside the form's card, below the violet panel.
Step 2: VoiceOver reads "At least 10 characters, not yet" on reaching the box, and "done" once 10 are typed.
Step 3 shows the same list and tick.
