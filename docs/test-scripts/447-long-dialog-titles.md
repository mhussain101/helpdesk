# #447 A long address or domain fits the title of its "Remove …?" dialog
Release: R3 · Requirements: baseline §1l, DESIGN.md (Layout, Dialogs)

"Remove <address>?" and "Remove <domain>?" in Settings, Email have a title with no spaces to wrap at. It goes on to more lines, as the title of
every dialog does. "Change customer", the other half of #447, is TC-864 in area 8.

## TC-447-01 — The titles of "Remove <address>?" and "Remove <domain>?" fit a small phone
Type: Playwright
Playwright: the dialogs that remove an address and a domain fit their window, however long the title's one word is

Preconditions: A verified account at qa+r{N}-tc44701@<test mailbox> with workspace name and subdomain qa-r{N}-tc44701, with the app running locally
(on a preview, a domain that isn't really verified may not stay so). "The helpdesk's address" is the one at the top of Settings, Email. A second tab
has the app's address with /test-email at the end.

Steps:
1. In Settings, Email, add the domain `harbourcoffeetc44701.example`. In the second tab, under "Verify a domain", type it and click "Verified". Reload the first tab.
2. Add the support address `support@harbourcoffeetc44701.example` and click "Send test email". In the second tab, under "Forward a test email", type the
   helpdesk's address and this one, and click "Forward". Wait until the first tab shows the pill "Reply address".
3. Click "Remove" beside the address, read the title, and click "Cancel". Do it again in a window about 320 px wide.
4. Click "Remove domain", then "Remove domain" in the dialog. Add the domain
   `nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnntc447.example`.
5. Click "Remove domain", read the title, and click "Cancel". Do it again in a window about 320 px wide.

Expected: Steps 3 and 5: the title is "Remove <the address>?", then "Remove <the domain>?", with every letter inside the dialog, on more lines where it
doesn't fit on one. "Cancel" and the violet button are inside the dialog too, and nothing scrolls sideways.
