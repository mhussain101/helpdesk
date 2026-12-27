# #45 At most 5 holding-page presses an hour per IP
Release: R1b · Requirements: D87, D84

From one IP address, the holding page allows at most 5 presses an hour that send an email: "Send the email again"
and submitting a new address on "Change email address". Presses refused for another reason (the one-minute wait,
3 emails a day, 3 changes, an invalid or unchanged address) don't count. The hour starts at the first counted press.
The 6th is refused with "That's too many tries for now. Try again in an hour." and no email goes. Other IP addresses
are unaffected. One count covers every sign-up in a data region, and each region has its own (#219). The integration tests
cover the end of the hour, each kind of refused press, and that no row for an
IP address is kept past its hour.

## TC-45-01 — From one IP address, the 6th email-sending press in an hour is refused, but not elsewhere
Type: Playwright
Playwright: from one IP address, the holding page's 6th email-sending press in an hour is refused, but not elsewhere

Preconditions: Signed out, on your own network. Eight fresh addresses, e.g. qa+r{N}-tc4501a@ … qa+r{N}-tc4501h@<test
mailbox>, and workspace names qa-r{N}-tc4501a and qa-r{N}-tc4501b. A phone with Wi-Fi turned off, so it uses
another IP address, and a ninth and tenth fresh address for it. Run this case last: it blocks the holding page's
buttons on your network for an hour.

Steps:
1. Sign up with address a. On "Check your email", click "Change email address", enter `not-an-email` and click "Save
   and send email". Click "Back".
2. Change the address three times, to b, c and d, clicking "Save and send email" each time.
3. In a private window, sign up with address e. Change its address twice, to f and g.
4. In the private window, change the address once more, to h.
5. Click "Back". In the first window, wait until "Send the email again" is enabled and click it.
6. On the phone, sign up with the ninth address and change it to the tenth.

Expected: Step 1 shows "Enter a valid email address". Each change in steps 2 and 3 returns to "Check your email"
with the new address, and that address receives "Confirm your email address". Step 4 stays on "Change email
address", keeps h in the field, and says "That's too many tries for now. Try again in an hour."; h receives no
email. Step 5's "Check your email" still shows g, and the click says "That's too many tries for now. Try again in an
hour."; d receives no new email. Step 6 returns to "Check your email" with the tenth address, which receives
"Confirm your email address".
