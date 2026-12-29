# ADR-263 · Blog articles name an optional city and property type

- Status: Accepted for build on dev (step 2, PR 2a of `BLOG_LAYOUT_PLAN.md`; option A chosen by the owner on 23 Dec 2026). The new admin words are drafts until the owner approves them. The public side-rail cards are PR 2b and are not part of this change.
- Date: 2026-12-23
- Related: ADR-143 (Blog), ADR-017 (named public columns), ADR-262 (article layout), ADR-012 (search), `src/features/search` (`buildSearchHref`)
- Class: C2 (schema change: a migration, two columns, a grant and a changed trigger)

## Context

Step 2 of the article layout adds a side-rail card that leads from an article to homes, such as "Flats in Chennai". The article has to say which city and which kind of property it is about. Guessing from the title and tags would give wrong links, so the admin picks both on each article (option A). This change stores and edits the two values. It draws nothing for visitors.

## Decision

1. **Two nullable columns on `blog_posts`** (migration `20261223100000_blog_city_type.sql`):
   - `city_key text references public.cities (key) on update cascade on delete set null`. The key is the one the header city picker, the `fp_city` cookie, `listed_cities()` and `search_properties(p_city)` already use (`city_key()` spelling). The foreign key is the check, so the database holds no second list of cities. If a city row ever went, the article keeps working and simply has no city.
   - `property_type text check (property_type in ('apartment','villa','house','plot','commercial'))`. These are exactly `PROPERTY_TYPES` in `src/config/search-options.ts`, which is what `search_properties(p_property_type)` and `properties.property_type` accept. A unit test compares the migration with that constant, so the two cannot drift.
   - No city means no property links (owner decision). A property type alone is allowed to be stored but is not used without a city; the editor hint says so.
2. **Grants and policies.** Both columns are added to the column `select` grant for `anon` and `authenticated` (the article page reads them as a visitor) and to the `update` grant for `authenticated`. They are not in the `insert` grant: a new article starts without them and the save sets them, like the summary and the tags. Row policies are per row and need no change. No function lists the columns of `blog_posts` (`search_blog_posts` returns its own named columns), so none drops them.
3. **Audit.** The update trigger's "did anything change" test lists the watched columns, so it is made again with the two new ones. Without that, a save that changed only the city would not be recorded. The entry still holds column names only.
4. **Editor.** Two optional selects in Basics ("City", "Property type"), for new and edited articles. The cities are every row of `cities` by name (read as the signed-in admin); the kinds use the search card's existing words. The save sends `cityKey` and `propertyType`; empty becomes `null`. The Markdown paste flow does not set them: an article made from pasted text is edited afterwards like any other.
5. **View models.** `BlogArticleView` (the public article) and `AdminBlogPostView` carry `cityKey` and `propertyType`. `PUBLIC_POST_COLUMNS` and `ADMIN_POST_COLUMNS` name the new columns. The cards and lists do not.

## What PR 2b must know

The search address has no city parameter. The results page takes its city from the header picker (the `fp_city` cookie); only the AI assistant passes a city key to `search_properties`. The address does accept `propertyType`, and a place is `place` plus `lat` and `lng`. So "Flats in Chennai" cannot be a plain `buildSearchHref({ propertyType })` link: PR 2b has to settle how the city reaches the page (for example a place with coordinates, or a link that sets the city cookie first). This change stores the city key, which is the identifier all of those routes start from, and stores no coordinates: the `cities` table has none, and a second source of places would be a second list.

## Consequences

- Production needs the migration run by the owner; merging to `develop` applies it to the dev database.
- New words (English only), under `admin.blog.form`: `city`, `cityHint`, `noCity`, `propertyType`, `propertyTypeHint`, `noPropertyType`. The kinds reuse `domain.searchCard.propertyType.*`.
- `src/types/database.types.ts` was edited by hand for the two columns and the foreign key (Docker was not used); CI's generated-types check confirms it.
- Rollback: nothing is destructive. Fix forward with a new migration.
