# ADR-269 · Footer in columns, one dark area with the search link block

- Status: Accepted. The owner saw the footer on the dev site, said the search link block and the footer layout did not look good, asked for the same dark background on both, and approved a sketch of one dark area with columns ("yes, go ahead", 25 Dec 2026).
- Date: 2026-12-25
- Related: ADR-261 (compact footer, its pipe-separated links are replaced here), ADR-267 (footer groups, social and page links), ADR-268 (the search link block, its light band is replaced here)
- Class: C2 (a change to the approved UX). No migration, no new package, no data, sign-in or wording change.

## Context

The pipe-separated link rows of ADR-261 read as clutter, and the light search block above the dark footer looked like two unrelated pieces. The owner wants one calm dark area with columns.

## Decision

1. **One dark area.** `SearchLinkBlock` uses the footer's tokens (`on-dark bg-dark text-on-dark`) and sits directly on the footer, with no gap. Only a thin line (`border-dark-line`) separates them. Tabs, headings and links use the on-dark colours: the selected tab is `text-on-dark` semi-bold with a teal underline (`on-dark-accent`), an unselected tab is `on-dark-muted`; the focus ring switches to the light copper through the `on-dark` class, as in the footer.
2. **Search block layout.** Headings in up to four equal columns across the full width (one column on phones, two from 768 px, four from 1024 px); each heading over a compact vertical list of links. Phone behaviour is unchanged: links in two columns, "See more" / "See less" after 8, every link in the HTML.
3. **Footer layout.** From 1024 px a brand column (logo, about with "Read more", social icons, address, phone, email) of about 1.6 parts, then the link groups side by side as columns, each a heading over a vertical list. The pipe-separated rows are removed. The groups grid is 1 column of groups on phones (each list in two columns of links), 3 columns from 768 px and 4 from 1024 px; with 5 or 6 groups the rest wrap to a second row, with 1 to 4 groups the columns keep their width.
4. **Bottom.** Unchanged in content and order: the page links strip (Privacy, Terms, Refund policy and the admin's page links), the disclaimer, then the copyright on the left and the GSTIN on the right.
5. **Tighter spacing, tap sizes.** Smaller paddings and gaps in both blocks. Link rows are 28 px tall (`min-h-7`) from 768 px on devices with a precise pointer (`pointer-fine:`), and stay 44 px (`min-h-11`) on phones and touch. Sizes are unchanged: headings 16 px semi-bold, links 14 px, small print 12.5 px.
6. **Admin preview and Design Lab.** `SiteFooterPreview` draws the groups as columns of vertical lists (no pipes). The Design Lab footer shows five groups so the wrap can be seen; both boards describe the dark surface.

## Consequences

- Both blocks are on most public pages, so many screenshot baselines change; they come from CI only.
- Contrast: `text-on-dark` and `on-dark-muted` on `bg-dark` are the footer's existing pairs; the unselected tab uses the muted one.
- `FooterGroup`, `FooterWords`, the admin fields and the data are untouched.
