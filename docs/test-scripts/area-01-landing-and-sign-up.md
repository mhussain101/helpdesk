# Area 1: Landing page and sign-up form
Release: R0 to R3b · Requirements: REQ-101 to REQ-111

What a visitor sees before they have a helpdesk: the landing page and the sign-up form, up to "Check your email". The same rows are
in the owner's test sheet, in the tab "Run – 01 Landing and sign-up", with the setup they start from.

- REQ-101 (TC-101, TC-102, TC-103): As a visitor, I want to see what ChatNow is so that I can create a helpdesk or sign in.
- REQ-102 (TC-104, TC-105, TC-106, TC-107, TC-108, TC-109): As a new owner, I want a clear sign-up page so that I know what I'm getting and what to fill in.
- REQ-103 (TC-110, TC-111, TC-112, TC-113, TC-184): As a new owner, I want to be told exactly what is wrong with the form so that I can fix it quickly.
- REQ-104 (TC-114, TC-115, TC-116, TC-117, TC-118, TC-119, TC-120, TC-121, TC-122, TC-123, TC-124, TC-125, TC-126): As a new owner, I want help with typing my work email so that the confirmation email reaches me.
- REQ-105 (TC-127, TC-128, TC-129, TC-130, TC-131, TC-132, TC-133): As a new owner, I want to be guided to a safe password so that nobody else can get into my helpdesk.
- REQ-106 (TC-134, TC-183, TC-135, TC-136, TC-137): As a new owner, I want to name my workspace so that my team and customers recognise it.
- REQ-107 (TC-138, TC-139, TC-140, TC-141, TC-142, TC-143, TC-144, TC-145, TC-146, TC-147, TC-148, TC-149, TC-150, TC-151): As a new owner, I want to choose my own subdomain and know straight away if I can have it so that my helpdesk has the address I want.
- REQ-108 (TC-152, TC-153, TC-154, TC-155, TC-156): As a new owner, I want my timezone chosen for me so that times in my helpdesk are right.
- REQ-109 (TC-157, TC-158, TC-159, TC-160, TC-161, TC-162): As a new owner, I want to choose where my data is stored so that I can meet my own data rules.
- REQ-110 (TC-163, TC-164, TC-165, TC-166, TC-167): As a new owner, I want to create my workspace with one press so that I can get started.
- REQ-111 (TC-168, TC-169, TC-170, TC-171, TC-172, TC-173, TC-174, TC-175, TC-176, TC-177, TC-178, TC-179, TC-180, TC-181, TC-182): As a new owner, I want to sign up on any device so that I can start wherever I am.

## TC-101 — The landing page looks right
Type: Playwright
Playwright: the landing page says what ChatNow is, and leads to sign-up and to sign-in

Preconditions: Window 1

Steps:
1. Go to https://chatnow.help
2. Read the page and the browser tab

Expected: On screen, in the middle of the page, from top to bottom:
- the ChatNow logo: a white speech bubble in a violet circle, then "ChatNow"
- the large title "ChatNow"
- in grey: "One shared inbox for every email, form and chat your customers send."
- side by side, a violet button "Create your helpdesk" in white letters, and a button "Sign in" with a violet outline and violet letters
Background: a very light violet-grey.
Browser tab: "ChatNow".

## TC-102 — "Create your helpdesk" opens the sign-up page
Type: Playwright
Playwright: the landing page says what ChatNow is, and leads to sign-up and to sign-in

Preconditions: Landing page is open

Steps:
1. Click "Create your helpdesk"

Expected: On screen: the title "Let's set up your helpdesk" with the sign-up form under it. The address is https://chatnow.help/sign-up.

## TC-103 — "Sign in" on the landing page asks which helpdesk is yours
Type: Playwright
Playwright: the landing page says what ChatNow is, and leads to sign-up and to sign-in

Preconditions: Landing page is open

Steps:
1. Click "Sign in"

Expected: On screen: the title "Sign in", a "Subdomain" field with ".chatnow.help" in grey inside its right-hand end, the link "Forgot your subdomain?", a violet "Continue" button and "New here? Create a helpdesk".
Not there: an "Email" or "Password" field.

## TC-104 — The violet panel on the left of the sign-up page
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: Browser window at least 1,000 pixels wide

Steps:
1. Go to https://chatnow.help/sign-up
2. Read the left side of the page

Expected: On screen: a deep violet panel fills the left side from top to bottom. In it:
- at the top, the logo in white
- in large white letters: "Every customer conversation in one place"
- three lines, each with a light violet tick in front:
"Email, web form and live chat in one shared inbox" (Email, web form and live chat in bold)
"Connects to your own product with webhooks" (webhooks in bold)
"Your data stored in the EU or UK" (in the EU or UK in bold)

## TC-105 — The sign-up form shows every field, with the right words
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: Sign-up page is open

Steps:
1. Read the right side of the page and the browser tab

