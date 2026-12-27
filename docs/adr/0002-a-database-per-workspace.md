# A database per workspace, in the region chosen at sign-up

*Amended 26 Dec 2026: the app and the accounts database run in London, not Frankfurt ([ADR 0009](0009-the-app-and-logins-run-in-london.md)), and email goes through Amazon in the workspace's own region, not Resend ([ADR 0008](0008-amazon-for-email-and-files.md)).*

*Amended again 26 Dec 2026: there is no accounts database any more. Staff logins are stored in the workspace's database, and what was shared is split between a main database and a region database per data region ([ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)). See "Amended 26 Dec 2026" at the end.*

Each workspace's customer data (customers, tickets, messages, history, and everything later releases add to them) lives in a Postgres database of its own. One shared **accounts database** keeps what must be shared across workspaces. This replaces the shared database with `workspace_id` and row-level security that baseline §4 asked for (TEN-02, D2). The owner chose it at the Release 2 grilling (21 Dec 2026). It is worth the extra running cost for four reasons:

- a bug in our code can't show one business's tickets to another;
- exporting or deleting a whole workspace is one step;
- a business can be told its data sits in a database of its own;
- a large business can be sized, moved or hosted in another region on its own.

## The decision

- **The accounts database** (Neon, Frankfurt) holds logins and sessions (ADR-0001, amended: one email belongs to one workspace), workspaces and their addresses, unfinished sign-ups, sign-in audit rows and rate-limit counts. It also holds a map from each workspace to its region and database.
- **Workspace databases** sit in **one Neon project per region**, one database per workspace, made with `CREATE DATABASE` on that project's connection. No Neon API key and no new service.
- A workspace gets its database **when its email is verified**. Unfinished sign-ups never get one, so the 7-day cleanup never drops a database and fake sign-ups can't use them up. Workspaces made before this change get theirs on first use, in the EU region.
- Staff are referred to in workspace databases by their login ID. There is no foreign key across databases.
- Migrations for workspace databases run against every one of them at deploy. A database is also checked the first time it is used after a deploy, so one that failed is caught.
- A Neon project holds up to 500 databases per branch. When a region fills up, a second project is added and the map points new workspaces at it.
- **Region** is chosen at sign-up and can't be changed on screen. Offered now: EU (Frankfurt, `aws-eu-central-1`) and UK (London, `aws-eu-west-2`). Moving a workspace is an operator runbook, written when a customer asks. More regions come in Release 12.
- Vercel previews and local development keep every region's workspace databases on their own Neon branch or PGlite folder, so a preview can never reach production data in another region's project.

## Consequences

- Leak tests become routing tests: a session for one workspace must never reach another workspace's database, and an ID from another workspace still answers 404 (400 in a form).
- Only the workspace's own data is stored in its region. Logins, sign-in audit rows and the workspace map stay in Frankfurt. The app runs in Vercel's `fra1`, and email goes through Resend in Ireland. The privacy page and DPA must say so before go-live.
- A workspace in a far region pays for the distance on every query: London is about 15 ms from Frankfurt, US East about 90 ms. So Release 12 adds an app region near each new data region.
- Setting up each region is an owner task: create the Neon project there and add its connection string to Vercel. A deploy without every offered region's connection fails, so its data can never go to another region instead.
- The sign-up panel line "Your data hosted **in the EU**" became "Your data stored **in the EU or UK**" when the region picker shipped (#94).

## Amended 26 Dec 2026 (logins in each workspace's data region)

[ADR 0010](0010-staff-logins-live-in-the-workspace-database.md) changes these points above:

- **The accounts database goes.** A workspace database also holds its staff's logins, sessions and sign-in history, and the workspace's name and settings. The map from each workspace to its region and database is the workspace list, in the **main database** in London, which holds nothing about a person. Unfinished sign-ups and the rate-limit counts are in a **region database** in each data region.
- **Staff in a workspace database** are its own rows, so they can be real foreign keys.
- **A workspace still gets its database when its email is verified.** Until then its sign-up waits in the region database, and its subdomain is held in the main database.
- **Regions are one list.** Nothing in the code names EU or UK outside it, and adding a region is adding an entry and its database.
- **What is stored in the region** is now the workspace's own data and its staff's logins. The app still runs in London ([ADR 0009](0009-the-app-and-logins-run-in-london.md)).
- **A far region** comes only together with a copy of the app near it.
