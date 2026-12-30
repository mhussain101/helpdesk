# #274 The holding page says when its email bounced
Release: R3 · Requirements: D82, sign-in.md "Verifying the email, and the holding page"

When the email that confirms an address bounces, "Check your email" says so to the person who signed up, by itself while the page
is open, and points to "Change email address". It says nothing to anyone else.

The mail service only reports bounces to the live site. On a preview the page /test-email stands in for it, with its form
"Bounce a sign-up email".

The integration tests cover the rest: each data region; two sign-ups with one address; a bounce of an older email; a bounce that
arrives before the email's ID is saved; and what Resend and Amazon each send.

## TC-274-01 — A sign-up email that bounces says so on the open page
Type: Playwright
Playwright: a sign-up email that bounces says so on the open page, until it is sent again or the address is changed

Preconditions: Signed out, on a preview. Two fresh addresses you can read, e.g. qa+r{N}-tc27401a@ and
qa+r{N}-tc27401b@<test mailbox>. Workspace name qa-r{N}-tc27401.

Steps:
1. Sign up with the first address, and leave "Check your email" open and in view.
2. Straight away, in a private window beside it, open the preview's address with /test-email at the end. Go down to "Bounce a
   sign-up email", type the first address and click "Bounce the sign-up email".
3. Watch the first window for up to 20 seconds, without reloading or clicking.
4. In the private window, open /check-email?email= followed by the first address, with + as %2B and @ as %40.
5. In the first window, a minute after signing up, click "Send the email again". Then do steps 2 and 3 again.
6. In the first window, click "Change email address", type the second address and click "Save and send email".

Expected: Step 2 says "The sign-up email to <first address> couldn't be delivered." In step 3 the first window by itself says, in
red, "Our email to <first address> couldn't be delivered. Check the address is right, or use a different one.", and "The link
works for 24 hours." is gone; "Send the email again" and "Change email address" are still there. Step 4 shows "Sign in to
continue" and nothing about delivery. After "Send the email again" the red box is gone until the second bounce. After step 6
the page says "We sent a link to" the second address, with nothing in red, and the email arrives there.

## TC-274-02 — The sign-up email reaches a real iCloud inbox through Amazon
Type: Manual only

Preconditions: Signed out, on a preview (previews send through Amazon). An ordinary iCloud address you can read: not a Hide My Email
address. Workspace name qa-r{N}-tc27402.

Steps:
1. Sign up with the iCloud address, spelled carefully, with "UK (London)" as the data region.
2. Look in the iCloud inbox, then in Junk, for up to 5 minutes.
3. Open the email and click "Confirm your email address".

Expected: "Confirm your email address" from ChatNow is in the inbox. Note on #274 if it is in Junk or doesn't arrive. It starts
"Thanks for signing up to ChatNow", says the link works for 24 hours and that you can ignore it if you didn't sign up, and ends
"Questions? Write to support@chatnow.help and we'll help." Step 3 opens "Set up your helpdesk".
