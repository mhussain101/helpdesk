# Customers

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Customer records

- Email is required and unique within a workspace, ignoring case; name is required too, at most 100 characters. The same
  email in two workspaces is two people. [§1d]
- A business has records of whoever writes in, so staff always give a customer's name: in New customer, on the
  customer's page, and for a new customer in New ticket and Change customer. Empty: "Enter a name" in the first two,
  "Enter the customer's name" in the others. Customers saved before then without one show by email, and need a name the
  next time their page is saved. [§1d]
- **A customer name past 101 characters** is refused with "Use 100 characters or fewer": the round number stays. [§1k]
- The customer page shows name, email and an optional phone, all editable, then their tickets, newest first: by when
  they were created, Solved ones too. Changing to another customer's email is refused: "Another customer has that
  email". Merging comes later. [§1d]
- **Login**, under Phone, says "Has a login since 26 Dec 2026", in the workspace's time zone, or "No login", and can't be edited; the
  ticket's customer panel says the same. A sign-up whose link isn't opened yet is no login. [#168, #482]
- The customer's page lists all their tickets, and their chats from Release 6 (WS-08). [§3 Slice 2]
- A Customers list in the navigation, sorted by name. Customers can't be deleted until Release 10. [§1d]
- A **New customer** button in the Customers list header opens a form: email (required, unique as above), name
  (required, at most 100 characters) and phone (optional). A used email is refused with "Another customer has that
  email" and a link to that customer. After adding, their customer page opens. [§1d]
- The customer page also shows **Created** and **Updated** times. Customers and staff are kept apart: no "user type".
  [§1e]
- On the customer page the email address opens a small menu: "Send email" (a `mailto:` link) and "Copy email address".
  Not on the ticket page's customer panel. [§1f]
- **Phone numbers**, for staff and customers alike: a country dropdown on the left, the number on the right, checked
  against that country's format. Error: "Enter a valid phone number". The country pre-selected is the one the visitor's
  IP address comes from, or United Kingdom when unknown. The dropdown shows the country's flag and code (🇬🇧 +44), never
  its name; the list it opens names them, "United Kingdom (+44)". A saved number shows beside it without the code, "020
  7946 0000"; where no dropdown is beside it, as in a ticket's customer panel, it keeps it: "+44 20 7946 0000". [§1j]
- **A customer's page lists the tickets they are CC'd on**, in the same list, each marked "CC". [§1l]

- **Changing the email address of a customer who has a login** ends that login, and staff are told before saving:
  [`later/portal.md`](later/portal.md). [owner, 1 Jan 2027, #168] The password, the sessions and the links go in the same step as the change; the
  customer and every ticket stay, and nobody is emailed. [#487] The same address in other capitals is no change. [#487, decision 487.1]

## Who may write in

- Anyone can email or use the web form, and an unknown sender becomes a new customer. Suspending a customer (§1e) is the
  only block. Access modes (TEN-05) and allow and block lists (EML-05) wait for Release 7. [§1k] From 3c a business can
  keep portal sign-up to people who are already its customers: [`later/portal.md`](later/portal.md). (owner, 1 Jan 2027,
  #168)

## Ask for details

- Customers who write in by email never see "One more thing", so an agent can ask. The button is on the customer's page
  and in the ticket's customer panel. "Once" means until the details are saved, so a mail scanner that opens the link
  can't use it up. [§1k, §1l]
- It is there, for any agent, when no phone number is saved and the address is known to be theirs: they have opened a
  web form link, or we have received an email from it, or (from 3c) they have a login. A customer a staff member typed
  in, who has never written, gets no button. [§1k]
- **What it sends**: an email from the business with one button. The link works for 7 days, once. The form asks only for
  what is missing: the phone number, plus the name when the saved one is just the start of their email address. It never
  shows saved details. [§1k]
- **Limits**: one ask per customer every 7 days. It counts towards the 100 emails a day and is never sent to a suspended
  customer. [§1k]
- **"Ask for details": the phone number is required** on the form. A customer who would rather not ignores the email.
  [§1l]
- Replying to an "ask for details" email makes an ordinary new ticket. [§1l]
- **Ask for details, for staff**: the button "Ask for details", "Sending email" while busy. Its help: "Emails Tom a link
  to add their phone number." *("their", not "his", after the first word of the saved name)*; when the name is missing
  too, "Emails tom@example.com a link to add their name and phone number." After sending, in the button's place for 7
  days: "Asked for details on 26 Dec 2026". Errors: "The email couldn't be sent. Try again.", "Today's limit of 100
  emails is used up. Try again tomorrow." [§1l]
- **Ask for details, the email**: subject "Acme Support would like your phone number"; body "So that Acme Support can
  reach you if an email doesn't, please add your phone number:". When the name is missing too: subject "Acme Support
  would like your details"; body "So that Acme Support knows who you are and can reach you if an email doesn't, please
  add your name and phone number:". Then the button "Add my details" and "The link works for 7 days. If you'd rather
  not, ignore this email." [§1l]
- **Ask for details, the form**: title "Your details"; "Acme Support asked for these, so they can reach you about your
  requests."; the fields "Your name" (only when it is missing) and "Phone number", with the help "In case our emails
  don't reach you, we'll call or message you instead."; the button "Save details", "Saving" while busy. Errors: "Enter
  your name", "Use 100 characters or fewer", "Enter a phone number", "Enter a valid phone number". After saving: title
  "Details saved"; "Thanks. Acme Support has your details." A used or old link: title "This link no longer works"; "Your
  details were saved already, or the link is more than 7 days old." [§1l]
- **Ask for details, decided before building**: the link still works for a customer suspended since it was sent, and
  nothing tells them they are. It stops working once a staff member changes the customer's email address, as someone
  else may have the old mailbox; the new address can be asked once an email comes from it or it opens a web form link.
  [§1l]
