# Draft: apply the new design to the screens built so far

Not filed yet. Two tickets, because restyling every screen and rebuilding sign-up together would be more than a
day. When the owner approves, file each as a GitHub issue (`ready-for-agent`) and delete this file.

Open points for the owner before filing (both tickets):

1. **Dark mode**: proposed light only until it's designed, so these tickets remove today's `dark:` classes and the
   `prefers-color-scheme` block in `globals.css`. Yes or no?
2. **Milestone**: Release 1b, or its own "Design" milestone before Release 2?
3. **Landing page** (`/`): it says "Helpdesk" today. Proposed: the ChatNow logo, title "ChatNow", same sentence and
   buttons, in the new look.

---

## Ticket A: The new look on every screen

### What to build

Everyone who signs up, signs in or resets a password sees ChatNow's new look: violet accent, rounded fields and
buttons, Space Grotesk page titles (baseline §1c; full rules in `docs/DESIGN.md`).

- Colour, radius and shadow tokens from `docs/DESIGN.md` go into `src/app/globals.css` (`@theme`); components use
  the tokens, never a hex.
- Inter and Space Grotesk bundled through `next/font` (part of Next, no new dependency; read the font guide in
  `node_modules/next/dist/docs/` first). Space Grotesk only on each screen's `h1`.
- Restyle the shared pieces in `src/components/ui.tsx` and `password-field.tsx`: field (12 px radius, 46 px, 16 px
  text, `#8B84A3` edge, 2 px red in error), primary button (pill, centred label, hover / pressed / focus / busy as in
  DESIGN.md; busy is grey "Creating workspace"-style with no spinner), the single centred card with its shadow, links.
- **Password rule list**: from the first key, a red X and red text until met, then a green tick; screen readers
  still hear "(done)" / "(not yet)".
- Screens: landing page, sign-in, forgot password, reset password, holding page (`/check-email`), empty inbox. Each
  outside-the-app page: logo above one centred card, title centred. The inbox keeps its layout for now (Release 2
  designs it); only its colours, fonts and title change.
- Every field keeps or gains the right `autocomplete` and allows paste.

Not in this ticket: the sign-up split page and the address pill (Ticket B). Sign-up gets the new fields and button
from the shared pieces, nothing else.

### Acceptance criteria

- [ ] No `emerald`, `zinc` or raw hex colour classes remain in `src/`; colours come from the `@theme` tokens.
- [ ] Each screen's `h1` is in Space Grotesk; everything else in Inter; both load from our own domain (no request to
      a font host in the browser's network tab).
- [ ] Buttons: label vertically centred; hover, pressed, keyboard focus and busy look as on the canvas "Button
      states" artboard; a busy button ignores a second press.
- [ ] Typing a 9-character password shows a red X beside "At least 10 characters"; the 10th character turns it into
      a green tick.
- [ ] At 375 px and 1280 px wide every restyled screen matches the canvas look; nothing scrolls sideways at 320 px.
- [ ] Existing Playwright tests still pass; their test scripts are updated where a step's wording or look changed.

### Blocked by

None.

---

## Ticket B: The new sign-up page

### What to build

A new owner sees the sign-up page as designed: the violet panel that says what ChatNow does, and a workspace
address that shows clearly whether it's free (baseline §1c, canvas rows "Combined design" and "States").

- **Desktop**: split page. Left, the deep violet panel (480 px): white logo, "Every customer conversation in one
  place", three ticked lines with the bold words of §1c. Right: "Already with us? Sign in" top right, the centred
  title "Let's set up your helpdesk", then the card with the form. No line under the title.
- **Phone** (under 768 px): logo and "Already with us? Sign in" on one row, the centred title, the panel as a
  rounded card, then the form.
- **Workspace address**: the name, then ".chatnow.help" in grey. A long name is cut off before the suffix, never
  under it; the full address is written out below. An outlined "Available" (green, tick) or "Taken" (red, X) pill on
  the label row, from the existing live check. When taken, "That address is taken" under the field as today.
- The "Demo environment" banner of #40, if merged first, sits full width above the split page.

### Acceptance criteria

- [ ] At 1280 px the page shows the panel on the left and the form on the right, as on the canvas "Sign up, desktop".
- [ ] At 375 px the panel sits between the title and the form, as on "Sign up, phone".
- [ ] A 29-character address never overlaps ".chatnow.help", and the full address is shown below the field.
- [ ] A free address shows the outlined "Available" pill; a taken one shows "Taken" and "That address is taken".
- [ ] The panel's words are exactly those of baseline §1c.
- [ ] Extends the sign-up Playwright test (one new tagged case: the panel and the Available pill are shown) and the
      sign-up test scripts (`007-workspace-address.md`, `009-password-rule.md`), plus a manual case on a real
      phone for the layout.

### Blocked by

Ticket A.
