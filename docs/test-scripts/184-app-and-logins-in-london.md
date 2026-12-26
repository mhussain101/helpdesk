# #184 The app and the logins move to London
Release: R3 · Requirements: baseline §1l (the app and the logins run in London), ADR-0009

The app runs in London (`lhr1`) for every workspace, and the accounts database (logins, sessions, workspaces, sign-in
history, the map from workspace to database) is copied from Frankfurt to a London Neon project of its own. Workspace
databases don't move: UK ones stay in London, EU ones in Frankfurt. The owner does the move once, on production, by
following `docs/runbooks/184-move-to-london.md`.

No Playwright test: nothing a browser test can see changes. The integration tests cover the copy between two databases
(every table row for row, counts, a second run refused, all or nothing, the next sign-in after it, both regions'
workspaces opening) and the settings (without the Frankfurt connection a deployment stops, so EU data never goes to
London).

## TC-184-01 — The app runs in London
Type: Manual only

Preconditions: The preview, or production. On a preview, a browser signed in to Vercel (without it a preview shows Vercel's
own sign-in, not the app).

Steps:
1. In the browser, open its developer tools on the Network tab, then open the app's /api/cron/daily-cleanup page. It says
   only "Unauthorized".
2. In the Network tab, click daily-cleanup and find `x-vercel-id` under Response Headers. (On production,
   `curl -sI https://chatnow.help/api/cron/daily-cleanup` in a terminal shows it too.)

Expected: The header's second part, between the first and second `::`, is `lhr1`, e.g. `lhr1::lhr1::abcde-…`. (Before this
ticket it was `fra1`. The first part depends on where you are.)

## TC-184-02 — The copy's counts match, and a second run is refused
Type: Manual only

Preconditions: Owner only, once, on production: steps 1 and 2 of the guide are done.

Steps:
1. Run the copy (the guide's step 3).
2. Run it again.

Expected: Step 1 lists 20 tables, each with the same number in the Frankfurt and London columns, then "Copied. Every table
has the same number of rows on both sides." Step 2 says "Not copied: The database to copy into already has logins. Nothing
was changed."

## TC-184-03 — After the move, an owner from before it signs in with the same password
Type: Manual only

Preconditions: The guide's step 5 is done. The email, password and subdomain of an owner who signed in before the move and
whose workspace has tickets. A private window.

Steps:
1. Open sign-in, and sign in as that owner.
2. Open a ticket from the inbox.
3. Open the avatar menu and click "Your recent sign-ins".

Expected: Step 1 opens their inbox with its tickets. Step 2 shows the ticket's messages. Step 3 lists today's sign-in at
the top and their sign-ins from before the move under it.

## TC-184-04 — A UK and an EU workspace from before the move both open
Type: Manual only

Preconditions: The preview, or production after the guide's step 5. The owners' sign-ins of one workspace with Data region
"UK (London)" and one with "EU (Frankfurt)", both from before the move (Settings, Workspace shows it). Two private windows.

Steps:
1. In one window, sign in to the UK workspace and open a ticket.
2. In the other, sign in to the EU workspace and open a ticket.

Expected: Both open, each with its own tickets.

## TC-184-05 — A new sign-up's workspace database is made in the region chosen
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The preview, or production after the guide's step 5. Two fresh
addresses you can read, qa+r{N}-tc18405e@<test mailbox> and qa+r{N}-tc18405u@<test mailbox>. Two private windows.

Steps:
1. Sign up with the first address, subdomain qa-r{N}-tc18405e and Data region "EU (Frankfurt)". Open the emailed link and go
   through "Set up your helpdesk" to the inbox.
2. In the other window do the same with the second address, subdomain qa-r{N}-tc18405u and "UK (London)".
3. In Neon, open the accounts project (before the move, the Frankfurt project). On the branch `main` for production, or
   `preview/<git branch>` for a preview, open the SQL Editor and run on `neondb`
   `select o.slug, d.region, d.database_name from organization o join workspace_database d on d.workspace_id = o.id where o.slug like 'qa-r{N}-tc18405%';`
4. Open the Databases tab of the branch with that name in the Frankfurt project, then in the London (UK) project.

Expected: Steps 1 and 2 end in the inbox. Step 3 shows two rows, `eu` for tc18405e and `uk` for tc18405u. Step 4: the
Frankfurt project lists the first one's `database_name` and not the second's; the London (UK) project the reverse.
