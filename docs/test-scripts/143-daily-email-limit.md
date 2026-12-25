# #143 At most 100 reply emails a day
Release: R3 · Requirements: EML-03, baseline §1k

A workspace can email its customers at most 100 public replies a day from its built-in address. The count starts again at
midnight UTC, whatever the workspace's timezone, so changing the timezone can't start it early. A reply past the limit is saved with its status but not sent, and its line says so,
with **Send again**, which works once the day has turned. While the limit is used up, the reply box warns before you write.

The integration tests cover the rules: the 100th is sent and the 101st isn't; the count starts again at midnight
UTC; Send again says the same until then; replies that failed, internal notes and replies
to the sample customer don't count; replies sent at the same moment can't pass 100 together.

## TC-143-01 — The 101st reply of a day is saved but not sent
Type: Playwright
Playwright: the 100th reply of a day is emailed, and the next is saved but not sent, with a warning under the box

Preconditions: A verified account at qa+r{N}-tc14301@<test mailbox> with workspace name and subdomain qa-r{N}-tc14301. An
address you can read, qa+r{N}-tc14301c@<test mailbox>, for the customer; it gets 100 emails. Replies must really be
emailed: on a preview made before mail.chatnow.help is set up in Resend every reply says "Not sent" and none counts, so
the limit can't be reached there. By hand this takes about 15 minutes; the browser test sends all 100 on every run.

Steps:
1. Sign in. Create a ticket for the customer's address (Customer name Tom Baker) with Subject `Where is my parcel` and
   any message.
2. Send 99 short replies, one after another. Look under the reply box.
3. Send one more, the 100th. Look at its last line and under the reply box.
4. Send `One too many`. Look at its last line, then check the customer's mailbox.
5. Click "Send again" on it.
6. Click "Internal note" and look under the box.
7. Open the ticket "SAMPLE: Unable to sign in after a password reset" and look under the reply box.

Expected: Step 2 shows "Emailed to <the customer's address>" with an envelope. Step 3: the reply says "Emailed to <the
customer's address>"; under the box, in red with an alert icon, "Today's limit of 100 emails is used up. Your reply is
saved, and you can send it again tomorrow." in place of "Emailed to …". Step 4: the reply is added, and its line says "Not
sent: today's limit of 100 emails is used up · Send again" in red; it isn't in the mailbox. Step 5: the line says the
same again, and still nothing arrives. Step 6: the warning goes. Step 7 shows only "Replies to the sample customer aren't
emailed."

## TC-143-02 — The next day, Send again works
Type: Manual only

Preconditions: The ticket from TC-143-01, after the next midnight UTC (00:00 in London in winter, 01:00 in summer).

Steps:
1. Sign in and open the ticket. Look under the reply box.
2. Click "Send again" on `One too many`. Check the customer's mailbox.

Expected: Step 1 shows "Emailed to <the customer's address>" with no warning. Step 2: the line says "Sending", then
"Emailed to <the customer's address>", and the reply arrives once.

## TC-143-03 — The limit's words on a phone, and in dark mode
Type: Manual only

Preconditions: The ticket from TC-143-01, on the day the limit was used up.

Steps:
1. Look at the last reply's line and the warning under the box in light and dark mode, and in a window about 375 px wide.

Expected: Both are easy to read and wrap onto more lines, "Send again" stays easy to tap, and nothing is cut off or
scrolls sideways.