Expected: On screen, from top to bottom:
- top right: "Already with us? Sign in", with "Sign in" in violet and underlined
- the large title "Let's set up your helpdesk", with no line of text under it
- a white card with these fields, each with its label above it: "Work email" (empty), "Password" (empty, with a grey empty circle and "At least 10 characters" under it), "Workspace name" ("Acme Support" in light grey), "Subdomain" ("acme" in light grey, and ".chatnow.help" at the right-hand end), "Timezone" and "Data region"
- under Data region, in grey: "Where your customers' conversations and your team's sign-in details are stored. You can't change this later."
- a wide violet button, "Create workspace"
Not there: the words "workspace address".
Browser tab: "Sign up · ChatNow".

## TC-106 — The sign-up page warns that this is a demo
Type: Playwright
Playwright: the sign-up page, and no other, warns that this is a demo environment

Preconditions: Sign-up page is open

Steps:
1. Look at the very top of the page

Expected: Message: "Demo environment, do not enter real customer data"
Where: centred in a white strip across the whole top of the page, above the violet panel. It has a small circle with an "i" in front and a thin grey line under it. The text is dark, not red or violet.

## TC-107 — The demo warning shows on no other page
Type: Playwright
Playwright: the sign-up page, and no other, warns that this is a demo environment

Preconditions: Window 1

Steps:
1. Go to https://chatnow.help
2. Click "Sign in"
3. Click "Forgot your subdomain?"

Expected: On each of the three pages there is no strip at the top and the words "Demo environment" don't show.

## TC-108 — Someone who already has a helpdesk can go from sign-up to sign-in
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: Sign-up page is open

Steps:
1. Click "Sign in" at the top right

Expected: On screen: the title "Sign in" and a "Subdomain" field with ".chatnow.help" at its right-hand end.

## TC-109 — Sign-up opened at a helpdesk's own address goes to ChatNow's sign-up page
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: A helpdesk you already have. If you have none, do this row after area 2

Steps:
1. Go to https://<its subdomain>.chatnow.help/sign-up

Expected: The address changes to https://chatnow.help/sign-up.
On screen: the title "Let's set up your helpdesk" and the empty form.

## TC-110 — An empty form shows a message under each empty field, all at once
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, freshly reloaded, from the UK or an EU country

Steps:
1. Fill in nothing
2. Click "Create workspace"

Expected: Messages, each in red just under its field, with a red circle and exclamation mark in front:
- Work email: "Enter a valid email address"
- Password: "Use at least 10 characters"
- Workspace name: "Enter your workspace name"
- Subdomain: "Use at least 3 characters"
These four fields have a thick red outline.
Stays the same: Timezone and Data region have no message, as they are already filled in. (If Data region was empty, it says "Choose a data region from the list".)
Not there: a box at the top with a list of errors.

## TC-111 — The cursor goes to the first field that is wrong
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, freshly reloaded

Steps:
1. Fill in nothing
2. Click "Create workspace" with the mouse
3. Without clicking anything, type abc

Expected: Step 2, on screen: the cursor blinks in "Work email", the first field with a message, which has a violet ring around it.
Step 3, on screen: the letters abc appear in "Work email", not in another field.

## TC-112 — Nothing you typed is lost when the form is refused
Type: Playwright
Playwright: a refused sign-up keeps everything typed, also when Enter sends it

Preconditions: Sign-up page, freshly reloaded

Steps:
1. Fill in the form, but type short as the password
2. In Timezone pick New York (under America)
3. Click "Create workspace"

Expected: Message: "Use at least 10 characters", in red under Password.
Stays the same: your email, 5 dots in Password, QA Signup, qa-signup, New York and the data region are all still there.

## TC-113 — A message goes away once its field is fixed
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, freshly reloaded

Steps:
1. Fill in the form, but type not-an-email as Work email
2. Click "Create workspace"
3. Replace not-an-email with your address, without pressing the button again

Expected: Step 2, message: "Enter a valid email address", in red under Work email.
Step 3, on screen: the red message and the red outline are gone, without pressing the button.

## TC-114 — Something that isn't an email address is refused
Type: Playwright
Playwright: sign-up refuses what isn't an email address, but never a likely typo

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Work email with not-an-email
2. Click "Create workspace"

Expected: Message: "Enter a valid email address"
Where: just under the "Work email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says not-an-email, and you are still on the sign-up page.

## TC-115 — An email address without its ending is refused
Type: Playwright
Playwright: sign-up refuses what isn't an email address, but never a likely typo

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Work email with priya@acme
2. Click "Create workspace"

Expected: Message: "Enter a valid email address"
Where: just under the "Work email" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says priya@acme.

## TC-116 — A space copied along with the email address doesn't get it refused
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, with the form filled in

Steps:
1. Click at the end of Work email and type one space
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: only "That subdomain is reserved", in red under Subdomain.
Not there: any message or red outline at Work email, as the address is right.

## TC-117 — The rest of a well-known email provider shows as you type
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@gm
2. Type a

