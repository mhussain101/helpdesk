# #40 "Demo environment" notice on sign-up
Release: R1b · Requirements: PRIV-03

Until go-live the sign-up page warns "Demo environment, do not enter real customer data" in a strip across the very
top of the page. It shows while the `DEMO_NOTICE` setting is unset or on; setting it to `off` in Vercel hides it with
no code change. No other page shows it.

## TC-40-01 — The sign-up page, and no other, warns that this is a demo environment
Type: Playwright
Playwright: the sign-up page, and no other, warns that this is a demo environment

Preconditions: `DEMO_NOTICE` not set on the preview (the default).

Steps:
1. Open the landing page.
2. Click "Create your helpdesk".
3. Open sign-in, then forgot password.

Expected: Step 1 shows no notice. Step 2 shows "Demo environment, do not enter real customer data" with an info icon,
centred in a white strip (dark in dark mode) with a thin grey line under it, across the very top of the page above
the logo. Step 3 shows no notice on either page.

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
