# Where the code is

Read this before changing the database, sign-in, workspaces or files.

- Three schemas (ADR-0002, ADR-0010), each with its own migrations: after changing one, run its command and commit the new file.
  `src/db/main-schema.ts`: the **main database** in London (the workspace list, old subdomains, one limit count): never a
  person's name, email or readable IP address. `npm run db:generate:main`, `drizzle-main/`.
  `src/db/schema.ts`: a **region database** in each data region (its unfinished sign-ups, verified staff emails, tested support addresses, own domains, IDs of emails sent to staff, limit counts;
  no staff login). `npm run db:generate`, `drizzle/`.
  `src/db/workspace-schema.ts`: each **workspace database** (its name and settings, staff logins and sessions, customers
  and their logins, tickets, messages, history). `npm run db:generate:workspace`, `drizzle-workspace/`.
- `src/db/client.ts`: `getMainDb()`, and `getRegionDb(region)` for the data region of the sign-up or workspace in hand.
  With `DATABASE_URL` set (the main one's address) each region's is at its own setting; without it all are PGlite (local
  Postgres in `.data/main` and `.data/region-<code>`).
- `src/test/databases.ts`: `testDatabases()`, the databases of a test, in memory: `{ main, regionDbs, workspaces, servers }`. Only the tests of `src/db`
  build theirs any other way. `asTheApps()` puts them in the app's place until the test is over, for tests of routes. A server that is down, or a
  database that fails, is passed in.
- `src/test/acme.ts`: the clean Acme workspace most tests stand on. `cleanAcmeEachTest()` at the top of a test file makes the databases and Acme once, and puts
  them back as they were made before each test; `acme`, `main`, `regionDbs`, `workspaces` and the rest are imported beside it. A test says what is different: who works there, the
  data region, `bolt: {}` for a second workspace, or `keep` for a table whose rows stay. `cleanAcme()` does the same in the middle of a test. **A test file never
  empties tables itself**, nor puts settings or staff back: which tables there are comes from the schemas, and the lint refuses a "truncate" in a test
  (`eslint.config.mjs`; `src/test/table-list.wrong.ts` has some on purpose, and fails `npm run check` if the rule stops working). Three things are the test's own to put back: a subdomain it moved, as the main
  database stays as it is, a trigger it added, and a table it renamed.
- `src/db/workspace-list.ts`: who has which subdomain. It alone reads and writes the main database's `workspace` and
  `subdomain_change`. `at(main, subdomain)` answers with a workspace (`movedFrom` set when it has moved), a held subdomain or
  nothing. Tests: `hold()`, and `moveTo()` (`src/test/workspaces.ts`) for a change of subdomain, never rows by hand.
- `src/db/workspaces.ts`: the workspace directory (provision, open, migrate). Pages and actions never import it: they
  call `requireWorkspace()` (`src/features/workspaces/require-workspace.ts`), which gives the signed-in staff member
  and their own workspace's database. A customer's page or action calls `requirePublicWorkspace()`
  (`public-workspace.ts` there), which gives the subdomain's workspace with no staff session. Tests use
  `cleanAcmeEachTest()`, or `testDatabases()` when theirs are their own.
- `src/features/workspaces/permissions.ts`: `may(staff, "delete tickets")`, what each role may do. The function that does the work asks it,
  and a screen that hides something asks the same. `ownersAmong(staff)` there says who the owner is, for an email to them. Nothing else compares a role, except onboarding. Not hidden yet from who may not, as
  everyone is the owner: Delete, Restore, and saving Settings, Workspace.
- `src/lib/auth.ts`: `getStaffAuth(workspace)` / `createAuth(db, …)`, one workspace's staff logins (Better Auth).
  `src/features/auth/unfinished-sign-ups.ts`: sign-ups until their email is verified, in their region's database, without Better
  Auth. `src/features/auth/current-user.ts` says who is signed in. Tests make
  owners, and workspaces other than Acme and Bolt, with `src/test/workspaces.ts`: `signedUpOwner()` has signed up and not yet confirmed, and comes with the link in
  their email; `verifiedOwner()` has confirmed. The test says what is different about them. One that checks a sign-up's answer calls `signUpOwner()` with `signUpValues()`.
  The test's mailbox is its `testChatNowMail()` (`src/test/chatnow-emails.ts`): `mails`, `mailsTo(address)`, and the newest link to an address with `confirmLinkTo()` and
  `resetLinkTo()`. Never a file mailer to read emails from, nor a pattern of the test's own for a confirm or reset link.
- `src/features/customer-logins/customer-logins.ts`: everything about a customer's login (ADR 0015). `auth.ts` there is Better Auth set up a second time
  over the same workspace database, with its own tables (`customer_login`, `customer_session`, …), cookie and secret, and no web address. Pages ask `customerHere()`
  (`current-customer.ts`) who is signed in; `password-reset.ts` is their forgotten password; `sign-up-emails.ts` is when the sign-up
  page's emails may go: whatever sends one counts it there first; `lockout.ts` is the lock after 5 wrong
  passwords: whoever checks a login's password counts a wrong one there, and sends `emailLocked()` after the response; `signIn()` answers
  "unconfirmed" for an unfinished sign-up's password, and signs nobody in; `end-login.ts` ends a customer's login: nothing else deletes one; `sign-out-everywhere.ts` ends its sessions and nothing more; `daily-cleanup.ts` is what the daily job
  deletes of theirs, in each workspace; `session-cookie.ts` is what `src/proxy.ts` renews its cookie with. **The two setups never call each other**: neither imports the other, nor is called from inside the other's hooks or
  requests (an open fault in Better Auth, #13577 there). What both need is in `src/lib/auth-parts.ts`. After an upgrade of Better Auth, read
  `beside-staff-logins.test.ts` first. Tests: `testBrowser()` (`src/test/browser.ts`) is a browser that keeps the cookies of both.
- `src/features/portal/requests.ts`: every read of a customer's own requests, and what they do to one: `replyToRequest()`, and `sendNewRequest()` (with files `sendUploadedRequest()` after it), which hold a suspended customer's, and `markAsSolved()` and `copySomeoneIn()`, which don't. Each function starts from a `PortalCustomer` (a workspace's database and the
  signed-in customer) and keeps to what is theirs and not deleted; a page or action gets one from `requireCustomer()` (`require-customer.ts`). What a
  customer reads of a ticket is a read of its own, never the staff's `getTicket` with parts taken out. A file on a request opens through `openFile()` there,
  at `/portal/files/<id>`, never at the staff's `/files/<id>`. A reply's files upload as they are chosen, through `startRequestUpload()` and `checkRequestUpload()` there; a new
  request's go by a pass, as the web form's do (`src/features/files/public-uploads.ts`). Nothing else in the portal reads
  tickets. A new function there goes in the table of cases in `requests.test.ts`, which fails until it is in it.
- `src/features/portal/profile.ts`: a customer's own details in Profile (#528), saved through `customers.ts` and, for their time zone, `chooseTimezone()` of the customer logins.
  Every time a page of the portal shows is drawn by `CustomerTime` (`src/components/customer-time.tsx`), which gets `requireCustomer()`'s `timezones`: the browser's counts until one is chosen.
- `src/lib/ip-limit.ts`: `ipLimit(table, …)`, every "at most N from one IP address in a window", counted in whichever database its table is in: main, region or
  workspace. A new limit is a small table of its own and one declaration, next to what it guards, as `src/features/auth/ip-limit.ts` is.
- `src/lib/file-store.ts`: `createFileStore()`, where files on tickets are kept: Amazon's store of the workspace's data region on
  Vercel, `.data/files` locally. `src/features/files/files.ts` has the rules. Tests: `testFiles()` (`src/test/files.ts`).
  `src/lib/heic.ts` makes a JPEG of a HEIC picture, in a thread (`heic-worker.mjs`) that `next.config.ts` adds to each function.
- `src/features/settings/own-domain.ts`: a business's own domain (#205). What the mail service knows of it comes through `src/lib/domain-service.ts`
  (Amazon, `amazon-domains.ts`; locally a stand-in that never says a domain is verified, which `/test-email` does), and the public DNS through
  `src/lib/dns-lookup.ts`. Tests: `testDomains()` (`src/test/domains.ts`), whose answers a test changes.
  Every answer about a domain is kept by `recordAnswer`, which says whether a verified one broke or works again (#207); the owner's emails are in
  `own-domain-emails.ts`. An email that Amazon refuses because of the domain throws `UnverifiedSender` (`src/lib/hand-over.ts`), and `send()` then writes it again.
- `src/features/customer-email/reply-address.ts`: which support address emails to customers come from (#206). Whatever changes a support address's test, the
  addresses or the own domain's state calls `settleReplyAddress` in its transaction. News of a bounce or a delivery finds its workspace by the address
  the email came from (`workspaceSendingFrom`, `sender.ts`).
- `src/features/customer-email/customer-email.ts`: every email to a customer. Record it in the transaction that saves what it is about, then
  send it with `sendAfterResponse()` (`send-afterwards.ts`), or `send()` while the caller waits. An email about a customer's login is recorded and sent after the response, by `customer-logins/actions.ts`. It refuses a suspended or the sample customer
  by itself. Tests: `testSender()`, `emailsAre()` and `emailsIn()` (`src/test/customer-emails.ts`), never `outgoing_email` rows by hand.
  A ticket with a reply sent: `repliedTicket()` (`src/test/replied-ticket.ts`), and the test says what is different about it. A test that does something
  in between uses its steps, `tomsTicket()`, `sendReply()` and `saveReply()`. Only a reply with a need of its own, such as files, is
  added by the test itself, on `tomsTicket()`.
- `src/features/upload-links/upload-links.ts`: an upload link (#505), which an agent sends with a reply. It owns the link's table and every rule about when
  one works: `makeUploadLink()` as the reply's email is written, `openUploadLink()` for its page (`/send-files`), `canBeSentUploadLink()`. The reply box, the email
  and the page call only that, and take its words from `upload-link-words.ts`. That a reply asked for one is on its message, as the link's row goes.
  Sending files by it (#506) is `send-files.ts` beside it, a file of its own because a ticket's replies ask `upload-links.ts` too: `startSending()` and `sendFiles()`. Files reach the ticket
  through `place()`, as `by: "upload_link"`, which never proves the customer's address. The two steps of an upload by someone who isn't signed in, here and on the web
  form, are `src/features/files/public-uploads.ts`. Tests: `storedKeys()` (`src/test/files.ts`) says what the store holds.
- `src/features/receiving/handle-call.ts`: `handleCall()`, what is done about each thing the mail service says. The webhook and the test page
  both call it through `handleNow()` (`receive-now.ts`), which also sends the emails that follow.
  Tests of receiving: `emailArrives()` hands Tom Baker's email to `receiveEmail()`, and the test says what is different about it and whether its receipt is sent.
  `emailFromTom()` is that email alone, for `handleCall()` (both `src/test/incoming-email.ts`). Never an incoming email written out by hand.
- `src/features/customers/customers.ts`: customers, and the only place where one is found by their email (#496). `customerWithEmail()` finds them, `customerFor()`
  finds or makes them, `fillName()` gives a name to one who has none, and `emailInput` and `emailOf()` are the rule for an address and the way to tidy it.
  A bigger query takes the condition `hasEmail(address)`. **That comparison, ignoring case, is never written anywhere else**: `email-comparison.test.ts` there
  reads the source and refuses it (`email-comparison.wrong.ts` has some on purpose, and fails `npm run check` if the check stops working).
- `src/features/tickets/`: one file for each subject (#497), its tests beside it unless this says where. No file is "everything about tickets", and none
  re-exports another: import the subject you need. Every function takes one workspace's database, so another workspace's ticket can't be reached: an ID from there isn't found.
  `new-ticket.ts`: making a ticket, the rules for a subject and a message, and `insertTicket()`, which gives the next number.
  `staff-changes.ts`: what staff change: the header's fields, the customer (tests: `ticket-customer.test.ts`), a reply and a note.
  `deleted-tickets.ts`: deleting, restoring, a deleted ticket's page, and what the daily job erases. `spam.ts`: "Mark as spam" and its Undo.
  `inbox-list.ts`: the inbox's list. `open-ticket.ts`: `getTicket()`, the open ticket's conversation with its files.
  `sample-ticket.ts`: making the sample ticket, and what a sample can't have; `sample-to-reply.ts`: what its sheet shows.
  `email-answers.ts`: the ticket an email answers, the customer's reply on it, and reopening when an email couldn't be delivered (tests: `place.test.ts`, and those
  of `src/features/receiving/`).
  `ccs.ts`: a ticket's CCs. `customer-tickets.ts`: a customer's tickets (tests: `ticket-customer.test.ts`). `staff.ts`: staff by name. `ticket-times.ts`: dates and times.
  **A new subject** gets a file of its own, with its tests. Two files never import each other, directly or through a third, not even for a type: what both need
  goes in the one that needs nothing of the other, as what a sample can't have does. What one neighbour needs is exported from its subject's file, for it to import there.
- `src/features/tickets/place.ts`: `place()`, the one way a customer's message becomes a ticket or a reply on one: the customer, the CCs, the files, the
  receipt and who gets one, and the news for staff. A new way in (a chat) is one more kind of `Message`, and decides for itself first
  whether to hold it. A held message goes through `placeHeld()` (`held-messages.ts`). Then send what is left with `sendPlaced()` (`send-placed.ts`).
- `src/features/tickets/ticket-change.ts`: how a ticket changes. In a transaction, `openForChange()` locks it, `change()` sets its columns and updated
  time, and what that gives writes the history lines (`line()`). A ticket just made has `justMade()`, and deleting and restoring have `writeDeletion()`. No other
  app code writes or reads `ticket_event`. A new kind of line starts in the table's `kind`, and the compiler then asks for the rest,
  its words in `history-words.ts` included.
  Tests move a ticket's updated time with `backdate()` (`src/test/tickets.ts`).
- `src/features/tickets/inbox-page.ts`: `inboxPage()`, everything the inbox shows: what is open, the menus, the empty messages, every link that keeps
  the list, and where to go instead. `src/app/inbox/inbox-screen.tsx` only draws it.
- `src/features/email-counts/email-counts.ts`: `countEmails()`, called after every email a workspace sends, takes in or has bounce.
  A new kind of email calls it too, never inside a transaction. One that ChatNow itself sends, from its own address, doesn't: it goes through ChatNow email.
- `src/features/chatnow-email/chatnow-email.ts`: ChatNow email, which sends what ChatNow itself sends: to staff about a ticket, about an account, or a forwarding
  test. It does the tries, the "automatic" mark, the count and the record for a bounce. The app's is `liveChatNowMail()` (`live.ts`); tests use
  `testChatNowMail()` (`src/test/chatnow-emails.ts`). Every email of ChatNow's own goes through it. "Confirm your email" and the subdomain
  reminder belong to no workspace: they go from a data region, and it neither counts nor remembers them. A sign-up keeps its newest email's ID itself, for its bounce.
  **Nothing but customer email and ChatNow email hands an email to the mail service**: the lint refuses an import of `mailer.ts`, `hand-over.ts` or
  `mail-service.ts` (`src/lib`) anywhere else, but for tests and the mail code itself, those three and `domain-service.ts` (`eslint.config.mjs`; `src/lib/mailer.wrong.ts` goes round them on purpose, and fails
  `npm run check` if the rule stops working). Types are free, and so are `mailDomains()` and `readWebhook()`, which send nothing.
- `src/features/<area>/`: the logic for a feature, its server actions and its tests, kept together.
  Pages in `src/app` stay thin and call into `src/features`.
