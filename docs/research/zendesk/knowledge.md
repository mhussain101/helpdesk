# Zendesk Knowledge (help centre): feature baseline for ChatNow

Date: 2026-12-21

Sources: Zendesk's public help centre (support.zendesk.com) and developer API reference
(developer.zendesk.com, including the Help Center OpenAPI file) only. No login, no trial, no third-party sites.
Every row cites its page; the links are collected at the end of this file. Everything is written in our own
words; API field names are listed as facts. A few pages were read only through a search engine's extract of
them; they are marked † in the Sources list. One page (the new article editor guide) is limited to Zendesk's
early access programme: it returns "not authorised" even when signed in, so it was skipped. Its public troubleshooting
companion ([hc/new-editor-troubleshoot]) was read instead.

**Summary.** Zendesk Knowledge (once called Guide) is a help centre per brand built from **categories**, **sections**
(nested up to 5 levels on Enterprise) and **articles**, each with one **translation** per enabled language. An
article carries two separate permission settings: a **management permission** (who may edit and publish, built from
user segments of staff) and **view permissions** (everyone, signed-in users, staff, or custom **user segments**
made from tags, organisations, groups or named users). Sections and categories have no visibility of their own: a
section disappears when none of its articles is visible to the reader. Around this core sit a rich editor
(callouts, accordions, tabs, code, embeds, reusable content blocks), drafts, revisions with compare and restore,
archiving, and on Enterprise a full content lifecycle: review and approval (Team Publishing), scheduled publishing,
article owners and verification rules. The public site is a themeable (Curlybars templates) help centre with
instant and full-text search, voting, comments, follows, the request form and the customer's requests list, plus
an optional community forum. Agents use it from a Knowledge section in the ticket's context panel (search, link,
quote, create, request or flag an article). Much depth is plan-gated or sized for big accounts (300 brands,
federated search crawlers, 100 page templates, 200 segments). For ChatNow, baseline Slice 8 (KB-01 to KB-08,
WEB-02) settles the core for Release 8; the request form and portal are Release 3 (WEB-01, WEB-03, WEB-05; see
[support.md](support.md) for the ticket side). Of the 202 features inventoried below, 49 are placed in a release by
the roadmap or baseline (37 Release 8, 9 Release 3, 1 each Release 5, 7 and 9), 132 are Owner to decide (grouped
into the 41 questions in section 6) and 21 are Not planned. Nothing is Built.

ChatNow column key: **Built** (done in Release 1/1b), **Release N** (where the roadmap or baseline puts it:
Release 3 web form and portal, Release 8 knowledge base, Release 9 AI assist), **Not planned** (enterprise-only,
sized for large accounts, or already ruled out by the baseline, e.g. "several brands per workspace" in §1e),
**Owner to decide** (nothing in `docs/ROADMAP.md` or `docs/requirements/baseline.md` settles it). "Differs" notes
cite the baseline rule.

---

## 2. Feature inventory

### 2.1 Structure: help centres, categories, sections, ordering

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| One help centre per brand | Each brand can have its own help centre at its own subdomain, with its own content, theme and settings; users, ticket forms and sign-in are shared across them. | Release 8 (one help centre per workspace, KB-05) | [hc/brand-hc], [hc/brands] |
| Several help centres | Up to 5 brands and help centres on Growth/Professional, 300 on Enterprise. | Not planned (§1e: several brands per workspace is Out) | [hc/brand-hc] |
| Turn on Knowledge for a brand | An admin switches the help centre on from the brand's page; can start blank or from up to 40 AI-generated articles. | Owner to decide (D16 already hides public surfaces until email is verified) | [hc/brand-hc] |
| Deactivate the help centre | A setting turns the whole help centre off, and back on. | Owner to decide | [hc/settings] |
| Categories | Top-level containers; at least one is required; up to 100. Name, description, position. | Release 8 (KB-01) | [hc/organise], [api/categories], [hc/limits] |
| Hide a lone category | With only one category, readers see its sections directly. | Owner to decide | [hc/organise] |
| Sections | Belong to a category (or a parent section); up to 100 per category and 5,000 articles per section. | Release 8 (KB-01) | [hc/organise], [api/sections], [hc/limits] |
| Nested sections | Sections inside sections, up to 5 levels and 200 per section; writable only on Enterprise. | Owner to decide | [hc/organise], [api/sections], [hc/limits] |
| Articles live in sections only | An article must sit in a section, never directly in a category. | Release 8 (KB-01 has categories and sections) | [hc/create-article], [hc/arrange] |
| Article in several sections | One article can be placed in up to 10 sections across brands. | Owner to decide | [hc/create-article] |
| Draft category or section | Marking a category or section as draft hides it and everything in it; only admins see drafts. | Owner to decide | [hc/organise] |
| Delete a category or section | Deleting a category removes its sections and archives their articles; deleting a section archives its articles. Not recoverable (articles can be restored elsewhere). | Owner to decide | [hc/organise] |
| Arrange content | Admin screen to browse the tree and drag categories, sections and articles into order; changes save at once. | Owner to decide (A11Y: drag-and-drop needs button alternatives) | [hc/arrange], [hc/reorder] |
| Send to top | Menu action that moves an item to the top of its level. | Owner to decide | [hc/arrange] |
| Move | Move a section to another category or an article to another section from the tree. | Owner to decide | [hc/arrange] |
| Section sort order | Articles in a section are ordered manually, by date or alphabetically; manual drag only works in manual mode. | Owner to decide | [hc/reorder], [api/sections] |
| API sort options | Lists sort by position (default), title, created, updated or edited date, ascending or descending. | Owner to decide | [api/articles], [api/categories] |
| Promoted articles | Promoting puts an article at the top of its section with a star; themes may list promoted articles on the home page, ordered by category, then section, then article position. | Owner to decide | [hc/promote], [hc/promoted-sort], [api/articles] |
| Featured articles | A separate list of featured articles per locale, with breadcrumbs. | Owner to decide | [api/oas] |
| Section/category theme template | A category or section can use one of several page templates (Enterprise). | Not planned | [hc/organise], [api/sections] |

### 2.2 Articles: content and editor

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Create article | "Add > Article" from the help centre top bar or Knowledge admin; needs an existing section. | Release 8 (KB-01, KB-02) | [hc/create-article] |
| Title and HTML body | Title required; body is HTML, up to about 1 MB (about a million characters) per translation. | Release 8 (no length rule yet) | [api/articles], [hc/limits] |
| Rich-text toolbar | Headings, bold/italic/underline, quote, font size, text and background colour, alignment, lists, tables, links (to URL, heading or article). | Owner to decide | [hc/toolbar] |
| Code blocks | Pre-formatted code with a language selector. | Owner to decide | [hc/toolbar] |
| Article components | Callouts (info, warning, error, tip), accordions, tabs, horizontal line, HTML block. | Owner to decide | [hc/toolbar] |
| Images | Insert from file browser; 20 MB per image; inline images are attachments flagged `inline`. | Owner to decide | [hc/toolbar], [api/attachments] |
| Embeds | YouTube, Vimeo and other allow-listed iframe domains embed without extra settings; anything else needs "Display unsafe content". The new editor accepts iframe embeds only (no script tags, plain links or custom divs) and sizes them to full width by default. | Owner to decide | [hc/videos], [hc/supported-html] |
| HTML source view | Edit the article's HTML directly. | Owner to decide | [hc/toolbar], [hc/source-code] |
| Markdown | Markdown formatting accepted in articles and content blocks. | Owner to decide | [hc/create-article], [hc/edit-article] |
| New article editor (early access) | A replacement for the legacy editor, rolling out through an early access programme. Images get their own toolbar (style, width, a "break text" option), there's an HTML source view, and embeds go through Insert > Embed. Some legacy markup doesn't carry over (table-based image borders); there's no bulk migration tool, so old articles are fixed one by one. | Owner to decide (Release 8 builds one editor; nothing to migrate) | [hc/new-editor-troubleshoot] |
| HTML sanitising | Unsafe tags (script, form, input, object, embed, style and others) are stripped when rendering; an admin can allow them. | Owner to decide (SEC: strict CSP) | [hc/source-code], [hc/settings] |
| Attachments | Files listed under the article; 20 MB each, 500 per article; per-account media caps by plan (15,000 to 150,000). | Owner to decide (TKT-04 has 20 MB and a file-type list for tickets) | [api/attachments], [hc/limits] |
| Content blocks | Reusable fragments (text, tables, code, media) inserted into many articles; editing one updates all; 25 per article, used in up to 500 articles, 5,000 per account; Enterprise. | Not planned | [hc/content-blocks], [hc/limits] |
| Agents edit content blocks | Admin setting lets agents update content blocks. | Not planned | [hc/content-blocks-agents] |
| Labels | Free-text labels on the default-language article; used by search and API filters; 50 per article; not on Suite Team. | Owner to decide | [hc/create-article], [api/oas], [hc/limits] |
| Content tags | Public topic tags on articles and posts; readers click one to see tagged content; 25 per article, 1,000 per account. | Owner to decide | [hc/create-article], [hc/end-user-guide], [hc/limits] |
| Comments on/off per article | A setting per article closes or opens comments. | Owner to decide (comments exist, KB-07) | [hc/create-article], [api/articles] |
| Author | Shown on the article; defaults to creator, can be changed (singly or in bulk). | Owner to decide | [hc/create-article], [hc/bulk] |
| Owner | User or group responsible for the article; gets verification reminders and flagged-article tickets (Enterprise). | Owner to decide | [hc/create-article], [hc/verification], [hc/flag] |
| Page template per article | Choose one of the live theme's article templates (Enterprise). | Not planned | [hc/create-article] |
| @mentions in articles | Up to 15 per article. | Owner to decide | [hc/limits] |
| Article limit | 40,000 articles per account, not counting archived ones or translations. | Owner to decide | [hc/limits] |
| Preview | See the article as it will appear before publishing. | Owner to decide (draft then publish is KB-02) | [hc/create-article] |

