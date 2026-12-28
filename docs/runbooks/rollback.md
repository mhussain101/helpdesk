# Roll back production

For the owner. About 2 minutes. It puts the previous version of the app back on https://chatnow.help.

## When

Roll back first and find the cause later when, since the last release, people can't open the site, sign in, or read and answer
tickets. For a wrong word or one broken button, tell Claude to fix it in a batch instead.

**Don't roll back** when the site broke without a release (it may be Vercel, Neon or Amazon: see their status pages), or when the
last release's batch PR says its migration doesn't work with the version before it.

## Roll back

1. Vercel → the `helpdesk` project → Overview.
2. On the **Production Deployment** tile, press **Instant Rollback**.
3. Check that it names the previous batch, press **Continue**, then **Confirm Rollback**. It takes seconds.
4. Open https://chatnow.help and sign in to your own workspace.
5. GitHub → Actions → **Production smoke test** → **Run workflow**. It should go green.

On the Hobby plan only the version just before the live one can come back.

## What a rollback doesn't do

- **The databases stay as they are**, with everything customers sent meanwhile. The previous version works on them, because every
  migration must ([ADR 0012](../adr/0012-production-needs-less-watching.md)).
- **Settings go back too.** The previous version runs with the environment variables it was built with. If you changed a key since
  then and switched the old one off, what uses it fails.
- **`main` keeps the bad change.** Fix that next.

## Go forward again

**After a rollback Vercel stops putting new versions live**, until you do step 3.

1. Tell Claude: "Production was rolled back from batch PR <number>. Find the cause, and fix or revert it in a batch." Paste the
   smoke test's issue if there is one.
2. Merge that batch when it is green. Its version is built, but isn't live. The smoke test then opens or adds to an issue saying the
   version isn't live, which is expected here.
3. Vercel → `helpdesk` → Overview → the Production Deployment tile → **Manage**. Pick the new deployment and press **Confirm**.
   This also turns automatic releases back on.
4. Run the smoke test again (step 5 above) and close the issue.

## If an issue says a new version isn't live

The smoke test opens it when CI failed on `main`, or when the version isn't live after 15 minutes. The version before it is still
live, so there is nothing to roll back.

1. Vercel → `helpdesk` → Deployments: open the newest Production one.
2. **Error**: the build or a migration failed, and the previous version is still live. Give Claude the last lines of the build log.
3. **Ready, with a check waiting or failed**: open the check. If CI failed on `main`, give Claude its link. Don't press Force
   Promote: it skips the checks.
4. **Ready, with nothing waiting**: automatic releases are off after a rollback. Do step 3 above.