Expected: Step 1, on screen: only what you typed.
Step 2, on screen: "il.com" shows in grey straight after priya@gma, inside the field, so that it reads priya@gmail.com.

## TC-118 — The Tab key fills in the grey text
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Work email says priya@gma, with "il.com" in grey

Steps:
1. Press Tab

Expected: On screen: the field says priya@gmail.com, all in dark letters. The cursor stays in Work email.

## TC-119 — The right arrow key fills in the grey text, and only the part that is certain
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@hot
2. Press the right arrow key

Expected: Step 1, on screen: "mail" shows in grey after priya@hot. No .com shows, as Hotmail can also end in .co.uk.
Step 2, on screen: the field says priya@hotmail, all in dark letters.

## TC-120 — The Escape key hides the grey text
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@gma
2. Press Escape
3. Type i

Expected: Step 2, on screen: the grey "il.com" goes. The field says priya@gma.
Step 3, on screen: "l.com" shows in grey after priya@gmai.

## TC-121 — The grey text only shows while the cursor is at the end
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@gma
2. Click just before the @ and type x
3. Click at the end of the field

Expected: Step 2, on screen: the grey text goes, and the field says priyax@gma.
Step 3, on screen: "il.com" shows in grey again.

## TC-122 — A typing mistake in a well-known provider is pointed out
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@gmail.con

Expected: Message: "Did you mean gmail.com?"
Where: in small grey letters just under the field, with "gmail.com" in violet and underlined. The field has no red outline: this is a tip, not an error.

## TC-123 — Clicking the tip fixes the address
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: "Did you mean gmail.com?" shows (TC-122)

Steps:
1. Click "gmail.com" in the tip

Expected: On screen: the field says priya@gmail.com, the tip is gone, and the cursor is in the field.
Stays the same: the part before the @, priya.

## TC-124 — Two mistakes in a longer provider's name are pointed out too
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. Clear Work email and type priya@hotmial.con

Expected: Message: "Did you mean hotmail.com?", in small grey letters under the field, with "hotmail.com" in violet and underlined.

## TC-125 — Company addresses and correct providers get no tip
Type: Playwright
Playwright: the email field finishes a provider's domain and offers to fix a typo

Preconditions: Sign-up page is open

Steps:
1. In Work email, type each of these in turn, clearing the field each time: priya@acme.com, priya@hey.com, priya@msn.com, priya@skype.com, priya@gmail.com, priya@hotmail.co.uk, priya@northwind.example

Expected: On screen, once each address is finished: no grey text after it, and no "Did you mean" tip under the field.

## TC-126 — The tip never stops you from signing up
Type: Playwright
Playwright: sign-up refuses what isn't an email address, but never a likely typo

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Work email with priya@gmail.con
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: only "That subdomain is reserved", in red under Subdomain.
Stays the same: Work email still says priya@gmail.con, with the grey tip "Did you mean gmail.com?" under it and no red outline.

## TC-127 — The password rule ticks itself as you type
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: Sign-up page, freshly reloaded

Steps:
1. Look under "Password"
2. Type nine-char
3. Add ! so that it is 10 characters long

Expected: Step 1, on screen: "At least 10 characters" in grey, with an empty circle in front.
Step 2, on screen: from the first letter, the same words are red, with a red X in front.
Step 3, on screen: they turn green, with a green tick in front.
The password itself shows as dots the whole time.

## TC-128 — A password of 9 characters is refused
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace the password with nine-char
2. Click "Create workspace"

Expected: Message: "Use at least 10 characters"
Where: just under the "Password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is also red, with a red X.
Stays the same: 9 dots are still in the field.

## TC-129 — A password doesn't need capitals, numbers or symbols
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace the password with vqkzmwrtpxjh
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: On screen: the rule "At least 10 characters" is green with a tick.
Message: only "That subdomain is reserved", in red under Subdomain.
Not there: any message under Password.

## TC-130 — A password known from a data breach is refused
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace the password with password1234
2. Click "Create workspace"

Expected: Message: "This password has appeared in a data breach. Choose a different password"
Where: just under the "Password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: under the message, the rule "At least 10 characters" is green with a tick, as the password is long enough.
Stays the same: 12 dots are still in the field, and you are still on the sign-up page.

## TC-131 — The breach message is the same for an email that already has a helpdesk, so nobody can find out who has one
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: An email address that already has a helpdesk. If you have none, do this row after TC-163, with that address

Steps:
1. Fill in the form with that email address and the subdomain qa-signup-2
2. Replace the password with password1234
3. Click "Create workspace"

Expected: Message: "This password has appeared in a data breach. Choose a different password", in red under Password.
Not there: anything that says the email address is already in use.

## TC-132 — A password of 128 characters, the longest allowed, is accepted
Type: Playwright
Playwright: sign-up lists the password rule, ticks it once met, and refuses a short or leaked password

Preconditions: Sign-up page, with the form filled in