### 2.3 Articles: lifecycle

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Save as draft | Save keeps the article as a work in progress; drafts are per translation. | Release 8 (KB-02) | [hc/create-article], [api/translations] |
| Publish / unpublish | Publish from the Save menu; unpublish later (singly or in bulk on Enterprise). | Release 8 (KB-02) | [hc/create-article], [hc/bulk] |
| Stage an update for review | Prepare changes to a published article without touching the live version until published (Enterprise). | Owner to decide | [hc/staging] |
| Team Publishing workflow | States: work in progress, awaiting review, ready to publish, published; assign/reassign to a person with a note; email to reviewers (Enterprise). | Owner to decide | [hc/team-publishing], [hc/review-new] |
| Scheduled publish/unpublish | Pick date, time and time zone; optional "apply to all translations"; up to 30 articles in bulk (Enterprise). | Owner to decide | [hc/schedule], [hc/bulk] |
| Revisions | Each save is a version; the revisions panel shows changes against the previous version (red removed, green added). | Release 8 (KB-03) | [hc/revisions] |
| Restore a version | Loads a whole earlier version into the editor; live only once saved or published; content blocks become inline. | Release 8 (KB-03) | [hc/revisions] |
| Revisions plan and roles | Growth and up; light agents can't see revisions. | Release 8 (KB-03; light agents are Out, §1e) | [hc/revisions] |
| Article history | Log of publishing, author, label, body and section changes (admins only). | Owner to decide | [hc/revisions], [hc/history], [hc/mgmt-perms] |
| Archive | Removes the article, its translations, inline images and attachments from the help centre into an Archived list. | Owner to decide | [hc/archive] |
| Restore archived | Admin restores to the old section, or chooses one; it comes back as a draft. | Owner to decide | [hc/archived] |
| Delete for good | Admins permanently delete archived articles. | Owner to decide | [hc/archive] |
| Archive retention | Zendesk announces an 18-month limit on archived content from 22 March 2027. | Owner to decide | [hc/archive] |
| Verification | Article shows Verified or goes to a "Needs verification" list; owners or publishers verify or re-verify (Enterprise). | Owner to decide | [hc/verify] |
| Verification rules | Up to 20 rules: a frequency (e.g. 2 weeks to 1 year) plus filters (brand, category, section, label, owner and more, 10 each); run weekly; reminder emails Mon and Wed (Enterprise). | Owner to decide | [hc/verification], [hc/limits] |
| Outdated translations | A translation can be flagged out of date (not the default one). | Release 8 (KB-04 status "outdated") | [hc/manage-translations], [api/translations] |
| Bulk actions | Up to 30 articles at once: comments open/closed, archive/restore, delete, author, permissions, labels; on Enterprise also owner, assign, review, verify, schedule, publish. | Owner to decide | [hc/bulk] |
| Article lists | Knowledge admin lists (work in progress, awaiting review, ready to publish, needs verification, archived) plus saved custom lists with filters. | Owner to decide | [hc/bulk], [hc/team-publishing], [hc/verify] |
| Incremental export | API lists articles changed since a time, for syncing. | Not planned | [api/articles] |
| Knowledge templates | An ordinary article with label `KCTemplate` becomes a template agents pick when creating an article from a ticket. | Owner to decide | [hc/kc-templates] |

