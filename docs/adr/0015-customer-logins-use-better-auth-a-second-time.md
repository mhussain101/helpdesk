# Customer logins use Better Auth a second time

A customer's login is run by Better Auth, the library that runs staff logins, set up a second time over the same workspace database. Each setup has its own tables, its own cookie and its own secret. The owner chose it while planning Release 3c (1 Jan 2027, #168). It settles what [ADR 0007](0007-customer-logins-live-in-the-workspace-database.md) left open, and amends [ADR 0010](0010-staff-logins-live-in-the-workspace-database.md), which set Better Auth up once per workspace database: from 3c it is set up twice there, once for staff and once for customers.

It was tried first, on the installed version (1.7.31): [`docs/research/better-auth-customer-logins.md`](../research/better-auth-customer-logins.md). One browser held a staff session and a customer session at the same subdomain, the same email had two logins with different passwords, and signing the customer out left the staff member signed in. The trial ran on an in-memory Postgres, not on Neon and not inside the app: the first login ticket proves it there.

## The other way

- **Login code of our own** for customers: password hashing, sessions, cookies and reset links. A few hundred more lines to write and keep safe, for the part of a login where a mistake costs most. Nothing would depend on two setups of one library living together, which its documentation doesn't describe.

## The decision

- **Two setups, one database.** The customer setup has its own login, session, password and link tables beside the staff ones, and its own cookie name and secret. *Amended 1 Jan 2027 (#458), the owner: it was also to have an address of its own for the library's routes. It has none: customers sign in only through the app's own pages, so nothing of the library can be reached from outside. The first login ticket confirms that this works.* A staff session is never a customer session, nor the other way.
- **Better Auth does** the password hash and its check, sessions and their cookie, the 30-day idle sign-out, reset links and changing a password.
- **Our own code does**, as it does for staff: sign-up and its 24-hour link, writing the login when the link is opened, lockout after 5 wrong passwords, the limits per IP address and per address, the list of recent sign-ins, and never revealing whether an email has a login. Each is written for customers and tested there; none is shared by pointing the staff code at other tables without a test of its own.
- **A login belongs to one customer record**, in the same database, and can't exist without it.

## Consequences

- **A customer's email is stored twice**, on the customer record and on the login. They are kept the same by ending the login when staff change the record's address (`docs/requirements/later/portal.md`); nothing else changes either.
- **An open fault in Better Auth** ([#13577](https://github.com/better-auth/better-auth/issues/13577)): a sign-in for one setup, called from inside the other's hook, checked the password against the wrong setup. Nothing in the app calls one setup from inside the other, and nothing may. A test signs a customer in with a staff member's password, and a staff member in with a customer's, and expects both refused.
- **Every Better Auth upgrade is checked against both setups**: the tests above, and one that a browser can hold both sessions.
- **The limits per IP address** for customers are counted in the workspace database, as ADR 0007 says. Today's counter works only on the main and region databases, so the login spec gives it a third place.
- If two setups ever stop working together, the fallback is the other way above: the tables are our own schema either way, so the logins and passwords stay.
