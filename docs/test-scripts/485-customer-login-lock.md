# #485 A customer's login locks for 15 minutes after 5 wrong passwords, and they are emailed
Release: R3 · Requirements: baseline §1a and §1k, portal "Sign-in protection" and "Wording", DESIGN "Release 3c screens"

The fifth wrong password in a row at a business's customer sign-in (/portal/sign-in) locks that login for 15 minutes. The business emails the
customer, with a button to choose a new password, which ends the lock.

The integration tests cover the rest, with the clock moved: the right password signs in after 15 minutes, and tries during the lock don't
lengthen it; four wrong passwords and then the right one start the count again; the lock stays when the email can't be sent; a suspended
customer's login locks with no email; the email counts in the 200 login emails a day and in the daily counts; the limit per IP address comes
first; and a staff login with the same email is left as it was, and the other way round.

## TC-485-01 — Five wrong passwords lock the login until a new one is chosen
Type: Playwright
Playwright: five wrong passwords lock a customer's login, even against the right password, until they choose a new one

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48501, on a preview. A customer's login there (steps 1
to 4 of TC-479-01) whose email you can read, signed out. A phone, or a window about 390 px wide.

Steps:
1. Open the preview's address with /portal/sign-in at the end. Type the customer's address and `wrong-password-1`, and click "Sign in". Do this
   4 times in all.
2. Do it a fifth time.
3. Type the customer's address and `customers-horse-1`, and click "Sign in".
4. Open the email "Your login for qa-r{N}-tc48501 Support was locked" and press "Choose a new password".
5. Type the customer's address and click "Send link". Open the link in the email that comes, type `customers-new-horse-2` and click "Set new
   password".
6. In a private window, sign in at /portal/sign-in with the customer's address and `customers-new-horse-2`.

Expected: Step 1: "Email or password is wrong" under Password every time. Steps 2 and 3: a red box at the top of the card, "Too many wrong
passwords. This login is locked for 15 minutes.", with the email kept, the password emptied and nobody signed in. Nothing sticks out at the
side. Step 4: one such email, and its button opens "Forgot password". Step 5: the business's page, signed in. Step 6: signed in, with no wait.

## TC-485-02 — The email in a real Gmail and a real iCloud inbox
Type: Manual only

Preconditions: A preview (previews send through Amazon), with a verified account with workspace name and subdomain qa-r{N}-tc48502. A
customer's login there for a Gmail address and one for an ordinary iCloud address you can read: not a Hide My Email address. Try the
iCloud one before this ticket's PR merges (#274).

Steps:
1. Open the preview's address with /portal/sign-in at the end, type the iCloud address and `wrong-password-1`, and click "Sign in". Do this 5
   times in all.
2. Look in the iCloud inbox, then in Junk, for up to 5 minutes. Open the email and press "Choose a new password".
3. Do the same with the Gmail address.

Expected: "Your login for qa-r{N}-tc48502 Support was locked", from "qa-r{N}-tc48502 Support", is in both inboxes, once. Note on #274 if it is
in Junk or doesn't arrive. It says "Someone entered the wrong password for your login 5 times, so we locked it for 15 minutes. If this wasn't
you, choose a new password:", has one button, then "If it was you, wait 15 minutes and sign in again.", and ends "Powered by ChatNow". The
button opens "Forgot password".
