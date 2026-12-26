# ADR-272 · Projects page filters, sort and name search

- Status: Accepted (owner approved the plan and its new words on 26 Dec 2026)
- Date: 2026-12-26
- Amended by: ADR-273 (loader, place search box, builders list)
- Amends: ADR-039 (the locality filter on Projects was "proposed" and unbuilt), ADR-208 (the owner chose no filter on the projects page)
- Related: ADR-046 (projects page), ADR-171 (login wall), ADR-192 (Featured project card), ADR-224 (zones), WEB-BL-019

## Decision

- **The projects page gets seven choices in its address** (R-FE-11): name search `q` (80 characters, matches project or builder name), `area` (one area, or a zone such as South Chennai), `type` (apartment, villa, plot, commercial), `bhk` (1 to 4), `max` (the resale page's sale budget steps), `status` (new launch, under construction, ready to move) and `sort` (featured, newest, price low to high, price high to low). Defaults are left out and a value that does not fit is ignored. The city stays in the header selector and is not in the address.
- **A wide screen has the panel on the left, a phone has a Filters button and a bottom sheet** (`ProjectFilterRail`, `ProjectFilterSheet`, built from the same parts as the homes filters, which cannot take a status or a name search). Applied filters are chips that can each be removed, with Clear all, and the bar shows the number of projects.
- **The Area list offers only areas that have projects now**, and the zones of the city that hold at least one. An area from the address that has none is kept in the list so the box never lies.
- **The rules are the AI chat's own** (ADR-224 and PR #625): one copy of kind, budget, area and zone matching in `src/lib/`, used by the chat and by `filterProjects`. The page reads the kind, sizes and creation date of the listed projects (`getProjectKinds`) only when a filter or the sort needs them.
- **A set budget hides projects for rent, projects with no price and projects priced per sq ft with no size**; a note under the bar says so, and that a price per sq ft is matched on an estimate.
- **No match is its own state**: "No projects match these filters" with Clear all. "Coming soon" stays for a city with no projects, which has no filters at all.
- **Unchanged:** the sign-in wall (a guest reads no list and sees no filters), the page title and canonical address (filters are not in the canonical address), and the Meta search event (city only). The Featured project card still follows the sixth result and is now given the chosen area.
- **No Prime filter, no minimum budget, no several areas at once, no distance search, no possession date and no Buy/Rent switch**, as in the plan. ADR-208's note that customers narrow projects in the chat still holds for Prime.

## Consequences

- **Only the first 120 projects of a city are searched.** Past that, filtering has to move into the database (a migration).
- **A project with no status or BHK is hidden when that filter is on.**
- **Each filter change reads the list again.** The page is per visitor and not cached, as before.
- **New words** (owner approved): "Search by project or builder", "All areas", "Status", the project count, "No projects match these filters", "Try removing a filter." and the budget note. Also added: "Show projects" (the sheet's button) and "Featured" (the first sort).
