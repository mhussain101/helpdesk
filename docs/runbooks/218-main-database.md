# Give the app its main database (#218)

For the owner, once. About 20 minutes, in two sittings. The workspace list moves to a database of its own in London, the
**main database**; what names people stays in the data regions' projects. Why: [ADR 0010](../adr/0010-staff-logins-live-in-the-workspace-database.md).

Afterwards there are three Neon databases in Vercel:

| Database in Vercel | Holds | Prefix | Settings |
| --- | --- | --- | --- |
| `helpdesk-main`, London | The workspace list; nobody's details | none | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| Frankfurt | EU sign-ups not verified yet, verified staff emails and limit counts (#219), EU workspaces' databases | `EU` | `EU_DATABASE_URL`, `EU_DATABASE_URL_UNPOOLED` |
| London | The same for the UK, UK workspaces' databases | `UK` | `UK_DATABASE_URL`, `UK_DATABASE_URL_UNPOOLED` |

**Never press "Delete Database" in this guide.** "Remove Project Connection" is safe: it only takes settings out of Vercel.
Don't paste a connection string into a chat.

A deployment stops while building, and the site stays as it was, when a setting is missing or two databases are the same
server. So a mistake here can't mix them up.

## Done already (27 Dec 2026)

- `helpdesk-main` exists in London, and isn't connected to the project yet.
- The GitHub variable `NEON_PROJECT_IDS` names it too, so closed pull requests' branches are deleted there as well.

## 1. Previews (once the PR is open)

Until this is done the PR's preview fails to build, on purpose. Frankfurt loses the name `DATABASE_URL` in step 3, and
production still needs it until part 2, so production gets a copy of its own. **Between steps 3 and 4 don't deploy
production.** The site itself keeps running: a deployment keeps the settings it was built with.

1. Vercel → Storage. Tell the two connected databases apart by their Region: you want **Frankfurt**.
2. Open it. Copy `DATABASE_URL` and `DATABASE_URL_UNPOOLED` somewhere safe for a few minutes.
3. In its Projects tab, press ⋮ beside `helpdesk` → Update Project Connection, and set the prefix to `EU`. If the prefix can't
   be changed: Remove Project Connection, then Connect Project → `helpdesk`, all environments, a database branch for Preview,
   prefix `EU`.
4. The `helpdesk` project → Settings → Environment Variables. Add `DATABASE_URL` and `DATABASE_URL_UNPOOLED` with the
   strings from step 2, for **Production only**.
5. Storage → `helpdesk-main` → Connect Project → `helpdesk`: **Preview only**, a database branch for Preview, no prefix.
6. Check the Environment Variables. For Preview: `DATABASE_URL`, `EU_DATABASE_URL` and `UK_DATABASE_URL`, each with its
   `_UNPOOLED`. For Production the same six, the first two being yours from step 4.
7. Redeploy the PR's preview. Its build log says "Main database migrations applied.", "EU (Frankfurt) region
   database migrations applied.", "UK (London) region database migrations applied." and "Workspace database migrations applied to N workspace(s)."

From now on a branch without this change can't have a working preview: it would treat `helpdesk-main` as Frankfurt. Bring such
a branch up to date with the batch. If its build then fails with a table that already exists, its first try left the old
tables on its own branch of `helpdesk-main`: in Neon, delete the branch `preview/<git branch>` in that project only, and redeploy.

## 2. Production (just before the batch merges)

Do this and the merge in one go. **Don't redeploy production in between**: the old code would treat the new database as
Frankfurt.

1. In Environment Variables, delete the two Production-only settings you added in part 1, step 4.
2. Storage → `helpdesk-main` → its Projects tab → ⋮ → Update Project Connection, and add **Production**.
3. Check that Production has all six settings, and that `DATABASE_URL` is `helpdesk-main`'s.
4. Merge the batch. The deployment's build log has the four lines from part 1, step 7.

The new workspace list starts empty. Today's test workspaces answer "There's no helpdesk at this address" until the move
([its guide](220-move-test-logins.md), straight after this) has run, and a sign-up from before that wasn't verified has to be made again. Nothing of them is deleted.

If the deployment fails, the site keeps running on the old code and settings. Fix the setting it names and redeploy.

## On your Mac

Nothing to set. The main database is a new folder, `.data/main`, and the data regions' are `.data/region-eu` and
`.data/region-uk` (#219). They start empty, so sign up again for a local workspace.
Delete the whole `.data` folder if you'd like to start clean.
