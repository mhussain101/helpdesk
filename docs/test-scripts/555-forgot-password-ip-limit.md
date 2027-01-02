# #555 "Forgot password?" takes 5 presses an hour from one IP address
Release: R3 · Requirements: portal "Forgot password per IP address", sign-in "Limits per IP address"

From one IP address, "Send link" can be pressed 5 times an hour with a valid email on a business's customer page
(/portal/forgot-password), and 5 times on its staff page (/forgot-password). The two count apart, and each business counts by itself.

The integration tests cover the rest, with the clock moved: the address can press again an hour after its first press; a press counts
alike for an email with a login, without one and a suspended customer's; an email that isn't valid and a refused press count nothing; the
same address can still press at another business; a refused press sends nothing; the page of an unfinished sign-up answers as before; and an
address is forgotten by the next press after its hour.

## TC-555-01 — The sixth press in an hour is refused
Type: Playwright
Playwright: a sixth press of Forgot password in an hour from one IP address is refused, on the customer page and on the staff page apart

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc55501, on a preview. A computer with a window about 390 px
wide, and a phone that isn't on the same Wi-Fi.

Steps:
1. On the computer, open the preview's address with /portal/forgot-password at the end.
2. Type `nobody@example.com` and click "Send link". Do this 6 times in all, within 10 minutes.
3. Open the preview's address with /forgot-password at the end. Type `nobody@example.com` and click "Send link". Do this 6 times in all,
   opening the page again each time.
4. On the phone, open the address of step 1, type `nobody@example.com` and press "Send link".

Expected: Step 2: a green box, "If a login exists for that email, we've sent a link. The link works for 60 minutes.", 5 times. The sixth time a
red box at the top of the card instead, "That's too many tries for now. Try again in an hour.", with the email still in its field. Nothing
sticks out at the side. Step 3: "Check your email" 5 times, although step 2 was refused; the sixth time the same red box, with the email kept.
Step 4: the green box.
