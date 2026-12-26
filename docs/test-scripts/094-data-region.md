# #94 Choose your data region at sign-up
Release: R2 · Requirements: baseline §1d (data separation and region) and §1m (the menu, one list of regions), ADR-0002, ADR-0010

Sign-up ends with **Data region**, a menu of "EU (Frankfurt)" and "UK (London)", with "Where your customers'
conversations and your team's sign-in details are stored. You can't change this later." under it. The visitor's
country, which Vercel tells from their internet address, decides what it starts on (#213): UK for the United Kingdom,
the Isle of Man, Jersey, Guernsey and Gibraltar; EU for the 27 EU countries, Iceland, Liechtenstein, Norway and
Switzerland. From anywhere else, or when the country isn't known (always so when the app runs locally), it starts on
"Choose a data region" and the person must pick. The browser's timezone has no say. Verifying the email makes the
workspace's database in the region chosen, and no screen changes it afterwards. Workspaces from before #94 are EU. The
sign-up panel says "Your data stored **in the EU or UK**" (TC-50-01).

On Vercel, UK databases are in the London Neon project, reached with `UK_DATABASE_URL`; a preview's are on its own
branch there, as in Frankfurt. A deployment without that setting, or with it pointing at Frankfurt's server, stops
while building, so UK data never goes to the EU instead. Locally a UK workspace is a folder in `.data/workspaces-uk`.

The integration tests cover the rest: any other region is refused with "Choose a data region from the list" and
creates nothing; a sign-up with an email that already has an unfinished one keeps its region when changed to a new address;
a missing UK connection makes nothing in EU, and stops the deployment. They also cover every country on the two lists, a
third region added to the list of regions, and that no other source file names a region.

## TC-94-01 — Sign-up pre-selects the data region for the visitor's country, else asks for one, and the one chosen is where the database is made
Type: Playwright
Playwright: sign-up pre-selects the data region from the visitor's country, else asks for one, and the one chosen is where the workspace's database is made

Preconditions: Running the app locally (`npm run dev`), signed out. A Terminal window: locally nothing tells the app
your country, so step 1 sends it the way Vercel does. Two fresh addresses, A with a typo and B.

Steps:
1. In Terminal, run `curl -s -H "x-vercel-ip-country: IM" http://localhost:3000/sign-up | grep -oE 'selected="">[^<]*(London|Frankfurt)[^<]*'`
   (IM is the Isle of Man), then the same with `NO` (Norway) in place of `IM`.
2. Open http://localhost:3000/sign-up in the browser and open the Data region menu.
3. Fill in address A, a password, a workspace name and the subdomain qa-r{N}-tc9401, leave Data region as it is, and
   click "Create workspace".
4. Pick "UK (London)", change the subdomain to "support" and click "Create workspace".
5. Change the subdomain back to qa-r{N}-tc9401 and click "Create workspace".
6. Click "Change email address", enter B and click "Save and send email".
7. Note the folders in `.data/workspaces` and `.data/workspaces-uk`, open B's link from `.data/emails`, go through "Set
   up your helpdesk" to the inbox, and look at the folders again.

Expected: Step 1 prints "UK (London)" for IM and "EU (Frankfurt)" for NO, each after `selected="">`. Step 2 shows
"Choose a data region" selected, whatever your computer's time zone, then "EU (Frankfurt)" and "UK (London)" and nothing
else, and under the menu "Where your customers' conversations and your team's sign-in details are stored. You can't
change this later." Step 3 shows "Choose a data region from the list" under the menu. Step 4 shows "That subdomain is
reserved" and Data region still says "UK (London)". Steps 5 and 6 show "Check your email". Step 7 shows one new `ws_…`
folder in `.data/workspaces-uk` and none in `.data/workspaces`.

## TC-94-02 — On a preview, a UK workspace's database is on the preview's own London branch
Type: Manual only

Preconditions: Owner only, with access to both Neon projects. The PR's Vercel preview. A fresh address you can read, e.g.
qa+r{N}-tc9402@<test mailbox>.

Steps:
1. On the preview, sign up with the address, subdomain qa-r{N}-tc9402 and "UK (London)" as the data region. Open the
   emailed link and go through "Set up your helpdesk" to the inbox.
2. In Neon, open the Frankfurt project, choose the preview's branch (`preview/<git branch>`) and, in its SQL Editor on
   `neondb`, run
   `select o.slug, o.data_region, d.region, d.database_name from workspace o join workspace_database d on d.workspace_id = o.id where o.slug = 'qa-r{N}-tc9402';`
3. Open that branch's Databases tab.
4. Open the London project, choose its branch with the same name, and open its Databases tab.
5. In the London project, open the `main` branch's Databases tab.

Expected: Step 1 ends in the inbox. Step 2 shows one row with `uk` twice and a `database_name` starting `ws_`. Step 3
doesn't list that database. Step 4 lists it. Step 5 doesn't.

## TC-94-03 — A workspace from before this ticket still opens, in EU
Type: Manual only

Preconditions: Owner only, with access to the Frankfurt Neon project. The PR's Vercel preview, and the email and password
of an owner whose workspace was made before this PR (the preview's branch holds a copy of production's accounts). Not before #220 has moved the logins from before #215: until then they can't
sign in.

Steps:
1. On the preview, sign in as that owner and open the inbox.
2. In Neon, on the preview's Frankfurt branch, run TC-94-02's query on `neondb` with their subdomain.

Expected: Step 1 opens the inbox with its tickets as before. Step 2 shows one row with `eu` twice.

## TC-94-04 — From a real UK and a real EU connection, the menu starts on that region
Type: Manual only

Preconditions: The PR's Vercel preview (or https://chatnow.help in a release run). A connection in the UK and one in an
EU country, and one in neither, such as the United States: your own, and a VPN for the others.

Steps:
1. From the UK connection, open sign-up in a new private window and look at Data region.
2. Switch to the EU connection and open sign-up in a new private window.
3. Switch to the third connection, open sign-up in a new private window, and open the Data region menu.
4. Pick "UK (London)", then "EU (Frankfurt)".

Expected: Step 1 shows "UK (London)" selected and step 2 "EU (Frankfurt)", though your computer's time zone never changed.
Step 3 shows "Choose a data region" selected, then "EU (Frankfurt)" and "UK (London)". Step 4 selects each as you pick it.
