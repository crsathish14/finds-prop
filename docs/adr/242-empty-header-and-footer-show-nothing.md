# ADR-242 · A saved empty header or footer shows nothing; only a site that never saved shows the standard links

- Status: Accepted. Owner in chat, 8 Dec 2026: when the admin deletes every header link and saves, the public header must show nothing, not the standard links; the same for the footer's Explore and Company links; the header button (Post property) also stays away when the admin clears both of its boxes; the site name still falls back to the default name.
- Date: 2026-12-09
- Related: ADR-089 (the save side), ADR-101 (the Header and Footer pages, whose "empty means standard" button line this replaces), BR-81 (built-in defaults when `site_settings` is empty)
- Class: C1 (no migration)

## Context

BR-81 says the site shows built-in defaults when a setting is missing. The header and footer carried `links: []` in the defaults, so "never saved" and "saved empty" were the same value, and the builders (`buildHeader`, `buildFooter`) replaced an empty list with the standard links. The header button was dropped from the saved value when both boxes were empty, so it could not be removed either. An admin could therefore never show a header or footer without links.

## Decision

1. **Absent means never saved; present means saved.** `SITE_DEFAULTS.header` and `.footer` carry no `links`, `companyLinks` or `cta` key. In the stored shape (`site/schemas.ts`) `links` and `companyLinks` are optional lists and `cta` is optional and nullable. A saved `links: []`, `companyLinks: []` or `cta: null` means "show none".
2. **The builders follow it.** `buildHeader` uses the standard links only when `links` is absent and the standard Post property button only when `cta` is absent (`undefined`); `buildFooter` does the same for the Explore and the Company links. Links to a route whose flag or module is off are still dropped from a saved list, so a saved list can also end up showing nothing.
3. **The save path writes the choice down.** `headerValue` always stores `links` and `cta` (`null` when both button boxes are empty). `footerValue` already stored both lists. The name, about text, contact lines and copyright are unchanged: an empty box is left out and the default shows (the site name falls back to the default name, because a logo needs a name).
4. **The admin forms start from what is saved.** `headerFormOf` and `footerFormOf` fill the standard links and button only where the key is absent. The small pictures show exactly the typed links and button, with no fallback to the standard ones. The helper lines on the Header and Footer pages say "Remove every link to show none" and "Leave both boxes empty for no button".
5. **The chrome copes with zero links.** The header draws no main `<nav>`; the phone menu and the account menu leave out the empty Explore group; the drawer draws no empty list; the footer draws no link `<nav>` and no empty column heading, and keeps an empty grid cell so the contact column stays where it was.

## Consequences

- No migration: `site_settings.value` is plain JSON and nothing in `supabase/` checks the header or footer shape.
- Data that now behaves differently: a site whose header or footer was already saved with an empty list (the admin had cleared it earlier) now shows no links there, where it showed the standard ones before. A header saved with both button boxes empty has no `cta` key, so it still shows the standard button until it is saved again. A site that never saved is unchanged.
- There is no "restore the standard links" button; to get them back the admin adds the links again.
- Tests: `chrome.test.ts`, `merge.test.ts`, `header.test.tsx`, `footer-bottom-bar.test.tsx`, `form.test.ts` and `content-service.test.ts` cover saved-empty against never-saved for the header links, the header button, the footer links and the Company links.