Steps:
1. Copy this 128-character text and paste it as the password: aaaaaaaaaabbbbbbbbbbccccccccccddddddddddeeeeeeeeeeffffffffffgggggggggghhhhhhhhhhiiiiiiiiiijjjjjjjjjjkkkkkkkkkkllllllllllmmmmmmmm
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: only "That subdomain is reserved", in red under Subdomain.
Not there: any message under Password.

## TC-133 — A password that is too long is refused with a message anyone can understand
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, with the form filled in

Steps:
1. Copy this 129-character text and paste it as the password: aaaaaaaaaabbbbbbbbbbccccccccccddddddddddeeeeeeeeeeffffffffffgggggggggghhhhhhhhhhiiiiiiiiiijjjjjjjjjjkkkkkkkkkkllllllllllmmmmmmmmm
2. Click "Create workspace"

Expected: Message: "Use 128 characters or fewer"
Where: just under the "Password" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Not there: computer wording such as "Too big: expected string to have <=128 characters".

## TC-134 — A name of 1 or 2 characters is refused
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Workspace name with A
2. Click "Create workspace"
3. Replace it with Ab
4. Click "Create workspace"

Expected: Message, both times: "Use at least 3 characters"
Where: just under the "Workspace name" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the field still says A, then Ab.

## TC-183 — A name of 3 characters, the shortest allowed, is accepted
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Workspace name with Abc
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: only "That subdomain is reserved", in red under Subdomain.
Not there: any message under Workspace name.

## TC-135 — A name of only spaces is refused
Type: Playwright
Playwright: a workspace name can't be only spaces or over 60 characters

Preconditions: Sign-up page, with the form filled in

Steps:
1. Clear Workspace name and press the space bar 5 times
2. Click "Create workspace"

Expected: Message: "Enter your workspace name"
Where: just under the "Workspace name" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.

## TC-136 — A name of 60 characters, the longest allowed, is accepted
Type: Playwright
Playwright: a workspace name can't be only spaces or over 60 characters

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Workspace name with this 60-character text: Northwind Customer Support for Europe, the Middle East and A
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: only "That subdomain is reserved", in red under Subdomain.
Not there: any message under Workspace name.

## TC-137 — A name of 61 characters is refused
Type: Playwright
Playwright: a workspace name can't be only spaces or over 60 characters

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Workspace name with this 61-character text: Northwind Customer Support for Europe, the Middle East and Af
2. Click "Create workspace"

Expected: Message: "Use 60 characters or fewer"
Where: just under the "Workspace name" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: the whole name is still in the field.

## TC-138 — The subdomain fills itself in from the workspace name
Type: Playwright
Playwright: the subdomain follows the workspace name until it is edited

Preconditions: Sign-up page, freshly reloaded

Steps:
1. In Workspace name type Northwind Help Team

Expected: On screen: Subdomain fills in with northwind-help-team as you type, in bold, with ".chatnow.help" after it.

## TC-139 — Accents and symbols in the name are left out of the subdomain
Type: Playwright
Playwright: the subdomain follows the workspace name until it is edited

Preconditions: Sign-up page, freshly reloaded

Steps:
1. In Workspace name type Café Zürich & Co.

Expected: On screen: Subdomain says cafe-zurich-co.

## TC-140 — A long name is cut to a subdomain of 30 characters
Type: Playwright
Playwright: the subdomain follows the workspace name until it is edited

Preconditions: Sign-up page, freshly reloaded

Steps:
1. In Workspace name type A very long workspace name that goes on and on

Expected: On screen: Subdomain says a-very-long-workspace-name-tha, which is 30 characters. Under it, no message about the length.

## TC-141 — A subdomain you typed yourself is not overwritten by the name
Type: Playwright
Playwright: the subdomain follows the workspace name until it is edited

Preconditions: Sign-up page, freshly reloaded

Steps:
1. In Workspace name type Northwind
2. Replace the subdomain with qa-signup
3. Replace Workspace name with Northwind Help

Expected: Step 3, on screen: Subdomain still says qa-signup.

## TC-142 — A free subdomain is shown as available
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: Sign-up page is open

Steps:
1. Replace the subdomain with qa-signup
2. Wait a second

Expected: On screen, without pressing a button:
- on the same line as the label "Subdomain", at the right, a rounded label "Available" in dark green with a tick, a pale green background and a thin green outline
- just under the field, in small letters: "qa-signup.chatnow.help is available", with the address in bold

## TC-143 — A subdomain of 2 characters is refused
Type: Playwright
Playwright: each subdomain rule has its own message, shown while typing

Preconditions: Sign-up page is open

Steps:
1. Replace the subdomain with ab

Expected: Message: "Use at least 3 characters"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front, without pressing a button. The field has a thick red outline.
Not there: the "Available" label.

## TC-144 — A subdomain of 30 characters, the longest allowed, is accepted
Type: Playwright
Playwright: the sign-up page shows the violet panel beside the form on a desktop and above it on a phone, with an Available pill

Preconditions: Sign-up page is open

