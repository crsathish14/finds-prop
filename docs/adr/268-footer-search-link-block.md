# ADR-268 · The search link block above the footer (PR 3 of the footer plan)

- Status: Accepted. Owner approved the plan, including the new fixed words, on 23 Dec 2026 (`FOOTER_PLAN.md`).
- Date: 2026-12-24
- Related: ADR-261 (the compact footer layout), ADR-267 (footer groups, social and page links), ADR-171 (the list pages' sign-in screen), ADR-242 (a saved empty list shows nothing)
- Class: C2 (a change to the approved UX). No migration, no new package, no sign-in change.

## Context

The owner wants a block of search links in the Magicbricks style, typed by the admin, just above the footer: tabs, headings under each tab and links under each heading. It is separate from the footer, so saving it must never overwrite the footer, and it shows only on the pages the admin ticks.

## Decision

1. **Data, no migration.** A new `site_settings` row, key `footer_search_links` (the key column is free text, as for `project_prime`): `pages` (the ticked pages) and `tabs` (at most 4; each a `name` of at most 60 characters and `groups`, at most 4; each a `heading` of at most 60 characters and `links`, at most 15). A link is a site path or an https address, label at most 60 characters, as everywhere. Only the super admin writes it (`saveSearchLinks`, `admin_edit` rate limit, the site content cache tag). It is public data like the footer.
2. **Pages.** Eight: Home, Project detail, Property detail, Resale and rent list, Projects list, Blog (the list `/blog` and the articles `/blog/[slug]`), Builder profile and Agent profile. All are ticked until the first save; a saved choice is exactly what is ticked, and an empty choice shows nowhere. The block is never drawn on FAQ, careers, 3D explore, AI search, compare, contact, sign-in, account or legal pages, because those pages do not ask for it.
3. **Where it is drawn.** Each of the nine routes renders `<SearchLinks page="…" />` just after its `<main>`, so it sits above the layout's footer. A layout cannot know the page without reading the address, which would make static pages dynamic, so the pages ask. `SearchLinks` reads only the cached site content, the flags and the message catalogue (no cookies, no headers). It is the same for guests and signed-in visitors. On the two list pages the sign-in screen branch renders the block too, below the screen; no sign-in rule changed.
4. **What is shown.** `buildSearchLinks` (pure) drops a link with a blank label or address or one to a switched-off page or module (as the footer does), then a heading with no links, then a tab with no headings; with no tab left the block is not drawn. Nothing is generated: no link, no project name.
5. **The block.** `SearchLinkBlock` (a server wrapper) and `SearchLinkTabs` (the one client leaf). Tabs follow the ARIA tabs pattern: a tab list, roving tab stop, Left and Right arrows (wrapping), Home and End, a tab opens as it takes focus, each panel named by its tab. Every panel is in the HTML; an unselected one carries the `hidden` attribute only. A heading is 16 px semi-bold and a link 14 px, as in the footer. On a phone a heading's links sit in two columns and fold behind "See more" / "See less" after 8 (hidden with CSS only, shown again from 768 px); from 768 px headings sit two across and from 1024 px four. The tab list scrolls sideways when it must. Links keep a 44 px tap height. The block is a light band (not the dark footer) with a rule above it.
6. **The admin tab.** "Search links" joins the Site content tabs and the sidebar (`/admin/search-links`). The page has a "Show on these pages" card of eight tick boxes (all ticked at the start) and up to four tab cards: the tab name (move up, move down, remove) and up to four headings, each a heading box and a link list of at most 15 links, reusing the footer's `LinkListField`. The limits are held again on the server (`searchLinksInputSchema`), which pins a problem to its box (`tabs.0.groups.1.links.2.href`).
7. **Fixed words.** From the plan: "Search links", "Tab name", "Add tab", "Show on these pages", the eight page names, "Add group", "Remove group", "Group heading", "Move up", "Move down", "See more", "See less". Added to make the screens complete, for the owner to confirm: "Remove tab"; the card descriptions; "You can have 4 tabs at most." and "You can have 4 headings in a tab at most."; the Blog page name's "(list and articles)" (the plan's wording); the page's saved message; "No tabs yet, so the block is not shown."

## Consequences

- Saving the block never touches the footer, and the other way round.
- A link to the Blog, FAQ or Careers vanishes from the block while that module is off, as it does from the footer.
- The block on the list pages is below the sign-in screen for guests; a link in it to a list page leads back to that screen, and Google does not index it (the pages' current rule).
- A page that should show the block later is one line (`<SearchLinks page="…" />`) plus its key in `SEARCH_LINK_PAGES`.
