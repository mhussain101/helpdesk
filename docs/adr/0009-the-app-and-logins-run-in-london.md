# The app and the logins run in London

The app and the accounts database move from Frankfurt to London. The owner chose it at the Release 3b grilling (26 Dec 2026): ChatNow is to be hosted in the UK. It amends [ADR 0002](0002-a-database-per-workspace.md), which put both in Frankfurt.

Running each workspace's app in its own data region was the other way, and it isn't possible yet. Vercel's free plan runs an app in one region only. Its paid plan allows three, but sends each visitor to the nearest one, not to their workspace's. So one region serves everyone, and the owner chose London.

## The decision

- Vercel's functions run in London (`lhr1`) for every workspace.
- The accounts database (logins, sessions, workspaces, sign-in history, the map from workspace to database) is in London. The existing test logins are copied across.
- It has a Neon project of its own (`DATABASE_URL`), beside the one per region for workspace databases (`EU_DATABASE_URL`, `UK_DATABASE_URL`), so each preview still gets its own branch of it. How it was moved: [the guide](../runbooks/184-move-to-london.md).
- It is done at the start of Release 3b, while only test data exists.
- Workspace databases, files and email stay in each workspace's own region ([ADR 0002](0002-a-database-per-workspace.md), [ADR 0008](0008-amazon-for-email-and-files.md)).

## Consequences

- An EU workspace's data is stored in Frankfurt and read by an app in London, about 15 ms away on every query. Until now UK workspaces had this the other way round.
- Every staff member's login is stored in the UK, whatever their workspace's region. The privacy page and DPA must say so before go-live.
- Sign-in emails go through Amazon in London. Emails to staff about tickets go through the workspace's own region.
- An app region near each data region still waits for Release 12.
