# Can Better Auth run customer logins beside staff logins in one workspace database?

Date: 2027-01-01

Better Auth version: **1.7.31** (`package-lock.json:4252-4254`; its parts `@better-auth/core` and
`@better-auth/drizzle-adapter` are 1.7.31 too). Drizzle 0.45.4, Next.js 16.5.3.

For: Release 3c, the customer portal (#168). ADR 0007 left open "whether the portal reuses Better Auth against the
workspace database or has its own small login code".

Sources: the installed package in `node_modules` (read, and run); Better Auth's own docs and changelog from its GitHub
repo at tag `v1.7.31` (commit `4428f08`); Better Auth's GitHub issues, through GitHub's search. No blogs. Each claim is
marked by how it is known:

- **Read**: the cited file and line says so.
- **Tried**: I ran it on the installed version. Two Better Auth setups on one in-memory Postgres database (PGlite, as
  the repo's tests use), staff on `user` / `session` / `account` / `verification`, customers on `customer_login_*`
  tables, and a `customer` table. The scripts are not in the repo (see "Not confirmed").
- **Inferred**: it follows from what was read, and was not run.

Paths starting `better-auth/` or `@better-auth/` are under `node_modules/`. Docs paths are under
`https://github.com/better-auth/better-auth/blob/v1.7.31/`.

## The answer in 5 lines

1. **Yes.** Two Better Auth setups can share one workspace database, each with its own tables, cookie, address,
   secret, session length and emails. Tried: it works on the installed version.
2. One browser held a staff session and a customer session at the same address. The same email had a staff login and
   a customer login with different passwords. Signing the customer out left the staff member signed in.
3. "Signed out after 30 days idle" is two settings. Better Auth has no lockout, no "newest link only" and no rule for
   leaked passwords of its own that the repo uses: those are the repo's code today, and it is written for the staff tables.
4. One real trap: code of one setup must never call the other setup from inside its own hooks. Tried: a customer
   sign-in made that way accepted the **staff** password. It is an open bug in Better Auth (#13577). Nothing in the repo
   does this today.
5. **Recommendation: reuse Better Auth as a second setup**, with sign-up and email verification in the repo's own
   code, exactly as staff sign-up already is.

## 1. Two setups, one database, different tables

**Yes.** Each of Better Auth's four tables can be given another name, per setup.

- The options are `user.modelName`, `session.modelName`, `account.modelName` and `verification.modelName` (and
  `rateLimit.modelName`). Read: `@better-auth/core/dist/types/init-options.d.mts:189-202, 856, 947, 1077, 1217`;
  where they are applied, `@better-auth/core/dist/db/get-tables.mjs:35, 59, 97, 151, 199`. Docs:
  `docs/content/docs/concepts/database.mdx:568-593`.
- **With Drizzle, the name is the key in the schema object, not the SQL table name.** The adapter looks the table up
  as `schema[name]`. Read: `@better-auth/drizzle-adapter/dist/index.mjs:59-65`. So `user: { modelName:
  "customerLogin" }` finds `export const customerLogin = pgTable("customer_login", …)`.
- There is a second way, with no `modelName` at all: give the customer setup its own small schema object,
  `{ user: customerLogin, session: customerSession, account: customerAccount, verification: customerVerification }`.
  Docs: `docs/content/docs/adapters/drizzle.mdx:126-163` shows both ways. Tried: both work.
- Columns: Better Auth goes by the property names on the Drizzle table (`emailVerified`, `userId`, …). The SQL column
  names are free, as the staff tables already show (`src/db/workspace-schema.ts:52-131`). A `fields` option can rename
  a property too (`init-options.d.mts:194-197`). Not needed.
- `usePlural` only adds an "s" to the key (`@better-auth/core/dist/db/adapter/get-model-name.mjs:13-17`). Not needed.
- Tried: sign-in, sign-out, session reads, change password, forgot password and reset, all on the customer setup. Every
  row went to the customer tables. The staff tables were byte-for-byte the same before and after.

Caveats:

- **A column Better Auth doesn't know must not be "required without a default".** On first use Better Auth compares
  its tables with the Drizzle schema and refuses to work if a table has such a column. Tried: it threw "Drizzle schema
  mismatch … Required columns Better Auth never writes: customerLogin.customerId". Declaring the column under
  `user.additionalFields` fixes it, as staff's `role` is declared (`src/lib/auth.ts:150`). Read: the check,
  `@better-auth/drizzle-adapter/dist/index.mjs:581-582`, and its switch `advanced.database.validateSchema`,
  `init-options.d.mts:399-410`. It runs at first use since 1.7.22 (`packages/better-auth/CHANGELOG.md:252`).
- **Better Auth's own rate limit is shared by every setup in the process.** Its counts are one list in memory, keyed
  by IP address and path with the base path cut off. Read: `better-auth/dist/api/rate-limiter/index.mjs:6, 238-248`.
  Tried: three wrong staff sign-ins from one IP address, and the next customer sign-in from it was refused (429). It
  applies only to Better Auth's own web addresses (`better-auth/dist/api/index.mjs:168-176`), not to the server
  actions the repo's pages use, and only in production (`better-auth/dist/context/create-context.mjs:171-176`). The
  same is true between two workspaces' staff today. It has a table only with `rateLimit.storage: "database"`
  (`get-tables.mjs:33, 283`), and that table can be renamed.
- **Plugins' tables.** Up to 1.7.18, renaming a plugin's table in one setup changed it in every setup (issues #12122
  and #12826, both closed). Fixed in 1.7.19 (`packages/better-auth/CHANGELOG.md:331`); read in the installed code,
  `better-auth/dist/db/schema.mjs:154-175`. The repo's three plugins have no tables (`src/lib/auth.ts:45-69,
  206-211`), and "no two-factor" means the customer setup adds none.
- **Hard-coded names.** None found in the core. The `lastLoginMethod` plugin ignores the cookie prefix
  (`better-auth/dist/plugins/last-login-method/index.mjs:32`, issue #9695, open); the repo doesn't use it. An old bug
  that hard-coded the `user` table (#3774) was closed in August 2025.
- IDs: Better Auth makes text IDs unless told otherwise; `advanced.database.generateId: "uuid"` makes UUIDs
  (`init-options.d.mts:368-383`). Tried: a `uuid` ID column on the customer login works.

## 2. Own cookie, address, secret, session length and emails

**Yes to each.** Every one is an option of the setup, and the setup keeps them to itself
(`better-auth/dist/context/create-context.mjs:70-97, 147-150`).

| What | Option | Source |
| --- | --- | --- |
| Cookie name | `advanced.cookiePrefix` (default `better-auth`), or `advanced.cookies.session_token.name` | Read: `better-auth/dist/cookies/index.mjs:28-44`; docs `docs/content/docs/concepts/cookies.mdx:17-29` |
| Address | `basePath`, e.g. `/api/portal-auth` (default `/api/auth`) | Read: `init-options.d.mts:493-500` |
| Secret | `secret` | Read: `init-options.d.mts:524`, `create-context.mjs:70-82` |
| Session length | `session.expiresIn`, `session.updateAge` | Read: `init-options.d.mts:947-960` |
| Emails | `emailAndPassword.sendResetPassword`, `emailVerification.sendVerificationEmail` | Read: `init-options.d.mts:626-648, 728-744` |

**The two cookies live side by side.** Tried, with the prefix `portal`:

- Staff sign-in set `better-auth.session_token` (12 hours). Customer sign-in set `portal.session_token` (30 days). On
  https both get `__Secure-` in front (`cookies/index.mjs:24, 33`).
- A request carrying both cookies: the staff setup answered with the staff member, the customer setup with the
  customer. Each reads only its own cookie name (`better-auth/dist/api/routes/session.mjs:42`).
- Customer sign-out cleared only `portal.session_token`, `portal.session_data` and `portal.dont_remember`
  (`cookies/index.mjs:257-271`). The staff member was still signed in.
- The staff cookie's value, put under the customer cookie's name, signed nobody in. That held with different secrets
  and with the same secret, because a session is looked up in that setup's own session table.
- The staff password was refused at the customer sign-in, and the other way round.
- The customer setup answered "not found" at `/api/auth/…`.
- Neither cookie has a `Domain`, so each belongs to the one subdomain it was set at (`cookies/index.mjs:25-26, 39`;
  the repo doesn't turn on cross-subdomain cookies).

**30 days idle: yes.** `expiresIn` is 30 days; `updateAge` is how often a session in use is pushed out again. Each use
at least `updateAge` after the last push sets the end to "now + 30 days". Read: `session.mjs:180-203`; docs
`docs/content/docs/concepts/session-management.mdx:25-38`. Tried: a session with 28 days left went back to 30 on its
next use and got a fresh 30-day cookie; one past its end was refused and its row deleted. With `updateAge` of one day
a customer is signed out between 29 and 30 days after their last visit. Staff use the same two settings for 12 hours
(`src/lib/auth.ts:122-124`). There is no separate "at most N days in total" setting.

Caveats:

- **The browser's cookie must be rolled by the repo.** A page can't set cookies while it renders, so the repo gives
  the cookie a fresh lifetime before each page (`src/features/auth/session-cookie.ts:15-28`, `src/proxy.ts:8-14`).
  That code names the staff cookie and 12 hours (`session-cookie.ts:4, 7`). The customer cookie needs the same, with
  30 days. Without it a customer is signed out 30 days after signing in, however active.
- **The secret.** If the setting `BETTER_AUTH_SECRETS` (plural) is ever used, it overrides each setup's own `secret`
  (`create-context.mjs:70-78`), and both setups would sign with the same key. The repo uses `BETTER_AUTH_SECRET` only
  (`src/lib/secret.ts:6-13`). A second key can be derived from the one secret, as `scramble()` does per purpose
  (`src/lib/secret.ts:19-22`). Inferred: a shared secret matters mostly if Better Auth's own verification links were
  used, since those are signed with the secret and carry only the email
  (`better-auth/dist/api/routes/email-verification.mjs:14-20`).
- **Does the portal need a web address for Better Auth at all?** The staff pages use server actions; `/api/auth` is
  kept "for the library" (`src/app/api/auth/[...all]/route.ts:4-10`). Inferred: the customer setup could have no route,
  and then Better Auth's own endpoints for customers can't be reached from outside. If it gets one, `src/proxy.ts:19`
  must skip it as it skips `api/auth`.

## 3. How staff logins are set up today, and what a second setup could reuse

One Better Auth setup per workspace database, built by `createAuth(db, …)` (`src/lib/auth.ts:104-213`) and kept per
open database by `getStaffAuth(workspace)` (`src/lib/auth.ts:217-231`). The Drizzle adapter is given the whole
workspace schema (`src/lib/auth.ts:125`). `/api/auth/*` finds the workspace from the subdomain and hands the request
over (`src/app/api/auth/[...all]/route.ts:6-10`). Pages ask `getSession` (`src/features/auth/current-user.ts:29-40`).

Who does what:

| Piece | Done by | Where |
| --- | --- | --- |
| Checking the password, same time for an unknown email | Better Auth | `src/features/auth/sign-in.ts:24-36`; `better-auth/dist/api/routes/sign-in.mjs:320-340` |
| Sessions, the cookie, sign-out, idle sign-out | Better Auth, plus the repo's cookie roll | `src/lib/auth.ts:124`; `session-cookie.ts:15-28` |
| Sign-up and the verification link | **Repo only.** Better Auth's are switched off | `src/features/auth/unfinished-sign-ups.ts:1-4, 97-127`; `verification.ts:54-129`; `src/lib/auth.ts:152-153, 177` |
| Writing the login once verified | Repo: inserts the `user` and `account` rows itself | `src/features/auth/verification.ts:117-129` |
| Password hashing | Better Auth's function, called by the repo | `unfinished-sign-ups.ts:8, 31, 91-94` |
| Lockout (5 wrong, 15 minutes, an email) | **Repo**, run before and after Better Auth's sign-in | `src/features/auth/lockout.ts:19-69`; `src/lib/auth.ts:178-205` |
| 20 failed sign-ins per IP | **Repo**, in the region database | `src/features/auth/ip-limit.ts:15-19`; `src/lib/ip-limit.ts:19-64` |
| Leaked-password check | **Repo** (Have I Been Pwned), not Better Auth's plugin | `src/lib/leaked-passwords.ts`; `src/lib/auth.ts:59-69`; `password-rule.ts:24-26` |
| Password length (10) | Repo | `src/features/auth/password-rule.ts:6-19` |
| Reset link: made, used once, 60 minutes, signs out everywhere | Better Auth | `src/lib/auth.ts:155-173`; `password-reset.ts:35, 73` |
| Reset link: one email a minute, newest link only | **Repo**, on top | `src/features/auth/reset-emails.ts:13-29` |
| Sign-in history | Repo, from Better Auth's database hooks | `src/lib/auth.ts:127-148`; `sign-in-audit.ts` |
| Plugins | Two tiny server-only ones of the repo's, and `nextCookies()` | `src/lib/auth.ts:45-69, 206-211` |

Usable as-is by a customer setup:

- The password rule and the leaked-password check (`password-rule.ts`, `src/lib/leaked-passwords.ts`): they know no
  table.
- `hashPassword` / `verifyPassword`, and the "same time for a wrong email" pattern (`unfinished-sign-ups.ts:84-95`).
- The two small plugins (open a session after verifying; ask the leaked-password check) and `nextCookies()`: they work
  on whichever setup they are in (`src/lib/auth.ts:45-69`). `requestIp`, `trustedOrigins` and the base address too
  (`src/lib/auth.ts:24-37, 83-85`); some are private to the file today.
- The shape of `createAuth` and `getStaffAuth`: a second function beside them, with its own kept list.
- `ipLimit()` itself (`src/lib/ip-limit.ts`).

Tied to staff tables, so to be written again or made to take a table:

- `lockout.ts` reads and writes `user.failedSignIns` / `lockedUntil` (`lockout.ts:7, 22-29, 43-51`), and counts its
  email as a staff email (`lockout.ts:60`).
- `reset-emails.ts` and `password-reset.ts` name `user` and `verification` (`reset-emails.ts:4`,
  `password-reset.ts:8, 69`).
- `session-cookie.ts` names the staff cookie and 12 hours (`session-cookie.ts:4, 7`).
- `failedSignIns` counts in a region database table (`src/features/auth/ip-limit.ts:7, 15`), and `ipLimit()` accepts
  only the main or a region database (`src/lib/ip-limit.ts:17`). ADR 0007 puts customers' limits in the workspace
  database, so this needs a small change or a decision.
- `sign-in-audit.ts`, `handover.ts`, `current-user.ts` and the staff emails (`countStaffEmail`): staff only.
- Unfinished sign-ups are in the region database and make a whole workspace (`unfinished-sign-ups.ts`,
  `verification.ts:95-112`). The pattern carries over; the code doesn't.

## 4. Tying a login to a `customer` row

**Yes, two ways. Both tried.**

- **The repo writes the login row itself when the link is confirmed**, as it does for staff
  (`src/features/auth/verification.ts:117-129`): one row in the login table, one in the account table with
  `providerId: "credential"`, the login's ID as `accountId`, and the password hash. Better Auth's sign-in needs exactly
  that (`better-auth/dist/api/routes/sign-in.mjs:320-322`). The row can carry the customer's ID as its own ID, or a
  `customer_id` column with a real foreign key to `customer.id` (`src/db/workspace-schema.ts:169-189`). Tried with
  both at once: the customer signed in, and the session gave back the customer's ID.
- **Or Better Auth's own sign-up, with a hook.** `databaseHooks.user.create.before` may return changed data, and the
  ID in it is kept. Read: `init-options.d.mts:1288-1296`, `better-auth/dist/db/with-hooks.mjs:7-31`. Tried: the hook
  found the customer by email and set `id` and `customerId`. The browser can't set the field itself when it is
  `input: false` (tried: "customerId is not allowed to be set").

What to know:

- The foreign key is a Drizzle matter. Better Auth's own "references" are only for its schema generator
  (`get-tables.mjs:133-143`), which the repo doesn't use.
- The field must be declared in `additionalFields` (see 1). With Better Auth's own sign-up it must be
  `required: false` there, or sign-up fails before the hook runs (tried: "customerId is required"). The column itself
  can still be required.
- **Better Auth's login table needs its own `email` and `name` columns** (`get-tables.mjs:154-166`), and signs in by
  looking the email up there. So the customer's email is stored twice, in `customer` and in the login, and a change to
  one has to reach the other. Own code could look the customer up and keep no second copy.
- Better Auth's own sign-up doesn't fit the portal's rules (`docs/requirements/later/portal.md:9-13`), for the same
  reasons staff sign-up doesn't use it:
  - it writes the login, with its password, before the email is verified;
  - its verification link is a signed token, not a stored one (`email-verification.mjs:14-20`). Tried: the same link
    worked twice, and nothing makes an older link stop when a newer one is sent;
  - for an email that already has a login it answers with a made-up user, so as not to reveal it
    (`better-auth/dist/api/routes/sign-up.mjs:155-182`). Tried: with UUID logins the made-up ID had another shape, so
    the two answers could be told apart unless `customSyntheticUser` is written;
  - a hook that refuses (no such customer) answers "Failed to create user" (tried).

So: the first way. It is the staff way, and the portal's rule is that the customer record "is made on confirming if
none exists" (`portal.md:10`).

## 5. What "own small login code" would need

To write, and to test as hard as staff sign-in is:

- a session table (a hash of a random token, the login, the end time, last use), and a cookie carrying the token. No
  signing is needed if the token is long, random and stored only as a hash: the repo already does this for the browser
  that waits on a sign-up (`unfinished-sign-ups.ts:48-52, 69-78`);
- reading the session on each page, pushing its end out (the 30 days), deleting it at sign-out and when it has ended;
- sign-in that takes the same time for a wrong email as for a wrong password (`unfinished-sign-ups.ts:84-95`);
- reset links (random, stored as a hash, used once, 60 minutes, newest only) and signing out everywhere on a reset;
- change password for the profile (`portal.md:31`), asking for the current one;
- lockout, the IP limit, the leaked-password check and the sign-up with its link. These are the repo's own code
  either way (see 3).

What the installed Better Auth still offers such code:

- `better-auth/crypto`: `hashPassword`, `verifyPassword` (scrypt), `generateRandomString`, `constantTimeEqual`,
  `makeSignature`, `signJWT` / `verifyJWT`, `symmetricEncrypt` / `symmetricDecrypt`
  (`better-auth/dist/crypto/index.mjs:69`, `crypto/password.mjs:1-13`). The repo already imports the first two
  (`unfinished-sign-ups.ts:8`).
- `better-auth/api`: `getIP`, which `requestIp` uses (`src/lib/auth.ts:83-85`).
- `better-auth/cookies`: cookie parsing helpers (`better-auth/dist/cookies/index.mjs:363`).

Inferred: own code is roughly the session, reset and change-password parts, a few hundred lines with their tests.
What it saves is the second email column and the trap in 6. What it costs is that sessions and reset links, the parts
most often got wrong, stop being a maintained library's.

## 6. Docs, changelog and known issues on several setups

- **The docs have no page on running two setups.** Searched `docs/content` at `v1.7.31` for "multiple instances",
  "two instances", "second instance" and the like. The only mention is in passing: "If you're using multiple
  authentication systems or custom cookie names" (`docs/content/docs/plugins/passkey.mdx:574`). The options
  themselves are documented (see 1 and 2).
- **#13577, open, 23 Dec 2026, no replies: "auth.api calls inside another instance's hook use that instance's
  database".** Better Auth remembers "the database in use" in one place for the whole process and doesn't check whose
  it is. Read: `@better-auth/core/dist/context/transaction.mjs:23-29`; a web request sets it
  (`better-auth/dist/auth/base.mjs:46`). **Tried on 1.7.31, with both setups on one database:** inside a hook of the
  staff setup,
  - the customer setup's `getSession` said "nobody" for a valid customer session;
  - the customer setup's `signInEmail` **accepted the staff password**, signed in as the staff member and wrote the
    session into the staff table.

  Called on its own, outside the other's hook, the customer setup did neither. Wrapping the call in `runWithAdapter`
  (the workaround the issue names) also put it right (tried). The repo's hooks call only its own database functions
  (`src/lib/auth.ts:127-148, 178-205`), so nothing does this today. The rule for 3c: neither setup's hooks, nor code
  running inside its web handler, may call the other setup. Calls one after the other are fine (tried: both sessions
  read from one request).
- #12122 and #12826 (closed, November 2026): plugin table names leaked between setups. Fixed in 1.7.19 (see 1).
- #13309 (closed, December 2026): a second setup over the same `cimd` plugin threw. The repo doesn't use it. Title
  only read.
- #12454 (open): Better Auth has no "newest reset link only". Tried: two reset links asked for one after the other
  both worked. The repo adds the rule for staff (`reset-emails.ts:25-29`); customers need it too.
- #9695 (open): `lastLoginMethod` ignores `cookiePrefix`. Not used.
- #11359 (open): a request for logins that are unique per tenant, natively. Title only read. It is what the repo gets
  by having a database per workspace.
- Changelog (`packages/better-auth/CHANGELOG.md` at `v1.7.31`): nothing on two setups beyond the 1.7.19 fix and the
  1.7.22 schema check.

Inferred from the run of issues: two setups in one process is used by others and gets fixed when it breaks, but it is
not a documented, tested-first way of using Better Auth. An upgrade can break it.

## Recommendation

**Reuse Better Auth as a second setup per workspace database**, built beside `createAuth`:

- tables `customer_login`, `customer_session`, `customer_account`, `customer_verification`, found by `modelName` in
  the one workspace schema;
- cookie prefix of its own, `session: { expiresIn: 30 days, updateAge: 1 day }`, a secret derived from the app's,
  no two-factor plugin, Better Auth's sign-up and verification paths switched off as for staff;
- sign-up, the 24-hour link and "make the customer on confirming" in the repo's own code, writing the login row with
  a foreign key to `customer`;
- lockout, the IP limit, "newest reset link only" and the cookie roll made to work for the customer tables.

The 3 strongest reasons:

1. **It works on the installed version, and was tried**: separate tables, separate cookies on one subdomain, the same
   email with two passwords, 30 days idle.
2. **It is the staff pattern again.** The repo already knows how to wrap Better Auth, and ADR 0007 asks that every
   hardening of staff sign-in be made for customers too. One library and one pattern make that a copy, not a design.
3. **Sessions, reset links and change password stay a maintained library's**, and the profile's "change password"
   comes with it.

The risks:

1. **The nested-call trap (#13577).** Keep the rule in 6, and add a test that signs a customer in with a staff
   password and expects a refusal. Check the issue at each Better Auth upgrade.
2. **Two setups is not a documented way.** Keep the experiment as a test in the 3c slice: both setups on one test
   database, both cookies, sign-out of one.
3. **The repo's own protections are written for staff tables** (see 3). Each must be made for customers and tested
   there. That is most of the work, and it is the same work with own code.
4. **The customer's email is stored twice** (see 4). The spec must say what happens to the login when staff change a
   customer's email, and when customers are merged (Release 5).
5. **A second set of Better Auth web addresses** if a route is added. Inferred: leave it out unless something needs it.

Decisions this leaves for the 3c spec, which `CLAUDE.md` says to ask the owner: the wording and sender of customers'
sign-in emails; where the customers' IP limit is counted (ADR 0007 says the workspace database; staff's is in the
region database); what a customer's login does when their email is changed.

## Not confirmed

- **On real Postgres (Neon) and inside Next.js.** The trials ran on PGlite with plain Node, calling Better Auth
  directly. `nextCookies()` with two setups, the cookie roll in `src/proxy.ts`, and a Vercel preview were not tried.
- **The trial scripts are not saved in the repo** (the task allowed one file). They were in the session's scratch
  folder and may be gone. What they did is described under "Tried" above; nothing here depends on them beyond that.
- **Replies on the GitHub issues.** Only GitHub's search could be reached, which gives an issue's first post and
  state, not its replies or linked fixes. #13309, #9695, #11359 and #11061 were read by title only. Whether a fix for
  #13577 is planned is unknown.
- **The docs website** (better-auth.com) was not read, only the docs' source files at the tag. Releases after 1.7.31
  were not looked at.
- **The same secret for both setups** was tried only for the session cookie. That a staff verification link would be
  accepted by a customer setup with the same secret is inferred, not run, and doesn't arise if Better Auth's
  verification stays switched off.
- **No route for the customer setup** (server actions only) is inferred from how staff pages work; not run.
- **The `secrets` (plural) override** was read in the code, not run.
- **Memory and start-up cost** of two setups per open workspace was not measured.
- **The size of "own small login code"** is an estimate.
- In passing: `src/features/auth/password-reset.ts` said a reset uses the link up and signs out every session "in one
  transaction". Better Auth does that only when the adapter's `transaction` option is on
  (`init-options.d.mts:783-789`), and `src/lib/auth.ts` doesn't set it. **Settled in #453:** Better Auth signs the sessions
  out before it changes the password (`better-auth/dist/utils/password.mjs:31-46`), so a sign-out that fails leaves the old
  password working. A test holds it to that order.
