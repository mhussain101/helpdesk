# #94 Choose your data region at sign-up
Release: R2 · Requirements: baseline §1d (data separation and region), ADR-0002

Sign-up ends with **Data region**, a menu of "EU (Frankfurt)" and "UK (London)" and nothing else, with "Where your
customers' conversations are stored. You can't change this later." under it. A browser whose own timezone is
Europe/London starts on UK, any other on EU, whatever is picked as the workspace's Timezone. Verifying the email makes
the workspace's database there, and no screen shows or changes it afterwards. Workspaces from before this ticket are EU.
The sign-up panel says "Your data stored **in the EU or UK**" (TC-50-01).

On Vercel, UK databases are in the London Neon project, reached with `UK_DATABASE_URL`; a preview's are on its own
branch there, as in Frankfurt. EU databases are in the Frankfurt project, reached with `EU_DATABASE_URL` (#184). A
deployment without either setting, or with the UK one pointing at Frankfurt's server, stops while building, so data never
goes to the other region instead. The logins and the workspace directory are in a third project, the accounts project
(London; until the move in #184 is done, they are in the Frankfurt project). Locally a UK workspace is a folder in `.data/workspaces-uk`.

The integration tests cover the rest: any other region is refused with "Choose a data region from the list" and
creates nothing; a sign-up with an email that already has an account keeps its region when changed to a new address;
a missing UK connection makes nothing in EU, and stops the deployment.

## TC-94-01 — Sign-up pre-selects the data region, and the one chosen is where the database is made
Type: Playwright
Playwright: sign-up pre-selects the data region from the browser's timezone, and the one chosen is where the workspace's database is made

Preconditions: Running the app locally (`npm run dev`), signed out. A computer whose timezone you can change (on a Mac,
System Settings → General → Date & Time, "Set time zone automatically" off). Two fresh addresses, A with a typo and B.

Steps:
1. Set the computer's time zone to London, open sign-up in a new browser window, and look at Data region. Pick another
   Timezone on the form.
2. Set the computer's time zone to Berlin, quit and reopen the browser, open sign-up and open the Data region menu.
3. Pick "UK (London)", fill in address A, a password and a workspace name, type "support" as the subdomain, and click
   "Create workspace".
4. Change the subdomain to qa-r{N}-tc9401 and click "Create workspace".
5. Click "Change email address", enter B and click "Save and send email".
6. Note the folders in `.data/workspaces` and `.data/workspaces-uk`, open B's link from `.data/emails`, go through "Set
   up your helpdesk" to the inbox, and look at the folders again.

Expected: Step 1 shows "UK (London)", which stays when the Timezone changes. Step 2 shows "EU (Frankfurt)" selected, the
menu lists only "EU (Frankfurt)" and "UK (London)", and under it is "Where your customers' conversations are stored. You
can't change this later." Step 3 shows "That subdomain is reserved" and Data region still says "UK (London)". Steps 4 and
5 show "Check your email". Step 6 shows one new `ws_…` folder in `.data/workspaces-uk` and none in `.data/workspaces`.
Afterwards set the time zone back.

## TC-94-02 — On a preview, a UK workspace's database is on the preview's own London branch
Type: Manual only

Preconditions: Owner only, with access to the Neon projects. The PR's Vercel preview. A fresh address you can read, e.g.
qa+r{N}-tc9402@<test mailbox>.

Steps:
1. On the preview, sign up with the address, subdomain qa-r{N}-tc9402 and "UK (London)" as the data region. Open the
   emailed link and go through "Set up your helpdesk" to the inbox.
2. In Neon, open the accounts project, choose the preview's branch (`preview/<git branch>`) and, in its SQL Editor on
   `neondb`, run
   `select o.slug, o.data_region, d.region, d.database_name from organization o join workspace_database d on d.workspace_id = o.id where o.slug = 'qa-r{N}-tc9402';`
3. Open the Frankfurt project, choose its branch with the same name, and open its Databases tab.
4. Open the London project, choose its branch with the same name, and open its Databases tab.
5. In the London project, open the `main` branch's Databases tab.

Expected: Step 1 ends in the inbox. Step 2 shows one row with `uk` twice and a `database_name` starting `ws_`. Step 3
doesn't list that database. Step 4 lists it. Step 5 doesn't.

## TC-94-03 — A workspace from before this ticket still opens, in EU
Type: Manual only

Preconditions: Owner only, with access to the accounts Neon project. The PR's Vercel preview, and the email and password
of an owner whose workspace was made before this PR (the preview's branch holds a copy of production's accounts).

Steps:
1. On the preview, sign in as that owner and open the inbox.
2. In Neon, on the preview's branch in the accounts project, run TC-94-02's query on `neondb` with their subdomain.

Expected: Step 1 opens the inbox with its tickets as before. Step 2 shows one row with `eu` twice.
