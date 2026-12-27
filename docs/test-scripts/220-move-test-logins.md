# #220 Today's test logins move into their workspaces' databases
Release: R3 · Requirements: baseline §1m (Today's test logins), ADR-0010

A one-off script, run by the owner on production straight after the batch, moves every verified login from before #215 into its
own workspace's database: `docs/runbooks/220-move-test-logins.md`. Nothing on screen changes, so there is no Playwright test.

The integration tests (`scripts/move-test-logins/`) cover the rest: both regions, a workspace with no database yet, an unfinished
sign-up, a lockout, the settings, an old subdomain, "Forgot your subdomain?", a second run, a run that fails part way and a
database that can't be reached.

## TC-220-01 — The move runs on production and its counts are equal
Type: Manual only

Preconditions: Owner only. The batch with #220 is on production, and the guide `docs/runbooks/220-move-test-logins.md` is
followed up to its part 2.

Steps:
1. Run the guide's command.
2. Run the same command again.

Expected: Step 1 prints a table in which "Old tables" and "Moved" are the same number in every row, then "Moved. The counts are
the same on both sides." Step 2 prints the same numbers and the same line.

## TC-220-02 — A UK test workspace is as it was
Type: Manual only

Preconditions: TC-220-01 has passed. A test workspace in the UK (London), made and verified before the batch, with at least one
ticket, and its owner's email and password.

Steps:
1. In a private window, open https://<subdomain>.chatnow.help/sign-in and sign in with the old password.
2. In the inbox, open a ticket you wrote on before the batch.
3. Open Settings, Workspace, then Settings, Email.
4. Open "Your recent sign-ins" from the avatar menu.

Expected: Step 1 opens the inbox with its tickets. In step 2 your name is on what you wrote, and is the assignee if you were.
Step 3 shows the name, timezone, sender name and "Powered by" switch as they were. Step 4 shows the sign-in you just made,
above the ones from before the batch.

## TC-220-03 — An EU test workspace is as it was
Type: Manual only

Preconditions: As TC-220-02, with a test workspace in the EU (Frankfurt).

Steps:
1. In a private window, open https://<subdomain>.chatnow.help/sign-in and sign in with the old password.
2. In the inbox, open a ticket you wrote on before the batch.
3. Open "Your recent sign-ins" from the avatar menu.
4. In a new private window, open https://chatnow.help/forgot-subdomain, enter the same email address and send it.

Expected: Step 1 opens the inbox with its tickets. In step 2 your name is on what you wrote. Step 3 shows the sign-in you just
made, above the ones from before the batch. After step 4 an email arrives that names the workspace's subdomain.
