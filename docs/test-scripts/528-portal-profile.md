# #528 A customer corrects their name and phone number and chooses their time zone
Release: R3 · Requirements: baseline §1g and §1k, portal "Profile", "The phone number in Profile", "Personal time zone for customers" and "Wording", customers "Phone numbers", DESIGN "The portal"

"Profile" in a customer's menu has the card "Your details": their name, email, phone number and time zone, and "Sign out" under it. Until they
choose a time zone, every time the portal shows is in their browser's; then it is in the one they chose, in every browser.

The "Password" card is #529's, and "Your recent sign-ins" a later ticket's.

The integration tests cover the rest: a phone number that staff saved, shown and removed; a name over 100 characters; a time zone that isn't a
place; nothing saved when one field is wrong; the time zone left as it was when only the name is changed; a suspended customer, whose details are
saved for real; the time zone gone with the login; and emails, which keep the workspace's time zone.

## TC-528-01 — Correct your details, then choose a time zone
Type: Playwright
Playwright: a customer corrects their details in Profile, and the time zone they choose changes the times they are shown

Preconditions: A verified account with workspace name and subdomain qa-r{N}-tc52801, on a preview, signed in as the owner. A phone, or a
second browser with a window about 390 px wide, signed in as a customer there (steps 1 to 4 of TC-479-01): `Tom` `Baker`. To see step 2's
times differ from the owner's, set that device to another time zone first, such as New York.

Steps:
1. As the owner, click "New ticket" and create one for Tom's address with subject `Cracked kettle lid`.
2. As Tom, open "My requests" from the menu at the top right, then "Profile".
3. Empty "Name", type `12` as the phone number and click "Save".
4. Type the name `Thomas Baker` and the phone number `02079460000`, and click "Save".
5. As the owner, open the ticket, then "Open customer".
6. As Tom, choose "Tokyo" in "Timezone" and click "Save". Open "My requests", then "Cracked kettle lid".
7. In another browser, sign in as Tom at /portal/sign-in and open "My requests".
8. In the first browser, open "Profile" and click "Sign out" under the card.

Expected: Step 2: the menu has "My requests", "Profile" and "Sign out". The time on My requests is the device's own. Profile shows "Tom Baker", his
email, which can't be changed, with "To change your email address, write to qa-r{N}-tc52801 Support.", no phone number, and the device's time zone.
Nothing sticks out at the side. Step 3: "Enter your name" and "Enter a valid phone number", each under its field, with `12` still there. Step 4:
"Saved." at the top of the card, the number reads "020 7946 0000", and the menu is Thomas Baker's. Step 5: the customer's page has the new name and
the phone number. Step 6: both pages show the times of Tokyo. Step 7: the times of Tokyo here too. Step 8: the business's page, signed out; the other
browser is still signed in.
