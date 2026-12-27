# #75 Each workspace gets its own database
Release: R2 · Requirements: TEN-02, ADR-0002, baseline §1d (data separation and region)

Every workspace's customers, tickets, messages and history will live in a Postgres database of its own. Nothing
changes on screen. Verifying the email makes the workspace's database, in the data region chosen on
sign-up (#94), and records its name in the main
database's `workspace` table (the workspace list, #218). An unfinished sign-up never has one. If the database can't
be made at verification, the sign-up stays unfinished and opening the link again tries again (#215, see 215).

On Vercel the databases are in their data region's Neon project, Frankfurt or London, made with `CREATE DATABASE`, named
`ws_` and 32 letters and digits. A preview's are on that preview's own Neon branch, never production's. Each holds
one row in `workspace_identity` naming its workspace, and the app refuses a database that names another. Every
deployment migrates every workspace database before it goes live, and a failure stops the deployment. Locally each
workspace database is a folder in `.data/workspaces`, or in `.data/workspaces-uk` for a UK workspace.

The integration tests cover the rest: verifying twice or twice at once, a failed provision followed by a second try, two
workspaces reaching only their own database, a database that missed a deploy being migrated on first use (or refused
when its migration fails), and the deploy naming a database it couldn't migrate.

To look in Neon: open the Neon project (`helpdesk-main` for the workspace list, Frankfurt or London for a region) → Branches, and pick `main` for production or the preview's branch
(`preview/<git branch>`). Its Databases tab lists every database. Its SQL Editor runs queries on the database chosen
at its top: the project's first database (`neondb`, unless the project uses another name), or a `ws_…` one.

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
2. In Neon, open the project `helpdesk-main` and the preview's branch. In its SQL Editor, on `neondb`, run
   `select * from workspace where subdomain = 'qa-r{N}-tc7502';`
3. Open the "Confirm your email address" email and click its link.
4. Run the query from step 2 again.
5. Open the Frankfurt project, the preview's branch there, and its Databases tab.
6. In the SQL Editor, choose the `ws_…` database from step 4 and run `select * from workspace_identity;`
7. Sign out of the preview, sign in again, then run the query from step 2 again.
8. Open the Frankfurt project's `main` branch and its Databases tab.

Expected: Step 2 shows one row with `data_region` `eu` and an empty `database_name`. Step 3 opens the inbox. Step 4 shows
the same row with a `database_name` starting `ws_`. Step 5 lists that database. Step 6 shows one row whose
`workspace_id` is the `id` in step 4. Step 7 shows the same row as step 4. Step 8 doesn't list that database.

## TC-75-04 — Each deployment migrates every workspace database
Type: Manual only

Preconditions: Owner only, with access to the Vercel project. The PR's preview has been deployed at least once after
TC-75-02.

Steps:
1. In Vercel, open the preview deployment's build logs.
2. Find the lines from the database migrations, near the top.

Expected: Step 2 shows "Main database migrations applied.", "EU (Frankfurt) region database migrations applied.", "UK (London) region
database migrations applied." and "Workspace database migrations applied to N workspace(s).", where N is the number of rows with a `database_name` in the `workspace` table of `helpdesk-main`'s branch, and no line saying a
workspace database could not be migrated.
