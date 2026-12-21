# ChatNow design

How the app looks and behaves on screen. The owner decided all of it on 20 Dec 2026 (baseline §1c);
the pictures are on the sign-up canvas: https://claude.ai/artifact/KM5etHbxf6jNkRA26qqemA
(rows "Combined design" and "States"). This file replaces the old 766-line DESIGN.md, which is kept
only in the archive.

If a screen needs something this file doesn't cover, ask the owner and add the answer here. Don't invent a rule.

## The look in one line

Friendly and rounded, with one violet accent that means "needs you".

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

In light mode `accent` and `accent-text` are the same violet. In dark mode they split: a violet dark enough to
hold white button text is only 3.0:1 as text on a dark card, so links and focus use the lighter `accent-text`.
In both modes each button step is at least 1.4× darker than the one before (dark: 1.47×, then 1.72×).

**Violet means "needs you".** `accent` and `accent-text` are only for what a person can act on: the main button, links,
focus, the selected row, and the Waiting badge (a ticket waiting on us). Never use it for decoration.

**Never colour alone.** Every state also has a word or a shape: a tick or an X beside a rule, "Taken"
in the pill, the message under a field, the 3 px bar on a selected row.

### Dark mode

- Follows the device's light/dark setting. A System / Light / Dark switch, saved per person, comes later with its
  own ticket (where it sits is not decided yet); build the tokens so that switch only has to set the mode.
