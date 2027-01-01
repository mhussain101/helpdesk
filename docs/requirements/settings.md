# Settings

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## The Settings pages

- **Settings**: a full page at `<subdomain>.chatnow.help/settings` with its own menu and no tickets on screen, opened
  from a Settings icon, left with "Back to inbox". Owner and admins only. Opens on "Workspace" (name, subdomain, data
  region read-only, and the time zone, shown to the owner only). No home page and no settings search. Personal things
  stay in the avatar menu. [§1g]
- Two pages: **Workspace** (name, subdomain, data region read-only, time zone) and **Email** (built-in address, sender
  name; own domain from 3b). Built for the owner, the only staff member until Release 4; the read-only view for admins
  arrives with roles. [§1k]
- **The Settings icon** is at the bottom of the rail, above the avatar; on a phone, under More. [§1k]
- **The workspace's time zone** is still asked at sign-up (D74). Only the owner sees or changes it. It is for business
  hours, SLAs and rules (Release 7), never for showing times to other people. [§1g]

## Workspace

- Title "Settings"; menu "Workspace" and "Email"; "Back to inbox". Fields "Workspace name", "Subdomain" with "Change
  subdomain", "Data region" with "Can't be changed", "Timezone" (one word, here and on sign-up; "Choose a timezone",
  "Choose a timezone from the list"). "Save changes", "Saving", then "Changes saved". While the page opens: "Loading
  your settings…". [§1k]
- **File storage**, in Settings, Workspace, under Timezone: "Files: **310 MB of 1 GB used**". When full: "Files: **1 GB
  of 1 GB used.** New files can't be attached, and files customers send are left out." [§1l]

## The Change subdomain dialog

- **The Change subdomain dialog**: "Your helpdesk moves to the new address straight away. Everyone is signed out and
  signs in there. The old address takes people to the new one for 90 days, and your helpdesk's email address changes
  with it." Fields "New subdomain" and "Your password"; button "Change subdomain", "Changing subdomain" while busy.
  Errors: "That subdomain is taken", "That password is wrong", "You've changed the subdomain twice in 30 days. You can
  change it again on 23 Jan 2027." *(An empty password says "Enter your password". Typing the subdomain they already
  have says "That's already your subdomain", with no Available or Taken pill, and uses up no change. A wrong password
  here counts towards the account lock like one at sign-in: 5 in a row, sign-in's included, lock the account for 15
  minutes and send the usual "Your account was locked" email. The owner stays signed in, and the dialog says "This
  account is locked for 15 minutes after too many wrong passwords." In "Your recent sign-ins" each wrong try is a "Wrong
  password" line, and the change itself shows as "Signed out: subdomain changed".)* [§1k]
- **The Change subdomain dialog** is titled "Change subdomain" and has a "Cancel" button. At the limit it shows only the
  limit sentence and "Close". After a change the owner lands on the new address's sign-in page with "Your subdomain is
  now acme-help. Sign in to carry on." [§1k]

## Email

- **Settings, Email stays one page**, with three parts: the built-in address, "Your own support addresses" and "Send
  from your own domain". No new menu entries. [§1l]
- **Settings, Email**: "Your helpdesk's email address", `acme@mail.chatnow.help`, with "Copy" and the help "Email sent
  to this address becomes a ticket, and your replies come from it." "Sender name", with the help "The name customers see
  on your emails." The limit: "You can email customers 100 times a day. 37 used today." *(Until the owner types a sender
  name of their own, it is "<workspace name> Support" and follows the workspace's name, also after the page was saved
  with it untouched; untouched, it is accepted even over 60 characters. Renaming the workspace then asks first, in a
  dialog: "Change the sender name too?" / "The name customers see on your emails will also change, from Acme Support to
  Bolt Support." / "Proceed" / "Cancel". Proceed saves both; Cancel saves nothing and keeps what was typed. A sender
  name the owner typed stays, and nothing is asked.)* [§1k]
- **Sender name**: at most 60 characters; errors "Enter a sender name" and "Use 60 characters or fewer". After "Copy"
  the button reads "Copied" for 2 seconds. [§1k]
- **Settings, Email: the built-in address** keeps its help while it is where replies come from. Once a reply address is
  in use: "Email sent to this address becomes a ticket. Your replies come from support@acme.com." [§1l]

## Customer portal

- **Settings, Customer portal** (from 3c): the portal on or off, and who can sign up.
  [`later/portal.md`](later/portal.md), "The Customer portal settings". (owner, 1 Jan 2027, #168)

## Your details

- The switch for emails about tickets, **off by default**: "Email me about new tickets and customer replies". It covers
  the bounce email too. [§1k]