Steps:
1. Replace the subdomain with abcdefghijklmnopqrstuvwxyz1234
2. Wait a second

Expected: On screen: the green "Available" label at the right of "Subdomain", and under the field "abcdefghijklmnopqrstuvwxyz1234.chatnow.help is available", with the address in bold.
The text in the field may be cut off before ".chatnow.help", but never runs under it.

## TC-145 — A subdomain of 31 characters is refused
Type: Playwright
Playwright: each subdomain rule has its own message, shown while typing

Preconditions: Sign-up page is open

Steps:
1. Replace the subdomain with abcdefghijklmnopqrstuvwxyz12345

Expected: Message: "Use 30 characters or fewer"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Not there: the "Available" label.

## TC-146 — Capitals, spaces, underscores and accents are refused
Type: Playwright
Playwright: each subdomain rule has its own message, shown while typing

Preconditions: Sign-up page is open

Steps:
1. Type each of these as the subdomain, clearing the field each time: Acme, my shop, my_shop, café

Expected: Message, for each one: "Use only lowercase letters, numbers and hyphens"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Stays the same: what you typed isn't changed for you.

## TC-147 — A hyphen at the start or end is refused
Type: Playwright
Playwright: each subdomain rule has its own message, shown while typing

Preconditions: Sign-up page is open

Steps:
1. Replace the subdomain with -acme
2. Replace it with acme-

Expected: Message, for each one: "Don't start or end with a hyphen"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.

## TC-148 — The words ChatNow keeps for itself are refused
Type: Playwright
Playwright: each subdomain rule has its own message, shown while typing

Preconditions: Sign-up page is open

Steps:
1. Type each of these as the subdomain, clearing the field each time: admin, api, app, dev, help, mail, preview, staging, status, support, www

Expected: Message, for each of the 11 words: "That subdomain is reserved"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
Not there: an "Available" or "Taken" label.

## TC-149 — A subdomain that someone already has is shown as taken
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: The subdomain of a helpdesk that already exists. If you have none, do this row after TC-163, with qa-signup

Steps:
1. Replace the subdomain with that one
2. Wait a second

Expected: Message: "That subdomain is taken"
Where: just under the "Subdomain" field, in red, with a red circle and exclamation mark in front. The field has a thick red outline.
On screen: at the right of the label "Subdomain", a rounded label "Taken" in dark red with an X, a pale red background and a thin red outline.

## TC-150 — You are told when someone takes your subdomain while you fill in the form
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: Two windows: Window 1, and Window 2 in another browser. A new address, such as you+a2@yourdomain.com

Steps:
1. In Window 1, fill in the form with the subdomain qa-race. Wait for "Available" and leave it
2. In Window 2, fill in the sign-up form with the new address and the same subdomain qa-race, and click "Create workspace"
3. In Window 1, click "Create workspace"

Expected: Step 2, on screen: the title "Check your email".
Step 3, message: "That subdomain is taken", in red under the "Subdomain" field, which has a thick red outline.
Step 3, on screen: the red "Taken" label replaces the green "Available" one.
Stays the same: your email, the dots in Password, the workspace name, timezone and data region.

## TC-151 — The cursor goes to the taken subdomain, so you can change it straight away
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: Straight after TC-150, in Window 1

Steps:
1. Without clicking anything, type 2
2. Wait a second

Expected: Step 1, on screen: a 2 appears in "Subdomain", which has a violet ring around it.
Step 2, on screen: the red message goes, and the green "Available" label shows with the new address under the field.

## TC-152 — Your own timezone is already chosen
Type: Playwright
Playwright: sign-up pre-selects the browser's timezone, from a list grouped by region

Preconditions: Sign-up page, freshly reloaded

Steps:
1. Look at "Timezone"

Expected: On screen: your computer's timezone, as the nearest listed city and its difference from UTC. In the UK in winter: "London (UTC+00:00)". In summer: "London (UTC+01:00)".

## TC-153 — The list of timezones is easy to search through
Type: Playwright
Playwright: sign-up pre-selects the browser's timezone, from a list grouped by region

Preconditions: Sign-up page is open

Steps:
1. Open the Timezone list and scroll through it

Expected: On screen: cities in groups with these headings, A to Z: Africa, America, Antarctica, Arctic, Asia, Atlantic, Australia, Europe, Indian, Pacific. In each group the cities are A to Z, each with its difference from UTC, such as "New York (UTC-05:00)".
Names have spaces, not underscores.
Not there: UTC or GMT as a choice of its own.

## TC-154 — A timezone you pick yourself is kept when the form is refused
Type: Playwright
Playwright: a refused sign-up keeps everything typed, also when Enter sends it

Preconditions: Sign-up page, with the form filled in

Steps:
1. In Timezone pick New York, under America
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: "That subdomain is reserved", in red under Subdomain.
Stays the same: Timezone still says "New York (UTC-05:00)" (UTC-04:00 in summer).

## TC-155 — A browser that hides your timezone still gets the right one
Type: Playwright
Playwright: when the browser says only UTC, sign-up pre-selects the internet address's timezone, else leaves Timezone blank