- A card alone on a page has no shadow in dark mode (it can't be seen); it gets a 1 px `card-edge` border instead.
- The sign-up panel keeps `accent-deep` in both modes.

### Pills and status badges

A pill is fully rounded, 24 px high, 13 px semibold text, an icon or dot then a word, and a **1 px
outline in its text colour** (so its shape shows even where the pale fill doesn't).

| Pill | Fill | Text and outline | Dot | Text contrast |
| --- | --- | --- | --- | --- |
| Available | #DCFCE7 | #166534 | tick | 6.5 |
| Taken | #FEE2E2 | #991B1B | X | 6.8 |
| Open | #ECFDF5 | #065F46 | #059669 | 7.3 |
| Pending | #DBEAFE | #1E40AF | #2563EB | 7.2 |
| Waiting | #EDE9FE | #5B21B6 | #6D28D9 | 7.6 |
| Solved | #F1F5F9 | #475569 | #64748B | 6.9 |
| Due soon | #FEF3C7 | #92400E | #D76F04 | 6.4 |
| Overdue | #FEE2E2 | #991B1B | #B91C1C | 6.8 |

Dark mode: a dark fill with a light text, outline and dot (the dot takes the text colour).

| Pill | Fill | Text, outline and dot | Text contrast |
| --- | --- | --- | --- |
| Available | #0F2A1A | #86EFAC | 10.9 |
| Taken | #3B1219 | #FCA5A5 | 8.6 |
| Open | #0B2A22 | #6EE7B7 | 10.1 |
| Pending | #13233F | #93C5FD | 8.7 |
| Waiting | #2A1F4A | #C4B5FD | 8.2 |
| Solved | #232736 | #CBD5E1 | 10.0 |
| Due soon | #33240A | #FCD34D | 10.4 |
| Overdue | #3B1219 | #FCA5A5 | 8.6 |

The dot is 8 px and `aria-hidden`; the word is what the badge says. New, On-hold and Closed have no
colours yet: decide them with the ticket that first shows them.

## Type

- **Inter** for everything (400, 600, 700). **Space Grotesk 700**, letter spacing -0.02em, only for the
  one page title of each screen (the `h1`: "Let's set up your helpdesk", "Inbox", "Settings", the
  subject of an open ticket), the sign-up panel's headline and the "ChatNow" name in the logo (as drawn on the
  canvas; the logo is one image to screen readers). Never in rows, buttons, badges, labels or messages.
- Both fonts are bundled with the app through `next/font` and served from our own domain. Never load a
  font from another host at run time.
- The chat widget uses the system font; emails use system fonts (`-apple-system, "Segoe UI", Roboto, sans-serif`).
- Sizes: page title 44 px desktop, 30 px phone; panel headline 38 px desktop, 22 px phone; body and fields
  16 px (never smaller in a field, or iPhones zoom in); labels 14 px semibold; help text and pills 13 px.
- Sentence case everywhere. Never Title Case or all capitals.

## Shape and depth

- **Buttons**: fully rounded (pill), 50 px high on sign-up and the other single-card pages. Sizes inside the
  app are set with the Release 2 tickets.
- **Fields** (input, select): 12 px radius, 46 px high, 1.5 px `field-border`; 2 px `danger` when in error.
- **Cards**: 20 px radius on desktop, 16 px on phones.
- **Shadow** `0 8px 30px rgba(60,30,120,0.10)` only on a card that stands alone on a page (sign-up,
  sign-in, password reset, the holding page, dialogs); in dark mode a 1 px `card-edge` border instead.
  Cards inside the app are flat with a 1 px border.

## Buttons

- **Label centred** with flex (`inline-flex items-center justify-center`), a fixed height and `leading-none`,
  so the text can never sit off-centre.
- Says what will happen: a verb, or a verb and a noun ("Create workspace", "Send reply"). Never "Submit",
  "OK" or "Continue".
- One primary (violet) button per card or area; other actions are outline or text buttons.
- **Outline button**: the same pill, with a 1.5 px `accent-text` edge and `accent-text` label (hover:
  `accent-text-hover`). Used for "Sign in" on the landing page and "Change email address" on the holding page.
- Busy labels in use: "Creating workspace", "Signing in", "Sending link", "Setting new password",
  "Sending the email again", "Saving and sending email".
- **Not available yet** (e.g. "Send the email again" during its one-minute wait): the `busy` grey fill and
  `disabled`, label unchanged, with the reason written under it.

| State | Looks like |
| --- | --- |
| Default | `accent` fill, white text |
| Hover | `accent-hover` fill plus glow `0 6px 16px rgba(76,29,149,0.35)` |
| Pressed | `accent-pressed` fill, no glow, moves down 1 px |
| Keyboard focus | 2 px `accent-text` outline, 3 px gap (`:focus-visible` only) |
| Busy | `busy` grey fill, label in the -ing form without dots ("Creating workspace"), no spinner. `aria-disabled="true"`; a second press does nothing; the new label is announced politely |

Each step is at least 1.4× darker than the one before (default → hover 1.5×, hover → pressed 1.4×), so the
change is easy to see, and the glow and the 1 px move change the shape too.
With reduced motion asked for, the 1 px move and the glow transition are dropped; the colours stay.

## Forms

- One column. A visible label above every field; never a placeholder as the label.
- Every field has the right `autocomplete` (`email`, `new-password`, `current-password`, `organization`)
  and allows paste, so password managers work (WCAG 1.3.5, 3.3.8).
- **Errors** sit under their field: a red alert icon and the message in `danger`; the field gets a 2 px
  `danger` border, `aria-invalid="true"` and `aria-describedby` pointing at the message. No error summary box
  (D61). On a refused submit, focus goes to the first bad field and nothing typed is lost.
- **Password rule list** ("At least 10 characters") sits under the password field and updates from the
  first key: a red X and red text until met, then a green tick and green text. Screen readers hear
  "(done)" / "(not yet)" through a polite live region. The data-breach check is not in the list; it shows
  only as an error after submit.
- **Workspace address**: the name in 16 px semibold, then ".chatnow.help" in `muted`. A long name is cut
  off before the suffix, never under it; the full address is written out below ("northwind-….chatnow.help
  is available"). The Available / Taken pill sits on the label row, to the right of "Workspace address".
  When taken, the field also shows the error "That address is taken".

- **Email field help** (#46, owner 21 Dec 2026): the rest of a provider's domain in `muted` grey inside the field,
  right after what is typed and only while the cursor is at the end; Tab or the right arrow fills it in, Escape hides
  it; screen readers hear "priya@gmail.com suggested. Press Tab to accept." A typo in a finished domain gets a line
  under the field in help text: "Did you mean **gmail.com**?", the domain a link-style button that fills it in.

- **Messages at the top of a card** (not tied to one field): a box with 12 px corners and a 1 px outline,
  text in the outline's colour. `success` for a confirmation ("Email address verified", "We sent a new link"),
  `danger` for a refusal (account locked, too many tries), `field-border` edge with `ink` text for plain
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

## Words

- The product is **ChatNow** in the logo, page titles (`<title>`, e.g. "Sign in · ChatNow") and emails, until
  the real name is chosen.
  "helpdesk" is the ordinary word for what a customer is making ("Let's set up your helpdesk").
- Sign-up panel: "Every customer conversation in one place", then
  "**Email**, **web form** and **live chat** in one shared inbox",
  "Connects to your own product with **webhooks**",
  "Your data hosted **in the EU**" (becomes "Your data stored **in the EU or UK**" with the data region ticket,
  baseline §1d). The panel describes the product at version 1, when selling starts.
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

- Where the dark mode switch sits (with Settings, or also on the pages outside the app).
- Colours for the New and On-hold badges (Release 2 design session). New takes the violet "needs you" meaning
  from Waiting, which stays a chat status for Release 6; Closed isn't shown until Release 7 (baseline §1d).
- The app's own layout (navigation, inbox list, open ticket, where its page titles sit, control sizes),
  designed with the Release 2 tickets.
- Whether the "every string externalised" rule (baseline §4, i18n) still stands.
