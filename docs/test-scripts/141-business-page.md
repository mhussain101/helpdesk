# #141 What a subdomain opens: the business's page
Release: R3 · Requirements: baseline §1g, §1k (what a subdomain opens)

A signed-out visitor to acme.chatnow.help sees the business's own page: its name as the title and in the browser tab,
"How can we help?", "Contact us", "Sign in" at the top right (the staff sign-in page) and "Powered by ChatNow" at the
bottom, linking to chatnow.help. A signed-in staff member of that workspace gets the inbox. A subdomain no workspace
has, or an unfinished sign-up's, shows "There's no helpdesk at this address".

"Contact us" opens /contact, the web form's address, which answers "not found" until the form's own ticket (#144).

The integration tests cover the rest: a subdomain gives only its own workspace's name and database, and never another's.

## TC-141-01 — A subdomain opens the business's page for a visitor, and the inbox for its staff
Type: Playwright
Playwright: a subdomain opens the business's own page for a visitor, and the inbox for its signed-in staff

Preconditions: Run on chatnow.help (on a preview, see TC-141-02 instead). A fresh address,
qa+r{N}-tc14101@<test mailbox>. A private window, and a device or browser set to dark mode.

Steps:
1. Sign up with the address, workspace name and subdomain qa-r{N}-tc14101. Don't verify it yet.
2. In the private window, open https://qa-r{N}-tc14101.chatnow.help, then https://qa-r{N}-nobody.chatnow.help.
3. In your normal window, open the verification link and go through "Set up your helpdesk". Then open
   https://qa-r{N}-tc14101.chatnow.help.
4. In the private window, open https://qa-r{N}-tc14101.chatnow.help and look at the page and the browser tab.
5. Make the private window 320 px wide (in the browser's device toolbar).
6. Click "Sign in" and sign in with the address and its password.
7. Open https://chatnow.help.

Expected: Step 2 shows "There's no helpdesk at this address" both times. Step 3 ends in the inbox. Step 4 shows the
title "qa-r{N}-tc14101", "How can we help?", a "Contact us" button, "Sign in" at the top right and "Powered by ChatNow"
at the bottom, on a near-black page; the tab says "qa-r{N}-tc14101"; "ChatNow" links to chatnow.help. In step 5
everything still fits and nothing scrolls sideways. Step 6 opens the sign-in page, then the inbox. Step 7 shows
ChatNow's landing page with "Create your helpdesk".

## TC-141-02 — On a preview, the page is the chosen workspace's
Type: Manual only

Preconditions: The PR's Vercel preview. Two verified accounts made on it (any fresh addresses you can read), with
workspace names and subdomains qa-tc14102a and qa-tc14102b. A new private window.

Steps:
1. In the private window, open the preview's address.
2. Click "Sign in", enter qa-tc14102a as Subdomain and click "Continue". Don't sign in. Open the preview's address
   again, without anything after it.
3. Click "Contact us", then go back.
4. Click "Sign in", then "Use another subdomain". Enter qa-tc14102b, click "Continue", and open the preview's address
   again.
5. Click "Sign in", sign in with the second account, and open the preview's address again.

Expected: Step 1 shows ChatNow's landing page. Step 2 shows the page titled "qa-tc14102a", with nothing about
qa-tc14102b. Step 3 opens a "not found" page (the form comes with #144). Step 4 shows the page titled "qa-tc14102b".
Step 5 opens the inbox of qa-tc14102b.

## TC-141-03 — On a preview, "There's no helpdesk at this address" leads back to choosing a subdomain
Type: Manual only

Preconditions: The PR's Vercel preview. An account made on it but not verified, with subdomain qa-tc14103. A new
private window.

Steps:
1. In the private window, open the preview's /sign-in, enter qa-tc14103 as Subdomain and click "Continue".
2. Open the preview's address, without anything after it.
3. Click "Go to" with the preview's address.
4. Click "Use another subdomain".

Expected: Step 1 opens a sign-in page. Step 2 shows "There's no helpdesk at this address". Step 3 opens the sign-in page
again. Step 4 asks for the subdomain.

## TC-141-04 — The page on a phone, at 200% zoom, light and dark
Type: Manual only

Preconditions: A verified workspace whose name is long, e.g. "The Extraordinarily Long Named Trading Company of London",
with its page open as in TC-141-01 or TC-141-02, signed out. A phone, and a desktop browser.

Steps:
1. Open the page on the phone, in light mode and then in dark mode.
2. On the desktop, zoom the browser to 200%.
3. Back at 100%, press Tab from the top of the page to the end.

Expected: In steps 1 and 2 the title wraps onto more lines, "Sign in" stays at the top right, "Contact us" is a violet
button in the middle, "Powered by ChatNow" is at the bottom, and nothing is cut off or scrolls sideways. There is no
logo or brand colour. Step 3 goes to "Sign in", "Contact us" and "ChatNow" in that order, each with a violet ring.
