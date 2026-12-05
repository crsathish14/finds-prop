# ADR-236 · Homes live at /resale-and-rent

- Status: Accepted. Owner in chat, 5 Dec 2026: "the properties listing page url should be re-sale and rent. same should be updated for breadcrumbs and title of the page"; chose the address `/resale-and-rent`, the wording below and a permanent redirect from the old address, and chose to move each home's own page too (option B).
- Date: 2026-12-05
- Related: ADR-025 (SEO and URLs: the home address, amended here), ADR-040 (search address), ADR-042 (results page), ADR-043 (property page), ADR-047 (SEO and metadata), ADR-206 (the AI chat's "See all")
- Class: C1 (addresses and words; no data or access change)

## Context

The results page for homes and each home's own page lived under `/properties`. The site lists homes for resale and for rent (new homes are projects, under `/projects`), and the owner wants the address, the breadcrumbs and the title to say so.

## Decision

1. **The results page is `/resale-and-rent`** (`SEARCH_PATH`), with the same search address contract (frontend.md 6.1). **A home's page is `/resale-and-rent/{slug}-{shortId}`** (`PROPERTIES_PATH`, `propertyPath`); everything else of ADR-025's address rule (lookup by `short_id`, 308 to the canonical slug) stays.
2. **The old addresses answer 308** with the new one (`next.config.ts` `redirects()`): `/properties` → `/resale-and-rent` and `/properties/:segment` → `/resale-and-rent/:segment`, the query kept, so old links, bookmarks, emails already sent and search results land on the same page. The redirects stay; removing them is a decision of its own.
3. **Words** (`en.json`): the breadcrumb step and the browser title of the plain results page read "Resale and rent" (was "Properties"), the small-screen back link "Back to resale and rent", the heading with nothing chosen "Homes for resale and rent" (the "any" heading, also "Apartments for resale and rent" with only a type chosen). The home page's and Compare's breadcrumb step read "Resale and rent". Headings with Buy or Rent chosen ("Apartments for sale in Velachery") are unchanged.
4. **The AI chat** builds the new addresses through the same helpers. Its output guard reads `/properties/…` as well as `/resale-and-rent/…` as a reference to a home, and its "See all" check accepts both results addresses, because a model may still write the old one and a chat saved on the device before the move holds it.

## Consequences

- Search engines see a 308 for every indexed home and the results page; the sitemap lists the new addresses only. Expect rankings to settle over a few weeks.
- Links typed by the admin into site content, blog articles or FAQ answers keep working through the redirect; the dev database had none on 5 Dec 2026, the production one was not read.
- The page-file folders moved (`src/app/[locale]/(public)/resale-and-rent`); the message keys keep their names (`results.crumb.properties` and the like) so no other code changes.
