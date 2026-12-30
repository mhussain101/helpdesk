# #348 A refused confirmation link says so in red
Release: R3b · Requirements: none (`docs/DESIGN.md`, "Messages at the top of a card")

"That link has expired or is no longer valid." is a refusal, so it shows in the red box. "Email address verified" stays green.

## TC-348-01 — A confirmation link that was replaced or cut short is refused in red, and the good one confirms in green
Type: Playwright
Playwright: a confirmation link that was replaced or cut short is refused in red, and the good one confirms in green

Preconditions: Signed out. Two fresh addresses you can read, e.g. qa+r{N}-tc34801a@ and qa+r{N}-tc34801b@<test mailbox>.
Workspace name and subdomain qa-r{N}-tc34801.

Steps:
1. Sign up with the first address.
2. Click "Change email address", enter the second one and click "Save and send email".
3. In a private window, open the link from the first email.
4. In the private window, open the link from the second email without its last 5 characters.
5. In the private window, open the helpdesk's own sign-in page with /sign-in?error=invalid-link after its address.
6. In the private window, open the whole link from the second email.

Expected: Steps 3, 4 and 5 open "Sign in", with "That link has expired or is no longer valid." in red letters in a box with a thin red
outline. Step 6 opens "Sign in" with "Email address verified" in green letters in a box with a thin green outline.