Preconditions: Firefox. In its address bar open about:config and set privacy.resistFingerprinting to true. No VPN

Steps:
1. In Firefox, go to https://chatnow.help/sign-up
2. Look at Timezone
3. Afterwards, set privacy.resistFingerprinting back to false

Expected: On screen: the timezone of the place your internet connection is in, such as "London (UTC+00:00)".
Not there: UTC.

## TC-156 — Safari's older city names work too
Type: Manual only
By hand because: Only Safari still uses the older city names.

Preconditions: A Mac. In System Settings, General, Date & Time, turn off "Set time zone automatically" and set the time zone to Kolkata, India. Then restart Safari

Steps:
1. In Safari, open the sign-up page and look at Timezone
2. Fill in the form, with the subdomain support, and click "Create workspace"
3. Afterwards, set the Mac's time zone back

Expected: Step 1, on screen: "Kolkata (UTC+05:30)" or "Calcutta (UTC+05:30)". Either is right.
Step 2, message: only "That subdomain is reserved", in red under Subdomain. There is no message under Timezone.

## TC-157 — The data regions on offer and the explanation
Type: Playwright
Playwright: sign-up pre-selects the data region from the visitor's country, else asks for one, and the one chosen is where the workspace's database is made

Preconditions: Sign-up page is open

Steps:
1. Open the "Data region" list
2. Pick each region in turn

Expected: Step 1, on screen: "EU (Frankfurt)" and "UK (London)". A greyed-out "Choose a data region" may show above them, which can't be picked.
Step 2, on screen: the field shows the region you picked. Under it, in grey: "Where your customers' conversations and your team's sign-in details are stored. You can't change this later."

## TC-158 — Someone in the UK finds the UK region chosen
Type: Manual only
By hand because: Only a real connection shows which country Vercel says it is in. The browser test of TC-157 makes the country up.

Preconditions: An internet connection in the UK, without a VPN

Steps:
1. Open the sign-up page in a new private window
2. Look at Data region

Expected: On screen: "UK (London)".

## TC-159 — Someone in an EU country finds the EU region chosen
Type: Manual only
By hand because: Only a real connection shows which country Vercel says it is in. The browser test of TC-157 makes the country up.

Preconditions: A VPN set to an EU country, such as Germany

Steps:
1. Open the sign-up page in a new private window
2. Look at Data region

Expected: On screen: "EU (Frankfurt)", even though your computer's timezone hasn't changed.

## TC-160 — Someone outside the UK and EU has to choose
Type: Manual only
By hand because: Only a real connection shows which country Vercel says it is in. The browser test of TC-157 makes the country up.

Preconditions: A VPN set to a country such as the United States

Steps:
1. Open the sign-up page in a new private window
2. Look at Data region

Expected: On screen: "Choose a data region". No region is chosen for you.

## TC-161 — You can't sign up without choosing a region
Type: Playwright
Playwright: sign-up pre-selects the data region from the visitor's country, else asks for one, and the one chosen is where the workspace's database is made

Preconditions: Straight after TC-160, with the VPN still on

Steps:
1. Fill in the form, but leave Data region as it is
2. Click "Create workspace"
3. Pick "UK (London)"

Expected: Step 2, message: "Choose a data region from the list"
Step 2, where: just under "Data region", in red, with a red circle and exclamation mark in front, in place of the grey explanation. The field has a thick red outline.
Step 3, on screen: the red message goes and the grey explanation comes back.

## TC-162 — The region you picked is kept when the form is refused
Type: Playwright
Playwright: a refused sign-up keeps everything typed, also when Enter sends it

Preconditions: Sign-up page, with the form filled in

Steps:
1. In Data region pick the one that wasn't chosen for you
2. Replace the subdomain with support
3. Click "Create workspace"

Expected: Message: "That subdomain is reserved", in red under Subdomain.
Stays the same: Data region still shows the region you picked.

## TC-163 — A double click on "Create workspace" creates one workspace and sends one email
Type: Playwright
Playwright: a double click creates one workspace and sends one email, and going back shows an empty form

Preconditions: Window 1, sign-up page freshly reloaded

Steps:
1. Fill in the form, but type the whole email address in capitals
2. Double-click "Create workspace"
3. Wait 2 minutes, then check your inbox and spam folder

Expected: Step 2, on screen: the button turns grey and its words change to "Creating workspace", with no spinner. This can be quick. Then the title "Check your email" shows.
Step 3, email: exactly one from ChatNow, with the subject "Confirm your email address". Don't open its link yet: area 2 needs it.

## TC-164 — The page after signing up says what to do next
Type: Playwright
Playwright: a double click creates one workspace and sends one email, and going back shows an empty form

Preconditions: Straight after TC-163

Steps:
1. Read the page

