# #205 Your own domain: add it, see its 3 records and check them
Release: R3 · Requirements: baseline §1k, §1l (The own domain), ADR-0008

The owner adds the business's own domain in Settings, Email, and gets 3 DNS records that prove it. "Check now" shows which records are found and
whether the domain is verified. A domain that isn't verified within 7 days is removed, and the owner emailed. Emails to customers come from
it once a support address at it has passed its test: that is #206.

The integration tests cover the rest: what counts as a domain; a domain another helpdesk has, in the other data region too; two added at once; the
mail service or the DNS that doesn't answer; the DMARC advice; the 7 days, their one email and "1 day left."; the 7 days to wait before the same helpdesk adds it again; the data region a domain is registered
in; and that a staff member who isn't the owner can neither see nor change any of it.

/test-email, "Verify a domain", says what the mail service would. On a preview the real service is asked too, so the next "Check now" shows its
answer again. The live site has no such part in Settings until go-live.

## TC-205-01 — Add a domain, see it verified, and remove it
Type: Playwright
Playwright: the owner adds their own domain, sees its records found and the domain verified without a reload, and removes it

Preconditions: A verified account at qa+r{N}-tc20501@<test mailbox> with workspace name and subdomain qa-r{N}-tc20501, with the app running locally
(on a preview, step 4 may show the real answer instead: use TC-205-02 there). "The helpdesk's address" is the one at the top of Settings, Email.

Steps:
1. Open Settings, Email. Under "Send from your own domain" click "Add domain" with the field empty. Then try `https://acme.com`, `gmail.com` and
   `chatnow.help`. After each, type one more letter, take it out again and click "Add domain" again.
2. Add `ACME-TC20501.EXAMPLE`. Click "Copy name" beside the first record, and paste it somewhere.
3. Make the window about 320 px wide, and back.
4. Click "Check now" and keep this tab open. In a second tab, open the app's address with /test-email at the end. Under "Verify a domain" type
   `acme-tc20501.example` and click "Verified". Look at the first tab, without reloading it.
5. In the second tab, type the domain again and click "Not verified". Reload the first tab.
6. Click "Remove domain", then "Cancel". Click it again, then "Remove domain" in the dialog.
7. Add the same domain again.

Expected: Step 1 shows "Enter a domain, like acme.com", "That isn't a domain. Enter it like acme.com", "Free email domains like gmail.com can't be
used. Enter a domain your business owns." and "Another helpdesk already uses that domain". Each message and its red edge go
with the letter typed, with "For example acme.com or help.acme.com." in their place, and come back with the second click. Step 2: the domain shows in small letters with "Not verified yet", and 3
records, each CNAME and "Not found"; the button reads "Copied" for 2 seconds, and what is pasted is the record's name; at the bottom, "A domain
that isn't verified within 7 days is removed. 7 days left." Step 3: only the table scrolls sideways. Step 4: the button reads "Checking", with "This
page updates by itself."; within a few seconds the page says "Verified" and "acme-tc20501.example is verified.", the table is gone, a box starts "One step left." (#206), and it says "Last
checked" with today's date and the time, then "All 3 records found." Step 5: the pill says
"Not verified", a red box says that the domain is no longer verified (#207), and the table is back, each record "Not found".
Step 6: the dialog says "Remove acme-tc20501.example?" and that emails to customers will come from the helpdesk's address again, at most 100 a
day. Cancel changes nothing; the second time the field is back, empty. Step 7: it is added, with 3 records.

## TC-205-02 — A real domain, proven in its DNS
Type: Manual only

Preconditions: A preview. A domain whose DNS you can change and that isn't chatnow.help, or a
subdomain of one, such as help.<your domain>, with no DMARC record on it or above it. A verified workspace in "UK (London)".

Steps:
1. In Settings, Email, add the domain.
2. Add only the first record to its DNS: a CNAME, with "Copy name" and "Copy value". Wait a few minutes and click "Check now".
3. Add the other two. Click "Check now" again, now and then, until it is verified (up to an hour).
4. Open Amazon's console → SES → Identities, in Europe (London), and open the domain.
5. Click "Remove domain" and agree. Reload the page in Amazon's console.

Expected: Step 1: 3 records whose values end in `amazonses.com`, and the box "<domain> has no DMARC record. Your emails are still sent, but mail
providers trust a domain more when it has one. Whoever manages your DNS can add it." Step 2: the first record says "Found" and the others "Not
found". Step 3: all three turn to "Found", then the page says "<domain> is verified." Step 4: the domain is there and in no other region, with the tags
Project, Environment and Purpose, none with the business's name. Step 5: the domain is gone from both.

## TC-205-03 — Another helpdesk's domain, in the other data region
Type: Manual only

Preconditions: The preview from TC-205-02. Two verified workspaces, one in "UK (London)" and one in "EU (Frankfurt)", in a normal and a private window.

Steps:
1. In the UK workspace, add `acme-tc20503.example`.
2. In the EU workspace, add the same domain.
3. In the UK workspace, remove it. In the EU workspace, add it again. Look in Amazon's console, SES → Identities, in Europe (Frankfurt).
4. In the EU workspace, remove it.

Expected: Step 2 says "Another helpdesk already uses that domain". Step 3: it is added, and is in Frankfurt.

## TC-205-04 — In dark mode, with a screen reader
Type: Manual only

Preconditions: A verified workspace, with the app running locally or on a preview. A Mac with VoiceOver.

Steps:
1. In dark mode, add a domain. Look at the pills, the table and the buttons.
2. With VoiceOver on, go through the table, then click "Check now". Say "Verified" for the domain as in step 4 of TC-205-01.

Expected: Step 1: everything is easy to read. Step 2: VoiceOver reads each record's type, name, value and state, says "Checking", and
then that the domain is verified.
