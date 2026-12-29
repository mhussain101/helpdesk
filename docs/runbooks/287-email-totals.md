# See each workspace's emails for a month (#287)

For the owner, until the operator dashboard shows it. About three minutes. It only reads, and shows workspace IDs and numbers: no
name, address or subject. What is counted: [`email.md`](../requirements/email.md), "Counting each workspace's emails".

You run it, not Claude: each database's connection string holds a password, and Vercel doesn't give the main one's or London's
back once saved.

1. Open <https://console.neon.tech>. You need the connection string (**Connect**, production branch) of three projects:
   `helpdesk-main`, then Frankfurt's, then London's.
2. In Terminal, go to the project's folder: `cd ~/code/helpdesk_v2`. Any version since #287 will do.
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

Months are in UTC. There is nothing from before #287 went live, so its first month is only part of one.
