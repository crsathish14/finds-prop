# ADR-264 · Blog article side cards: homes of the article's city, Post property, and a `city` search parameter

- Status: Accepted for build on dev (step 2, PR 2b of `BLOG_LAYOUT_PLAN.md`; the planning chat, 23 Dec 2026). The new words are drafts except "Selling or renting your property?" and "Post property", which the owner approved.
- Date: 2026-12-23
- Related: ADR-262 (article layout), ADR-263 (city and type per article), ADR-012 and ADR-042 (search), ADR-204 (the assistant's `p_city`), ADR-242 (the header's Post property button)
- Class: C1 (inside existing patterns; no migration, no new action, no new dependency). The new search parameter widens the results page's address contract, so it is written down here.

## Context

ADR-263 stores an optional city and property type on each article. ADR-263's last section left open how a link can open the results page for a city: the address had no city parameter. Reading the code showed more: the results page does **not** filter homes by the header's city at all. The header picker's cookie only picks the city of the rent-projects section, the featured project and the Meta `Search` event; `search_properties(p_city)` exists and only the AI assistant used it.

## Decision

1. **A `city` search parameter.** `SEARCH_FIELD_SCHEMAS.city` is a city key (`^[a-z0-9]{1,40}$`, spelled as `city_key()` does). It is a filter field, so "Clear all" removes it, and it is kept by every other change (sort, view, show more, a changed filter, a taken-off chip) and by the canonical address. It travels to `search_properties` as `p_city`. The AI assistant's own `city` option still wins when both are given.
2. **Checked against `cities.key`.** The page reads the city through the new cached `getCityByKey` (the `cities` table is readable by visitors; tag `home-listings`). A key that is not a city is dropped and the visitor is sent to the canonical address without it, so a made-up key never reaches the database and never narrows the page to nothing. The key is cached per value; the regex bounds what can be asked.
3. **For this page only.** No cookie is set and the header picker is not changed (R: a link must not change the visitor's saved choice). While the address has a city, that city (not the picker's) is also the city of the rent-projects section, the featured project and the Meta event, so the page is about one city throughout.
4. **The page says which city.** With no place picked, the city names the page: the heading ("Apartments for sale in Chennai"), the count line, the breadcrumb, the title and description. A removable chip "City: Chennai" comes first among the applied filters. A picked place (narrower) still names the page; the chip stays.
5. **Caching and SEO.** Search results are never cached and still are not. The canonical address keeps `city` (a city's results are different homes), so `?city=chennai` and `?city=madurai` are distinct pages.
6. **Blog cards.** On `/blog/[slug]`:
   - **Homes card** ("Find homes in {city}"), only when the article has a city that is still a city. With a property type: that kind for resale and rent, for sale, for rent (three links). Without one: homes for sale, homes for rent, apartments, villas, plots (five links, the kinds the search card offers most). The link words are the results page's own heading for the same search ("Apartments for sale in Chennai"), so there are no extra link words. The site calls the kind "Apartments", not "Flats".
   - **Post property card** ("Selling or renting your property?" and the button "Post property"): on every article, to the address the header's button has (`getPostPropertyLink`, from the same site content and flags). When the header has no button (none saved, or its route is off), the card is left out too: the same visibility rules. The button is the page's one accent (copper) button; the header's is outline.
   - **Where.** From 1024 px both cards sit in the right column under "In this article", which now also shows for articles with fewer than three headings (without the list). The column is sticky and scrolls inside itself (`max-height` = viewport minus the header, sticky just under the header), so the cards stay reachable on a short screen. Below 1024 px the cards come after the article and before "Read next" (one set of cards in the page; only the list is hidden at that size).
7. **Skeleton and Design Lab** show the rail with three cards; the Design Lab "Blog article parts" board has a specimen of both cards.

## Consequences

- New: `components/domain/blog-rail-cards.tsx`, `features/blog/home-links.ts`, `features/site/post-link.ts`, `getCityByKey`. Changed: the search schema, address building, rpc arguments, results view and screen, the results page, the blog article screen and page, `en.json`.
- New words (English only): `blog.article.homes.title` "Find homes in {city}", `blog.article.postProperty.title` "Selling or renting your property?", `blog.article.postProperty.action` "Post property" (owner-approved), `results.cityChip` "City: {city}".
- A city with no approved homes opens an empty results page ("no homes match"), which is true.
- Not verified here: the screens in a browser (owner rule: pictures come from CI only).
