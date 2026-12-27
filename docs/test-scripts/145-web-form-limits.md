# #145 Bot check and limits on the web form
Release: R3 · Requirements: WEB-01, baseline §1k

The web form is protected from bots and floods: a box to tick, checked on the server; at most 10 sends a minute from one
internet address, to all the forms of one data region's workspaces (#219); at most 3 confirm emails to one address in 24 hours; at most 200 confirm emails and receipts together a
day for a workspace, counted from midnight UTC, apart from its 100 replies; and a hidden field that only a bot fills in.
Past an email limit the sender sees the usual page, the request is held, and its email never goes. Cloudflare's own box is
on the live site only; on a preview a plain "I'm not a robot" box stands in for it.

The integration tests cover the rules: every answer Cloudflare can give, and Cloudflare out of reach; the live site without
its keys letting nothing through; each limit at its edge, starting again on time, for sends at the same moment and for the
daily job; receipts counting towards the 200, past which a ticket is still made; and replies unaffected.

## TC-145-01 — Bots and floods are turned away, and nothing typed is lost
Type: Playwright
Playwright: the web form turns away bots and floods, and keeps what was typed

Preconditions: A verified account at qa+r{N}-tc14501@<test mailbox> with workspace name and subdomain qa-r{N}-tc14501. An
address you can read, qa+r{N}-tc14501c@<test mailbox>, for the customer. On a preview, sign out and do every step in that
same browser. Emails arrive only if mail.chatnow.help is set up in Resend for the preview; without it, steps 2 and 3 show the
"Our email isn't working right now" page instead, and only steps 1 and 4 can be checked there. By hand the made-up token,
the hidden field and Cloudflare being out of reach can't be brought about: only the browser test checks those.

Steps:
1. Signed out, open the workspace's page and click "Contact us". Fill in every field, with the customer's address, and
   click "Send request" without ticking "I'm not a robot".
2. Tick "I'm not a robot" and click "Send request". Check the customer's mailbox.
3. Send three more requests with the same address, one after another. Check the mailbox again.
4. Wait a minute. Then send requests as fast as you can, all within one minute, until one is refused (the 11th): use a
   made-up address ending @example.com, and paste the fields.
5. Wait a minute, tick "I'm not a robot" and click "Send request" again.

Expected: Step 1 shows "Tick the box to show you're not a robot" under the box, and everything typed is still there. Step 2
shows "Check your email to send your request", and one confirm email arrives. Step 3: all three show the same page as step
2, but only two more emails arrive, three in all. Step 4: at the top of the card, in red, "There are too many people
trying to send us a message from your location. Try again in a minute."; it is in view, and everything typed is still there.
Step 5 shows "Check your email to send your request".

## TC-145-02 — Cloudflare's real box on the live site
Type: Manual only

Preconditions: https://chatnow.help, once #145 is live and its two Turnstile keys are set in Vercel for Production. A
verified workspace there, an address you can read, a computer and a phone.

Steps:
1. On the computer, signed out, open the workspace's page and click "Contact us". Look above "Send request".
2. Fill in the form, wait for the box to tick itself (or tick it), and click "Send request".
3. Do the same on the phone, in light and in dark mode.
4. Turn on an ad blocker that blocks challenges.cloudflare.com, or block that address in the browser's developer tools.
   Open the form again, fill it in and click "Send request". Then unblock it and click "Send request" again until the box
   is back and ticked.

Expected: Step 1 shows Cloudflare's box, as wide as the fields, not "I'm not a robot". Step 2 shows "Check your email to send
your request", and the email arrives. Step 3: the box fits the card, nothing scrolls sideways, and it follows light and dark.
Step 4: with it blocked, "We couldn't check you're not a robot. Try again in a moment." at the top of the card, with
everything typed still there; once unblocked the box comes back with no reload and the request is sent.

## TC-145-03 — The stand-in box and the messages on a phone, and by keyboard
Type: Manual only

Preconditions: A verified workspace on a preview, and a window about 375 px wide or a phone.

Steps:
1. Open the web form in light and in dark mode. Click "Send request" with the box not ticked.
2. On a computer, press Tab from First name to the end. Press Space on the box.

Expected: The box and its label are easy to read and tap, its message is red under it, and nothing scrolls sideways. Tab goes
from Message to "I'm not a robot" to "Send request", each with a violet ring, with no invisible stop between them; Space
ticks the box.
