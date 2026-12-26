# The app runs in London

*Amended 26 Dec 2026, the day it was written: this ADR first also moved every staff login to London, in the accounts database. The owner changed that while reviewing #209. Logins are stored in each workspace's own database, in its data region ([ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)). What is left here is where the app runs.*

The app moves from Frankfurt to London. The owner chose it at the Release 3b grilling (26 Dec 2026): ChatNow is to be hosted in the UK. It amends [ADR 0002](0002-a-database-per-workspace.md), which put the app in Frankfurt.

Running each workspace's app in its own data region was the other way, and it isn't possible yet. Vercel's free plan runs an app in one region only. Its paid plan allows three, but sends each visitor to the nearest one, not to their workspace's. So one region serves everyone, and the owner chose London.

## The decision

- Vercel's functions run in London (`lhr1`) for every workspace (#184).
- The main database, which holds only the workspace list, is in London with the app ([ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)).
- Workspace databases, with their staff logins, and files and email stay in each workspace's own region ([ADR 0002](0002-a-database-per-workspace.md), [ADR 0008](0008-amazon-for-email-and-files.md), [ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)).

## Consequences

- An EU workspace's data is stored in Frankfurt and read by an app in London, about 15 ms away on every query. Until now UK workspaces had this the other way round.
- An EU staff member's password and pages pass through the app in London, and are stored in the EU. The privacy page and DPA must say so before go-live.
- A copy of the app in each data region, starting with the EU, is the next step ([ADR 0010](0010-staff-logins-live-in-the-workspace-database.md)). Far regions come with an app copy near them (Release 12).
