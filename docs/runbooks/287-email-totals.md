# See each workspace's emails for a month, and its files (#287, #292)

For the owner, until the operator dashboard shows it. About three minutes. It only reads, and shows workspace IDs and numbers: no
name, address, subject or file name. What is counted: [`email.md`](../requirements/email.md), "Counting each workspace's emails", and
[`files.md`](../requirements/files.md), "What counts towards the 1 GB".

You run it, not Claude: each database's connection string holds a password, and Vercel doesn't give the main one's or London's
back once saved.

1. Open <https://console.neon.tech>. You need the connection string (**Connect**, production branch) of three projects:
   `helpdesk-main`, then Frankfurt's, then London's.
2. In Terminal, go to the project's folder: `cd ~/code/helpdesk_v2`. Any version since #292 will do.
3. Run each of these, paste that project's string and press Return. Nothing shows as you paste.

   ```bash
   read -rs "DATABASE_URL?helpdesk-main: " && export DATABASE_URL
   ```

   ```bash
   read -rs "EU_DATABASE_URL?Frankfurt: " && export EU_DATABASE_URL
   ```

   ```bash
   read -rs "UK_DATABASE_URL?London: " && export UK_DATABASE_URL
   ```

4. Run this, with the month you want:

   ```bash
   node scripts/email-totals.mts 2026-12
   ```

5. Close that Terminal window, which forgets the strings. Start nothing else in it: the app would use the live databases. You can
   paste the table to Claude.

A line "could not be read" names a workspace whose totals are missing from the table, and why. The others are right.

"files" is the size Settings, Workspace shows ("Files: 310 MB of 1 GB used"). It is what is stored now, whichever month you ask for.

Months are in UTC. There is nothing from before #287 went live, so its first month is only part of one.
