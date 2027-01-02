# #491 "Sign in" on a business's page opens the customer sign-in
Release: R3 · Requirements: baseline §1g, portal "Separate sign-in pages", DESIGN "Release 3c screens"

"Sign in" at the top right of the business's page, the web form's pages and the other customer pages that have it opens the customers'
sign-in page (/portal/sign-in). The sign-in, sign-up and password pages have none, and a signed-in customer has their menu there. Agents go
on from there by "Agent? Sign in here". Their own page stays at /sign-in, for bookmarks and the links in staff emails, and "Sign in" on
ChatNow's own site still asks for the subdomain.

Those staff ways in are in areas 4 and 6.

## TC-491-01 — From the business's page to the customers' sign-in, and on to the agents'
Type: Playwright
Playwright: Sign in on a business's pages opens the customers' sign-in page, which leads agents on to theirs

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc49101. A private window about 390 px wide, or a phone.
On a preview, which has one address for every workspace, first click "Sign in" there and type the subdomain, so that it remembers the workspace.

Steps:
1. In the private window, open the workspace's address with /contact at the end. Click "Sign in" at the top right.
2. Open the workspace's address with nothing after it. Click "Sign in" at the top right.
3. Click "Sign in here", after "Agent?" above "Powered by ChatNow".
4. Sign in with the owner's email address and password.

Expected: Steps 1 and 2: the customers' "Sign in", with the address ending in /portal/sign-in and the tab reading "Sign in ·
qa-r{N}-tc49101". Step 3: the staff "Sign in", with the address ending in /sign-in and the tab reading "Sign in · ChatNow". Step 4: the
inbox.
