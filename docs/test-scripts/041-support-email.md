# #41 Support email line on the holding page
Release: R1b · Requirements: D82

The "Check your email" holding page shows "Need help? Email support@chatnow.help" as a mailto link, for the person
who signed up and for a signed-out visitor alike. The address comes from the `SUPPORT_EMAIL` setting; unset, it is
`support@chatnow.help`.

## TC-41-01 — The holding page offers a support email to the person who signed up and to a signed-out visitor
Type: Playwright
Playwright: the holding page offers a support email to the person who signed up and to a signed-out visitor

Preconditions: `SUPPORT_EMAIL` not set on the preview (the default). A fresh address, e.g. qa+r{N}-tc4101@….

Steps:
1. Sign up with the fresh address.
2. On "Check your email", look below the buttons.
3. Click "Sign out", then open `/check-email?email=<the address>`.

Expected: Step 2 shows "Need help? Email support@chatnow.help", the address as a link that opens a new email to
support@chatnow.help. Step 3 shows "Sign in to continue" and the same support line and link.

## TC-41-02 — An email to the support address arrives
Type: Manual only

Preconditions: A mail app on your computer or phone, and access to the support mailbox (the owner's inbox it
forwards to).

Steps:
1. On the holding page, click support@chatnow.help.
2. Send the new email with the subject "TC-41-02 test".
3. Check the support mailbox.

Expected: Step 1 opens a new email addressed to support@chatnow.help. Step 3 shows the email within a few minutes,
not in spam.
