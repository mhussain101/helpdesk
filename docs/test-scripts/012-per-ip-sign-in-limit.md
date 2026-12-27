# #12 Per-IP sign-in limit
Release: R1 · Requirements: baseline §1a (lockout: per-IP limit)

One IP address may make at most 20 failed sign-ins (wrong email or password) in 15 minutes, counted from its first
failure. The 21st sign-in from it, even with the right password, is refused with "That's too many tries for now. Try
again in 15 minutes." until those 15 minutes pass. A success doesn't restart the count, and refused attempts aren't
counted. Other IP addresses are unaffected. One count covers every workspace in a data region, and each region has its own
(#219). The integration tests cover the 15-minute window, the count surviving a
success and Better Auth's own sign-in address.

## TC-12-01 — Twenty failed sign-ins from one IP refuse the next, but not other addresses
Type: Playwright
Playwright: twenty failed sign-ins from one IP address refuse the next, but not other addresses

Preconditions: A verified account, e.g. a fresh sign-up with qa+r{N}-tc1201@<test mailbox> and workspace name
qa-r{N}-tc1201. A private window, signed out. A phone with Wi-Fi turned off, so it signs in over mobile data from
another IP address. Run this case last: it blocks sign-in from your own network for 15 minutes.

Steps:
1. In the private window, open sign-in and enter an address that has no account, e.g. qa+r{N}-nobody@<test
   mailbox>, with a wrong password. Click "Sign in". Do this 20 times.
2. Enter the verified account's address and its right password and click "Sign in".
3. On the phone, open sign-in and sign in with the verified account's address and right password.
4. 15 minutes after step 1's first attempt, repeat step 2 in the private window.

Expected: Each attempt in step 1 says "Email or password is wrong". Step 2 says "That's too many tries for now. Try
again in 15 minutes." and stays on sign-in. Step 3 opens the inbox. Step 4 opens the inbox.
