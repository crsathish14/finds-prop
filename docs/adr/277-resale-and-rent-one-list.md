# ADR-277 · Resale and rent is one list of homes and projects; Projects shows new ones only

- Status: Accepted. Owner asked on 2 Jan 2027 for step 3 of `RESALE_AND_NEW_PROJECTS_PLAN.md` (outside the repository). The one new label, "Resale", was approved with that plan; the other words on screen already existed.
- Date: 2027-01-02
- Supersedes: ADR-219 (the "Projects for rent" section)
- Amends: ADR-046 (the projects page), ADR-192 (the Featured project card), ADR-275 and ADR-276
- Class: C1. No migration, no dependency.

## Context

Resale and rent listed homes posted by customers, with a small "Projects for rent" section under a rent search. Builder and agent projects for rent or resale belong in that page's own list, and the Projects page is for new projects.

## Decision

1. **One list.** Resale and rent lists homes and the resale and rent projects together, with one count, the same filters and sort, and one "Show more". Buy gives resale homes and resale projects, rent gives rent homes and rent projects, neither gives both. The "Projects for rent" section is removed.
2. **Built in app code.** The homes come from `search_properties()`, which is unchanged. The projects come from `live_project_list(p_market => 'resale_rent')`, are filtered and ranked in `src/features/projects/resale-list.ts`, and the two are merged in the search's order. A home goes first on a tie; anything without a value for the order goes last.
3. **City.** Projects follow the homes' rule: the city in the address, otherwise every city. The visitor's picked city no longer chooses them.
4. **Filters on a project** reuse the rules of the Projects page and the chat: the kind is the builder's word, bedrooms are the sizes on offer, a budget compares the total (estimated for a price per sq ft; no price never meets it), a place is the locality or the radius. A keyword must be in the name, locality or developer. "Featured" is the blue tick, "Prime" the admin's amounts, "Budget" the amounts of a home's budget label.
5. **Cards.** A project keeps Save and has no Compare. It follows the grid or list view. A resale carries a "Resale" label wherever its card is shown.
6. **Projects page.** New projects only, narrowed in the database before its limit of 120. Its Featured project card picks from new projects only; the one on Resale and rent is unchanged.
7. **Project page.** The address stays `/projects/{slug}`. For a resale or a project for rent, the breadcrumb and back link lead to Resale and rent.
8. **AI chat.** It still finds every project and each result says `resale`, so the answer can say which is which.
9. **Not changed.** "Also near" (homes only, and still decided by the number of homes), home page rows, builder and agent pages, saved, enquiries, leads, emails and 3D explore.

## Consequences

- One more read of the project list and one of the projects' kinds on every results page view by a signed-in visitor.
- At most 120 resale and rent projects are read, the newest first after featured ones; beyond that some would be left out.
- The count on Resale and rent keeps its word "homes" and now includes projects.
- This and ADR-276 are meant to be released to production together.

## Tests

`UT-project-resale-list` (`resale-list.test.ts`), `properties-page.test.tsx`, `projects-page.test.tsx`, `project-screen.test.tsx`, `project-card.test.tsx`, and the project and sponsored query tests.
