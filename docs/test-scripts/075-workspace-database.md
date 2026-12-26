# #75 Each workspace gets its own database
Release: R2 · Requirements: TEN-02, ADR-0002, baseline §1d (data separation and region)

Every workspace's customers, tickets, messages and history will live in a Postgres database of its own. Nothing
changes on screen. Verifying the email makes the workspace's database, in the data region chosen on
sign-up (#94), and records it in the accounts
database's `workspace_database` table (the workspace directory). A workspace from before this ticket gets its database
the first time its owner opens the inbox. An unfinished sign-up never has one. If the database can't be made at
verification, the email still counts as verified and opening the inbox tries again.

On Vercel the databases are in the data region's Neon project, made with `CREATE DATABASE`, named
`ws_` and 32 letters and digits. A preview's are on that preview's own Neon branch, never production's. Each holds
one row in `workspace_identity` naming its workspace, and the app refuses a database that names another. Every
deployment migrates every workspace database before it goes live, and a failure stops the deployment. Locally each
workspace database is a folder in `.data/workspaces`, or in `.data/workspaces-uk` for a UK workspace.

The integration tests cover the rest: verifying twice or twice at once, a failed provision followed by first use, two
workspaces reaching only their own database, a database that missed a deploy being migrated on first use (or refused
when its migration fails), and the deploy naming a database it couldn't migrate.

To look in Neon: the logins and the workspace directory are in the accounts project (London, #184; until that move is
done, in the Frankfurt project), an EU workspace's database is in the Frankfurt project. In each, open Branches and pick
`main` for production or the preview's branch (`preview/<git branch>`). A branch's Databases tab lists every database.
Its SQL Editor runs queries on the database chosen at its top: `neondb` in the accounts project, or a `ws_…` one.

## TC-75-01 — A new owner can sign up, verify, sign out and sign back in, on one new workspace database
Type: Playwright
Playwright: a new owner can sign up, verify, sign out and sign back in

Preconditions: Running the app locally (`npm run dev`), signed out. Any fresh address. (The Playwright test is
TC-0-01's, which also checks the folders as below.)

Steps:
1. Note the folders in `.data/workspaces` and `.data/workspaces-uk` (there may be none yet).
2. Sign up with the address. Don't open the link yet.
3. Check both folders.
4. Open the link from `.data/emails`, and go through "Set up your helpdesk" to the inbox.
5. Check both folders.
6. Sign out, sign in again and open the inbox. Check both folders.

Expected: Step 3 shows the same folders as step 1. Step 5 shows one new folder, named `ws_…`, in
`.data/workspaces-uk` if Data region was UK (London), else in `.data/workspaces`. Step 6 shows the same
folders as step 5.

## TC-75-02 — Verifying the email makes one database, on the preview's own Neon branch
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview. A fresh address you can read,
e.g. qa+r{N}-tc7502@<test mailbox>. Workspace name and address qa-r{N}-tc7502.

Steps:
1. On the preview, sign up with the address, with "EU (Frankfurt)" as the data region. Don't open the email yet.
2. In Neon's accounts project, open the preview's branch. In its SQL Editor, on `neondb`, run
   `select o.slug, d.* from organization o left join workspace_database d on d.workspace_id = o.id where o.slug = 'qa-r{N}-tc7502';`
3. Open the "Confirm your email address" email and click its link.
4. Run the query from step 2 again.
5. Open the Frankfurt project, choose its branch with the same name, and open its Databases tab.
6. In that branch's SQL Editor, choose the `ws_…` database from step 4 and run `select * from workspace_identity;`
7. Sign out of the preview, sign in again, then run the query from step 2 again.
8. In the Frankfurt project, open the `main` branch's Databases tab.

Expected: Step 2 shows one row with an empty `region` and `database_name`. Step 3 opens the inbox. Step 4 shows
`region` `eu` and a `database_name` starting `ws_`. Step 5 lists that database. Step 6 shows one row whose
`workspace_id` is the same as in step 4. Step 7 shows the same row as step 4. Step 8 doesn't list that database.

## TC-75-03 — A workspace from before this ticket gets its database when its owner opens the inbox
Type: Manual only

Preconditions: Owner only, with access to the accounts Neon project. The PR's Vercel preview, and the email and password of an
owner whose workspace was verified before this PR (the preview's branch holds a copy of production's accounts).

Steps:
1. In Neon's accounts project, on the preview's branch, on `neondb`, run
   `select o.slug, d.* from organization o left join workspace_database d on d.workspace_id = o.id where o.slug = '<their workspace address>';`
2. On the preview, sign in as that owner, and go through "Set up your helpdesk" (#77) to the inbox.
3. Run the query from step 1 again.

Expected: Step 1 shows an empty `region` and `database_name`. Step 2 ends in the inbox as before. Step 3 shows `region`
`eu` and a `database_name` starting `ws_`.

## TC-75-04 — Each deployment migrates every workspace database
Type: Manual only

Preconditions: Owner only, with access to the Vercel project. The PR's preview has been deployed at least once after
TC-75-02.

Steps:
1. In Vercel, open the preview deployment's build logs.
2. Find the lines from the database migrations, near the top.

Expected: Step 2 shows "Accounts database migrations applied." and "Workspace database migrations applied to N
workspace(s).", where N is the number of rows in the branch's `workspace_database` table, and no line saying a
workspace database could not be migrated.
