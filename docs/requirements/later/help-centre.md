# The help centre (Release 8)

Current rules only. The tag in square brackets is the section of the old baseline a rule came from; where it came
from and what it replaced: `docs/requirements/archive/`.

## Structure

- Category, section, article; no nested sections, and an article lives in one section. [§1i]
- **Visibility stays on sections**: public, signed-in customers, or agents only. An agents-only section is "not found"
  to customers; a signed-in one asks them to sign in. No custom audiences (organisation, tag, named people) and no
  "require sign-in" switch: an admin who wants that sets every section to signed-in customers. [§1i]
- Manual order only, by dragging or with Move up and Move down; new articles go to the end of their section. [§1i]
- **Promoted articles**: an editor ticks "Promote"; the home page shows up to 6 under "Popular articles", in manual
  order. [§1i]
- No labels or public content tags. [§1i]

## Who edits

- One right, **"Can edit the help centre"**, covering writing and publishing. Admins always have it; for agents it is a
  per-agent switch an admin sets, **on by default**. Only admins change categories, sections and languages. [§1i]
- No review and approval until after go-live; no scheduled publishing; no article owners or verification reminders.
  Editors see "Updated <date>" on each article. [§1i]

## Articles

- **Markdown** with a preview, no visual editor: headings, lists, links, images, tables, code blocks, and one callout
  syntax (Note and Warning, a tinted box). No accordions, tabs or raw HTML; no reusable content blocks. [§1i]
- **Embeds**: YouTube from `youtube-nocookie.com` and Vimeo with "do not track" on; scripts and every other iframe are
  removed. Never an "unsafe HTML" switch. [§1i]
- **Files**: inline images (PNG, JPEG, GIF, WebP) and downloadable files with the ticket rules (allowed types, 50 MB a
  file, §1h), at most 20 per article; not served publicly until the article is published. [§1i]
- **Revisions**: every save kept, no cap, while the article exists; compare side by side. **Restore loads the old
  version as a new draft**, published like any other. [§1i]
- **Removing**: Archive takes it off the help centre and search (its address answers 410) into an Archived list, where
  it can be restored at any time. "Delete for good" only from the Archived list, with a confirm dialog. Nothing is
  deleted automatically. [§1i]
- **Limits**: 5,000 articles per workspace, 50 categories, 50 sections per category, 10 enabled languages; titles up to
  150 characters, bodies up to 100,000. [§1i]

## Languages

- Human translations only until after go-live, when machine translation and AI writing help in the editor (expand, tone,
  summary) come through the AI gateway. [§1i]
- The visitor's language: the URL, the signed-in customer's preference, the browser, then the workspace default, with
  hreflang alternates. A missing translation shows the default-language article with a "not available in your language"
  notice. A **language menu** in the header when more than one language is enabled; the choice lives in the URL
  (`/fr/…`), never a cookie. Help centre text is English only at launch. [§1i]

## The public help centre

- **On and off**: a "Help centre" switch in Settings, **off** for a new workspace. While off, the subdomain keeps
  Release 3's simple "Contact us" and "Sign in" page (§1g), and editors can preview the help centre while signed in. An
  admin can turn it off again at any time. [§1i]
- **Branding**: logo and brand colour only. "Powered by ChatNow" in the footer, linking to `chatnow.help`; the Pro plan
  removes it with the widget's (Go-live). Custom domains after go-live. [§1i]
- **Search**: a results page with full-text search per language, title matches weighted higher, and a category filter.
  As the visitor types, up to 5 article titles after a 400 ms pause and at least 3 characters. No search operators.
  [§1i]
- An article page lists the other articles in its section, up to 10. No "related" guesses, recently viewed list, follows
  or subscription emails, community forum (never) or public customer profiles. [§1i]
- **No public comments.** A visitor who votes "No" can add a plain-text comment of up to 1,000 characters that only
  editors see (KB-07). [§1i]
- **Cookies and tracking** (§8 q12): no Google Analytics or any other third-party script, ever, and no way for a
  business to paste tracking code in. The only cookie is a signed-in customer's session, strictly necessary, so **no
  cookie banner**. [§1i]
- **Privacy**: votes, views and "No" comments store no customer and no login, so erasure and export (PRV-01, PRV-02)
  have nothing to include. The IP address behind a vote or view is kept only as a one-way hash, deleted after that day.
  [§1i]
- **"Was this helpful?" votes** count once per IP address per article per day, not per visitor (no browser identifier,
  see Release 6). [§1f]

## Agents' side

- KB-08 stands: search from the reply box; insert as a link in the customer's language or as editable text; a warning
  when a public reply links to an agents-only article; drafts never offered; each use recorded. [§1i]
- **Create an article from this ticket**, for agents with "Can edit the help centre": a new draft with the ticket's
  subject as title and the agent's latest public reply as body, both editable. A section must be picked before
  publishing. The draft remembers its ticket (editors only); the ticket's history gets "Article drafted: <title>". [§1i]
- **Article requests**, a list in the help centre's editor screens with a count beside its name, never tickets (our
  tickets need a customer with an email, §1d, and customers and staff are kept apart, §1e): [§1i]
  - **Request an article**: any agent, from a ticket, with a topic (at most 150 characters) and an optional note.
  - **Flag an article**: any agent, from the article panel or the article page, with a required note saying what's
    wrong; marked "Fix", linking the article and the ticket.
  - An editor closes each as Done (linking the article) or Dismissed. No emails.
- Automatic article suggestions come only with Release 9's AI drafts (AI-02). [§1i]

## Reports

- **Release 8**: each article in the editors' list shows its views, its Yes and No votes and its "No" comments. Views
  count once per IP address per article per day, like votes. [§1i]
- **Release 11**: "Searches with no results" (recorded from Release 8, KB-05) joins the reports dashboard. [§1i]
- No email after a web form request suggesting articles; automatic emails keep fixed wording until Release 7. [§1i]

## From the first plan, where the above doesn't differ

- Translation statuses: missing, draft, published, outdated (KB-04). [§3 Slice 8]
- Server-rendered, LCP 1.5 s on slow 4G, search 1 to 200 characters (KB-05 to KB-07). [§3 Slice 8]
- The web form suggests up to 3 articles after a 400 ms pause and at least 3 words (WEB-02). [§3 Slice 8]
- Cut order if late: KB languages first, then KB versioning (PRD §4). [§3 Slice 8]

## Not built, revisit only if customers ask

- Article-level visibility and custom audiences; a "require sign-in" switch; nested sections; an article in several
  sections; date or alphabetical sorting; labels and content tags; accordions, tabs and raw HTML; reusable content
  blocks; scheduled publishing; article owners and verification; follows; related-article guesses and recently viewed;
  public comments; public profiles; third-party analytics; an article-suggestion email. Never: a community forum. [§1i]
