# #146 "One more thing": a phone number after confirming
Release: R3 · Requirements: baseline §1k, §1j

After confirming a web form request, a customer with no phone number saved is asked for one, optionally, in a second card
under "Request sent". It is there on every opening of the link, for its 7 days, until a number is saved. A saved number is
never shown there, nor replaced.

The integration tests cover the rest: a known customer without a number, and one with; the number stored in
international form; an empty or invalid number refused; a number saved meanwhile kept, even at the same moment; an old,
made-up or unconfirmed link, or another workspace's, saving nothing; and the number going to the person who sent the
request, though staff moved the ticket to another customer.

## TC-146-01 — A customer adds a phone number after confirming
Type: Playwright
Playwright: a customer who confirms a request is asked once for a phone number, which staff then see

Preconditions: A verified account at qa+r{N}-tc14601@<test mailbox> with workspace name and subdomain qa-r{N}-tc14601. An
address you can read, qa+r{N}-tc14601c@<test mailbox>, for the customer. On a preview, sign out and do the customer's
steps in that same browser.

Steps:
1. Signed out, open the workspace's page, click "Contact us" and send a request as Tom Baker, with the customer's address
   and the subject `Where is my parcel`. Click "Send my request" in the email.
2. Click "No thanks".
3. Open the same link again. Click "Save number" with the number empty.
4. Choose Germany (+49). Click "Save number", type `123` and look under the field. Click "Save number".
5. Choose United Kingdom (+44), type `020 7946 0000` instead and click "Save number".
6. Open the same link again.
7. Sign in, open the ticket "Where is my parcel" and look at the Customer panel. Click "Open customer".

Expected: Step 1 shows "Request sent" and, in a second card, "One more thing" with "Phone number", "Optional", a country
with its flag and code, an empty number, "In case our emails don't reach you, we'll call or message you instead.", "Save
number" and "No thanks". Step 2: the card goes away and "Request sent" stays. Step 3: the card is back; an empty number
shows "Enter a valid phone number" under the field, with the cursor in it. Step 4: the error and its red outline go when
Germany is chosen, and again when `123` is typed; each click brings them back. The German flag, "+49" and `123` are still
there. Step 5: "Thanks, we've saved your number." takes the card's place. Step 6 shows "Request sent" with no second card, and the number is
nowhere on the page. Step 7: the panel shows "+44 20 7946 0000"; the customer's page has United Kingdom's flag, "+44" and
"020 7946 0000".

## TC-146-02 — The card on a phone
Type: Manual only

Preconditions: The workspace from TC-146-01, and another address you read on a phone.

Steps:
1. On the phone, send a request from the web form and open the emailed link. Try it in light and in dark mode.
2. Tap the number field, then the country.
3. Type a real number for your country and tap "Save number".

Expected: The country is the one you are in (United Kingdom if it can't be told). Nothing is cut off or scrolls sideways;
"Save number" and "No thanks" are side by side and easy to tap. The number field opens the phone keypad and offers your own number; the
country opens the phone's own list, with names. Step 3 shows "Thanks, we've saved your number."
