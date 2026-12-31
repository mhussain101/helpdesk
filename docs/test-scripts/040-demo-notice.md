# #40 "Demo environment" notice on sign-up
Release: R1b · Requirements: PRIV-03

Until go-live the sign-up page warns "Demo environment, do not enter real customer data" in a strip across the very
top of the page. It shows while the `DEMO_NOTICE` setting is unset or on; setting it to `off` in Vercel hides it with
no code change. No other page shows it.

## TC-40-02 — Turning DEMO_NOTICE off hides the notice with no code change
Type: Manual only

Preconditions: Access to the project in Vercel. Do this at go-live, or on a preview you can redeploy.

Steps:
1. In Vercel > Settings > Environment Variables, add `DEMO_NOTICE` with the value `off` for the environment you are
   checking.
2. Redeploy that deployment (Deployments > … > Redeploy) so it picks up the setting.
3. Open its sign-up page.
4. (On a preview only) delete the variable, redeploy and open sign-up again.

Expected: Step 3 shows the sign-up page with no notice at the top. Step 4 shows the notice again.
