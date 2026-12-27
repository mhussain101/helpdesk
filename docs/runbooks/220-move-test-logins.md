# Move today's test logins into their workspaces' databases (#220)

For the owner, once. About 15 minutes. Every verified login leaves the shared tables in Frankfurt for its own workspace's
database, with its sign-in history. Why: [ADR 0010](../adr/0010-staff-logins-live-in-the-workspace-database.md).

**When:** as soon as the batch with this change is on production, after part 2 of
[the main database's guide](218-main-database.md). Until then today's test workspaces can't be signed in to. Not around
03:00 UTC, when the daily cleanup runs.

What to expect:

- Everyone signs in again once, with the password they had.
- Sign-ups from before the batch that were never verified are left behind, and their subdomains are free. Sign-ups made since
  are not touched.
- The old tables are only read. #221 deletes them, once you have checked the move.

## 1. Get ready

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

2. In that folder, make a file named `.env.move-test-logins` with these three lines. Git ignores it. Don't paste a string
   into a chat.

   ```text
   DATABASE_URL="<helpdesk-main's connection string>"
   EU_DATABASE_URL="<Frankfurt's connection string>"
   UK_DATABASE_URL="<London's connection string>"
   ```

   Each string is in Neon: open the project, press Connect, choose the production branch and the database `neondb`, turn
   "Connection pooling" **off**, and copy the string.

## 2. Move

```bash
node --env-file=.env.move-test-logins scripts/move-test-logins/run.mts
```

It prints the three servers it connects to, then the rows on both sides: workspaces, logins, sign-in history rows and old
subdomains. **In each row the two numbers must be the same**, and the last line must be "Moved. The counts are the same on both
sides." The line above it says how many unfinished sign-ups were left behind.

Run the same command a second time. It changes nothing and must print the same numbers.

If it says something else:

| It says | What to do |
| --- | --- |
| "… is not set", or "… is the … server" | Correct that line of the file, and run it again. |
| "The … database can't be used: …" | The string is wrong, is for another project, or the batch isn't deployed yet. Nothing was changed. |
| "No verified login in the old tables" | Two strings are probably swapped. Nothing was changed. |
| "Now the subdomain of another workspace: …" | Someone signed up with it since the deployment. Nothing was changed. Change that new workspace's subdomain (Settings, Workspace; if its email isn't verified yet, open its link first), and run it again. |
| "Not finished: …" with anything else | It stopped part way. Fix what it names and run it again: it goes on where it stopped. |
| "THE COUNTS DIFFER: …" | Nothing is lost: the old tables are as they were. Don't merge #221, and show Claude the line. |

## 3. Check

Follow the cases in [the test script](../test-scripts/220-move-test-logins.md) on https://chatnow.help, with one UK and one
EU test workspace.

## 4. Tidy up

Delete `.env.move-test-logins`, and go back to your branch with `git switch -`. #221 can be merged once the checks pass.

## Trying it on a preview first (optional)

A preview has its own copy of production's data, so the move can be tried there before the merge. Do the same with the ticket's
branch checked out in place of `origin/main`, and in Neon choose the branch `preview/<git branch>` in all three projects. Then
sign in on the preview. Production isn't touched.