Expected: On screen, from top to bottom:
- the ChatNow logo and the large title "Check your email", centred
- in a white card: "We sent a link to", then your email address in bold, in full
- in grey: "The link works for 24 hours."
- a button "Send the email again", grey for the first minute, with "You can send it again in … seconds." counting down under it
- a button "Change email address" with a violet outline
- "Need help? Email support@chatnow.help", with the address as a link
- the link "Sign out"

## TC-165 — An email address typed in capitals is stored in small letters
Type: Playwright
Playwright: a double click creates one workspace and sends one email, and going back shows an empty form

Preconditions: TC-163 done, with the address typed in capitals

Steps:
1. Look at the address on "Check your email"

Expected: On screen: your address in small letters only.

## TC-166 — Your subdomain is kept for you before you confirm your email
Type: Playwright
Playwright: the owner chooses their subdomain and sees it in the inbox

Preconditions: TC-163 done, and its email link not opened yet. Another browser, or a new private window

Steps:
1. In the other window, go to https://chatnow.help/sign-up
2. Type qa-signup as the subdomain and wait a second

Expected: Message: "That subdomain is taken", in red under the "Subdomain" field.
On screen: the red "Taken" label with an X, at the right of the label "Subdomain".

## TC-167 — Going back after signing up shows an empty form, so your password isn't left on screen
Type: Playwright
Playwright: a double click creates one workspace and sends one email, and going back shows an empty form

Preconditions: "Check your email" is open in Window 1

Steps:
1. Click the browser's Back button

Expected: On screen: the sign-up page. Work email, Password, Workspace name and Subdomain are empty.
Not there: dots in Password, or any red message.

## TC-168 — The landing page fits a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: A phone in light mode

Steps:
1. On the phone, go to https://chatnow.help

Expected: On screen: the logo, the title "ChatNow", the grey sentence over two or three lines, and the buttons "Create your helpdesk" and "Sign in", side by side or one above the other. All of it is centred.
Nothing is cut off, and the page doesn't move sideways.

## TC-169 — The sign-up page fits a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: A phone in light mode

Steps:
1. On the phone, tap "Create your helpdesk"
2. Scroll slowly to the bottom

Expected: On screen, from top to bottom:
- the strip "Demo environment, do not enter real customer data", over one or two lines
- the logo on the left and "Already with us? Sign in" on the right, on one line
- the title "Let's set up your helpdesk", centred
- the deep violet panel as a card with rounded corners, with its headline and three ticked lines
- the white card with the form and the wide violet "Create workspace" button
Nothing is cut off, and the page doesn't move sideways.

## TC-170 — The sign-up page works with the phone on its side
Type: Manual only
By hand because: A real phone, turned on its side.

Preconditions: TC-169 done

Steps:
1. Turn the phone on its side
2. Scroll to the bottom

Expected: On screen: the same parts, all readable. On a large phone the violet panel may move to the left of the form.
Nothing is cut off or overlaps, and the page doesn't move sideways.

## TC-171 — The fields are easy to fill in on a phone
Type: Manual only
By hand because: A real phone's keyboard and zoom.

Preconditions: Sign-up page is open on the phone

Steps:
1. Tap each field in turn, from Work email to Subdomain
2. In Password, type 10 characters

Expected: Step 1, on screen: the page doesn't zoom in when you tap a field.
At Work email, the keyboard has an @ key and doesn't start with a capital letter.
At Subdomain, the keyboard doesn't start with a capital letter.
Step 2, on screen: the letters turn into dots. Under the field, "At least 10 characters" is red with an X until the 10th character, then green with a tick. You can read it without zooming in.

## TC-172 — A long subdomain stays readable on a phone
Type: Manual only
By hand because: How it looks on a real phone.

Preconditions: Sign-up page is open on the phone

Steps:
1. In Workspace name type Northwind Customer Support EU
2. Look at Subdomain

Expected: On screen: the subdomain is cut off before ".chatnow.help", which stays inside the field. The two never overlap.
Under the field, in full, over one or two lines: "northwind-customer-support-eu.chatnow.help is available".
The green "Available" label shows at the right of "Subdomain".

## TC-173 — The email help works on a phone
Type: Manual only
By hand because: A real phone's keyboard, and a finger.

Preconditions: Sign-up page is open on the phone

Steps:
1. In Work email type qa@gma
2. Carry on typing until it says qa@gmail.con
3. Tap "gmail.com" under the field

Expected: Step 1, on screen: "il.com" in grey straight after your text, on the same line and not on top of it.
Step 2, on screen: "Did you mean gmail.com?" under the field, with "gmail.com" in violet and underlined.
Step 3, on screen: the field says qa@gmail.com and the tip is gone. It was easy to tap at the first try.

## TC-174 — The timezone is easy to pick on a phone
Type: Manual only
By hand because: A real phone's own list.

Preconditions: Sign-up page is open on the phone

Steps:
1. Look at Timezone
2. Tap it and scroll through the list
3. Pick Paris, under Europe