### 2.4 Translations and languages

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Enable languages | Admin adds languages in Language settings, each with its own help centre name; separate from Support's languages. | Release 8 (KB-04 "per enabled language") | [hc/multi-lang] |
| Default language | One default; set before writing, since articles take it as their source locale; can be changed. | Release 8 (KB-04) | [hc/default-lang], [api/oas] |
| Translations of articles, sections, categories | Each item has one translation per locale (title, body, draft, outdated); the default language is one of them. | Release 8 (KB-04) | [api/translations] |
| Missing translations list | API lists locales an item has no translation for yet. | Release 8 (KB-04 status "missing") | [api/translations] |
| Change source language | Set another translation as the default; the default can't be deleted until another is chosen. | Owner to decide | [hc/manage-translations], [api/articles] |
| Delete a translation | Permanent; not allowed for an item's only translation. | Owner to decide | [hc/manage-translations], [api/translations] |
| Parents first | A translated article shows only if its section and category have translations in that language. | Owner to decide | [hc/localize] |
| Visitor language order | URL locale, then session, profile, browser preferred language, other browser languages; else the default. | Owner to decide (WEB-04: customer's preferred language drives article language) | [hc/multi-lang] |
| Language switcher | Drop-down on every page changes the browsing language. | Owner to decide | [hc/multi-lang] |
| No fallback for a missing article | An article missing in the chosen language is absent from lists and shows an error or redirects home. | Owner to decide | [hc/multi-lang] |
| Remove a language | Unpublishes its content; adding it back republishes. | Owner to decide | [hc/multi-lang] |
| Localised help centre UI | System text of the help centre is translated by Zendesk; dynamic content for custom snippets. | Owner to decide (differs: UI English only at launch, §4 i18n) | [hc/translated], [hc/localize] |
| Translation integrations | Marketplace services or the API hand work to translators. | Not planned | [hc/translated] |
| AI translation | Generate a translation in the editor (32,768-token cap; 2,000 excluded terms). | Owner to decide (differs: KB-04 says human translations) | [hc/translated], [hc/limits] |

### 2.5 Permissions and access

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Knowledge roles | Anonymous, end user, knowledge viewer (staff with end-user rights), knowledge agent, knowledge admin; Support admins are Knowledge admins, agents are Knowledge agents. | Release 8 (roles owner/admin/agent from Release 4) | [hc/roles] |
| What admins only can do | Theme, settings, languages, categories/sections and order, delete or edit any comment, restore/delete articles, view history, community moderation. | Owner to decide (roles arrive in Release 4) | [hc/roles], [hc/mgmt-perms] |
| Management permission per article | Every article has one: Administrators (default), Agents and admins, Editors and publishers (Enterprise), or custom. | Owner to decide (§8 q12: whether agents may edit the KB by default) | [hc/create-article], [hc/mgmt-perms], [api/articles] |
| Custom management permissions | Named group of staff segments; one segment both edits and publishes, or on Enterprise separate edit and publish segments; up to 200. | Owner to decide | [hc/mgmt-perms], [api/permission-groups] |
| Privilege table | Create, edit, submit for review, publish, approve, schedule, archive, view/restore revisions, set permissions, promote, open comments; split by plan. | Owner to decide | [hc/mgmt-perms] |
| View permissions per article | Visible to everyone, or to up to 10 segments (multiple only on Enterprise). | Release 8 (differs: KB-01 puts visibility on categories and sections) | [hc/view-perms], [api/articles] |
| Built-in segments | Signed-in users; Agents and admins (staff, incl. light agents). | Release 8 (to confirm against KB-01's visibility options) | [hc/view-perms], [hc/segments] |
| Custom user segments | Base type (signed-in users or staff) narrowed by ALL tags, ANY tags, organisations (end users), groups (staff), plus named users; 50 of each; 200 segments. | Owner to decide (tags, organisations Release 5; groups Release 4) | [hc/segments], [api/segments], [hc/limits] |
| Section visibility follows articles | A section with only staff articles is hidden from customers; one public article makes it visible. | Owner to decide (differs: KB-01) | [hc/view-perms], [hc/organise] |
| Admins see everything | View restrictions never apply to Knowledge admins. | Owner to decide | [hc/view-perms] |
| Require sign-in | Whole help centre for signed-in users only, optionally limited to one segment. | Owner to decide (TEN-05 Closed mode covers portal sign-up only) | [hc/require-signin], [api/oas] |
| Restricted content in notification emails | Setting shows full article text in follow emails instead of a link. | Owner to decide | [hc/settings] |
| Agents act in the portal | Setting lets agents submit and comment on requests through the help centre. | Owner to decide | [hc/settings] |
| Light agents edit articles | Light agents can be given edit rights. | Not planned (light agents Out, §1e) | [hc/roles] |
| Knowledge viewer | Internal staff who can read restricted content but never edit. | Not planned | [hc/roles] |

### 2.6 Public help centre

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Home page | Search box, categories (hero image), promoted articles, optional recent-activity feed (5 newest articles, comments, posts). | Release 8 (KB-05) | [hc/theme-elements], [hc/theme-customize] |
| Category page | Category with its sections (template objects capped at 5 sub-sections each in v4). | Release 8 (KB-05) | [api/template-objects] |
| Section page | Section's articles (and sub-sections); Follow button. | Release 8 (KB-05) | [hc/theme-elements], [api/template-objects] |
| Article page | Title, author, body, attachments, votes, comments; optional sidebars: articles in section, related, recently viewed; social sharing; follow. | Release 8 (KB-05 to KB-07) | [hc/theme-elements] |
| Breadcrumbs | Trail from help centre to section on article and section pages. | Release 8 (KB-05) | [hc/end-user-guide], [api/oas] |
| "Edit article" for staff | Signed-in staff see an edit button in the top bar on the live page. | Owner to decide | [hc/edit-article] |
| Related articles | Sidebar ranked by relevance from browsing history; can't be curated. | Owner to decide | [hc/related] |
| Recently viewed | Sidebar of the reader's recently viewed articles. | Owner to decide | [hc/theme-elements] |
| Social sharing | Share buttons on articles and posts. | Owner to decide | [hc/theme-elements] |
| Voting | Up/down vote per article; re-voting updates the vote; counts kept (`vote_sum`, `vote_count`). | Release 8 (differs: KB-06 "Was this helpful?", one vote per visitor per article per day) | [api/votes], [api/articles] |
| Anonymous voting | Setting lets visitors vote without signing in. | Owner to decide (KB-06 says "per visitor") | [hc/settings], [api/oas] |
| Article comments | Signed-in users comment (HTML, @mentions, images they uploaded); 1,000 per article; author or agents edit/delete. | Release 8 (differs: KB-07 caps at 1,000 characters; who may comment not stated) | [api/article-comments], [hc/limits] |
| Comment votes | Readers vote on comments; sort by votes. | Owner to decide | [api/votes] |
| Follow articles and sections | Email on new comments (article) or new articles, optionally with comments (section); not on edits; posting auto-follows. | Owner to decide | [hc/end-user-guide], [api/oas] |
| Follow users | Users follow other users' contributions. | Owner to decide | [api/oas] |
| My activities: contributions | The user's posts and comments, with permalinks. | Owner to decide | [hc/end-user-guide] |
| My activities: following | Manage subscriptions, unfollow. | Owner to decide | [hc/end-user-guide] |
| Public user profiles | Profiles can be public or private. | Owner to decide | [hc/settings] |
| Submit a request | Form on the help centre: subject, description, custom fields, CCs (if on), organisation pick, attachments up to 50 MB; suggested articles as the subject is typed. | Release 3 (WEB-01; differs: TKT-04 is 20 MB per file) | [hc/requests] |
| Several request forms | The visitor picks a ticket form. | Owner to decide (forms are Support; see support.md) | [hc/requests] |
| Requests list | My requests with columns (subject, ID, created, updated, status, requester), filters, search, column picker. | Release 3 (WEB-03, WEB-05) | [hc/requests] |
| Organisation requests | Tab for shared-organisation members; can follow the organisation. | Release 5 (§1e: portal's "my organisation's tickets") | [hc/requests] |
| CCs on a request | Signed-in requester adds CCs, with a comment; no documented "CC'd on" tab. | Release 3 (CCs, §1e) | [hc/requests] |
| Request page | Conversation, add reply, add CC, change organisation, mark as solved (only when assigned). | Release 3 (WEB-03; mark-as-solved Owner to decide) | [hc/requests] |
| Follow-up from solved | A solved request can be reopened by a follow-up request. | Release 3 (§1e: customer reply reopens) | [hc/requests] |
| Rate the request | "Add feedback" on solved requests (28 days). | Release 7 (§1e: satisfaction surveys after Solved) | [hc/requests] |
| Email verification to see requests | All of a user's emails must be verified to open the Requests page. | Release 3 (portal accounts) | [hc/requests] |
| Comment order in requests | Setting: oldest or newest first. | Owner to decide | [hc/settings] |
| Approval requests | Users approve or deny requests from email or their profile (employee service). | Not planned | [hc/end-user-guide] |
| Service and application catalogues | Catalogue items tied to ticket forms (employee service). | Not planned | [api/oas], [hc/requests] |
| Sign in / sign up | Sign-in page; SSO; credentials carry across brand help centres. | Release 3 (portal accounts; differs: 30-day customer sessions, D65) | [hc/brand-hc], [hc/requests] |
| Custom pages | Free-form pages linked anywhere (Enterprise, 100). | Not planned | [hc/theme-customize], [hc/limits] |

### 2.7 Themes and customisation

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Standard theme | Copenhagen theme out of the box; settings-only changes keep it standard and updated. | Release 8 (KB-05 "branded") | [hc/theme-customize] |
| Colours | Brand, brand text, text, link and background colours. | Owner to decide (widget already uses a brand colour, Slice 7) | [hc/theme-customize], [hc/branding] |
| Fonts | Heading and body fonts from a built-in list. | Owner to decide | [hc/theme-customize] |
| Logo and favicon | Logo (about 200 x 50 px suggested) and favicon. | Owner to decide | [hc/branding], [hc/theme-customize] |
| Hero images | Home page and community hero images. | Owner to decide | [hc/theme-customize] |
| Show/hide elements | Toggles for instant search, scoped search, recent activity, author, comments, follow, related, recently viewed, sharing, suggested articles on the request form. | Owner to decide | [hc/theme-elements] |
| Code editing | Edit .hbs templates (Curlybars), style.css, script.js; the theme then becomes custom and stops getting updates (not on Suite Team). | Owner to decide | [hc/theme-customize], [api/templates] |
| Theme library | Up to 10 themes, one live; preview before publishing. | Owner to decide | [hc/limits], [hc/theme-customize] |
| Theme import/export | ZIP import, export and update jobs via the API. | Not planned | [api/theming] |
| Theme limits | 55 MB per theme, 50 MB assets, 800 KB per template, 200 settings, 25 partials. | Not planned | [hc/limits], [api/templates] |
| Several templates per page type | Up to 100 extra article, section and category templates (Enterprise). | Not planned | [hc/theme-customize], [hc/limits] |
| Custom domain | Map a subdomain of the business (CNAME), set in brand settings. | Owner to decide | [hc/host-mapping] |
| Managed TLS | Free auto-renewing certificate (Let's Encrypt) for mapped domains, or upload your own. | Owner to decide | [hc/host-mapping] |
| "Powered by Zendesk" | Setting shows or hides the footer logo. | Owner to decide | [hc/settings], [api/oas] |
| Embedded chat | Setting adds the chat widget to the help centre. | Owner to decide (chat is Release 6) | [hc/settings] |
| Accessibility guidance | Zendesk documents how to keep a theme accessible. | Release 8 (NFR A11Y-01, WCAG 2.2 AA) | [hc/accessible] |

### 2.8 Search

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Full-text search | Press Enter: whole-word matching over titles, bodies and labels; results page ranks by term matches. | Release 8 (KB-05: 1 to 200 characters) | [hc/search-methods], [hc/search-diff] |
| Query limit | 200 characters or 20 terms; first 500,000 bytes of an article are indexed; snippets 120 characters. | Release 8 (KB-05 matches the 200) | [hc/limits] |
| Operators | Quotes for phrases, minus to exclude a word. | Owner to decide | [hc/end-user-guide] |
| Instant search | As you type (from 3 characters): titles only, partial words, up to 6 matches, opens the article directly. | Owner to decide | [hc/search-methods], [hc/federated] |
| Result filters | By source and type (articles, posts, external), then category or topic, with counts. | Owner to decide | [hc/federated], [hc/search-methods] |
| Scoped search | Search box limited to the current category/topic (theme setting). | Owner to decide | [hc/theme-elements] |
| Results respect permissions | Lists and search return only what the reader may view. | Release 8 (follows KB-01 visibility) | [api/articles] |
| Search API paging | 25 per page, up to 1,000 results; filters by category, section, label, locale, dates. | Owner to decide | [api/oas] |
| Search across help centres | Results from other brands' help centres. | Not planned (one help centre per workspace) | [hc/multi-hc-search], [hc/search-sources] |
| Federated search | External content (websites, blogs, LMS) via crawler or API; 50 crawlers; Enterprise. | Not planned | [hc/federated], [hc/search-sources], [hc/limits] |
| Request-form suggestions | Articles suggested as the subject is typed, by relevance over title, body and labels; theme can hide them. | Release 8 (differs in detail: WEB-02 up to 3 articles, 400 ms pause, 3 words) | [hc/search-diff], [hc/requests] |
| Suggestions API | Endpoint returns suggested articles for a query of up to 200 characters. | Release 8 (WEB-02) | [api/oas] |
| Widget article search | Search endpoint for embedded widgets (8 unique words, 100 per page). | Owner to decide | [api/oas] |
| Generative search | AI answer above results for questions of 2+ words; on by default. | Owner to decide (product: AI never answers customers on its own, baseline §1; V1 lists a customer-facing AI agent) | [hc/search-methods], [hc/end-user-guide] |

### 2.9 Community (forum)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Topics | Admin-made forum areas with name, description, position, one viewing segment, `manageable_by` staff or managers. | Owner to decide | [api/oas], [hc/community-segments] |
| Posts | Users post title and details (images up to 2 MB, @mentions); sort by newest, activity, votes, comments. | Owner to decide | [api/oas], [hc/end-user-guide] |
| Post comments and votes | Comments, official comments, up/down votes on posts and comments. | Owner to decide | [api/oas], [api/votes] |
| Post status | Planned, not planned, answered, completed (idea boards). | Owner to decide | [api/oas] |
| Pin, feature, close | Moderators pin to top, feature, close to comments. | Owner to decide | [api/oas], [hc/roles] |
| Follow topics and posts | Email on new posts and comments. | Owner to decide | [hc/end-user-guide], [api/oas] |
| Ticket from a post | Agents turn a post or comment into a ticket. | Owner to decide | [hc/roles] |
| Moderator groups | Named groups of moderators with rights. | Not planned | [hc/moderator-groups] |
| Badges | Community badges on profiles. | Not planned | [api/oas] |

### 2.10 Agent-side knowledge

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Knowledge section in the ticket | Context panel section for searching articles and posts from a ticket; filters by type, brand, category/section, source, language. | Release 8 (KB-08) | [hc/kb-in-aw], [hc/kc-config] |
| Automatic suggestions | Articles relevant to the open ticket suggested without searching. | Owner to decide | [hc/kb-in-aw], [hc/search-methods] |
| Preview in panel | Read the article in the panel or open it in the help centre. | Release 8 (KB-08) | [hc/kb-in-aw] |
| Link article in reply | Insert a link into the reply. | Release 8 (KB-08) | [hc/kb-in-aw] |
| Quote article in reply | Insert the article's content into the reply. | Owner to decide | [hc/kb-in-aw] |
| Pin article to ticket | Keep an article attached to the ticket for others. | Owner to decide | [hc/kb-in-aw] |
| Create article from ticket | "+" > Create article opens the editor in a new tab (blank or from a template filtered by locale and brand); nothing copied automatically. | Owner to decide | [hc/create-from-ticket], [hc/kc-templates] |
| Request article | Makes an unassigned ticket "Request for article - subject", tagged `knowledge_request_article`, optionally linking the source ticket. | Owner to decide | [hc/create-from-ticket] |
| Flag article | Feedback on a paragraph makes a ticket with links to article and ticket; assigned to the article owner on Enterprise. | Owner to decide | [hc/flag] |
| Admin-defined panel defaults | Admins set default filters and can hide "Blank article". | Owner to decide | [hc/kc-config], [hc/create-from-ticket] |
| Tickets from article comments | Agents create a ticket from a knowledge base comment. | Owner to decide | [hc/roles] |
| Autoreply with articles | Email after a request lists up to 3 matching articles with "this solved it" buttons. | Owner to decide | [hc/autoreply] |
| Content Cues | Old machine suggestions of articles to update or archive and topics to write about; retired 1 May 2025. | Not planned | [hc/content-cues] |

### 2.11 Reporting

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Knowledge base dashboard | Article views, comments, subscriptions, up/down/net votes; filter by time, brand, channel, role, language, section, author. | Owner to decide (RPT-01 lists no KB metrics; §8 q14) | [hc/metrics], [hc/kb-activity] |
| Search dashboard | Searches, clicks, click-through, searches with no results and their top terms, tickets created after searching; 390 days. | Owner to decide | [hc/metrics], [hc/search-analytics] |
| Knowledge capture report | Articles linked, flagged, created from tickets; linking and resolution rates. | Owner to decide | [hc/metrics] |
| Team Publishing report | Created, published, verified, archived, reviewed, approved (Enterprise). | Not planned | [hc/metrics] |
| Page efficiency and sessions | Deflections, page views, exits, tickets after view, sessions, bounce rate, self-service ratio. | Owner to decide | [hc/metrics] |
| Zero-view articles | Recipe to find articles nobody reads. | Owner to decide | [hc/metrics] |
| Vote and view counts on objects | `upvote_count`, `downvote_count`, `vote_sum` on articles and comments. | Release 8 (KB-06 votes) | [api/articles], [api/article-comments] |
| Google Analytics | Built-in GA4 tracking ID setting. | Owner to decide (differs: no third-party trackers, NFR PRIV) | [hc/settings], [api/oas] |

### 2.12 Spam, moderation and privacy

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Spam filter | Always on; holds suspect new or edited end-user posts and comments in a spam queue; unreviewed items deleted after 30 days. | Owner to decide | [hc/spam-filter], [hc/spam-about] |
| Mark as spam | Moderators mark content as spam and remove it. | Owner to decide | [hc/mark-spam], [hc/roles] |
| Content moderation queue | Optional: hold all end-user content, or only content with listed words; email digest every 4 hours. | Owner to decide | [hc/settings], [hc/moderation], [api/oas] |
| Rate limits on contributions | Cap on posts and comments per user per 24 hours (number not published). | Owner to decide (SEC: rate limits on forms) | [hc/spam-about] |
| IP blocking | Automatic blocking of the worst spam sources. | Owner to decide | [hc/spam-about] |
| CAPTCHA | Cloudflare challenge on sign-up to comment, and on request submission when a bot is suspected. | Release 3 (differs: WEB-01 always uses Turnstile on the form) | [hc/spam-about] |
| Blocklist | Patterns, emails or domains of spammers. | Release 3 (EML-05 allow/block lists) | [hc/spam-about] |
| Edit tracking on comments | `non_author_editor_id` and time record who else edited a comment. | Owner to decide | [api/article-comments] |
| Cookie consent | No native banner documented; add a third-party consent tool in the theme; built-in GA can't be used if consent is needed. | Owner to decide (§8 q12 help centre cookies) | [hc/cookie-consent] |
| Anonymous user tracking | Setting that tracks anonymous visitors (needs consent tooling to let users opt out). | Owner to decide (NFR PRIV-01 data minimisation) | [hc/anon-tracking], [api/oas] |
| Restricted content and AI agents | Article view permissions are honoured when AI agents answer from help centre content. | Owner to decide | [hc/ai-restricted] |

### 2.13 AI features (brief)

| Feature | What it does | ChatNow | Source |
| --- | --- | --- | --- |
| Enhance writing | Expand, simplify or change tone of selected text in articles and content blocks; up to 5 suggestions; admin toggle. | Owner to decide (Release 9 candidate; Release 9 is agent drafts and summaries, AI-02/03) | [hc/gen-ai-writing], [hc/ai-writing-toggle], [hc/toolbar] |
| AI article summary | Summary box inserted at the top of an article. | Owner to decide (Release 9 candidate) | [hc/toolbar] |
| Admin copilot recommendations | Knowledge admin Home suggests articles to create, update or translate from recent tickets, and drafts them. | Owner to decide (Release 9 candidate) | [hc/create-article], [hc/copilot-recs] |
| Help centre generated from tickets | New help centre with up to 40 AI-written articles. | Owner to decide | [hc/brand-hc] |
| Quick answers for agents | AI answer above the agent's knowledge search results, with its source (Enterprise). | Release 9 (AI-02: drafts grounded in top 5 KB articles) | [hc/kb-in-aw] |
| Quick answers for customers | AI answer on help centre search (see 2.8) and its ratings report. | Owner to decide (baseline §1: AI never answers customers on its own) | [hc/metrics], [hc/search-methods] |
| AI agents using articles | Customer-facing AI agents answer from help centre content within view permissions. | Owner to decide (V1 "customer-facing AI agent", baseline §1) | [hc/ai-restricted] |
| AI-suggested questions | Setting for AI-generated question suggestions. | Owner to decide | [api/oas] |

---

## 3. Objects and fields

Types are as documented (string, integer, boolean, array, object). "RO" = read-only. "Screen" names where a user
sees or sets it. Sections, categories and articles also carry `id`, `url` (API), `html_url` (public page),
`created_at`, `updated_at`; these are left out below unless they matter.

### 3.1 Help centre settings (general settings) and locales

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `sign_in_required` | boolean | | Settings > Security "Require sign in" | [api/oas], [hc/require-signin] |
| `user_segment_id` | integer | one segment | Limit the whole help centre to a segment | [api/oas], [hc/require-signin] |
| `anonymous_kb_voting_enabled` | boolean | | Settings: anonymous voting on articles | [api/oas], [hc/settings] |
| `article_sanitization_disabled` | boolean | | Settings > Security "Display unsafe content" | [api/oas], [hc/settings] |
| `enable_article_notification_on_all_articles` | boolean | | Full text of restricted articles in follow emails | [api/oas], [hc/settings] |
| `content_moderation_enabled` / `moderate_all_content_enabled` | boolean | | Moderation queue: on; all content or word list | [api/oas], [hc/settings] |
| text filter `content` | string | comma-separated words | Word list for moderation | [api/oas] |
| `community_enabled`, `at_mentions_enabled`, `community_badges_shown`, `community_post_content_tagging_enabled` | boolean | | Community settings | [api/oas] |
| `user_profiles_enabled` / `public_user_profiles_enabled` | boolean | | Profiles on, public or private | [api/oas], [hc/settings] |
| `request_comments_order_asc` | boolean | | Comment order in My requests | [api/oas], [hc/settings] |
| `agent_requests_enabled` | boolean | | Agents use the portal for requests | [api/oas], [hc/settings] |
| `google_analytics_4_enabled` / `google_analytics_4_tracking_id` | boolean / string | ID required when on | Settings > Integrations | [api/oas], [hc/settings] |
| `anonymous_user_tracking_enabled` | boolean | | Visitor tracking | [api/oas], [hc/anon-tracking] |
| `powered_by_enabled` | boolean | | Footer logo | [api/oas], [hc/settings] |
| `generative_questions_enabled` | boolean | | AI question suggestions | [api/oas] |
| `embeddables_web_widget`, `embeddables_automatic_answers`, `embeddables_help_center_auth_enabled` | boolean | | Widget and embeds | [api/oas] |
| `service_catalog` | object | ticket form, custom objects | Employee service only | [api/oas] |
| Locales: `locales`, `default_locale` | array / string | e.g. `en-us` | Language settings; each locale has its own help centre `name` | [api/translations], [api/oas], [hc/multi-lang] |

### 3.2 Category

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | required | Category page, home page | [api/categories] |
| `description` | string | optional | Category page | [api/categories] |
| `locale` | string | required; an enabled locale | Per translation | [api/categories] |
| `source_locale` | string RO | | Default language | [api/categories] |
| `position` | integer | | Arrange content order | [api/categories] |
| `outdated` | boolean RO | | Translation out of date | [api/categories] |
| Limits | | 100 per help centre; delete removes sections and archives articles | Knowledge admin only | [hc/limits], [api/categories], [hc/organise] |

### 3.3 Section

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | required | Section page | [api/sections] |
| `description` | string | optional | Section page | [api/sections] |
| `category_id` | integer | | Parent category | [api/sections] |
| `parent_section_id` | integer | Enterprise only; no cycles | Nested section, 5 levels, 200 per section | [api/sections], [hc/limits] |
| `locale` / `source_locale` | string / RO | enabled locale | | [api/sections] |
| `position` | integer | new ones go last | Manual order | [api/sections] |
| `theme_template` | string | | Template picker (Enterprise) | [api/sections] |
| `outdated` | boolean RO | | | [api/sections] |
| "Order articles by" | setting | manual, date, alphabetical | Edit section | [hc/reorder], [hc/organise] |
| Limits | | 100 per category, 5,000 articles each; delete archives its articles | | [hc/limits], [api/sections] |

### 3.4 Article

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `title` | string | required | Editor title | [api/articles] |
| `body` | string (HTML) | about 1 MB per translation; unsafe HTML stripped on display | Editor body | [api/articles], [hc/limits] |
| `locale` | string | required; enabled locale | Language panel | [api/articles] |
| `source_locale` | string RO | | Default language | [api/articles] |
| `section_id` | integer | | Settings: Placement (up to 10 sections) | [api/articles], [hc/create-article] |
| `author_id` | integer | defaults to creator | Settings: Author | [api/articles] |
| `permission_group_id` | integer | required | Settings: Management permissions | [api/articles] |
| `user_segment_id` / `user_segment_ids` | integer / array | one required; null or empty = everyone; up to 10 (several only on Enterprise) | Settings: Viewing permissions | [api/articles], [hc/view-perms] |
| `label_names` | array | 50 per article; filter up to 10, case-sensitive | Settings: Labels (default language only) | [api/articles], [hc/limits] |
| `content_tag_ids` | array | 25 per article | Settings: Content tags | [api/articles], [hc/limits] |
| `promoted` | boolean | default false | Settings: Promote article | [api/articles] |
| `comments_disabled` | boolean | | Settings: Turn on comments | [api/articles] |
| `position` | integer | default 0 | Arrange content | [api/articles] |
| `draft` | boolean | set on create only | Save vs Publish | [api/articles] |
| `outdated_locales` | array RO | | Translations flagged out of date | [api/articles] |
| `outdated` | boolean RO | deprecated, always false | | [api/articles] |
| `edited_at` | string RO | | Last edit in this locale | [api/articles] |
| `upvote_count`, `downvote_count`, `vote_count`, `vote_sum` | integer RO | vote_sum may be negative | Vote widget | [api/articles] |
| Owner | user or group | | Settings: Owner (Enterprise lifecycle) | [hc/create-article], [hc/verification] |
| Template | string | live theme's article templates | Settings: Template (Enterprise) | [hc/create-article] |
| Verified state | | verified / unverified | Header "Verified" menu | [hc/verify] |
| Workflow state | | work in progress, awaiting review, ready to publish, published, scheduled | Article lists (Enterprise) | [hc/team-publishing], [hc/schedule] |
| `notify_subscribers` | request flag | false suppresses emails | API only | [api/articles] |
| Limits | | 40,000 per account; 1,000 comments, 500 attachments, 15 @mentions per article | | [hc/limits] |

### 3.5 Translation (article, section, category)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `locale` | string | required; unique per item; enabled locale | Language (globe) panel | [api/translations] |
| `title` | string | required | | [api/translations] |
| `body` | string | empty unless set | | [api/translations] |
| `draft` | boolean | default false | Per-language draft | [api/translations] |
| `outdated` | boolean | default false; not on default language | Options > Flag | [api/translations], [hc/manage-translations] |
| `source_id` / `source_type` | integer / string RO | article, section, category | | [api/translations] |
| `created_by_id` / `updated_by_id` | integer RO | | Who wrote it | [api/translations] |
| Rules | | can't delete the only translation; identical PUT leaves `updated_at` alone | | [api/translations] |

### 3.6 Article attachment

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `file` | object | create only; 20 MB | Manage attachments | [api/attachments] |
| `file_name`, `content_type`, `size`, `content_url` | RO | | Attachment list | [api/attachments] |
| `inline` | boolean | default false; true = image in body | | [api/attachments] |
| `locale` | string | inline only | Per translation | [api/attachments] |
| `article_id` | integer | | Unlinked uploads purged from time to time | [api/attachments] |
| `guide_media_id` | string | create only | Media library link | [api/attachments] |
| Limits | | 500 per article; bulk associate 20 per request | | [hc/limits], [api/oas] |

### 3.7 Label

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | required | Article settings | [api/oas] |
| `id`, `url`, `created_at`, `updated_at` | RO | | | [api/oas] |
| Plan | | not on Suite Team; label search filter on Professional+ | | [hc/create-article], [api/articles] |

### 3.8 Content block (no public API object found)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Content | rich text | 500 KB, 50 images; paragraph or heading is the smallest unit; not inside lists | Content blocks editor | [hc/limits], [hc/content-blocks] |
| Usage | | 25 per article, 500 articles per block, 5,000 per account | Insert block button | [hc/limits] |
| Actions | | edit (updates all articles), unlink (becomes text), remove, delete (only if unused) | | [hc/content-blocks] |

### 3.9 User segment

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | | User permissions > User segments | [api/segments] |
| `user_type` | string | required: `signed_in_users` or `staff` | Base of segment | [api/segments] |
| `tags` | array | user has ALL; up to 50 | | [api/segments], [hc/segments] |
| `or_tags` | array | user has ANY; up to 50 | | [api/segments], [hc/segments] |
| `organization_ids` | array | up to 50; end users only | | [api/segments], [hc/segments] |
| `group_ids` | array | up to 50; staff only | | [api/segments], [hc/segments] |
| `added_user_ids` | array | up to 50; added regardless of filters | | [api/segments], [hc/segments] |
| `built_in` | boolean RO | built-ins can't change | Signed-in users, Agents and admins | [api/segments] |
| Limits | | 200 per account (all brands); not on Suite Team | | [hc/limits], [hc/segments] |

### 3.10 Management permission group

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | | User permissions > Management permissions | [api/permission-groups] |
| `edit` | array | segment IDs; Enterprise only | | [api/permission-groups] |
| `publish` | array | segment IDs; Professional and Enterprise | | [api/permission-groups] |
| `built_in` | boolean RO | | Administrators, Editors and publishers, Agents and admins | [api/permission-groups], [hc/mgmt-perms] |
| Limits | | 200; account-level, not per brand | | [hc/mgmt-perms], [api/permission-groups] |

### 3.11 Vote

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `value` | integer | required; examples 1 and -1 | Up / down buttons | [api/votes] |
| `item_type` | string RO | Article, Comment, Post, PostComment | | [api/votes] |
| `item_id`, `user_id` | integer RO | one vote per user per item; re-vote updates | | [api/votes] |
| Anonymous | | articles only, when the setting is on | | [api/votes], [hc/settings] |

### 3.12 Article comment

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `body` | string (HTML) | required; standard tags; images must be user uploads; @mentions as `x-zendesk-user` (15 max) | Comment box under the article | [api/article-comments], [hc/limits] |
| `locale` | string | required | | [api/article-comments] |
| `author_id` | integer | managers may set on create | | [api/article-comments] |
| `source_id` / `source_type` | RO | Article only | | [api/article-comments] |
| `non_author_editor_id` / `non_author_updated_at` | RO | since 17 May 2021 | Moderator edits | [api/article-comments] |
| `vote_count` / `vote_sum` | integer RO | | Comment votes | [api/article-comments] |
| Who | | signed-in end users create; author or agents edit/delete; anonymous can't | | [api/article-comments] |
| Limits | | 1,000 per article | | [hc/limits] |

### 3.13 Subscription (follow)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `content_id` / `content_type` | RO | article, section, post, topic | Follow button | [api/oas] |
| `include_comments` | boolean | sections and topics only | "New articles" vs "and comments" | [api/oas], [hc/end-user-guide] |
| `source_locale` | string | required for article and section follows | | [api/oas] |
| `locale`, `user_id` | RO | | My activities > Following | [api/oas] |
| User subscription: `follower_id`, `followed_id` | integer | required | Follow a person | [api/oas] |

### 3.14 Community topic, post and post comment

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Topic `name` | string | required | Community home | [api/oas] |
| Topic `description`, `position` | string / integer | | | [api/oas] |
| Topic `user_segment_id` | integer | one segment | Who can see | [api/oas], [hc/segments] |
| Topic `manageable_by` | string | `staff`, `managers` | Who moderates | [api/oas] |
| Topic `follower_count` | integer RO | | | [api/oas] |
| Post `title` | string | required | New post form | [api/oas] |
| Post `details` | string (HTML) | images 2 MB | | [api/oas], [hc/end-user-guide] |
| Post `topic_id`, `author_id` | integer | | | [api/oas] |
| Post `status` | string | planned, not_planned, answered, completed | | [api/oas] |
| Post `pinned`, `featured`, `closed` | boolean | | Moderator menu | [api/oas] |
| Post `comment_count`, `follower_count`, `vote_count`, `vote_sum`, `content_tag_ids` | RO / array | | | [api/oas] |
| Post comment `body`, `official`, `post_id` | string / boolean / integer | body required | "Official" marks a staff answer | [api/oas] |

### 3.15 Theme

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| `name` | string | | Customize design | [api/theming] |
| `live` | boolean RO | one live per brand; live can't be deleted | "Live" badge | [api/theming] |
| `version`, `author` | string RO | from manifest | | [api/theming] |
| `brand_id` | string | | | [api/theming] |
| Manifest settings | | 200 settings; list settings 20 options; `api_version` 1 to 4 (v4 required from Aug 2027) | Settings panel | [hc/limits], [api/oas], [api/templates] |
| Files | | templates 800 KB each, style.css and script.js 800 KB, assets 5 MB each / 50 MB total, 25 partials, 3 levels deep | Edit code | [hc/limits], [api/templates] |

### 3.16 Verification rule (from help pages; no API object found)

| Field | Type | Values / limits | Notes (incl. screen) | Source |
| --- | --- | --- | --- | --- |
| Frequency | choice | e.g. 2 weeks, 3 months, 6 months, 1 year | Settings > Article verification | [hc/verification] |
| Filters | lists | brand, category, section, label, owner, author, permission group, segment; 10 each | | [hc/verification], [hc/limits] |
| Limits | | 20 rules; run weekly | Enterprise | [hc/verification] |

---

## 4. Screens

### 4.1 Staff screens (Knowledge admin and Agent Workspace)

| Screen | What is on it | What the user can do | Source |
| --- | --- | --- | --- |
| Knowledge admin Home | Copilot insights (coverage, freshness, AI readability) and recommendations to create, update or translate. | Open a recommendation, generate a draft, mark done. | [hc/copilot-recs], [hc/create-article] |
| Content (Manage articles) | Article lists: work in progress, awaiting review, ready to publish, needs verification, scheduled, archived, custom lists; search; bulk bar. | Filter, open, select up to 30 and run bulk actions. | [hc/bulk], [hc/team-publishing], [hc/verify] |
| Article editor | Title, body with toolbar (formatting, tables, code, components, images, embeds, content blocks, HTML source, AI tools); Save menu (save, publish, schedule); header verification menu; review status. | Write, preview, save draft, publish, schedule, submit for review, verify. | [hc/toolbar], [hc/create-article], [hc/schedule], [hc/team-publishing] |
| Article settings panel | Management permission, owner, author, placement, viewing permissions, content tags, labels, comments, promote, attachments, template. | Change any setting, upload attachments. | [hc/create-article] |
| Revisions panel | Versions list; diff of the chosen version; "show changes" toggle. | Compare, restore a version into the editor. | [hc/revisions] |
| Translations (globe) panel | Default language and additional languages, each with an options menu. | Add, flag/unflag outdated, set as default, delete. | [hc/manage-translations] |
| Article history | Events: publishing, author, labels, body, section. | Read (admins). | [hc/revisions], [hc/history] |
| Archived articles | Archived list. | Restore to a section, delete permanently. | [hc/archived], [hc/archive] |
| Arrange content | Tree of categories > sections > articles with breadcrumbs and options menus. | Drag to reorder, send to top, move, edit, view in help centre, set sort order. | [hc/arrange], [hc/reorder] |
| Category / section editor | Name, description, source language, order articles by, hierarchy, template, draft. | Create, edit, mark draft, delete. | [hc/organise] |
| User permissions | User segments and management permissions lists with "Add new". | Create, edit, delete segments and permissions; preview matching users. | [hc/segments], [hc/mgmt-perms] |
| Customize design | Theme library (up to 10, one live); per-theme Settings panel (colours, fonts, images, element toggles) and Edit code. | Customise, preview, publish, copy, add or delete themes. | [hc/theme-customize], [hc/theme-elements] |
| Settings | Help centre settings (voting, moderation, profiles, security, requests, integrations, deactivate), Language settings, Article verification, search settings. | Change settings (Knowledge admins only). | [hc/settings], [hc/multi-lang], [hc/verification], [hc/search-sources] |
| Moderation | Spam queue and moderation queue of end-user posts and comments. | Approve, mark spam, delete. | [hc/spam-filter], [hc/moderation] |
| Ticket context panel: Knowledge | Suggestions, search box, filters, result previews; "+" menu (create, request article); paragraph menu "Add feedback". | Search, preview, link, quote, pin, create, request, flag. | [hc/kb-in-aw], [hc/create-from-ticket], [hc/flag] |
| Explore dashboards | Knowledge base, search, knowledge capture, team publishing, page efficiency, sessions. | Filter and read reports. | [hc/metrics], [hc/kb-activity] |

### 4.2 Public help centre pages

| Page | What is on it | What the visitor can do | Source |
| --- | --- | --- | --- |
| Header (every page) | Logo, language switcher, Submit a request, Sign in or profile menu (Requests, Activities, profile); staff see Add and Edit. | Navigate, switch language, sign in. | [hc/multi-lang], [hc/requests], [hc/edit-article] |
| Home | Search box with instant results, categories, promoted articles, recent activity, community link. | Search, browse. | [hc/theme-elements], [hc/search-methods] |
| Category | Breadcrumbs, sections with some of their articles. | Browse. | [api/template-objects], [hc/end-user-guide] |
| Section | Breadcrumbs, sub-sections, article list, Follow. | Browse, follow (new articles, optionally comments). | [hc/theme-elements], [hc/end-user-guide] |
| Article | Breadcrumbs, title, author, updated date, body, attachments, content tags, votes, sharing, Follow, comments; sidebars (in this section, related, recently viewed). | Read, vote, comment (signed in), follow, share, click tags. | [hc/theme-elements], [api/article-comments], [hc/end-user-guide] |
| Search results | Results with snippets, vote and comment counts; filters by source, type, category or topic; AI answer on top if on. | Refine, open results, rate the AI answer. | [hc/search-methods], [hc/federated], [hc/metrics] |
| Submit a request | Form picker, subject (with article suggestions), description, fields, CCs, organisation, attachments, bot check if suspected. | Submit, or open a suggested article instead. | [hc/requests], [hc/spam-about] |
| Requests | My requests and organisation requests, filters, search, columns. | Find and open requests, follow organisation. | [hc/requests] |
| Request | Conversation, reply box, CCs, organisation, mark as solved, feedback. | Reply, add CC, solve, rate, follow up. | [hc/requests] |
| My activities | Contributions (posts, comments) and Following. | Unfollow, copy permalinks. | [hc/end-user-guide] |
| User profile | Public or private profile with contributions. | View, edit own. | [hc/settings] |
| Community | Topics, posts list with sort, post page with comments and votes, new post form. | Post, comment, vote, follow. | [hc/end-user-guide] |
| Sign in | Zendesk or SSO sign-in; whole site if sign-in is required. | Sign in, sign up, reset password. | [hc/require-signin], [hc/brand-hc] |
| Custom pages | Any content the theme defines (Enterprise). | As designed. | [hc/theme-customize] |

---

## 5. Differences from our current baseline

Listed neutrally; each is a fact about Zendesk next to what the baseline already says.

| Area | Zendesk | ChatNow baseline |
| --- | --- | --- |
| Where visibility lives | Per article (everyone, signed in, staff, segments); sections and categories have none and hide when empty for the reader. | Categories and sections "with visibility" (KB-01). |
| Translations | Human, integrations, or AI translation in the editor. | Human translations (KB-04). |
| Translation statuses | Per translation: draft flag and outdated flag; "missing" shown via API; default can't be outdated. | Missing / draft / published / outdated (KB-04). Close match. |
| Missing language | No fallback: the article is absent in that language; visitor falls back to the default language only when no enabled language matches. | Customer's preferred language drives article language (WEB-04); fallback not stated. |
| Help centre UI language | System text translated into many languages. | UI English only at launch (§4 i18n). |
| Voting | Up/down, one vote per signed-in user per item, changeable; anonymous only if a setting is on. | "Was this helpful?", one vote per visitor per article per day (KB-06). |
| Comments | Signed-in only, HTML with images and @mentions; 1,000 comments per article; no length limit documented. | Comment up to 1,000 characters (KB-07); who may comment not stated. |
| Request form suggestions | Live as the subject is typed; count and timing not documented. | Up to 3 articles after a 400 ms pause and at least 3 words (WEB-02). |
| Search length | 200 characters or 20 terms. | 1 to 200 characters (KB-05). Match. |
| Edit/publish rights | Default: admins only; per-article management permission. | Open: whether agents may edit the KB by default (§8 q12). |
| Brands | One help centre per brand, up to 300. | One workspace, no brands (§1e Out). |
| Bot check | CAPTCHA only when a bot is suspected. | Turnstile always, 10 submissions per IP per minute (WEB-01). |
| Request attachments | Up to 50 MB per file on the request form. | 20 MB per file, 10 per message (TKT-04). |
| Analytics | Built-in Google Analytics, anonymous tracking settings. | No third-party trackers (NFR PRIV-01 to PRIV-04). |
| Cookies | No native consent banner; third-party tool in the theme. | Help centre cookies still open (§8 q12). |
| AI to customers | Generative search answers and AI agents answer customers from articles. | AI never answers customers on its own (§1), though V1 names a customer-facing AI agent. |
| Cut order | n/a | If late, cut languages first, then versioning (PRD §4). |

---

## 6. Open questions for the owner

1. Visibility: keep it on categories and sections (KB-01), or move it to each article like Zendesk (sections hide when nothing in them is visible)?
   **Owner (22 Dec 2026): visibility stays on sections, as KB-01 already decided: each section is public, for signed-in customers, or for agents only. An agents-only section is "not found" to customers; a signed-in one asks them to sign in. Articles take their section's visibility.**
2. Visibility options: everyone, signed-in customers, staff only; and custom segments (by organisation, tag, group, named people): in, and when?
   **Partly answered (21 Dec 2026, baseline §1g): the help centre opens without signing in, and signing in shows a customer the articles their login gives them access to. Which options exist, and when, is still open.**
   **Owner (22 Dec 2026): the three section visibilities only. No custom audiences (organisation, tag, named people) until customers ask.**
3. A "require sign-in" switch for the whole help centre: in?
   **Owner (22 Dec 2026): out. An admin who wants it sets every section to signed-in customers.**
4. Who may write and publish by default: admins only (Zendesk default) or all agents (§8 q12)? One "can publish" right, or separate edit and publish rights?
   **Owner (22 Dec 2026): one right, "Can edit the help centre", covering writing and publishing. Admins always have it; for agents it is a per-agent switch an admin sets, on by default (settles §8 q12's "agents edit the KB by default"). Only admins change categories, sections and languages (KB-01, KB-04).**
5. Review and approval (awaiting review, ready to publish, assign to a reviewer): in or out?
   **Owner (22 Dec 2026): after go-live (the feature map's "Draft, review and approve workflow", V1). Until then publishing is one step for anyone with the right (q4).**
6. Scheduled publish and unpublish: in?
   **Owner (22 Dec 2026): out.**
7. Article owner plus verification reminders and a "needs verification" list: in, and in which release?
   **Owner (22 Dec 2026): out. Each article shows editors "Updated <date>".**
8. Removing articles: archive with restore and "delete for good" (Zendesk), a 30-day soft delete like TKT-09, or both? How long are archived articles kept?
   **Owner (22 Dec 2026): Archive: the article leaves the help centre and search, its address answers 410 Gone (KB-02), and it waits in an Archived list where it can be restored at any time. Delete for good only from the Archived list, with a confirm dialog. Nothing is deleted automatically: no 30-day timer.**
9. Nested sections: allowed, and how deep?
   **Owner (22 Dec 2026): no. Category, section, article; nothing deeper.**
10. One article in several sections: in?
   **Owner (22 Dec 2026): no. An article has one section; link to it from elsewhere.**
11. Ordering: manual order with drag-and-drop plus button alternatives, and per-section sort (manual / date / alphabetical)?
   **Owner (22 Dec 2026): manual order only, by dragging or with Move up and Move down buttons (KB-01, A11Y-06). New articles go to the end of their section. No date or alphabetical sort.**
12. Promoted articles on the home page: in?
   **Owner (22 Dec 2026): in. An editor ticks "Promote"; the home page shows up to 6 promoted articles under "Popular articles", in manual order.**
13. Labels (internal, for search) and/or public content tags: in?
   **Owner (22 Dec 2026): out. Postgres search over title and body is enough at this size.**
14. Editor: which of tables, code blocks, callouts, accordions, tabs, HTML source and Markdown?
   **Owner (22 Dec 2026): Markdown with a preview, no visual editor (feature map). Headings, lists, links, images, tables, code blocks, and one callout syntax (Note and Warning, shown as a tinted box). No accordions, tabs, HTML source or raw HTML.**
15. Embeds: allow-listed video iframes (YouTube, Vimeo) only, and never an "unsafe HTML" switch?
   **Owner (22 Dec 2026): YouTube, always served from youtube-nocookie.com, and Vimeo with "do not track" on; script tags and every other iframe are removed (KB-02). Never an "unsafe HTML" switch.**
16. Reusable content blocks: in or out?
   **Owner (22 Dec 2026): out.**
17. Article attachments and images: same rules as TKT-04 (types, 20 MB), and a per-article cap?
   **Owner (22 Dec 2026): inline images (PNG, JPEG, GIF, WebP) and downloadable files, with the ticket rules: the allowed file types and 50 MB a file (§1h); at most 20 files per article. They go through the attachment checks and aren't served publicly until the article is published (KB-02).**
18. Revisions: keep every save as a version? Any retention cap? Does restore load into the editor as a draft (Zendesk) or publish at once?
   **Owner (22 Dec 2026): every save is kept as a revision, with no cap, for as long as the article exists, with side-by-side compare (KB-03). Restoring loads the old version into the editor as a new draft, published like any other draft (amends KB-03's "revision 8 is created"), so a restore never changes the live page unseen.**
19. Missing translation: show the default-language article, hide it, or show "not available in your language"?
   **Owner (22 Dec 2026): show the default-language article with a notice that it isn't available in the visitor's language (KB-04b).**
20. Help centre system text: English only at launch, while article content is multilingual?
   **Owner (22 Dec 2026): yes: help centre text in English only at launch (KB-04, §4 i18n); article content is multilingual.**
21. Visitor language: adopt Zendesk's order (URL, session, profile, browser, default) and a language switcher?
   **Owner (22 Dec 2026): the URL, then the signed-in customer's preference, then the browser, then the workspace default (KB-04b), with hreflang alternates. A language menu in the help centre header, shown only when more than one language is enabled; the choice lives in the URL (/fr/…), not in a cookie.**
22. Votes: keep "one per visitor per article per day" (KB-06), or one changeable vote per person? Anonymous voting allowed?
   **Owner (21 Dec 2026, baseline §1f): one vote per IP address per article per day (the widget keeps no browser identifier).**
23. Comments: signed-in customers only? Moderation queue, word list, rate limits? Can agents mark an official answer?
   **Owner (22 Dec 2026): no public comments. As KB-07 decided, a visitor who votes No can add a plain-text comment of up to 1,000 characters that only editors see. So no moderation queue, word list or official answers.**
24. Follow articles and sections with email notifications: in?
   **Owner (22 Dec 2026): out.**
25. Related articles and recently viewed sidebars: in?
   **Owner (22 Dec 2026): an article page lists the other articles in its section, up to 10. No "related" guesses and no recently viewed list.**
26. Community forum (topics, posts, votes, moderation): in or out?
   **Owner (22 Dec 2026): out for good (feature map: Won't, a different product).**
27. Branding: which settings (logo, favicon, colours, fonts, hero image)? Any code-level theme editing or custom pages?
   **Owner (22 Dec 2026): logo and brand colour only (KB-06, feature map). Full theming, code-level editing and custom pages are later at the earliest.**
28. Custom domain for the help centre with automatic TLS: in, and in which release?
   **Owner (22 Dec 2026): after go-live (feature map V1: it needs certificate automation).**
29. A "Powered by ChatNow" footer: shown, and can it be removed?
   **Owner (22 Dec 2026): yes: "Powered by ChatNow" in the footer, linking to chatnow.help, as on the widget. The Pro plan removes both at go-live.**
30. Third-party analytics (Google Analytics) and a cookie banner on the help centre (§8 q12): allowed?
   **Owner (22 Dec 2026): no Google Analytics or any other third-party script, ever; a business can't paste tracking code in. The only cookie is a signed-in customer's session, which is strictly necessary, so there is no cookie banner (settles §8 q12's help centre cookies): votes go by IP address (§1f), the language lives in the URL (q21) and videos use cookie-free embeds (q15).**
31. Search: instant title search as you type, filters by category, phrase and minus operators: which?
   **Owner (22 Dec 2026): a results page with full-text search per language, title matches weighted higher (KB-05), and a category filter. As the visitor types, up to 5 article titles after a 400 ms pause and at least 3 characters (the web form's rhythm, WEB-02). No search operators (quoted phrases, minus).**
32. Knowledge reports (article views, votes, searches with no results): which release?
   **Owner (22 Dec 2026): Release 8: each article in the editors' list shows its views, its Yes and No votes and its No comments; views count once per IP address per article per day, like votes. Release 11: "Searches with no results" (recorded from Release 8, KB-05) joins the reports dashboard.**
33. Agent panel beyond inserting links (KB-08): quote article text, automatic suggestions, create article from ticket, request article, flag article (makes a ticket)?
   **Owner (22 Dec 2026): KB-08 stands (search from the reply box; insert as a link in the customer's language or as editable text; a warning when a public reply links to an agents-only article; drafts never offered; each use recorded). Also in Release 8: (a) Create an article from this ticket, for agents with "Can edit the help centre" only: a new draft with the ticket's subject as title and the agent's latest public reply as body, both editable; a section must be picked before publishing; the draft remembers the ticket it came from (editors only) and the ticket's history gets "Article drafted: <title>". (b) Request an article: a list, not a ticket (our tickets need a customer with an email, §1d, and customers and staff are kept apart, §1e). Any agent raises one from a ticket with a topic (at most 150 characters) and an optional note, linking the ticket; it goes into an "Article requests" list in the help centre's editor screens, with a count beside its name; an editor closes it as Done (linking the article) or Dismissed. No emails. (c) Flag an article: any agent, from the article panel or the article page, with a required note saying what's wrong; it goes into the same list marked "Fix", linking the article and the ticket, and is closed the same way. Automatic suggestions come only with Release 9's AI drafts (AI-02 grounds them on the top 5 articles).**
34. An email after a web form request suggesting up to 3 articles: in?
   **Owner (22 Dec 2026): out. Automatic emails keep fixed wording until Release 7.**
35. AI answers to customers on the help centre search, given "AI never answers customers on its own"?
   **Owner (21 Dec 2026, baseline §1f): the customer-facing AI agent comes in Release 9b, answering only from published articles, on the chat widget first; AI answers in help-centre search are for its grilling.**
36. AI writing help in the editor (expand, tone, summary) and AI translation: Release 9, later, or never (KB-04 says human)?
   **Owner (22 Dec 2026): after go-live, both machine translation (feature map V1) and AI writing help in the editor (expand, tone, summary), through the AI gateway. Until then translations are human (KB-04).**
37. Help centre on/off: a "not live yet" mode while content is written, and a switch to turn it off?
   **Owner (22 Dec 2026): a "Help centre" switch in Settings, off for a new workspace. While it is off the subdomain keeps Release 3's simple "Contact us" and "Sign in" page, and editors can preview the help centre while signed in. An admin can turn it off again at any time.**
38. Customers marking their own request as solved in the portal: in, with Release 3?
   **Owner (22 Dec 2026): yes, in Release 3: "Mark as solved" on an open request sets it to Solved, with the history line "Solved by customer". A later customer reply reopens it as Open (§1e).**
39. Erasure and export (PRV-01, PRV-02): include a person's help centre comments, votes and follows?
   **Owner (22 Dec 2026): nothing on the help centre is tied to a customer: votes, views and No comments store no customer and no login, so erasure and export have nothing to include. The IP address behind a vote or view is kept only as a one-way hash, deleted after that day.**
40. Limits to adopt: articles per workspace, categories, sections per category, comments per article?
   **Owner (22 Dec 2026): 5,000 articles per workspace; 50 categories, and 50 sections per category; 10 enabled languages; titles up to 150 characters and bodies up to 100,000. It stays fast with 2,000 published articles (the KB-05 speed test).**
41. Public customer profiles on the help centre: in or out?
   **Owner (22 Dec 2026): out.**

---

## Sources

[api/articles]: https://developer.zendesk.com/api-reference/help_center/help-center-api/articles/
[api/sections]: https://developer.zendesk.com/api-reference/help_center/help-center-api/sections/
[api/categories]: https://developer.zendesk.com/api-reference/help_center/help-center-api/categories/
[api/translations]: https://developer.zendesk.com/api-reference/help_center/help-center-api/translations/
[api/attachments]: https://developer.zendesk.com/api-reference/help_center/help-center-api/article_attachments/
[api/segments]: https://developer.zendesk.com/api-reference/help_center/help-center-api/user_segments/
[api/permission-groups]: https://developer.zendesk.com/api-reference/help_center/help-center-api/permission_groups/
[api/votes]: https://developer.zendesk.com/api-reference/help_center/help-center-api/votes/
[api/article-comments]: https://developer.zendesk.com/api-reference/help_center/help-center-api/article_comments/
[api/theming]: https://developer.zendesk.com/api-reference/help_center/help-center-api/theming/
[api/hc-intro]: https://developer.zendesk.com/api-reference/help_center/help-center-api/introduction/
[api/oas]: https://developer.zendesk.com/help_center/oas.yaml
[api/templates]: https://developer.zendesk.com/api-reference/help_center/help-center-templates/introduction/
[api/template-objects]: https://developer.zendesk.com/api-reference/help_center/help-center-templates/objects/
[hc/create-article]: https://support.zendesk.com/hc/en-us/articles/4408839258778-Creating-articles-in-the-knowledge-base
[hc/edit-article]: https://support.zendesk.com/hc/en-us/articles/9185667124506-Editing-articles-in-the-knowledge-base
[hc/toolbar]: https://support.zendesk.com/hc/en-us/articles/4408839186586-Help-center-editor-toolbar-reference
[hc/new-editor-troubleshoot]: https://support.zendesk.com/hc/en-us/articles/9945319548954-Troubleshooting-issues-with-images-and-videos-in-the-new-article-editor
[hc/source-code]: https://support.zendesk.com/hc/en-us/articles/4408824584602-Editing-the-source-code-of-help-center-articles †
[hc/supported-html]: https://support.zendesk.com/hc/en-us/articles/6644509092378-Supported-HTML-for-help-center-articles †
[hc/videos]: https://support.zendesk.com/hc/en-us/articles/4408829384986-Inserting-videos-and-embedded-files-in-articles-and-content-blocks †
[hc/content-blocks]: https://support.zendesk.com/hc/en-us/articles/4408829589274-Reusing-content-with-content-blocks †
[hc/content-blocks-agents]: https://support.zendesk.com/hc/en-us/articles/4823057157146-Allowing-agents-to-update-content-blocks †
[hc/revisions]: https://support.zendesk.com/hc/en-us/articles/4408829321498-Viewing-article-revisions-and-restoring-a-previous-version
[hc/history]: https://support.zendesk.com/hc/en-us/articles/4408820188442-Viewing-article-events-in-History-view †
[hc/archive]: https://support.zendesk.com/hc/en-us/articles/4408838947738-Archiving-an-article-to-move-it-out-of-your-knowledge-base
[hc/archived]: https://support.zendesk.com/hc/en-us/articles/4408822193434-Viewing-and-restoring-archived-articles †
[hc/schedule]: https://support.zendesk.com/hc/en-us/articles/4408820403226-Scheduling-articles-for-publishing-and-unpublishing †
[hc/bulk]: https://support.zendesk.com/hc/en-us/articles/4408836336154-Updating-knowledge-base-articles-in-bulk
[hc/team-publishing]: https://support.zendesk.com/hc/en-us/articles/4408829231770-Reviewing-approving-and-publishing-articles-with-Team-Publishing
[hc/review-new]: https://support.zendesk.com/hc/en-us/articles/4408824595354-Creating-new-content-for-review †
[hc/staging]: https://support.zendesk.com/hc/en-us/articles/4408832673818-Staging-content-updates-for-an-existing-article-for-review †
[hc/verify]: https://support.zendesk.com/hc/en-us/articles/4408822044186-Verifying-articles-that-need-review
[hc/verification]: https://support.zendesk.com/hc/en-us/articles/5588297664666-About-article-verification-and-how-it-works
[hc/mgmt-perms]: https://support.zendesk.com/hc/en-us/articles/4408827952538-Creating-management-permissions-to-define-agent-editing-and-publishing-rights
[hc/roles]: https://support.zendesk.com/hc/en-us/articles/4408827842458-Understanding-Knowledge-roles-and-privileges
[hc/view-perms]: https://support.zendesk.com/hc/en-us/articles/4408824005914-Setting-view-permissions-on-articles-with-user-segments
[hc/segments]: https://support.zendesk.com/hc/en-us/articles/4408837707290
[hc/require-signin]: https://support.zendesk.com/hc/en-us/articles/4408842656154-Restricting-help-center-access-to-signed-in-end-users †
[hc/settings]: https://support.zendesk.com/hc/en-us/articles/4408825656474-Configuring-settings-for-your-help-center
[hc/organise]: https://support.zendesk.com/hc/en-us/articles/4408845897370-Organizing-knowledge-base-content-in-categories-and-sections
[hc/arrange]: https://support.zendesk.com/hc/en-us/articles/4408824317594-Viewing-and-managing-your-content-hierarchy-in-Arrange-Articles
[hc/reorder]: https://support.zendesk.com/hc/en-us/articles/4408843983258-Reordering-knowledge-base-content-within-categories-and-sections †
[hc/promote]: https://support.zendesk.com/hc/en-us/articles/4408822265754-Promoting-an-article-to-the-top-of-the-section †
[hc/promoted-sort]: https://support.zendesk.com/hc/en-us/articles/4408881773594-How-are-promoted-articles-sorted-on-the-home-page-of-the-Help-Center †
[hc/related]: https://support.zendesk.com/hc/en-us/articles/4408886618394-How-is-the-Related-articles-list-in-help-center-populated †
[hc/limits]: https://support.zendesk.com/hc/en-us/articles/4408831783962
[hc/translated]: https://support.zendesk.com/hc/en-us/articles/4408886903450-Creating-and-managing-translated-content-for-your-knowledge-base
[hc/multi-lang]: https://support.zendesk.com/hc/en-us/articles/4408827609882-Configuring-your-help-center-to-support-multiple-languages
[hc/localize]: https://support.zendesk.com/hc/en-us/articles/4408834328090-Localizing-help-center-content †
[hc/default-lang]: https://support.zendesk.com/hc/en-us/articles/4408822162330-Configuring-the-default-language-for-your-help-center †
[hc/manage-translations]: https://support.zendesk.com/hc/en-us/articles/4408821505306-Managing-help-center-translations-for-articles
[hc/brand-hc]: https://support.zendesk.com/hc/en-us/articles/4408828794778
[hc/brands]: https://support.zendesk.com/hc/en-us/articles/4408829476378-Setting-up-multiple-brands †
[hc/host-mapping]: https://support.zendesk.com/hc/en-us/articles/4408838571930-Host-mapping-Changing-the-URL-of-your-help-center †
[hc/theme-customize]: https://support.zendesk.com/hc/en-us/articles/4408839332250-Customizing-your-help-center-theme
[hc/branding]: https://support.zendesk.com/hc/en-us/articles/4408824139546-Branding-your-help-center †
[hc/theme-elements]: https://support.zendesk.com/hc/en-us/articles/4408844090522
[hc/accessible]: https://support.zendesk.com/hc/en-us/articles/5318477060250-Making-your-help-center-accessible †
[hc/search-methods]: https://support.zendesk.com/hc/en-us/articles/4408834595738-Understanding-help-center-search-methods
[hc/search-diff]: https://support.zendesk.com/hc/en-us/articles/4408843563418
[hc/search-sources]: https://support.zendesk.com/hc/en-us/articles/4890968422298-Managing-search-sources
[hc/federated]: https://support.zendesk.com/hc/en-us/articles/4408830243482-About-help-center-federated-search †
[hc/multi-hc-search]: https://support.zendesk.com/hc/en-us/articles/4408821552666-Enabling-search-across-multiple-help-centers †
[hc/end-user-guide]: https://support.zendesk.com/hc/en-us/articles/4408837910426
[hc/requests]: https://support.zendesk.com/hc/en-us/articles/4408846805530-Submitting-and-tracking-requests-in-the-help-center-Customer-Portal
[hc/kb-in-aw]: https://support.zendesk.com/hc/en-us/articles/4408826700570
[hc/kc-config]: https://support.zendesk.com/hc/en-us/articles/7263163614874-Configuring-the-knowledge-section-in-the-context-panel †
[hc/create-from-ticket]: https://support.zendesk.com/hc/en-us/articles/4408835161114
[hc/flag]: https://support.zendesk.com/hc/en-us/articles/4408826160922-Flagging-articles-in-Knowledge
[hc/kc-templates]: https://support.zendesk.com/hc/en-us/articles/4408828223898-Creating-templates-for-Knowledge †
[hc/content-cues]: https://support.zendesk.com/hc/en-us/articles/4408834068890 †
[hc/copilot-recs]: https://support.zendesk.com/hc/en-us/articles/10799529609498-Optimizing-knowledge-with-admin-copilot-insights-and-recommendations †
[hc/autoreply]: https://support.zendesk.com/hc/en-us/articles/4408825385242 †
[hc/metrics]: https://support.zendesk.com/hc/en-us/articles/4409155064090-Metrics-and-attributes-for-Zendesk-Knowledge
[hc/kb-activity]: https://support.zendesk.com/hc/en-us/articles/4408830631962-Analyzing-your-help-center-knowledge-base-activity †
[hc/search-analytics]: https://support.zendesk.com/hc/en-us/articles/4408818465562-Analyzing-help-center-search-results-with-Explore †
[hc/spam-about]: https://support.zendesk.com/hc/en-us/articles/4408883183770-About-help-center-spam-prevention
[hc/spam-filter]: https://support.zendesk.com/hc/en-us/articles/4408888801690-Using-the-spam-filter-to-prevent-spam-in-your-help-center †
[hc/moderation]: https://support.zendesk.com/hc/en-us/articles/4408894193562-Moderating-end-user-content †
[hc/mark-spam]: https://support.zendesk.com/hc/en-us/articles/4408838281882-Marking-content-as-spam-and-removing-it-from-your-help-center †
[hc/moderator-groups]: https://support.zendesk.com/hc/en-us/articles/4408882973338 †
[hc/community-segments]: https://support.zendesk.com/hc/en-us/articles/4408845814170-Applying-user-segments-to-restrict-viewing-access-to-community-content †
[hc/cookie-consent]: https://support.zendesk.com/hc/en-us/articles/4408834944154 †
[hc/anon-tracking]: https://support.zendesk.com/hc/en-us/articles/6297027870618-Enabling-anonymous-user-tracking-for-your-help-center †
[hc/ai-restricted]: https://support.zendesk.com/hc/en-us/articles/8087943201306-Using-restricted-help-center-content-in-AI-agent-responses †
[hc/gen-ai-writing]: https://support.zendesk.com/hc/en-us/articles/6267360002714-Using-generative-AI-to-expand-and-enhance-help-center-content †
[hc/ai-writing-toggle]: https://support.zendesk.com/hc/en-us/articles/10394259637402-Turning-the-generative-AI-writing-tools-for-Knowledge-off-or-on †

† Read only through a search engine's extract of the page, not a full fetch; worth a second look before a
decision rests on it.
