# #455 Every form is the shared form: the cursor goes to the first bad field and nothing typed is lost
Release: R3 · Requirements: D61, D62

Every form in ChatNow is now drawn by one component. After a refusal it puts the cursor in the first field that is wrong and keeps what was typed.
The cases of each form stay with its area; this one is the component itself, on the page **/components**, which sends and saves nothing.

`form.test.ts` checks that a form that doesn't say where its refusals come from fails `npm run check`, and `form.wrong.tsx` that a plain form does.

## TC-455-01 — A refused form puts the cursor in its first bad field and keeps what was typed
Type: Playwright
Playwright: a refused form puts the cursor in its first bad field and keeps what was typed

Preconditions: The preview's address with /components at the end, in a private window on a computer, at the heading "Forms".

Steps:
1. Under "Refused, with a field that is emptied", type Priya Shah in "Name", choose "Second choice" in "Dropdown", and type priya in "Email" and any
   password in "Password". Click "Send".
2. Click in "Name" and press Enter.
3. Change the email to priya@example.com, type a password again, and click "Send".
4. Under "Refused, about no field", choose "Second choice", type sam in "Email" and any password in "Password". Type Sam Lee in "Name" and press Enter.

Expected: Step 1: "Enter a valid email address" is under "Email" and "That password is wrong" under "Password", both in red. The cursor is in "Email".
The name, the choice and the email are as you left them, and "Password" is empty.
Step 2: the cursor goes to "Email" again.
Step 3: only "Password" has a message. The cursor is in it, and it is empty. The rest is as you left it.
Step 4: "That's too many tries for now. Try again in an hour." is at the top. The cursor is still in "Name", no field has a message, and only "Password"
is empty.