Expected: Step 1, on screen: the phone's own timezone.
Step 2, on screen: the phone's own list, with headings such as Africa and Europe.
Step 3, on screen: "Paris (UTC+01:00)" (UTC+02:00 in summer).

## TC-175 — You can sign up from start to finish on a phone
Type: Manual only
By hand because: A real phone, and a real email.

Preconditions: A new address, such as you+a3@yourdomain.com

Steps:
1. On the phone, fill in the form with the new address and the subdomain qa-phone
2. Tap "Create workspace"
3. Open the email on the phone and tap "Confirm your email address"

Expected: Step 2, on screen: the title "Check your email", with your address in bold.
Step 3, on screen: the title "Set up your helpdesk". Its address starts with https://qa-phone.chatnow.help/ (your phone may shorten this). Keep it for area 3.

## TC-176 — The landing page looks right in dark mode
Type: Playwright
Playwright: the landing page and sign-up follow the device's dark mode

Preconditions: Computer or phone switched to dark mode

Steps:
1. Go to https://chatnow.help

Expected: On screen: an almost black background, the title in nearly white and the sentence in light grey. The logo's circle is light violet. "Create your helpdesk" is violet with white letters; "Sign in" has a light violet outline and letters.
Not there: any white or light-coloured box.

## TC-177 — The sign-up page looks right in dark mode
Type: Playwright
Playwright: the landing page and sign-up follow the device's dark mode

Preconditions: Computer and phone switched to dark mode

Steps:
1. On the computer, go to https://chatnow.help/sign-up
2. Type qa-dark as the subdomain and wait a second
3. Open the same page on the phone and scroll to the bottom

Expected: Step 1, on screen: the strip at the top is dark with light text. The left panel is the same deep violet as in light mode. The right side is almost black, with a slightly lighter dark card that has a thin edge. Labels are nearly white, and the fields are dark with a thin grey edge.
Step 2, on screen: the "Available" label is light green on dark green.
Step 3, on screen: the same colours, with the violet panel as a card above the form.
All text is easy to read, and nothing is left white.

## TC-178 — You can move through the form with the keyboard only
Type: Playwright
Playwright: the keyboard alone goes through the sign-up form in order

Preconditions: A computer. Sign-up page, freshly reloaded. In Safari, first turn on Settings, Advanced, "Press Tab to highlight each item on a webpage"

Steps:
1. Press Tab again and again until you reach "Create workspace"

Expected: On screen: a clear violet outline moves in this order: "Sign in", Work email, Password, Workspace name, Subdomain, Timezone, Data region, "Create workspace". Only one thing has the outline at a time.

## TC-179 — The Enter key sends the form
Type: Playwright
Playwright: a refused sign-up keeps everything typed, also when Enter sends it

Preconditions: Sign-up page, with the form filled in and support as the subdomain

Steps:
1. Click in Workspace name
2. Press Enter

Expected: Message: "That subdomain is reserved", in red under Subdomain, the same as after clicking "Create workspace".

## TC-180 — A blind person hears whether the subdomain is free
Type: Manual only
By hand because: Only a screen reader shows what is read out.

Preconditions: A Mac with VoiceOver on (press Cmd + F5; the same keys turn it off). Sign-up page is open

Steps:
1. In Subdomain type ab
2. Carry on typing until it says abc-qa-voice

Expected: Step 1, you hear: "Use at least 3 characters".
Step 2, you hear, soon after you stop typing: "abc-qa-voice.chatnow.help is available".
Both come by themselves, without leaving the field.

## TC-181 — A blind person hears whether the password is long enough
Type: Manual only
By hand because: Only a screen reader shows what is read out.

Preconditions: VoiceOver on. Sign-up page is open

Steps:
1. Move to Password with Tab
2. Type 10 characters

Expected: Step 1, you hear: the label "Password" and "At least 10 characters (not yet)".
Step 2, you hear at the 10th character: "At least 10 characters (done)".

## TC-182 — A blind person hears the email help
Type: Manual only
By hand because: Only a screen reader shows what is read out.

Preconditions: VoiceOver on. Sign-up page is open

Steps:
1. In Work email type qa@gma
2. Press Tab
3. Delete the last letter and type n, so that it says qa@gmail.con
4. Press Tab

Expected: Step 1, you hear: "qa@gmail.com suggested. Press Tab to accept."
Step 2, on screen: the field says qa@gmail.com.
Step 3, you hear: "Did you mean gmail.com?"
Step 4, you hear: "gmail.com, button". It can be pressed with the space bar.

## TC-184 — A message stays away when you put back what was refused, until you try again
Type: Playwright
Playwright: a refused sign-up puts the cursor in the first bad field, and each message goes once its field is changed

Preconditions: Sign-up page, with the form filled in

Steps:
1. Replace Workspace name with Ab
2. Click "Create workspace"
3. Type c at the end of Workspace name, then delete it again
4. Click "Create workspace"

Expected: Steps 2 and 4, message: "Use at least 3 characters", in red under "Workspace name".
Step 3, goes away with the first letter and stays away: the message and the red outline.
