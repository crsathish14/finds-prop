# ADR-267 · Footer link groups, social links and page links from the admin (PR 2 of the footer plan)

- Status: Accepted. Owner approved the plan, including the new fixed words, on 23 Dec 2026 (`FOOTER_PLAN.md`).
- Date: 2026-12-23
- Related: ADR-261 (the compact footer layout), ADR-242 (a saved empty list shows nothing), BR-81 (built-in defaults), ADR-090 / ADR-101 (the Site content pages)
- Class: C2 (a change to the approved UX). No migration, no new package, no sign-in change.

## Context

ADR-261 gave the footer a layout that draws `groups`, but the groups were only today's two lists (Explore and Company). The owner wants the admin to type every heading and link, to add social links, and to add page links beside Privacy, Terms and Refund policy.

## Decision

1. **Data, no migration.** The existing `footer` row of `site_settings` gains three keys: `groups` (at most 6, each a heading of at most 60 characters and at most 16 links), `social` (`facebook`, `twitter` (shown as "X"; the key is a whole word, R-GEN-11), `linkedin`, `youtube`, `instagram`, `whatsapp`; one https address each, a key left out is hidden) and `pageLinks` (at most 12). Links are as before: a path on this site or an https address, label at most 60 characters.
2. **Old rows keep working.** `links` and `companyLinks` are still in the public read schema. While `groups` is absent, `buildFooter` shows them as the first two groups (Explore, Company), or today's links where they were never saved. Once `groups` is present it is all there is: a saved empty list shows no groups (ADR-242).
3. **The editor opens on today's lists.** Until the first save with groups, the Footer page opens with Explore and Company as the first two groups, filled with what was saved or what visitors see today (`footerFormOf`), so nothing is retyped. A save writes `groups`, `social`, `pageLinks`, `about`, `contact` and `copyright`; it no longer writes `links` or `companyLinks`. After that save only what the admin typed shows.
4. **Admin fields.** `SiteFooterFields` adds, renames, reorders (Move up and Move down buttons; no dragging, so groups never nest drag areas) and removes groups; each group holds a `LinkListField` of at most 16 links. The 6-group limit disables "Add group". Social links are six address boxes. Page links are one `LinkListField` of at most 12. The about text, contact lines and copyright line stay in the first card. The server holds a save to the same limits (`footerInputSchema`) and answers a bad address with the problem on its box.
5. **Preview.** `SiteFooterPreview` takes `groups` (heading and labels; a group with no links is not drawn), `social` (network names) and the legal labels followed by the typed page links.
6. **Public footer.** Social icons are our own small one-colour drawings (`site-footer-social.tsx`, inline SVG painted with `currentColor`, no package, no hex colour) under the about text. Each link opens in a new tab, is a 44 px target and is named for screen readers (its `aria-label` is the name plus "(opens in a new tab)"), for example "Find Prop on Facebook" (brand name from the header setting). The admin's page links follow Privacy, Terms and Refund policy in the bottom strip. Links to a switched-off page or module are left out as before; a group left with no links is not shown.
7. **Fixed words.** From the plan: "Link groups", "Group heading", "Add group", "Remove group", "Social links", "Page links" (admin), "Find Prop on Facebook" and the same for each network (`site.footer.socialLabel`, `site.footer.social.*`). "Move up" and "Move down" reuse the link list's words. Added to make the screens complete, for the owner to confirm: the one-line descriptions of the three new cards, "You can have 6 groups at most.", the accessible name "Social media" of the icon list, and the problem "Enter a full address starting with https://".

## Consequences

- A footer saved with the old two lists keeps showing them until the admin saves once; that save moves them into groups.
- Removing every group shows no link groups at all (the left column stays), by design.
- Social links open an outside site, so they carry `rel="noopener"` and the "(opens in a new tab)" notice.
- PR 3 (the search link block) is separate and untouched: it keeps its own `footer_search_links` key.
