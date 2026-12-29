# ADR-261 · A compact footer with link groups, pipes and folds (PR 1 of the footer plan)

- Status: Accepted. Owner approved the plan, including the new fixed words, on 23 Dec 2026 (`FOOTER_PLAN.md`).
- Date: 2026-12-23
- Related: ADR-242 (a saved empty list shows nothing), BR-81 (built-in defaults), the `ds-navigation` footer board
- Class: C2 (a deviation from the approved UX). No migration, no new package, no sign-in change.

## Context

The approved footer (`ds-navigation`, `c-nav.css .ftr`) was a tall dark block: link columns of at most 6 links in up to 3 columns, small overline headings, 16 px links. The owner wants a compact footer in the Magicbricks style that the admin can grow later (PR 2: link groups, social links, page links; PR 3: the search link block).

## Decision

1. **Layout.** Still dark. Desktop: logo, about text and contact lines on the left; link groups on the right, each a heading with its links in one wrapping row separated by pipes. Phone: one column, group links in two columns.
2. **Fixed sizes, existing tokens.** Group headings 16 px semi-bold (`text-body font-semibold`), links 14 px (`text-small`), disclaimer and copyright 12.5 px (`text-caption`). Every link and button keeps a 44 px tap height (`min-h-11`).
3. **Folds.** The about text folds to three lines behind "Read more" / "Read less" (only when longer than 140 characters). A group with more than 8 links shows the first 8 and "See more" / "See less". Folding is CSS only (`line-clamp-3`, `hidden`): folded text and links stay in the HTML for search engines. The two buttons live in `site-footer-fold.client.tsx`, the only client leaf of the footer; the rest stays a Server Component.
4. **Bottom strip.** Privacy, Terms and Refund policy, then the disclaimer, then the copyright with the GSTIN. The GSTIN is always shown (`legal.note` is now required).
5. **Groups.** `buildFooter` returns `groups`: today's Explore and Company lists in that order, an empty one left out. The old `links`, `companyLinks` and heading fields stay (the admin form reads them), as do the defaults and the saved-empty rule of ADR-242. `SiteFooter` takes `groups` in place of `columns`.
6. **Duplicate key.** Buy and Rent both point to `/resale-and-rent`; list keys are now `href|label`, so React no longer warns.
7. **Dropped.** `spreadLinks` (6 links per column, 3 columns, 18 in all) is gone with its test; folding replaces the cap. The 16-links-per-group limit arrives with the admin groups in PR 2.
8. **Admin preview and Design Lab.** `SiteFooterPreview` draws group headings, pipe-separated links and the bottom strip. The Design Lab footer shows a long about text and a 10-link group so both folds can be seen.

## New fixed words (approved)

"Read more", "Read less", "See more", "See less" (`site.footer.readMore`, `readLess`, `seeMore`, `seeLess`). The admin and screen-reader words in the plan belong to PR 2 and PR 3.

## Consequences

- The footer is on most pages, so many screenshot baselines change; they come from CI only.
- Social area: the left column leaves room for the social icons; none are drawn until PR 2 supplies the data.
- A footer link to the resale or projects list still shows the sign-in screen to a signed-out visitor (unchanged rule).
- PR 2 should build on `groups` and keep `FooterGroup`, `FooterWords` and `legal.note` as they are.
