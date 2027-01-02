# #490 A customer who signs in before opening their sign-up link is brought to "Check your email"
Release: R3 · Requirements: baseline §1k, portal "An unfinished sign-up" and "Sign-in protection"

Someone who signed up at a business's customer pages (/portal/sign-up) and hasn't opened the link yet can sign in at /portal/sign-in, in any
browser, with the email and password they signed up with. They come to "Check your email", and that browser then waits for the link too.

The integration tests cover the rest, with the clock moved: "Send the email again" works from there, and its link signs that browser in; with two
sign-ups for one address each password leads to its own; an address with a login has that tried first; the newest 3 sign-ups are looked at;
ten wrong passwords lock nothing and send nothing, and each counts for the IP address; the sign-up's own password counts nothing, but for an
address with a login it counts as a wrong one, and the fifth in a row locks that login; "Forgot password" sends nothing; and every refusal takes the same password work.

## TC-490-01 — Sign in before opening the sign-up link
Type: Playwright
Playwright: a customer who signs in before opening their sign-up link is brought to Check your email, and the link signs them in there

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc49001, on a preview. An address you can read, for the
customer. Two browsers (or a private window as the second), the second a phone or about 390 px wide. On a preview, which has one address for
every workspace, first click "Sign in" in each browser and type the subdomain, so that it remembers the workspace.

Steps:
1. In the first browser, sign up at /portal/sign-up as `Tom` `Baker` with the customer's address and `customers-horse-1`. Close it, and don't
   open the link in the email.
2. In the second browser, open the preview's address with /portal/sign-in at the end. Type the customer's address and `wrong-password-1`, and
   click "Sign in".
3. Do it again with `customers-horse-1`.
4. Open the link in the email "Confirm your email address for qa-r{N}-tc49001 Support" in the second browser.

Expected: Step 2: "Email or password is wrong" under Password. Step 3: "Check your email", with "We sent a link to" and the address in bold.
Nothing sticks out at the side. Step 4: the business's page, signed in, with the round button "TB".
