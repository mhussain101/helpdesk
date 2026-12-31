# #153 Settings: the Email page
Release: R3 · Requirements: baseline §1k

**Email** joins the Settings menu. It shows the helpdesk's own address with **Copy**, and how many of the day's 100 reply
emails are used. **Sender name** is the name customers see on the confirm email, the receipt and every reply, and the
name those emails are signed with. The switch **Show "Powered by ChatNow" on emails** takes that line off the three
emails; the customer pages always keep it. "Save changes" saves the two together.

Until the owner types a sender name of their own it is "<workspace name> Support" and follows the workspace's name, even
when the page was saved with it untouched. Renaming the workspace then asks first (TC-1217).

The integration tests cover the rules: 1 to 60 characters, tidied; a pre-filled name always saves, however long; a
refused save changes nothing; the count is the limit's own, from midnight UTC; the name and the switch on all three
emails; and that a staff member who isn't the owner can neither see nor save the page.

## TC-153-01 — The owner copies the address, and changes the sender name and the switch
Type: Playwright
Playwright: the owner copies the helpdesk's address, and changes the sender name and the switch that emails to customers use

Preconditions: A verified account at qa+r{N}-tc15301@<test mailbox>, with workspace name and subdomain qa-r{N}-tc15301,
whose first name is shown below as "<you>". A second address you can read, qa+r{N}-tc15301c@<test mailbox>, for the
customer. A computer browser about 1280 px wide.

Steps:
1. Sign in. Click the cog at the bottom of the rail, then "Email".
2. Click "Copy", and paste into any text box. Look at the button again after 2 seconds.
3. Press Tab until the switch has the focus ring, then press Space. Reload the page.
4. Click the switch. Empty Sender name and click "Save changes". Then type 61 letters and click "Save changes".
5. Type `qa-r{N} Customer Care` as Sender name and click "Save changes". Reload the page.
6. In the inbox, create a ticket for the customer's address (Customer name Tom Baker) with Subject `Where is my parcel`
   and any message, and reply `It's on its way.` Open the email in the customer's mailbox.
7. Open your subdomain's address with /contact at the end. Look at the bottom of the page.
8. Open Settings, Workspace. Type `qa-r{N} Renamed` as Workspace name and click "Save changes". Click "Email".
9. Make the window about 375 px wide.

Expected: Step 1 shows Email highlighted in the menu; the address qa-r{N}-tc15301@mail.chatnow.help with "Email sent to
this address becomes a ticket, and your replies come from it."; Sender name with "qa-r{N}-tc15301 Support" and "The name
customers see on your emails."; the switch on, with a tick and "· On"; and "You can email customers 100 times a day. 0
used today." Step 2: the button says "Copied", with a tick, then "Copy" again; what you paste is exactly the address.
Step 3: the switch says "· Off"; after the reload it is on again. Step 4 shows "Enter a sender name", which
goes with its red outline when you type, then "Use 60 characters or fewer", and the switch stays off. Step 5: that message
goes when you type, and "Changes saved" shows; after the reload the name is there and the
switch is off. Step 6: the email is from "qa-r{N} Customer Care", ends "<you>" and "qa-r{N} Customer Care", and has no
"Powered by ChatNow". Step 7 still shows "Powered by ChatNow". Step 8 saves without a question, and Sender name is still
"qa-r{N} Customer Care"; the page says "1 used today." Step 9 shows the page by itself, with a "Settings" link at the top
and a full-width "Save changes", and nothing scrolls sideways.

## TC-153-02 — The confirm email and the receipt
Type: Manual only

Preconditions: The account from TC-153-01, with its own sender name and the switch off. The customer's mailbox.

Steps:
1. Open your subdomain's address with /contact at the end, in a private window. Send a request from the customer's
   address. Open the email that arrives and click "Send my request".
2. Open the second email that arrives.
3. In Settings, Email, turn the switch on and click "Save changes". Send another request the same way.

Expected: Step 1: the email is from "qa-r{N} Customer Care", with the subject "Confirm your request to qa-r{N} Customer
Care", and has no "Powered by ChatNow". Step 2: the receipt is from the same name, signed with it, and has no such line
either. Step 3: both new emails end with "Powered by ChatNow".

## TC-153-03 — On a real phone, in dark mode and with a screen reader
Type: Manual only

Preconditions: The account from TC-153-01. An iPhone with Safari, and a Mac with VoiceOver.

Steps:
1. On the iPhone, open Settings, Email. Tap "Copy" and paste into Notes. Tap the switch, and tap Sender name.
2. Do the same with the phone in dark mode.
3. On the Mac with VoiceOver on, go to the switch and press Space. Go to "Copy" and press Space.

Expected: Step 1: the address is pasted; the switch is easy to tap; tapping the field doesn't zoom the page in, and
nothing is cut off. Step 2: all text is easy to read, and the switch is as clear on as off. Step 3: VoiceOver says the
switch's words, that it is a switch, and whether it is on or off; after Copy it says "Copied".
