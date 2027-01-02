# #486 "Send the email again" on a customer's "Check your email", with its limits
Release: R3 · Requirements: baseline §1k, portal "Getting a login", "Their limits" and "Wording", DESIGN "Release 3c screens"

After "Sign up" at a business's customer pages (/portal/sign-up), "Check your email" gets the button "Send the email again" one minute after each
email. Only the newest link of a sign-up works. An address is sent at most 3 emails from the sign-up page in 24 hours, and one IP address can
press the button 5 times an hour.

The integration tests cover the rest, with the clock moved: the emails go again 24 hours after the first; the page says the same for an address
with a login, which is sent "You already have a login" (#489), and for a suspended customer's and one past the 200 login emails a day, which are sent nothing; the sixth press in an hour from one IP
address is refused, a press that can't send an email doesn't count, and another business counts by itself; two presses at once send one email; a
browser that doesn't wait on a sign-up can't press; and the last link still works when a new email can't be sent.

## TC-486-01 — Send the email again, and sign in by the new link
Type: Playwright
Playwright: a customer sends the email again after a minute, and only the new link signs them in

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48601, on a preview. An address you can read, for the
customer. A phone, or a browser window about 390 px wide.

Steps:
1. Do steps 1 to 3 of TC-479-01 in this workspace. Stay on "Check your email" for a minute.
2. Click "Send the email again". Then reload the page.
3. Open the link in the first email in the same browser. Then open the one in the second.

Expected: Step 1: there is no button under "The link works for 24 hours." at first. A minute after the email it appears by itself. Step 2: a green
box at the top of the card, "We sent a new link. Earlier links no longer work.", and the button is gone. After the reload it is still gone, until a
minute after the second email. Step 3: "This link no longer works" for the first; the second opens the business's page, signed in, with the round
button "TB". Nothing sticks out at the side.

## TC-486-02 — At most 3 emails to one address in a day
Type: Playwright
Playwright: a fourth sign-up for one address in a day sends nothing, and the page says why

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48602, on a preview. An address you can read, for the
customer. A phone, or a browser window about 390 px wide.

Steps:
1. Sign up at /portal/sign-up with the customer's address, 4 times in all, one after another.
2. Look in the customer's mailbox.
3. On "Check your email" click "Back to sign in", then "Sign up", and sign up with another address.

Expected: Step 1: "Check your email" every time. After the third and the fourth it also has a grey box at the top of the card, "We've sent 3 emails to
this address in the last 24 hours, which is the most we send. Look for the newest one in your spam or junk folder.", and there is no button, also
not after a minute. Step 2: 3 emails. Step 3: "Check your email" names the other address, without the grey box. There is no button for a minute.
