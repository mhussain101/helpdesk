# #484 20 failed sign-ins from one IP address shut it out of that workspace's customer sign-in
Release: R3 · Requirements: baseline §1k, portal "Sign-in protection" and "Wording", DESIGN "Release 3c screens"

20 failed sign-ins from one IP address in 15 minutes at a business's customer sign-in (/portal/sign-in) refuse every sign-in there from
that address until 15 minutes after the first one. Each business counts by itself, and apart from its agents' sign-in.

The integration tests cover the rest, with the clock moved: the address signs in again after 15 minutes, a refused try counts nothing, a
success doesn't restart the count, the same address still signs in at another business and at the agent sign-in, 20 failed agent sign-ins
don't shut a customer out, and an address is forgotten by the next failed sign-in after its 15 minutes.

## TC-484-01 — The 21st sign-in from one place is refused
Type: Playwright
Playwright: twenty failed customer sign-ins from one IP address refuse the next, but not other addresses

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc48401, on a preview. A customer's login there (steps 1
to 4 of TC-479-01), signed out. A computer with a window about 390 px wide, and a phone that isn't on the same Wi-Fi.

Steps:
1. On the computer, open the preview's address with /portal/sign-in at the end.
2. Type `nobody@example.com` and `wrong-password-1`, and click "Sign in". Do this 20 times in all, within 10 minutes.
3. Type the customer's address and `customers-horse-1`, and click "Sign in".
4. On the phone, sign in at the same address with the customer's address and `customers-horse-1`.

Expected: Step 2: "Email or password is wrong" under Password every time. Step 3: a red box at the top of the card, "That's too many
tries for now. Try again in 15 minutes.", with the email kept, the password emptied and nobody signed in. Nothing sticks out at the side.
Step 4: the business's page, signed in.
