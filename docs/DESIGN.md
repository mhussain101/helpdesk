# ChatNow design

How the app looks and behaves on screen. The owner decided all of it on 20 Dec 2026 (baseline §1c);
the pictures are on the sign-up canvas: https://claude.ai/artifact/KM5etHbxf6jNkRA26qqemA
(rows "Combined design" and "States"). The app's own screens (Release 2) were decided on 21 Dec 2026 and are on
the "Agreed layout" page of the app-layout canvas: https://claude.ai/artifact/RCDHYhZL8zwzJs2FL8Qi8G. They carry
over the four-pane layout the owner agreed on 10–11 Dec, in the 20 Dec look. This file replaces the old 766-line
DESIGN.md, which is kept only in the archive.
The screens of Release 3 part 3a were decided on 24 Dec 2026 and are on https://claude.ai/artifact/Wom8ubjh2ytdFfTvzYg1mc.
The screens of part 3b were decided on 26 Dec 2026 and are on https://claude.ai/artifact/DYabQk6MrVGWcdDi9a8Smr.

If a screen needs something this file doesn't cover, ask the owner and add the answer here. Don't invent a rule.

**See it all**: the page `/components` (#223, #224) shows every shared component in every state, with its name in the code. It
works locally and on previews, needs no sign-in, and is never on the live site. A new shared component or state goes on it.

## The look in one line

Friendly and rounded, with one violet accent that means "needs you".

## Who we design for

Four people. Every screen has one **main person**; when needs conflict on that screen, theirs win. Taken from the
archived PRD (§2 personas, §3 journeys and their user stories) and updated where a later decision in
`docs/requirements/baseline.md` changed it. The baseline wins if the two disagree. "R5" means Release 5: these lines
explain who a screen is for and never bring a feature forward.

| Person | Role | Main person on | Good feels like |
| --- | --- | --- | --- |
| **Aisha** | Agent | Inbox, ticket, customer panel and page, search, live chat | "I never hunt for anything" |
| **Priya** | Owner | Sign-up, onboarding, workspace settings, reports, billing | "I set this up in an afternoon and I trust it" |
| **Marco** | Admin | Agents, groups, fields, views, macros, rules, SLAs, audit log | "I can test a rule before it goes live" |
| **Tom** | Customer | Web form, chat widget, help centre, customer portal, emails | "Quick answer, and I didn't repeat myself" |

The examples in this file also use a customer called "Priya Shah". She is sample data, not Priya the owner.

### Aisha, agent

- **Who**: a full-time agent who handles 40 to 80 tickets a day, with email and chat at once (up to 3 chats by default).
- **Needs**: one queue, fast replies, context on the customer, AI drafts she can trust, chats that never drop.
- **Frustrated by**: switching tabs between tools; colliding with a colleague on the same ticket; retyping the same
  answers.
- **Her day**: signs in and goes Online; opens "Unassigned in my group" and picks a ticket; sees if a colleague is
  already on it; reads the summary; asks for a draft and edits it; previews a macro, then sends; takes a chat,
  replies, and transfers it with a note; sets another ticket to Pending so the reminder is automatic.
- **What she wants from each area**:
  - *Queue*: always know what needs doing, who has it and what to do next. Lists that update themselves, so she
    never picks up a ticket someone just took (R4). Saved views (R5). Time left on each SLA, most urgent first (R7).
  - *Ticket*: the conversation, its properties and the customer's recent history side by side, without hunting.
  - *Reply box*: unmistakable whether she is writing to the customer or her team, so an internal note never leaks.
    One-click macros for repeat answers (R5). Help articles inserted from the box (R8).
  - *Search*: find past conversations while a customer is waiting.
  - *Mistakes*: delete a ticket and get it back. Clear a spam wave or reassign a queue in one go (R5).
  - *Chat*: chats and tickets in one list; only as many chats as she can handle well; messages that arrive at once and
    in order; several chats open, each with its customer's history; reconnects by itself (R6).
  - *Alerts*: assignments, mentions, new chats and SLA breaches reach her when the tab is in the background.
  - *AI*: drafts, summaries and suggestions that make her faster while she decides what is sent (R9).

### Priya, owner

- **Who**: founder or head of ops at a 12-person ecommerce brand in Manchester. She signs the business up, pays, and
  is responsible for compliance.
- **Needs**: set up in an afternoon; know the data is safe; see whether support is getting better.
- **Frustrated by**: Zendesk setup that takes weeks; an unclear GDPR position; reports she can't trust.
- **Her journeys**:
  - *Setting up*: signs up, verifies her email, names the workspace, connects her support address, puts the widget on
    her site, invites two agents, then sends a test email and a test chat and sees both arrive. Target: sign-up to a
    working helpdesk in under 15 minutes.
  - *A data request*: a customer asks to be erased. She finds them, exports their record, erases them, and can prove
    it was done (R10).
- **What she wants from each area**:
  - *Sign-up and onboarding*: finish in one sitting, so her team can answer customers the same day.
  - *Trust*: no other business can ever see her customers' data. Nobody can change settings or see data their role
    doesn't allow. A stolen password isn't enough to get in (R4).
  - *Email*: customers keep using the address they know, and replies come from it and look professional (R3).
  - *Keeping promises*: urgent customers answered first, on her business hours (R7).
  - *Data*: old tickets and chats deleted after a period she chooses; every sensitive action recorded (R10).
  - *Reports*: volumes, response times and SLA results that show if the team is keeping up and where to act (R11).

### Marco, admin

- **Who**: support lead at a SaaS company in Lisbon with 8 agents. He builds the rules.
- **Needs**: triggers, automations and views that behave predictably; a way to test them; starter rules that just work.
- **Frustrated by**: rules that loop, overwrite each other or silently skip tickets; no dry run; macro sprawl.
- **His journey**: adds a "Product area" drop-down and a "VIP" checkbox; builds a rule that raises priority and tells
  the Escalations group; previews which open tickets it would hit before saving; clones a view, edits its columns and
  shares it with one group; checks who changed the SLA policy.
- **What he wants from each area**:
  - *Starting out*: sensible groups, views, notifications and automations already there, so the first ticket works.
  - *Team*: agents have access exactly while they work there (R4). Tickets and chats reach the group that can solve
    them.
  - *Fields and forms*: capture what routing and reports need, on a form that stays short (R5).
  - *Rules*: see the count and the matching tickets while editing, with nothing changed until he saves. Copy a rule
    that works and never break the original (R7).
  - *Proof*: explain any outcome. Who or what changed a ticket, a rule or an SLA clock, and when.
  - *Chat widget*: put a branded widget on the site by copying one snippet, without a developer (R6).
  - *Help centre*: categories customers can browse easily, with internal guides kept internal (R8).

### Tom, customer

- **Who**: buys from Priya's store and contacts support **from his phone**.
- **Needs**: a quick answer, ideally from an article. If not, a person who already has the context, with his earlier
  emails and chats in one place.
- **Frustrated by**: repeating himself; chat that vanishes on reload; no reply for days with no explanation.
- **His journey**: searches the help centre for "return label" and the article doesn't help; starts the web form and is
  offered articles as he types; sends it and gets a confirmation with a reference; later opens chat and types straight
  away; sends a photo; the page reloads and the chat carries on; the agent turns it into a ticket; he follows both in
  the portal.
- **What he wants from each area**:
  - *Web form and email*: a short form with photos attached (R3), and replies that land in the same ticket.
  - *Portal*: all his requests in one place, and replying there instead of digging through email (R3).
  - *Chat*: type first, give details only if asked. Keep his place across pages and reloads. Leave a message when
    nobody is online. No queue position or estimated wait is shown (baseline §1h) (R6).
  - *Help centre*: fast on a slow phone connection, in the store's branding, in his language, easy to search (R8).
  - *Honesty*: know when AI helped write a reply, and who handles his data (R9; whether he sees a label is still open,
    baseline §8).

Two more people use the product but have few screens: the **developer** who adds the widget and webhooks to a
business's site, and the **platform operator** (baseline §2).

## Colour

Every value is a token in `src/app/globals.css` (`@theme`). Components use the token, never a hex, and never a
`dark:` class: each token has a light and a dark value, and the dark values apply when the device asks for dark
(`prefers-color-scheme: dark`). Contrast is the WCAG 2.2 ratio against the background named.

| Token | Light | Dark | Used for | Contrast light / dark |
| --- | --- | --- | --- | --- |
| `accent` | #6D28D9 | #7C3AED | Primary button fill | white text 7.1 / 5.7 |
| `accent-hover` | #4C1D95 | #6A26D3 | Primary button on hover | white text 11.0 / 7.4 |
| `accent-pressed` | #2E1065 | #521FA0 | Primary button while pressed | white text 15.2 / 10.2 |
| `accent-text` | #6D28D9 | #C4B5FD | Links, focus ring, selected-row bar, the logo | 6.6 on `page` / 9.4 on `surface` |
| `accent-text-hover` | #4C1D95 | #DDD6FE | Link on hover | 10.1 on `page` / 12.5 on `surface` |
| `accent-deep` | #2E1065 | #2E1065 | The sign-up panel | white 15.2; `panel-text` 12.8 |
| `panel-text` | #EDE9FE | #EDE9FE | Body text on the sign-up panel | 12.8 on `accent-deep` |
| `panel-tick` | #C4B5FD | #C4B5FD | Ticks on the sign-up panel | 8.3 on `accent-deep` |
| `ink` | #1C1530 | #EEEBF5 | Headings and body text | 17.5 / 14.7 on `surface` |
| `muted` | #4B4363 | #ABA4C2 | Secondary text, help text, ".chatnow.help" | 9.2 / 7.3 on `surface` |
| `page` | #F6F5FB | #121019 | Page background behind cards | |
| `surface` | #FFFFFF | #1C1829 | Cards and fields | |
| `card-edge` | none | #2A2440 | 1 px border of a card alone on a page (dark only; light uses the shadow) | |
| `field-border` | #8B84A3 | #77708F | The edge of every field | 3.5 / 3.7 on `surface` |
| `busy` | #6B7280 | #6B7280 | A button while its action runs | white text 4.8 |
| `danger` | #B91C1C | #FCA5A5 | Field errors, the error border, an unmet rule's X | 6.5 / 9.1 on `surface` |
| `success` | #166534 | #86EFAC | A met rule's tick, "Available" | 7.1 / 12.3 on `surface` |
| `selected-row` | #F1F5F9 | #2A2440 | Background of the selected row (with a 3 px `accent-text` bar) | bar 6.5 / 8.0 on it |
| `pill-available` | #DCFCE7 | #0F2A1A | Fill of the "Available" pill (Pills, below) | |
| `pill-available-text` | #166534 | #86EFAC | Text, outline and tick of the "Available" pill | 6.5 / 10.9 on its fill |
| `pill-taken` | #FEE2E2 | #3B1219 | Fill of the "Taken" pill | |
| `pill-taken-text` | #991B1B | #FCA5A5 | Text, outline and X of the "Taken" pill | 6.8 / 8.6 on its fill |
| `line` | #E4E1EE | #2A2440 | 1 px borders inside the app: panes, rows, sheet edges, menus | |
| `message-fill` | #F3F1F9 | #241F33 | A customer's message in a ticket | `ink` 15.6 / 13.5; `muted` 8.2 / 6.7 |
| `note-fill` | #FFFBEB | #2B2410 | An internal note, and the composer in note mode | `ink` 16.9 / 13.1 |
| `note-edge` | #FDE68A | #7C5E14 | 1 px solid edge of a note (the lock and the words carry the meaning) | |
| `note-text` | #92400E | #FCD34D | The lock icon and "Internal note" label | 6.8 / 10.7 on `note-fill` |
| `pill-new` | #EDE9FE | #2A1F4A | The New badge's fill; the avatar and the empty-state icons (as on the "Agreed layout" canvas) | |
| `pill-new-text` | #5B21B6 | #C4B5FD | The New badge's text and outline; the avatar's letters and the empty-state icons | 7.6 / 8.2 on `pill-new` |
| `scrim` | rgba(28,21,48,0.32) | rgba(0,0,0,0.55) | Behind a side sheet | |
| `float-shadow` | 0 12px 40px rgba(28,21,48,0.18) | none, a 1 px `line` ring | Side sheets and menus | |

In light mode `accent` and `accent-text` are the same violet. In dark mode they split: a violet dark enough to
hold white button text is only 3.0:1 as text on a dark card, so links and focus use the lighter `accent-text`.
In both modes each button step is at least 1.4× darker than the one before (dark: 1.47×, then 1.72×).

**Violet means "needs you".** `accent` and `accent-text` are only for what a person can act on: the main button, links,
focus, the selected row, and the New badge (a ticket nobody has looked at yet). Waiting keeps its colours for
chat in Release 6. Never use it for decoration.

**Never colour alone.** Every state also has a word or a shape: a tick or an X beside a rule, "Taken"
in the pill, the message under a field, the 3 px bar on a selected row.

### Dark mode

- Follows the device's light/dark setting. A System / Light / Dark switch, saved per person, comes later with its
  own ticket; build the tokens so that switch only has to set the mode. It sits in the avatar menu as
  "Appearance: System / Light / Dark" (on phones, under More). Pages outside the app always follow the device.
- A card alone on a page has no shadow in dark mode (it can't be seen); it gets a 1 px `card-edge` border instead.
- The sign-up panel keeps `accent-deep` in both modes.

### Pills and status badges

A pill is fully rounded, 24 px high, 13 px semibold text, an icon or dot then a word, and a **1 px
outline in its text colour** (so its shape shows even where the pale fill doesn't).

| Pill | Fill | Text and outline | Dot | Text contrast |
| --- | --- | --- | --- | --- |
| Available | #DCFCE7 | #166534 | tick | 6.5 |
| Taken | #FEE2E2 | #991B1B | X | 6.8 |
| New | #EDE9FE | #5B21B6 | #6D28D9 | 7.6 |
| Open | #ECFDF5 | #065F46 | #059669 | 7.3 |
| Pending | #DBEAFE | #1E40AF | #2563EB | 7.2 |
| On-hold | #CFFAFE | #155E75 | #0891B2 | 6.5 |
| Waiting | #EDE9FE | #5B21B6 | #6D28D9 | 7.6 |
| Solved | #F1F5F9 | #475569 | #64748B | 6.9 |
| Due soon | #FEF3C7 | #92400E | #D76F04 | 6.4 |
| Overdue | #FEE2E2 | #991B1B | #B91C1C | 6.8 |

Dark mode: a dark fill with a light text, outline and dot (the dot takes the text colour).

| Pill | Fill | Text, outline and dot | Text contrast |
| --- | --- | --- | --- |
| Available | #0F2A1A | #86EFAC | 10.9 |
| Taken | #3B1219 | #FCA5A5 | 8.6 |
| New | #2A1F4A | #C4B5FD | 8.2 |
| Open | #0B2A22 | #6EE7B7 | 10.1 |
| Pending | #13233F | #93C5FD | 8.7 |
| On-hold | #0B2A33 | #67E8F9 | 10.4 |
| Waiting | #2A1F4A | #C4B5FD | 8.2 |
| Solved | #232736 | #CBD5E1 | 10.0 |
| Due soon | #33240A | #FCD34D | 10.4 |
| Overdue | #3B1219 | #FCA5A5 | 8.6 |

The dot is 8 px and `aria-hidden`; the word is what the badge says. New uses Waiting's violet (decided 21 Dec):
Waiting is a chat status and won't share a screen with New until Release 6. On-hold is cyan. Closed isn't shown
until Release 7 and has no colours yet.

**Priority** is not a badge. A row shows it only for High (a chevron and "High" in `ink`, 13 px semibold) and
Urgent (a double chevron and "Urgent" in `danger`, 13 px bold); Low and Normal show nothing.

## Type

- **Inter** for everything (400, 600, 700). **Space Grotesk 700**, letter spacing -0.02em, only for the
  one page title of each screen (the `h1`: "Let's set up your helpdesk", "Inbox", "Settings", the
  subject of an open ticket), the sign-up panel's headline and the "ChatNow" name in the logo (as drawn on the
  canvas; the logo is one image to screen readers). Never in rows, buttons, badges, labels or messages.
- Both fonts are bundled with the app through `next/font` and served from our own domain. Never load a
  font from another host at run time.
- The chat widget uses the system font; emails use system fonts (`-apple-system, "Segoe UI", Roboto, sans-serif`).
- Sizes on the pages outside the app: page title 44 px desktop, 30 px phone; panel headline 38 px desktop, 22 px
  phone; body and fields 16 px (never smaller in a field, or iPhones zoom in); labels 14 px semibold; help text and
  pills 13 px.
- Sizes inside the app: page title (the `h1`) 24 px; a pane's title (`h2`, e.g. "Inbox" beside an open ticket)
  Inter 600 18 px; messages and body 15 px; rows and table cells 14 px; fields still 16 px; labels 14 px semibold;
  help text, times, pills and history lines 13 px.
- Sentence case everywhere. Never Title Case or all capitals.

## Shape and depth

- **Buttons**: fully rounded (pill), 50 px high on sign-up and the other single-card pages. Inside the app: 40 px,
  or 36 px for small ones (in list and pane headers, Next and Previous, Edit and Delete); 44 px on phones.
- **Fields** (input, select): 12 px radius, 1.5 px `field-border`; 2 px `danger` when in error. 46 px high on the
  pages outside the app; inside the app 40 px (36 px for the Status, Priority and Assignee menus on a ticket),
  44 px on phones.
- **Tap targets** on phones are at least 44 × 44 px.
- **Cards**: 20 px radius on desktop, 16 px on phones.
- **Shadow** `0 8px 30px rgba(60,30,120,0.10)` only on a card that stands alone on a page (sign-up,
  sign-in, password reset, the holding page, dialogs); in dark mode a 1 px `card-edge` border instead.
  Cards inside the app are flat with a 1 px border. Side sheets and menus float with `float-shadow`.

## Buttons

- **Label centred** with flex (`inline-flex items-center justify-center`), a fixed height and `leading-none`,
  so the text can never sit off-centre.
- Says what will happen: a verb, or a verb and a noun ("Create workspace", "Add reply"). Never "Submit",
  "OK" or "Continue".
- One primary (violet) button per card or area; other actions are outline or text buttons.
- **Outline button**: the same pill, with a 1.5 px `accent-text` edge and `accent-text` label (hover:
  `accent-text-hover`). Used for "Sign in" on the landing page and "Change email address" on the holding page.
- Busy labels in use: "Creating workspace", "Signing in", "Sending link", "Setting new password",
  "Sending the email again", "Saving and sending email", "Sending reply" (owner, 24 Dec 2026, #142),
  "Sending test email", "Adding address", "Removing" (#203), "Adding domain", "Checking" (#205), "Saving" (#206), "Signing up" (#479), "Marking as solved" (#525), "Adding" (#524), "Sending files" (#506), "Signing out" (#512).
- **Not available yet** (e.g. "Send the email again" during its one-minute wait): Unavailable, below, with the reason
  written under it.

- **One component** (#224): `Button` in `src/components/ui.tsx`, and `ButtonLink` for a link that looks like one;
  `SubmitButton` is a form's main one. Never style a button on its own. Looks: primary, outline, danger (outline in
  `danger`: Delete, Suspend customer) and text (words only: Edit, Cancel). Sizes: 50, 44 (among a page's fields: Choose files), 40, 36
  and 32 px (a list row's), the last three 44 px on phones; a text button is always 36 px (44 px on phones). `/components` shows every look, size
  and state (locally and on previews, never on the live site).
- A button that can't be pressed while its form saves, such as Cancel in a dialog, is Unavailable for that time.

| State | Primary | Outline, danger and text |
| --- | --- | --- |
| Normal | `accent` fill, white text | Outline: `accent-text` edge and label. Danger: the same in `danger`. Text: `accent-text` words |
| Mouse over | `accent-hover` fill plus glow `0 6px 16px rgba(76,29,149,0.35)` | Outline and text: `accent-text-hover`. Danger: the Taken pill's fill and text |
| Pressed | `accent-pressed` fill, no glow, moves down 1 px | Its mouse-over look, moved down 1 px |
| Keyboard focus | 2 px `accent-text` outline, 3 px gap (`:focus-visible` only) | The same; text: 2 px gap |
| Busy | `busy` grey fill, label in the -ing form without dots ("Creating workspace"), no spinner. `aria-disabled="true"`; a second press does nothing; the new label is announced politely | Outline and danger the same; text: `muted` words, no fill |
| Unavailable | `busy` grey fill, `disabled`, label unchanged | Outline and danger the same; text: `muted` words, no fill |

Each step is at least 1.4× darker than the one before (primary: normal → mouse over 1.5×, mouse over → pressed 1.4×), so the
change is easy to see, and the glow and the 1 px move change the shape too.
With reduced motion asked for, the 1 px move and the glow transition are dropped; the colours stay.

## Forms

- One column. A visible label above every field; never a placeholder as the label.
- Every field has the right `autocomplete` (`email`, `new-password`, `current-password`, `organization`)
  and allows paste, so password managers work (WCAG 1.3.5, 3.3.8).
- **Errors** sit under their field: a red alert icon and the message in `danger`; the field gets a 2 px
  `danger` border, `aria-invalid="true"` and `aria-describedby` pointing at the message. No error summary box
  (D61). On a refused submit, focus goes to the first bad field and nothing typed is lost.
- **Every form is the shared form** (#455): `Form` in `src/components/form.tsx`, also for one field or a button alone. It does the line above, so
  never write by hand what finds the bad field or keeps what was typed. A plain `<form>` anywhere else fails `npm run check`. Give it the same
  `answer` as its fields, or `answer="no-refusals"` when no field of it is ever refused. The cursor moves at each new answer, to the first
  field marked as refused, in the page's order; with none marked it stays where it is. `emptied="password"` names a field that each answer empties:
  only sign-in has one. Fields with a button of their own inside another form, such as Add CC, go in a `FormPart`.
- **A message goes as soon as its field is changed** (decision 103, #435), and the fields do it themselves. Give a field its `error` and, as
  `answer`, the state that it came from: `error={state.fieldErrors.name} answer={state}`. Without the `answer` the form fails
  `npm run check`. The answer is an object kept in state, a new one each time the form is sent (`useActionState`'s, or the action's result in
  `useState`), so the same mistake sent again shows its message again. `answer="as-typed"` is only for a field that checks while the person types, as
  Subdomain does. A message about two fields goes when either is changed: the phone field does that for its country and number; between two fields, the
  form does, as sign-in's (decision 129). A new kind of field gets its error through `useFieldError` (`src/components/use-field-error.ts`).
- **One layout for every field** (#223): the label, the box, and the help or error under it are drawn in one place,
  `src/components/fields.tsx`, with the height (Shape and depth, above) chosen there too. A new kind of field uses it.
  Every field has these states, and `/components` shows them all (locally and on previews, never on the live site):

  | State | Look |
  | --- | --- |
  | Normal | `surface` fill, 1.5 px `field-border` edge |
  | Mouse over | The edge in `muted`; an error keeps its `danger` edge |
  | Keyboard focus | A 2 px `accent-text` ring, 2 px away from the box |
  | Error | A 2 px `danger` edge, with the red alert icon and the message under the field |
  | Help text | 13 px `muted` under the field; an error takes its place. `aria-describedby` points at whichever shows |
  | Unavailable | `page` fill and `muted` text, no mouse-over change, can't be used |

  **Unavailable** is for a field that can't be used at the moment. A value that can never be edited on that screen is
  a read-only value instead (Settings, below).
- **Checkbox** (#223): a 20 px box with 6 px corners, its label 12 px to the right in 15 px; the whole row is 44 px high
  and pressing the label ticks the box. Unticked it is `surface` with the usual edge; ticked, `accent` with a white tick, as
  a switch is. Unavailable, the tick is `muted`.
- **Date** (#223): one date, no time, in the browser's own calendar (`<input type="date">`). Its value is `YYYY-MM-DD`; the
  browser decides the order the date is shown in. It looks like a text field.
- **Password rule list** ("At least 10 characters") sits under the password field and updates from the
  first key: a red X and red text until met, then a green tick and green text. Screen readers hear
  "(done)" / "(not yet)" through a polite live region. The data-breach check is not in the list; it shows
  only as an error after submit.
- **Subdomain** (baseline §1g): the name in 16 px
  semibold, then ".chatnow.help" in `muted`. A long name is cut off before the suffix, never under it; the full address is written out below ("northwind-….chatnow.help
  is available"). The Available / Taken pill sits on the label row, to the right of the label.
  When taken, the field also shows the error "That subdomain is taken".

- **Data region** (#94, baseline §1d; place decided by the owner, 24 Dec 2026): a menu like Timezone and the last field
  on sign-up, right after it, listing "EU (Frankfurt)" and "UK (London)". The one for the visitor's country is
  selected; when there is none, the first line is "Choose a data region" (#213, §1m). Help text under it: "Where your
  customers' conversations and your team's sign-in details are stored. You can't change this later."

- **Email field help** (#46, owner 21 Dec 2026): the rest of a provider's domain in `muted` grey inside the field,
  right after what is typed and only while the cursor is at the end; Tab or the right arrow fills it in, Escape hides
  it; screen readers hear "priya@gmail.com suggested. Press Tab to accept." A typo in a finished domain gets a line
  under the field in help text: "Did you mean **gmail.com**?", the domain a link-style button that fills it in.

- **Messages at the top of a card** (not tied to one field): a box with 12 px corners and a 1 px outline,
  text in the outline's colour. `success` for a confirmation ("Email address verified", "We sent a new link"),
  `danger` for a refusal (account locked, too many tries) and for a verification email that bounced (#274), `field-border` edge with `ink` text for plain
  information (the 3-emails limit). Confirmations are `role="status"`, refusals `role="alert"`.

## Layout

- **Sign-up only**: split page. Desktop: the `accent-deep` panel on the left (480 px) holding the logo
  (white), the headline and three ticked lines; the form on the right with "Already with us? Sign in" at
  the top right, then the centred page title, then the card (460 px). Phone (under 768 px): logo and
  "Already with us? Sign in" on one row, the centred title, the panel as a rounded card, then the form.
- **Sign-in, forgot password, reset password, holding page**: one centred card on `page`, logo above it,
  title centred.
- **Page banner** (plain information about the whole page, e.g. the sign-up page's "Demo environment, do not enter
  real customer data"): a full-width strip at the very top, above everything else, in `surface` with a 1 px
  `field-border` line under it; an info icon and 14 px `ink` text, centred. No violet: it asks nothing of the
  person. `role="note"`, not a live region (it is there when the page opens). Decided by the owner, 21 Dec 2026.
- **Landing page** (`/`): the ChatNow logo, the centred title "ChatNow", the sentence "One shared inbox for every
  email, form and chat your customers send.", then "Create your helpdesk" (primary) and "Sign in" (outline).
- Page titles on the pages outside the app are centred on every screen size.
- Nothing scrolls sideways at 320 px wide or at 200% zoom. Every tap target is at least 24 × 24 px; aim for 44 px on phones.

## The app (Release 2)

Decided by the owner on 21 Dec 2026 (design consultation, Q1–Q30); the pictures are the "Agreed layout" page of
https://claude.ai/artifact/RCDHYhZL8zwzJs2FL8Qi8G. Web-first: designed at 1280 px, then the phone version drawn.

### Panes and widths

- **Four panes** on `page`, 16 px apart: the icon **rail** (72 px), the **list** (380 px), the **open item** (at
  least 460 px, takes the rest) and the **customer panel** (300 px). Each pane is a flat `surface` card with a
  1 px `line` border and 16 px corners.
- **1280 px and wider**: all four.
- **1024–1279 px**: the customer panel becomes a 480 px side sheet, opened by a "Customer" button in the ticket's
  header.
- **768–1023 px**: one pane at a time beside the rail; an open ticket has "Back to inbox" at its top.
- **Under 768 px (phone)**: the same, with no rail; a 64 px bottom bar instead (Inbox, Customers, More). More holds
  the avatar menu's items.

### Rail and avatar menu

- The ChatNow mark at the top, then **Inbox** and **Customers** as icon links (with their names as labels and a
  tooltip; the current one has `aria-current="page"`, the `selected-row` fill and `accent-text` icon). Nothing else
  until those areas exist. From Release 3 the owner and admins also get a **Settings** icon at the bottom of the
  rail, just above the avatar (under More on a phone), which opens a full page with its own menu, no tickets on
  screen and "Back to inbox" (baseline §1g; "Release 3a screens" below).
- Your avatar (initials) at the bottom opens a menu: your name and email, the workspace name and subdomain,
  "Your details", "Your recent sign-ins", Appearance (when its ticket ships), then "Sign out".
- **Your details** (#81) opens a side sheet (below): First name, Surname and Phone number (Optional), the same
  fields as onboarding, with **Save changes** and Cancel. No email or team size. Saving shuts it; the avatar and
  the menu show the new name at once.
- **Phone fields**, everywhere (owner, 23 Dec 2026): a 124 px dropdown with the country's flag (24 × 16 px, from
  `public/flags`, with a `line` edge) and code, "+44", never its name; the list it opens names them, "United Kingdom
  (+44)". The number beside it leaves the code out: "020 7946 0000".

### The list pane

- Header, top to bottom: the title ("Inbox" or "Customers") with the pane's primary button on its right
  (**New ticket**, or **New customer**), 36 px; the search box (40 px, a search icon, "Ctrl K" or "⌘K" shown in
  it, which is the only keyboard shortcut in Release 2); then, in the inbox, the **Status** and **Sort** menus side
  by side. Search and New ticket are always on screen here; there is no app header (amends §1d's "app header").
- **Status menu**: All statuses (the default), New, Open, Pending, On-hold, Solved; a separator; **Deleted tickets**; for the owner, **Held** (#147).
  No counts. The button reads "Status: All". "All statuses" leaves out Solved (owner, 21 Dec): choose Solved to
  see solved tickets.
- **Sort menu**, each with one fixed direction: Updated, newest first (default); Priority, Urgent first;
  Requester, A to Z; Status, New to Solved; Assignee, A to Z with Unassigned first; Number, newest first.
  The button reads "Sort: Updated". Status and sort are in the URL. Each item says its direction, as written here
  ("Priority, Urgent first"; Assignee is just "Assignee, A to Z"), and the chosen one has a tick. In every sort the
  ticket with the higher number comes first in a tie (owner, 23 Dec).
- After a choice in either menu, the focus goes back to its button, as it does after Escape, so the keyboard keeps its place
  (owner, 31 Dec 2026, #358). Not yet with a held message open: another status is then another page, and the focus is on nothing.
- **Ticket rows**, 76 px: line 1 the subject (14 px semibold, cut off with an ellipsis) and the time (13 px
  `muted`); line 2 "#132 · Priya Shah · Unassigned" in 13 px `muted`, then the priority (High and Urgent only) and
  the status badge. The selected row has the `selected-row` fill and a 3 px `accent-text` bar on its left. Rows are
  divided by 1 px `line`.
- **Footer**: "1–50 of 64" in 13 px `muted`, with Previous and Next as 36 px outline buttons, each shown only when
  it goes somewhere.
- **Customers rows**, 64 px: the name (or the email when there is no name) in 14 px semibold, then the email in
  13 px `muted`. Same header without the Status and Sort menus; same footer.

### The open ticket

- **Header**: a 13 px `muted` line ("#132 · created 21 Dec by Aisha Khan") with **Edit** (a text button, words not
  an icon; edits the subject in place) and **Delete** (outline, in `danger`) on its right; then the subject as the
  screen's `h1` (Space Grotesk 700, 24 px); then three 36 px menus in a row: **Status**, **Priority**, **Assignee**.
  When nothing is open, "Inbox" becomes the `h1`.
- **Edit** (owner, 23 Dec 2026) turns the subject into a field labelled "Subject", with **Save subject** (small
  primary) and **Cancel** (text button) under it. Enter saves, Escape cancels; the cursor goes back to Edit. Its
  errors are New ticket's: "Enter a subject", "Use 250 characters or fewer".
- No tabs for open tickets until Release 6.
- **Thread** (a list, oldest first), between the header and the composer:
  - a customer's message on `message-fill`, 12 px corners, the name in 14 px semibold and the time in `muted`;
    "Added by Aisha Khan" under it when staff typed it in;
  - a public reply on `surface` with a 1 px `line` border, with "Not emailed" in 13 px `muted` until Release 3,
    with its delivery mark by the time ("Emailing a reply", below);
  - an internal note on `note-fill` with a 1 px solid `note-edge`, a lock icon and the words "Internal note" in
    `note-text`;
  - a **history line**: centred, 13 px `muted`, no icon, the actor and the before and after values in semibold
    `ink`: "**Aisha Khan** changed status from **New** to **Pending** · 09:31". The same for the others
    (owner, 23 Dec 2026): "changed priority from **Normal** to **High**", "changed assignee from **Unassigned** to
    **Ben Ode**", "changed subject from **…** to **…**". The time is written as on messages: "23 Dec 2026, 09:31".
- **Composer**, pinned at the bottom: Reply / Internal note as a segmented control, then the text box (16 px).
  - Reply: under the box "Then set status to [Pending]" and **Add reply**; "Replies aren't emailed yet." in 13 px
    `muted`. Release 3 changes the button to "Send reply" and drops that line unless the reply won't be emailed ("Emailing a
    reply", below).
  - Internal note: the box turns `note-fill` with a `note-edge` border, no status menu, the button reads **Add note**.
  - Enter adds a new line; only the button sends.
  - A reply that would set New, when the ticket has left New in another tab, isn't sent and keeps its text, with "This ticket is no longer
    New. Check the status and send again." under the status menu (#367).

### Customer panel and customer page

- **Customer panel** (beside an open ticket): the name, email, phone and whether they have a login (read-only), then
  their other tickets (number, subject, status, date), with **Open customer** and **Change customer**.
  - Words (owner, 23 Dec 2026): titled "Customer"; "Other tickets", most recently updated first with the time written
    as in the inbox, Solved ones too, or "No other tickets". No phone: no line. Saved without a name:
    the email is the title, once.
  - The last line of their details (#482): "Login" in `muted`, then "Has a login since 26 Dec 2026" or "No login".
  - **Change customer** (owner, 23 Dec 2026) puts a form in place of their details: Customer email, as in New ticket
    ("New customer: they're added when you change the customer."), then **Change customer** and **Cancel**. Escape
    cancels; the cursor goes back to Change customer. The same customer changes nothing.
  - The customer's messages on the ticket then carry the new customer's name, unless the old one is kept as a CC ("CCs", below), and the history line reads "changed
    customer from **Sam Lee** to **Priya Shah**".
- **Customers** in the rail puts the Customers list in the list pane and the customer's page in the main pane:
  "Customer since 3 Oct" and the name as `h1`; then the details form (Name, Email, Phone (optional),
  Login, which can't be edited, **Save changes**), then **Tickets**: a table (#, Subject, Status, Updated), with a
  **New ticket** outline button that opens the form with their email filled in.
  - (owner, 23 Dec 2026) The newest ticket comes first, by number, Solved ones too. Updated is written in full, "23 Dec
    2026, 09:31". So the table is under the form at 1280 px, and beside it once the pane has 1064 px for both. With
    under 600 px (a phone) it is a list, as in the customer panel. None: "No tickets yet". A new ticket opens once made.

### Side sheets

- **New ticket**, **New customer** and **Your details** open a 480 px side sheet from the right over a `scrim`;
  full screen on phones. Title (20 px bold) and a Close button at the top, the form, then the primary button and
  Cancel at the bottom. Escape and Close shut it; nothing is saved.
- A click on the dimmed page beside **Your details** does nothing: it stays open, so a stray click never loses what was
  typed (owner, 31 Dec 2026, #361).
- **Back and Forward** (owner, 31 Dec 2026, #404): a sheet left open with the browser's Back button doesn't block the page
  shown. Forward brings it back as it was, over the dimmed page, with what was typed still in it. A dialog does the same,
  but "Change the sender name too?" is gone, with the name still typed, and Save changes asks again.
  Both do it through `useModal` (`src/components/use-modal.ts`): never call `showModal` anywhere else.
- **New ticket**: Customer email (a known one shows "Known customer: **Priya Shah**" in `success` under it; a new
  one shows "New customer: they're added when you create the ticket." and a required Customer name
  field; empty: "Enter the customer's name"), Subject,
  Customer's message (help: "In their words. It shows as their message, marked "Added by Aisha Khan"."), then
  Priority and Assignee side by side. The button reads **Create ticket**.
- **New customer** (from the Customers list header): Email (required), Name (required, up to 101 characters, though the
  error says "Use 100 characters or fewer"; empty: "Enter a name"), Phone (optional). The button reads **Add customer**. A used
  email (ignoring case) is refused under the field: "Another customer has that email." with a link to that
  customer. After adding, the sheet closes, the new customer is selected in the list and their page opens with
  "No tickets yet" and New ticket.
- **Reply to a sample ticket** (#90, baseline §1e) opens by itself over the inbox, once, straight after the owner's
  onboarding: the sentence "See how answering a customer works before real tickets come in. Write a reply and add it.
  Everything is saved on the ticket.", the sample message as the thread shows it ("Added by ChatNow"), a **Reply** box
  and **Add reply** (the sheet's primary button, under the box, with no status menu and no "Replies aren't emailed
  yet."), then **Open ticket** and **Close** at the bottom, both outline. Add reply opens the ticket.

### Search

- Results replace the list, grouped as **Tickets** then **Customers**, each with a 13 px bold `muted` heading and
  its count ("Tickets · 3"). A ticket that matched on its text shows the matching words in line 2 with the search
  word in semibold. The box shows "Clear search".
- Choosing a customer opens their page in the main pane; the rail stays on Inbox.
- Words (owner, 24 Dec 2026): the empty box says "Search tickets and customers". Line 2 keeps the ticket's number:
  "#9 · …asked for a **refund** last…", starting just before the first match. A ticket found by its subject or number
  has its usual line 2. A group with no results is left out. Over 50 in a group: the true count in the heading, the
  first 50, then "Showing the first 50. Add a word to narrow it down." in 13 px `muted`. A screen reader hears
  "2 tickets and 1 customer found", or "No tickets or customers found".
- The results show as you type. The Status and Sort menus are hidden while they do, and are as they were after Clear
  search. The key hint isn't shown on a phone; the box is 44 px there.
- No match: 'No tickets or customers match "refund".' with **Clear search**.

### Deleting and restoring

- **Delete** has no dialog. The ticket goes at once and an alert bar at the top of the main pane says
  "Ticket #120 deleted. It's deleted for good in 30 days, on 23 Jan 2027, 14:05." with **Undo** (`role="status"`).
  Under it, "No ticket open."
- **Deleted tickets** (in Status, above Held) lists them with line 2 "#120 · Aisha Khan", line 3 "Deleted for
  good on 23 Jan 2027, 14:05" and a 32 px outline **Restore** button; the footer says "Deleted tickets stay 30 days, then they're gone
  for good."
- (owner, 24 Dec 2026) The name in the row is the customer's; no time, priority or status. The last deleted comes first
  and the Sort menu is hidden, as it was again in the other lists. The button reads "Status: Deleted". None: "No deleted
  tickets." with **Show all statuses**. On the last day the bar says "in 1 day".
- (owner, 24 Dec 2026, #93) The date and time are the exact moment, 30 full days after deleting, in the workspace's
  time zone. From then on the ticket is in no list, and its address, Undo and Restore show "404 This page could not be
  found."; the next daily job erases it.
- Undo and Restore open the ticket. Busy labels: "Deleting", "Restoring" (Undo's too). History lines: "**Aisha Khan**
  deleted the ticket", "**Aisha Khan** restored the ticket".
- (owner, 31 Dec 2026, #389) **Undo brings the box back as it was left**, after Delete and after Mark as spam: Reply or
  Internal note, the unsent words and the chosen files. Only in the window they were typed in. "Then set status to" comes
  back too, and nothing says so: the words are simply there (decision 115). The cursor goes to the Delete or Mark as spam
  button, as always.
- The bar is what a deleted ticket's address shows, with the days and time left, so it survives a reload; under 1024 px it has
  "Back to inbox" above it. A deleted ticket can't be opened until it is restored.
- A reply or note to a ticket deleted meanwhile in another tab keeps its text, with "This ticket was deleted. Restore it
  to add this." under the box. A refused status, priority, assignee, subject or customer change shows the bar.

### Empty states

A line in 16 px semibold, a second in 14 px `muted`, and at most one button, centred in the pane.

- Empty inbox: "No tickets yet." / "When customers get in touch, their requests appear here." with **New ticket**.
- Nothing open: "No ticket open." / "Choose one from the list."
- A status with no tickets: "No On-hold tickets." with **Show all statuses** (outline).
- All statuses when every ticket is Solved: "Every ticket is solved." / "Choose Solved in Status to see them." with
  **New ticket** (owner, 23 Dec).
- Empty Customers list: "No customers yet." / "Customers are added when you create a ticket, or here." with
  **New customer**.

### Phone

- **Inbox**: the list fills the screen under the full header (title and New ticket, search, Status and Sort), all
  44 px; the bottom bar below.
- **Ticket**: "Back to inbox" at the top; the meta line with Edit and Delete; the subject; Status, Priority and
  Assignee as full-width 44 px menus; a full-width **Customer: Priya Shah** button that opens the panel full screen;
  the thread; the composer pinned above the keyboard.
- **New ticket** and **New customer**: full screen, Close at the top right, the primary button full width at the
  bottom with Cancel under it.
- **Customer page**: "Customers" back link, the details form, then their tickets as a list.

## Release 3a screens

Decided by the owner on 24 Dec 2026 (design session); the pictures are on
https://claude.ai/artifact/Wom8ubjh2ytdFfTvzYg1mc. The words on these screens are in baseline §1k, "Wording for part
3a" and "Design session for 3a's screens"; this section says where they go.

### Settings

- The **Settings** icon (a cog) sits at the bottom of the rail, above the avatar, and is the current item on every
  Settings page. Owner only in 3a. On a phone, Settings is the first item under More.
- The page keeps the rail and has two panes on `page`, 16 px apart, each a flat pane as in the app: the **menu**
  (260 px) and the **settings page** (takes the rest).
- **Menu pane**, top to bottom: "Back to inbox" (a text link with a left chevron), the `h1` "Settings", then the menu
  as links, 44 px high: Workspace, Email. The current one has the `selected-row` fill, the 3 px `accent-text` bar
  and `aria-current="page"`.
- **Settings page**: its name as an `h2` (18 px semibold), then one column of fields at most 560 px wide, 20 px
  apart, with **Save changes** (40 px primary) under them. After saving, a `success` message box "Changes saved"
  shows above the first field (`role="status"`).
- **A value that can't be edited here** (Subdomain, Data region, the helpdesk's email address) is a label over a
  box with the `page` fill and a 1 px `line` edge, 40 px high: never a greyed-out field. Its one action is a 36 px
  outline button to its right ("Change subdomain", "Copy"), which wraps under it when there is no room. "Can't be
  changed" is help text under Data region. Copy reads "Copied", with a tick, for 2 seconds.
- **Workspace**: Workspace name, Subdomain ("**acme**.chatnow.help", the suffix in `muted`), Data region, Timezone
  (sign-up's menu).
- **Email**: "Your helpdesk's email address" with Copy and its help; Sender name with its help; the "Powered by
  ChatNow" switch; Save changes; then, under a 1 px `line` rule, the daily limit as a plain-information box ("You
  can email customers 100 times a day. **37 used today.**").
- **Under 1024 px**: one pane at a time, as in the app. Settings opens on the menu ("Back to inbox", the `h1`,
  then Workspace and Email as 56 px rows with a right chevron); a page has a "Settings" back link and its name as
  the `h1`. On a phone Save changes is full width, 44 px.

### Switches

- A switch is a 48 × 28 px pill with a 20 px knob, `role="switch"`. **Off**: `surface` fill, 1.5 px `field-border`
  edge, the knob in `field-border` on the left. **On**: `accent` fill, a white knob on the right and a white tick on
  the left. Its label sits to its right in 15 px, followed by "· On" or "· Off" in 13 px semibold `muted`, so the
  state never rests on colour.
- It has every field's states (Forms, above). Unavailable: `page` fill, the knob in `field-border`, the tick and label in `muted`.
- A switch is saved by its form's **Save changes**, like the fields around it. Used for `Show "Powered by ChatNow"
  on emails` (Settings, Email) and "Email me about new tickets and customer replies" (the last thing in Your
  details, above Save changes).

### Dialogs

- A dialog is a card alone on a `scrim`: 480 px wide (the screen's width less 32 px on a phone), 20 px corners,
  28 px padding, the card shadow (dark: the `card-edge` border). Title in 20 px bold, the text in 15 px, the fields,
  then the primary button with **Cancel** (a text button) to its right. Escape and Cancel shut it and nothing
  changes; focus goes back to the button that opened it. Back and Forward: as "Side sheets" says. Dialogs are for an action that can't be undone at once and
  needs the person's password, and for the sender name question below; everything else keeps the side sheet or an Undo.
- **Change the sender name too?** (owner, 25 Dec, #153) opens from Save changes on the Workspace page, when the new
  workspace name would change the sender name with it: the sentence, with both sender names in semibold, then
  **Proceed**, which saves and reads "Saving" meanwhile, and Cancel, which keeps what was typed.
- **Change subdomain** has the paragraph, "New subdomain" (sign-up's subdomain field, with the
  Available / Taken pill and the address written out under it) and "Your password". At the limit of 2 changes in
  30 days it shows only the limit sentence as a plain-information box and an outline **Close** button. The owner's current
  subdomain is an error under the field with no pill. While the change runs the button reads "Changing subdomain", and
  Escape and Cancel do nothing. A locked account is a `danger` box above the fields (#152).
- After the change the owner is on the new address's sign-in page, with a `success` box above the form: "Your
  subdomain is now acme-help. Sign in to carry on."

### What customers see: the subdomain's page and the web form

Tom is the main person here, and he is on his phone: these pages are drawn at 390 px first.

- **Every customer page** is on `page`, with a top bar, the centred page title (the `h1`: 44 px, 30 px on a
  phone), then its content, and "Powered by ChatNow" centred at the bottom in 13 px `muted`, "ChatNow" a link to
  `chatnow.help`. The **top bar** has the business's name on the left (16 px semibold `ink`, a link to the
  subdomain's page; left out on that page itself, where the name is the title) and **Sign in** on the right, an
  outline button, 40 px (44 px on a phone). No logo or brand colour until Release 8.
- **The subdomain's page**: the title "Acme", "How can we help?" in 20 px `muted` (18 px on a phone) and **Contact
  us** (50 px primary, at least 200 px wide), centred in the space between the bar and the footer, like the landing
  page. No card.
- **The web form**: the title "Contact Acme", then one card (460 px, the sign-in card) with one column: First
  name, Surname, Email, Subject, Message (a text box of 5 rows that can be made taller), Cloudflare's box, then
  **Send request**, full width, 50 px. Fields are 46 px. Errors sit under their fields as everywhere; the bot-check
  message sits under Cloudflare's box as a field error. The two messages that aren't about one field (too many
  sends, the bot check out of reach) are `danger` message boxes at the top of the card, scrolled into view. Where
  there is no Cloudflare box (previews, locally), a 20 px tick box labelled "I'm not a robot" stands in for it (#145).
- **After sending** each page is the title and one card of plain text (16 px): "Check your email to send your
  request"; "Request sent"; "This link no longer works", whose card also has a full-width **Contact us**. The email
  address and the reference are in semibold. When the confirm email couldn't go, the first page keeps its title and says
  so in its card (baseline §1k).
- **One more thing** is a second card under "Request sent": the heading in 20 px bold (an `h2`), the phone field
  (the country dropdown and number of "Phone fields", 46 px) with its help, then **Save number** (primary, 50 px)
  and **No thanks** (a text button) side by side. Saving puts "Thanks, we've saved your number." in that card's
  place, as a `success` message box; No thanks takes the card away.

### The Held list

- **Held** is the last choice in the inbox's Status menu, under Deleted tickets, and only the owner (and admins
  from Release 4) has it. The button reads "Status: Held" and the Sort menu is hidden, as for Deleted tickets. The
  newest comes first. Empty: "Nothing is held." with **Show all statuses**.
- **A row**: line 1 the subject (14 px semibold, cut off) and the time, as a ticket row; line 2 the sender, "Tom
  Baker · tom@example.com", in 13 px `muted` (the address alone when there is no name); line 3 the reason in 13 px
  `ink`; line 4 "Deleted for good in 7 days" in 13 px `muted`; then **Make a ticket** (outline) and **Delete**
  (outline, in `danger`), both 32 px. The chosen row has the `selected-row` fill and the 3 px bar.
- **Choosing a row opens the message** in the main pane, so it can be read before deciding: a 13 px `muted` line
  "Held · 24 Dec 2026, 09:12" with **Delete** (outline, `danger`) and **Make a ticket** (primary), both 36 px, on
  its right; the subject as the `h1`; the sender ("**Tom Baker** · tom@example.com"); the reason and "Deleted for
  good in 7 days" on one 13 px line; then the message as a customer's message in a ticket (`message-fill`, labelled
  "From the web form" or "By email"). Nothing chosen: "No message open." / "Choose one from the list."
- **Delete** has no dialog and no Undo: the message is gone at once (owner, 24 Dec). **Make a ticket** opens the
  ticket the message went to. Busy labels: "Making ticket", "Deleting".
- Under 1024 px the open message has "Back to inbox" above it, as a ticket has; on a phone the two buttons are
  full width, 44 px, **Make a ticket** above **Delete**.
- (owner, 25 Dec 2026, #147) On the last day a message says "in 1 day". While one opens: "Loading this message…". A
  message that became a ticket meanwhile (its sender confirmed it) opens that ticket, whichever button is pressed, and so
  does its address; one that is gone leaves the list without it and "No message open." No text says so.
- The ticket opens beside the Held list. Its history has both lines: "**Tom Baker** created the ticket from the web
  form", then "**Priya Shah** made the ticket from a held message" (owner, 25 Dec 2026).
- An email's reasons (#150): first "May contain a virus" and "Looks like spam" (#189), then "Delivery failure notice", "Automatic reply", "From one of your own addresses", "From a staff
  member", "Too many emails from this sender". An email that joins the ticket it answers opens that ticket, with no line
  about being held.

### Emailing a reply

- **The delivery mark** (owner, 27 Dec 2026, #250; it replaces the line under every reply) sits after a public reply's
  date and time: a 16 px icon in a 24 px round button (44 px to tap on a phone).

  | Mark | Icon | Colour | Its details |
  | --- | --- | --- | --- |
  | Being sent | clock | `muted` | Sending |
  | Emailed | tick in a circle | `muted` | Emailed to tom@example.com |
  | Delivered to everyone it was for | tick in a circle | `success` | Delivered to tom@example.com |
  | Couldn't be delivered to someone | alert | `danger` | Couldn't be delivered to tom@example.com |
  | Wasn't sent | alert | `danger` | the words of its line, below |
  | Not emailed | crossed envelope | `muted` | Not emailed |

  **Its details** open under a mouse, on keyboard focus and on a tap, and shut with Escape or a tap elsewhere: a `surface`
  box under the mark with a `line` edge, 8 px corners and the float shadow, 13 px semibold, one line per person, each with its
  own icon. It never leaves the message's width. A screen reader hears the words as the mark's name.
- **A reply that wasn't sent** also keeps a line under its text, 13 px with a 14 px icon: "Not sent · **Send again**" or
  "Not sent: today's limit of 100 emails is used up · **Send again**" with the alert icon in `danger`, semibold; "Not
  emailed: the customer was suspended" with the crossed envelope in `muted`. **Send again** is a link-style button in
  `accent-text`, underlined (it wraps under on a narrow pane). Pressed, the line goes at once, and the
  focus moves to the mark, which says "Sending". A
  reply that couldn't be delivered has no line and no Send again.
- **Toasts** (#250): a `surface` card at the top centre of the window, a `line` edge, 12 px corners, the float shadow, 14
  px semibold, the mark's icon first. "Emailed to tom@example.com", the words of the line of one that wasn't sent (again, when
  Send again comes to the same), "Couldn't be delivered to tom@example.com"; none when the tick turns green. Each goes after 5 seconds, or when you leave the ticket, and is announced politely; the mark
  keeps saying it. Everything here changes on an open ticket without a reload, the status and the history line too, which
  is announced (#151).
- **Under the reply box** nothing shows unless the reply won't be emailed (#250). When today's limit is used up: an alert
  icon and "Today's limit of 100 emails is used up. Your reply is saved, and you can send it again tomorrow." in 13 px
  `danger`, semibold. On the sample ticket: "Replies to the sample customer aren't emailed." in `muted`. The button reads
  **Send reply**; an internal note is unchanged.
- **How a ticket arrived**: the first message carries "From the web form" or "By email" where "Added by Aisha
  Khan" sits. Every later message the customer sent by email says "By email" too (owner, 25 Dec 2026, #149). The header line reads "#101 · created 24 Dec from the web form" or "… by email", and the first
  history line "**Tom Baker** created the ticket from the web form" or "… by email".
- **New history lines**, in the history line's look: "**Tom Baker** replied, so status changed from **Pending** to
  **Open**"; "A reply couldn't be delivered, so status changed from **Pending** to **Open**"; "**Sam Lee** sent this
  in reply to ticket **#101**" (the number a link); "**Priya Shah** made the ticket from a held message".

## Release 3b screens

Decided by the owner on 26 Dec 2026 (design session); the pictures are on
https://claude.ai/artifact/DYabQk6MrVGWcdDi9a8Smr. The words on these screens are in baseline §1l, "Wording for part
3b" and "Design session for 3b's screens"; this section says where they go.

### Mark as spam and suspending

- **Mark as spam** is an outline button in `danger`, 32 px, in the ticket's header between **Edit** and **Delete**.
  It has no dialog: the ticket closes and the Undo bar shows where Delete's does, with its own sentence. The sample
  ticket has no such button, and only who may delete tickets sees it.
- **In Deleted tickets** the row's second line ends "· Marked as spam" in place of who deleted it.
- **The "Suspended" pill** uses Taken's colours with a "no entry" icon (a circle with a bar). It sits after the
  customer's name: beside the `h1` on their page, beside the name in the ticket's customer panel, and at the right
  of their row in the Customers list.
- **The customer's page**: **Suspend customer** is an outline button in `danger`, 32 px, at the top right, on the
  line with "Customer since 3 Oct". When the customer is suspended that button is gone and a plain-information box
  sits under the name, above the form: the sentence, then **Lift suspension** (outline, 36 px). After lifting, a
  `success` box in its place says what happened (`role="status"`). The sample customer has neither button.
- **The Held list** shows the three new reasons on a row's third line, as any reason.
- **Replying to a suspended customer**: the line under the reply box is the alert icon and the sentence in `danger`,
  semibold; **Send reply** still works. That reply's mark and line are the crossed envelope and
  "Not emailed: the customer was suspended" in `muted`, with **Send again** once the suspension is lifted.

### CCs

- **The To / CC row** is the reply box's first line under the Reply / Internal note switch, 13 px: "To" in `muted`,
  the customer's name in semibold, "CC" in `muted`, then each CC as a **chip** (28 px high, fully rounded, a 1 px
  `field-border` edge, the name in 13 px semibold, and a 24 px remove button with an X, labelled "Remove Sam Lee
  from the CCs"), then **Add CC** (a text button in `accent-text` with a plus). The row wraps. It is hidden on an
  internal note and on the sample ticket. A CC with no name shows their address. With no CCs the word "CC" isn't shown. A
  suspended CC's chip has the no-entry icon and "Suspended" after their name, in the "Suspended" pill's colours (owner, 28
  Dec 2026, #192).
- **Add CC** opens, in the row's place under the chips, the field "CC's email" (40 px) with **Add CC** (primary,
  40 px) and **Cancel** (text) on its line. Under the field: "Known customer: **Ana Diaz**" in `success`, or the
  new-customer help in `muted`, or the error, as the Change customer sheet does. On a phone the two buttons go under all that. Adding saves at once, puts the chip
  in the row and the line in the history; Escape and Cancel shut the field. Removing a chip saves at once too, with
  no dialog.
- **Under the reply box**: the "not enough emails left" sentence in `danger`, semibold, with the alert icon, and otherwise
  nothing (#250).
- **A CC's message** in the ticket is a customer's message (`message-fill`) with a **"CC" tag** after their name, before the time: 20
  px high, 6 px corners, a 1 px `field-border` edge, 12 px semibold `muted`. The same tag follows the subject of a
  ticket the customer is CC'd on, in the Tickets list on their page.
- **The delivery mark** (#250) covers everyone the reply was for: green once delivered to all, the alert icon if it failed for
  one, with a line per person in its details. The toast says "Emailed to tom@example.com and 2 CCs". A reply that needs more
  emails than are left keeps a line under it, as any that wasn't sent: "Not sent: it needs 3 emails and only 2 of today's
  100 are left · **Send again**". One whose files went as links says "Emailed to tom@example.com, with its files as links",
  and one with an upload link ends in ", with an upload link" (#505).

- **Change customer** (the side sheet): the tick box "Keep Tom Baker copied in as a CC" sits under the customer
  field and its Known / New line (and a new customer's name), above the buttons, ticked to start with. It is the Checkbox
  (Forms, #223). It isn't shown when the old customer can't become a CC (baseline §1l); with 10 CCs it appears once the email
  typed is known to be one of them.

### Files

- **Attach files** is a text button in `accent-text` with a paperclip, 36 px, at the left of the reply box's bottom
  row, before the line under the box. Files can also be dropped on the box, and a picture pasted into it. The same
  button sits under the message on New ticket and on an internal note. While files are dragged over the box it has its focus
  ring. Switching between Reply and Internal note keeps the chosen files, as it keeps the text (#197).
- **A chosen file** is a **file chip** in a wrapping row between the text box and the bottom row: 36 px high, 10 px
  corners, a 1 px `field-border` edge, a file icon, the name in 13 px semibold (cut off in the middle when long),
  the size in `muted`, and a remove button with an X ("Remove lid-photo.jpg"). While it uploads the chip has a
  dashed edge, a clock and "Uploading lid-photo.jpg" in `muted`. A HEIC picture's chip then has its JPEG's name and size (#200). An error about a file is a field error under the
  row, one line for each file. On New ticket the row is under the button. On a phone a chip is 44 px high.
- **The over-20 MB notice** is the info icon and its sentence in 13 px `muted` under the row of chips, on Reply only
  and not when the customer is emailed nothing. It never stops the reply.
- **In a message**, files sit under the text and above the line of a reply that wasn't sent, in one wrapping row, 8 px apart.
  **Pictures are thumbnails**: 96 × 72 px, 10 px corners, a 1 px `line` edge, the picture cropped to fill, the
  file's name as its alternative text; pressing one opens the picture in a new tab. **Every other file** (PDF,
  document, video) is a file chip without the remove button, and its name is a link that downloads it.
- **Left out** is one 13 px `muted` line with the info icon, under the message's files.
- **A held message's files** (#198) are one 13 px `muted` line with the paperclip under its text, names and sizes only, then the
  "Left out" line. Nothing opens until it is a ticket.
- **The Files sheet** (owner, 26 Dec). **Files (4)** is an outline button, 32 px, with a paperclip, in the ticket's
  header before Edit; it isn't shown on a ticket with no files. It opens a 480 px side sheet titled "Files", with
  Close. The list has every file on the ticket, newest first, a 1 px `line` between rows; a row is 64 px: a 44 px
  square (the picture, or a file icon on `page`), the name in 14 px semibold, then size, who sent it and when in
  13 px `muted`. Pressing a row puts the file in the list's place: "All files" (a text link with a left chevron),
  the name in 16 px semibold and the same second line, then the file itself (a picture fitted to the sheet's width;
  a PDF in the browser's own viewer; a video with the browser's controls) and **Download** (outline, 36 px). A file
  the browser can't show has the sentence in `muted` and **Download** as the primary button. Escape goes back to
  the list, then shuts the sheet.
- **Settings, Workspace**: "Files: **310 MB of 1 GB used**" is a plain-information box under Timezone, above Save
  changes. When full, the box has a `danger` edge and text and the longer sentence.

### Ask for details

- The button is **Ask for details** (outline, 36 px) with its help text in 13 px `muted`. **On the customer's
  page** it sits under the Phone field, the help to its right (under it when there is no room). **In the ticket's
  customer panel** it sits under the customer's details, above Open customer, the help under it.
- After sending, "Asked for details on 26 Dec 2026" in 13 px `muted` takes the button's place for 7 days. An error
  is a field error under the button. Where the button isn't offered (baseline §1k), nothing is shown.

### Settings, Email in 3b

One page, as in 3a, at most 640 px wide now, with two new parts under Save changes, each under a 1 px `line` rule
and an `h3` (16 px semibold): **Your own support addresses**, then **Send from your own domain**. The daily limit
stays last.

- **Support addresses**: the intro in 14 px `muted`; then the addresses as a list with a 1 px `line` between rows;
  then the field "Support address" with **Add address** (outline, 40 px) on its line. The field and its button are
  hidden once there are 5; the limit error is for a second tab.
- **An address's row**: the address in 16 px semibold, with the **"Reply address" pill** (Available's colours, a
  tick) after the one in use; at the right, 32 px outline buttons: **Use for replies** (only on a tested address at
  the verified domain that isn't the reply address), **Send test email**, **Remove** (in `danger`). Under it, the
  status as a 13 px semibold line with an icon:

  | Status | Icon | Colour |
  | --- | --- | --- |
  | Not tested yet | info | `muted` |
  | Waiting for the test email. This can take 2 minutes. | clock | `muted` |
  | Forwarding works · tested 26 Dec 2026, 14:02 | tick in a circle | `success` |
  | The test email didn't arrive | alert | `danger` |

  The status changes without a reload while a test is watched, and is announced politely. The help under "Not
  tested yet" and under a failed test is 13 px `muted`.
- **Google's code** is a plain-information box inside its address's row, under the status: the sentence with the
  code in semibold, then how to use it. It goes once that address's test passes.
- **The own domain, not added**: the intro, the field "Your domain" with its help, and **Add domain** (outline,
  40 px) on the field's line.
- **The own domain, added**: "Your domain" as a value that can't be edited (the 3a box), with its **pill** and
  **Remove domain** (outline, `danger`, 36 px) to the right. Pills: "Not verified yet" (Solved's colours, a clock),
  "Verified" (Available's, a tick), "Not verified" (Taken's, an X).
- **While it isn't verified**: the paragraph; the **records table** (columns Type, Name, Value and the state; the
  name and value in 13 px monospace, each with a text button under it, "Copy name" / "Copy value"; the state a
  "Found" pill in Available's colours or "Not found" in Taken's); **Check now** (primary, 40 px) with the "Last
  checked" line to its right in 13 px `muted`; the DMARC advice as a plain-information box; the days left in 13 px
  `muted`. The table scrolls sideways on a phone. While a check runs the button reads "Checking" and the pills
  change without a reload.
- **Verified**: the records table is gone. A plain-information box says "One step left." while no tested address is
  at the domain; a `success` box says where emails come from once one is. **Check now** is then an outline button,
  36 px, with the "Last checked" line.
- **Broken**: the "Not verified" pill, a `danger` box with the sentence, and the records table back, with the
  missing ones "Not found".
- **Dialogs** ("Remove acme.com?", "Remove support@acme.com?") are the 3a dialog without a password field: title,
  the sentence, then the primary button and Cancel. While it runs the button reads "Removing".
- **The daily limit** box is as in 3a while emails go from the built-in address. With a reply address in use it is
  shown only from 800 a day.
- **Under 1024 px**: an address's buttons wrap under the address, full width on a phone, 44 px.

### What customers see in 3b

- **The web form's files** sit between Message and Cloudflare's box: the label "Files (optional)", the chosen
  files as file chips one under another (each with its remove button), **Choose files** (outline, 44 px, a
  paperclip), then the help. Errors sit under the button as field errors. Nothing uploads until **Send request** is
  pressed and the bot check has passed; the button reads "Sending request" throughout.
- **"Your details"** (from "Ask for details") is a customer page as in 3a: the title, then one card with the
  sentence, "Your name" (only when it is missing), the phone field of "One more thing" labelled "Phone number", and
  **Save details** (primary, full width, 50 px). After saving, and for a link that no longer works, the page is the
  title and one card of plain text, as "Request sent".
- **A file link that has stopped working** is the same kind of page: the title, the sentence, and a full-width
  **Contact us**.
- **Emails**: the "ask for details" email has the look of the confirm email (one button). A reply whose files go as
  links lists them under the sign-off: "Files" in semibold, each name a link with its size after it, then the "30
  days" line in small `muted` text. "Powered by ChatNow" stays the last line.

## Release 3c screens

Decided by the owner on 1 Jan 2027 (design session, #168); the pictures are on
https://claude.ai/artifact/XFoVuSSAx3nm223bEb9C44. The words on these screens are in
`docs/requirements/later/portal.md`, "Wording"; this section says where they go. Every customer page here is a
customer page as in 3a, drawn at 390 px first.

### Customer sign-in, sign-up and passwords

- **Sign in, Sign up, Check your email, Forgot password, Choose a new password**: the top bar with the business's
  name and nothing on the right, the title, a line of 16 px `muted` text under it where there is one (centred, at
  most 340 px wide), then one card (460 px) with one column of 46 px fields and a full-width 50 px primary button.
  "Forgot password?" is a 14 px link under Password. Under the card, centred in 15 px: "New here? Sign up", "Already
  have a login? Sign in" or "Back to sign in".
- **"Agent? Sign in here"** is the last line above "Powered by ChatNow" on the sign-in page only: 14 px `muted`, the
  link in semibold.
- **Sign up** has the password rule list under Password, as staff sign-up has, and Cloudflare's box above the
  button, as the web form has.
- **Check your email**: the card holds the two sentences and **Send the email again** (outline, full width, 50 px),
  which isn't drawn in the minute after an email nor after 3 in 24 hours (#486). Messages after pressing are message boxes
  at the top of the card: `success` for a new link, `info` for the 3 emails, `danger` for too many tries.
- **Messages that aren't about one field** (locked, too many tries, "Email address verified", the forgot-password
  answer) are message boxes at the top of the card. "Email or password is wrong" is a field error under Password.
- **A page that is only a message** ("This link no longer works", "We can't find that request", "Files sent", "Page
  not found") is the title and one card of plain text with its one button, as "Request sent" in 3a.

### The portal

- **The top bar, signed in**: in place of Sign in, a 44 px round button with their initials (the New badge's fill
  and text colour, a 1.5 px `accent-text` edge), labelled "Your menu: Tom Baker". It opens a 220 px menu under it:
  their name in semibold and email in 13 px `muted` above a 1 px `line` rule, then My requests, Profile and Sign out
  as 44 px rows; the current page has the `selected-row` fill.
- **My requests**: the title; **New request** (primary, full width, 50 px, a plus); the search box (46 px, a
  magnifier inside on the left) and under it the status menu (46 px, its choices as wide as it), each full width; then one card holding the requests as
  rows with a 1 px `line` rule between them. A row is a link: the subject in 16 px semibold, then the reference and
  the last update in 13 px `muted` on the left and the status pill on the right. **Show more** (outline, 44 px) sits
  under the card. Results show as they type, after a short pause. An empty list is one line in a card, with **Clear
  search** (outline, 44 px) under it after a search.
- **Status pills for customers**: "Open" has the Open badge's colours, "Awaiting your reply" the Pending badge's,
  "Solved" the Solved badge's, drawn as "Pills and status badges" says.
- **A request**: a back link "My requests" (a left chevron, 44 px high, left-aligned); the subject as the title, in
  26 px where other customer pages have 30, as a subject runs longer than a page's name; under it, centred, the
  reference in 14 px `muted` and the status pill; then "Copied in:" in 14 px, the addresses after it and the link
  **Add someone**; then the messages oldest first, 12 px apart; the reply card; and **Mark as solved** (outline,
  full width, 50 px, a tick) under it.
- **A message** is a box with 14 px corners and a 1 px `line` edge: who and when on one line (the name in 15 px
  semibold, the time in 13 px `muted`), the text in 16 px, then its files as file chips one under another, then the
  "Left out" line, drawn as on a ticket. A picture's chip has the picture in the icon's place, cropped to a 28 px square with
  6 px corners (36 px on a phone); pressing the picture or its name opens it in a new tab, and any other file's name
  downloads it (#519). The
  customer's own are headed "You" and have the `message-fill`; a staff member's has `surface`, and so has anyone
  else's (a CC's, or a customer the ticket belonged to before), headed by their name, a CC's with the "CC" tag after
  it, as in the staff conversation (#500).
- **The reply card**: "Your reply" (a text box of 4 rows), the chosen files as chips, **Attach files** (outline, 44
  px, a paperclip), then **Send reply** (primary, full width, 50 px). Files upload when chosen, as in the staff
  reply box.
- **Add someone** puts a field in the line's place: "Email address" with its help, then **Add** (primary, 44 px) and
  **Cancel** (a text button). Escape cancels. With nobody copied in the link stands alone, without "Copied in:". After
  adding or cancelling, the cursor is on the link again (#524).
- **The solved line** is a plain-information message box between the status and the messages. After **Mark as solved** the cursor goes to it, so that it is
  in view (#525).
- **New request**: the back link, the title, then one card: "From" as a value that can't be edited (a label over
  plain text), CC (optional), Subject, Message (5 rows), Files as on the web form, but one that can't go comes off the list as it is named (#523), Cloudflare's box above the
  button, as the web form has (#500), and **Send request**. Afterwards "Request sent. Your reference is **#105**." is a `success` message box
  between the status and the messages; a suspended customer's "Request sent." is one under the title of My requests (#522).
- **Profile**: the back link, the title, then two cards, each with its name as an `h2` in 20 px: "Your details"
  (Name, Email as a value that can't be edited with its help, the phone field, Timezone, **Save**) and "Password"
  (Current password, New password with the rule list, **Change password** as an outline button). Under them,
  centred, the text buttons **Your recent sign-ins** and **Sign out**. Messages after saving are message boxes at
  the top of their card.
- **Your recent sign-ins**: the back link "Profile", the title in 26 px for its length, the line under it, then one
  card of rows like My requests: the event in 15 px semibold, then the time, then the IP address and browser, each
  on its own line in 13 px `muted`.

### The upload link

- **The upload page** keeps **Sign in** in the top bar. The title, then one card: the sentence with the subject in
  semibold, "Files" with the chips, **Choose files** and the help as on the web form, then **Send files** (primary,
  full width, an up arrow). Nothing uploads until it is pressed.
- **In the staff reply box**, the tick box "Include an upload link" sits beside Attach files. It is the Checkbox
  (Forms, #223). Its help shows under the row while it is ticked. Internal notes don't have it.
- **In the email**, "Send files" is a button under the sign-off, with its small `muted` line under it, above "View
  your request online · Powered by ChatNow".

### What staff see in 3c

- **The customer's page** has "Login" as a value that can't be edited, under Phone. With a login, three 36 px
  outline buttons sit under it, wrapping: Send password reset, Sign out everywhere, End login. Send password reset
  is left out for a suspended customer and while the portal is off (#498). What happened shows as a `success`
  message box above the details form; an error is a field error under the buttons.
- **End login** opens the 3a dialog without a password field, as "Remove acme.com?" is in 3b: the title, the
  sentence, then **End login** and Cancel.
- **The line under Email** for a customer who has a login is a plain-information message box, shown once the address
  is changed and before saving.
- **Settings, Customer portal** is the third item of the Settings menu. The page: the switch with its help under it,
  then "Who can sign up" as a radio group, then Save changes.
- **Radio buttons**: a 20 px circle with a 1.5 px `field-border` edge; chosen, a 6 px `accent` ring around a
  `surface` centre. The label is to its right in 15 px with its help under it in 13 px `muted`; the row is at least
  44 px high and the whole row is the target. They have every field's states and are saved by their form's Save
  changes.

## Words

- The product is **ChatNow** in the logo, page titles (`<title>`, e.g. "Sign in · ChatNow") and emails
  (decided, baseline §1k).
  "helpdesk" is the ordinary word for what a customer is making ("Let's set up your helpdesk").
- Sign-up panel: "Every customer conversation in one place", then
  "**Email**, **web form** and **live chat** in one shared inbox",
  "Connects to your own product with **webhooks**",
  "Your data stored **in the EU or UK**" (baseline §1d). The panel describes the product at version 1, when selling starts.
- Bold only the one or two words a reader scans for in a line.
- Errors say what happened and what to do next, in one or two sentences. Exact sign-up and password wording
  is in the baseline (§1a); use it as written.
- People in mock-ups, tests and seed data use `@example.com` addresses.

## Accessibility

WCAG 2.2 AA on every screen. (An automatic axe check in Playwright would need a new dev dependency,
`@axe-core/playwright`: the owner decides that separately.) In particular:
text 4.5:1 and field edges, icons and focus rings 3:1 (the tables above); full keyboard use with a visible
focus ring; one `h1` per screen; live regions for the rule list and the address check; a status change that
isn't the person's own action is announced politely.

## Not decided yet

- Colours for the Closed badge (not shown until Release 7).
- A set of keyboard shortcuts beyond Ctrl K / ⌘K (its own ticket later).
- Whether the "every string externalised" rule (baseline §4, i18n) still stands.
