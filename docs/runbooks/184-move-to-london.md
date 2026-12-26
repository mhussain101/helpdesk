# Move the logins to London (#184)

For the owner, once. About 30 minutes. It copies the accounts database (logins, sessions, workspaces, sign-in history and
the map from workspace to database) from Frankfurt to London, then points the app at London. Workspace databases don't
move. Why: [ADR 0009](../adr/0009-the-app-and-logins-run-in-london.md).

The app itself runs in London as soon as this change is deployed (`vercel.json`). Until step 5 it keeps using the logins in
Frankfurt, so nothing breaks if you do the rest later.

Afterwards there are three Neon projects:

| Neon project | Holds | Prefix in Vercel | Settings |
| --- | --- | --- | --- |
| Accounts, London (new) | Logins, workspaces, sign-in history, the map | none | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| Frankfurt (as now) | EU workspaces' databases | `EU` | `EU_DATABASE_URL`, `EU_DATABASE_URL_UNPOOLED` |
| London (as now) | UK workspaces' databases | `UK` | `UK_DATABASE_URL`, `UK_DATABASE_URL_UNPOOLED` |

**Never press "Delete Database" in this guide.** "Remove Project Connection" is safe: it only takes settings out of Vercel.

## 1. Create the London accounts database (before merging the PR)

1. In Vercel, open Integrations → Neon → Manage. Under More Products, press Install on the Neon card.
2. Region: **London (AWS Europe West 2)**. Auth: off. Plan: Free. Name: `chatnow-accounts`. Create it.
3. **Don't connect it to the project yet.** If it asks, skip.

It is a new project, not another database in the London one, so that every preview gets its own copy of the logins, as now.

## 2. Get ready (once the batch with this change is on production)

Pick a moment with no ticket PR open, so no preview is left with half its databases, and not around 03:00 UTC, when the
daily cleanup runs. **From here to the end of step 5, don't sign up, sign in or change anything on chatnow.help**: it would
stay behind in Frankfurt.

1. In the project's folder on your Mac, get the code that is on production:

   ```bash
   git fetch origin main
   ```

   ```bash
   git switch --detach origin/main
   ```

   ```bash
   npm ci
   ```

2. In that folder, make a file named `.env.move-to-london` with these two lines. Git ignores it. Don't paste either
   string into a chat.

   ```text
   FRANKFURT_URL="<Frankfurt's connection string>"
   LONDON_URL="<the new accounts project's connection string>"
   ```

   Each string is in Neon: open the project, press Connect, choose the branch `main` and the database `neondb`, turn
   "Connection pooling" **off**, and copy the string.

## 3. Copy

```bash
node --env-file=.env.move-to-london scripts/move-to-london/run.mts
```

It prints each table with its rows in Frankfurt and in London, then "Copied. Every table has the same number of rows on
both sides." It only reads from Frankfurt. If it prints "Not copied: …" instead, nothing was copied: fix what it names and
run it again. It mixes up nothing if you swap the two strings: it checks where each one is first.

Run the same command a second time. It must say "Not copied: The database to copy into already has logins. Nothing was
changed."

## 4. Change the connections in Vercel

The live site keeps its old settings until the next deployment, so it keeps working while you do this.

1. Storage → the **Frankfurt** database → Projects → ⋮ next to the project → Update Project Connection. Set the prefix
   (it may be called "Connection Name") to `EU`, the way the London one has `UK`. Keep Production and Preview ticked, and
   under "Create database branch for deployment" keep only Preview ticked. If the prefix can't be changed there, press
   Remove Project Connection, then Connect to Project with those same choices.
2. Storage → **chatnow-accounts** → Connect to Project. Same choices, with **no** prefix.
3. Settings → Environment Variables must now list all six settings in the table above, each for Production and Preview.

## 5. Redeploy

1. Deployments → the newest Production one → ⋮ → Redeploy, without the build cache.
2. Near the top of its build log are "Accounts database migrations applied." and "Workspace database migrations applied to
   N workspace(s).", where N is the number of `workspace_database` rows in step 3's table.

If the build fails, the live site is still the old one, on Frankfurt: nothing is lost. "EU_DATABASE_URL is not set" means
step 4.1 isn't done.

## 6. Check

Follow the cases in [the test script](../test-scripts/184-app-and-logins-in-london.md) on https://chatnow.help. To see
where the app runs:

```bash
curl -sI https://chatnow.help/api/cron/daily-cleanup | grep -i x-vercel-id
```

It prints something like `lhr1::lhr1::abcde-…`. The **second** part is where the app ran: `lhr1` is London, `fra1` is
Frankfurt. The first part is only the Vercel entrance nearest to you.

## 7. Tidy up

1. Delete `.env.move-to-london`, and go back to your branch with `git switch -`.
2. In GitHub: Settings → Secrets and variables → Actions → Variables → `NEON_PROJECT_IDS`. Add a space and the accounts
   project's ID (in Neon: the project's Settings). Without it, closed PRs' branches fill the project up at 10.
3. The old logins are still in Frankfurt's `neondb`, unused. Keep them until you are sure you won't go back.

## If a check fails: go back

1. In Vercel, on the project's Production Deployment, press Instant Rollback and choose the deployment from before step 5.
   It has its own copy of the old settings, so it uses Frankfurt's logins at once. On the free plan only the deployment
   just before the live one can be chosen, so do this before deploying anything else.
2. Undo step 4: remove the connection of `chatnow-accounts`, and set Frankfurt's prefix back to none. Every deployment
   after this uses Frankfurt again.
3. A rollback stops new deployments from going live by themselves. When the problem is fixed, promote a new production
   deployment in Vercel to switch that back on.

Sign-ups and sign-ins made since step 5 are only in London, so they are lost by going back. To move again later, delete
`chatnow-accounts` (only that one), create it afresh, and start from step 1: the copy refuses a database that has logins.
