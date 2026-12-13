# ADR-246 · The AI search reads every kind, and a price per sq ft meets a budget by an estimate

- Status: Accepted. Owner decisions in chat on 13 Dec 2026 (`AI_FIRST_TIME_BUYER_PLAN.md`, answers A12, A13 and A18, step 0), approved for build the same day.
- Date: 2026-12-13
- Amends: ADR-215 (one list of homes and projects: which projects a home search lists, and the price a project compares by), ADR-216 (the fallbacks keep the kinds asked for)
- Related: ADR-205 (ranking, unchanged), ADR-148 (project and property types), ADR-206 (pages of a search)
- Class: C1 inside the approved AI chat plan. No migration, no dependency, no new tool, no new visitor-facing words.

## Context

Builder projects slipped through the chat's searches:

- an apartment search missed the projects whose builder chose "flat", and a plot search those with "vacant land";
- a house search never matched a project, though villa projects are close;
- office and co-working projects were reached only by a "commercial" search;
- a project priced per sq ft (or rent per sq ft per month) never met a budget, so plotted layouts vanished whenever the customer gave one.

The search took one kind only, and the home search function takes one `p_property_type`. The owner wants every kind searched (apartment, villa, house, plot, land, commercial), from owners and builders, for sale and for rent. The model, not code, decides which kinds are close enough to search together; code only matches words and does sums.

## Decision

1. **Several kinds in one search.** `search_properties` and `search_projects` take `propertyTypes`: one to three of the site's kinds, or null for any (`tools/property-kinds.ts`). The home search reads each kind on its own, all together, and merges the homes (`tools/kind-reads.ts`): a repeat is dropped, they are sorted again as asked (nearest first near a place) and cut to the read's size; when one read fails the search fails, as a single read would. Every read of the search does this: the first and second try, the slightly-above-budget home, the fallbacks of ADR-216 and the searches near one or several places. `search_projects` had no kind filter; with none it still searches every project.
2. **The builders' words.** A project fits a kind when (`projectIsKind`):
   - apartment: a residential apartment project, or a "flat" of any project type;
   - plot: a residential plot project, or "vacant land" of any project type;
   - commercial: a commercial project, or an "office" or "co-working" project;
   - villa: a residential villa project, as before;
   - house: no project. The model searches villas as well when the customer's words allow it.

   A home search with no kind lists residential projects only, as before.

3. **An estimated total for a price per sq ft** (`priceSpan` in `tools/project-facts.ts`). A sale project priced per sq ft is worth rate × `area_min_sqft` up to rate × `area_max_sqft` (one size given counts as both). A rent per sq ft per month works the same way, as monthly rents. It meets a budget when the smallest size fits the maximum, and the largest reaches the minimum. With no size given there is no figure, so it never meets a budget, as before. A total price or a monthly rent is one figure, so the test it always had is unchanged. The project extras read already held both sizes, so the price is now tested after that read (`matchesBeforeExtras`, then kind, budget and label). The ranking, the cheapest-first order and the slightly-above-budget slot use the smallest estimated total.
4. **The estimate in the result.** Each project summary carries `estimatedTotalText`, for example "about ₹54 L to ₹1.08 Cr for 1,200 sq.ft to 2,400 sq.ft", or null. The amounts and areas come only from `src/lib/format.ts`; the few English words around them are data for the model, like a match reason, and are never shown as they are. The field and the tool description call it an estimate.
5. **The prompt decides.** A new `KINDS_SECTION`, in the prompt for every capacity (prompt `2026-12-13.1`):
   - The site lists every kind, from owners and builders, for sale and rent.
   - Close kinds are searched together only when the customer's words allow it: an independent house or villa, land to build on, any home within a budget. One exact kind is searched alone.
   - A card of another kind is named as such.
   - An estimated total is said to be an estimate from the rate and the sizes.
6. **Around the search:**
   - The "See all" link is given only for one kind or any, because the results page takes one kind.
   - The admin's no-match count writes several kinds as "villa or house" under its one kind key.
   - A remembered search from before this change, which has one `propertyType`, is read as a list of one by Show more.

## Consequences

- The paid-first ranking (ADR-205) is unchanged.
- A search of three kinds makes three reads of the home search where it made one, each the same cached public read. The project extras are now read for every project that passes the locality, offer and bedroom filters, not only those within the budget: one read, at most the list's limit.
- An estimate can be the lowest price of the matches. The result's words and the prompt both say it is an estimate.
- The prompt grows by about 960 characters. The system prompt ceiling in `prompts/__tests__/fixed-cost.test.ts` is raised from 15,500 to 17,000 (measured 15,364; 19,102 with every optional section on). The tool list measured 34,903 against 35,000 and the longest 37,593 against 38,000: both unchanged, but the next tool change will pass them.
- The eval world gains one builder (Thendral Developers) with seven projects of every kind and seven owners' listings in four new areas. Golden `G-kind-01` to `G-kind-09` show each kind, for sale and rent, finding an owner's listing and a builder's project.
