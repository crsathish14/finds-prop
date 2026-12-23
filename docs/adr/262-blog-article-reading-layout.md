# ADR-262 · Blog article reading layout: two columns and "In this article"

- Status: Accepted for build on dev (step 1 of `BLOG_LAYOUT_PLAN.md`, asked for by the owner on 23 Dec 2026). The two new words are drafts until the owner approves them.
- Date: 2026-12-23
- Related: ADR-143 (Blog), ADR-144 (blocks), ADR-169 (links in text), `src/features/property/property-screen.tsx` (the same grid and rail width)
- Class: C1 (inside the existing patterns; no migration, no new action, no new dependency or service)

## Context

Long articles on `/blog/[slug]` were one centred column under a very wide cover (747 px tall at 1328 px wide), with no way to see or jump to the sections and the share links only at the end. The owner compared the page with a Magicbricks article (reference only).

## Decision

1. **Two columns from 1024 px.** The page uses `Container` size `mid` (1100 px) and the property page's grid, `lg:grid-cols-[minmax(0,1fr)_var(--w-detail-aside)] lg:gap-10`: a reading column of about 680 px and a 380 px rail. Header, byline, share links, cover and body share the left column's edges; the cover is the column's width (about 383 px tall). "Read next" stays full width below.
2. **"In this article".** A new `BlogContents` lists the level-2 headings. In the rail it is sticky (`lg:sticky lg:top-24`). Below 1024 px it sits under the cover as a native `details` (the pattern of the FAQ accordion), closed until tapped. No script, no scroll-spy.
3. **Short articles.** With fewer than three level-2 headings there is no list and no rail: one centred column, as before.
4. **Heading ids.** `BlogBlocks` gives each level-2 heading the id `section-1`, `section-2`, ... in order, with `scroll-mt-24` so a jump does not land under the sticky header. Titles are never used as ids, because they may be Tamil or repeat. The admin's Markdown preview draws the same ids (it uses the same component).
5. **Share at the top and the bottom.** `BlogShareLinks` is passed to the header as a slot, under the byline, and stays after the text. It now renders twice, so its heading id comes from `useId`.
6. **Updated date.** `BlogArticleView.updatedAt` already existed. "Updated {date}" is shown only when it is at least a day after `publishedAt`. The stored date changes on any save (a spelling fix, archiving and republishing); it does not mean the facts were checked. A separate admin-set "reviewed on" date would need a database change and is not built.
7. **Breadcrumb.** An opt-in `truncateLast` cuts the long current-page title to one line. The structured data is unchanged.
8. **Loading skeleton** matches the two-column shape.

## Consequences

- New: `components/domain/blog-contents.tsx`. Changed: `blog-article-screen.tsx`, `blog-skeleton.tsx`, `blog-share-links.tsx`, `blog-article-header.tsx`, `blog-blocks.tsx`, `patterns/breadcrumb.tsx`, `en.json`, the Design Lab entry and tests.
- New words (English only): "In this article" (`blog.article.contents.title`) and "Updated {date}" (`blog.meta.updated`).
- Not built: highlighting the current section while scrolling, property links and the Post property card (step 2), tables, key points and "Also read" (step 3).
- Not verified here: the screens in a browser (owner rule: pictures come from CI only).
