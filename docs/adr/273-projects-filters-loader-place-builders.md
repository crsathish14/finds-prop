# ADR-273 · Projects filters: a loader, the place search box and a builders list

- Status: Accepted (owner asked for all three on 26 Dec 2026; the new words below are not yet approved)
- Date: 2026-12-26
- Amends: ADR-272 (the Area list, the name search that matched builders, and the missing loader)
- Related: ADR-136 (place search box), ADR-137 (Search within), ADR-133 (places route), ADR-224 (zones), WEB-BL-019

## Decision

- **Every change shows the list's loading skeleton at once.** One `ProjectsNavigationProvider` holds the page's single transition. The rail, the bar (chips, sort, Clear all), the no-match state and the phone sheet all change the address through it, so `pending` is shared; `ProjectsListFrame` swaps the cards for six loading cards while it is true, and the bar is marked busy. This is how the resale page works (`search-navigation.client.tsx`). The Design Lab draws the parts without a provider, so nothing there navigates.
- **The Area dropdown is the resale page's place search box** (`PlaceBox`, "Search a locality") in the rail and the sheet, with the same "Search within" distances (2, 5, 10, 15 km) once a place with a point is picked. The address uses the resale page's names: `locality`, `lat`, `lng`, `r` (5 km is left out). `PlaceBox` was made generic over any filter set that has a `locality` and a `point`; the page passes it in as a prop, because a client file cannot import the search feature's index.
- **How a project matches a place.** A zone's name (typed, or from an old `area=` link, which is still read) means the areas of that zone, as before. A place with a point matches a project whose locality has the place's name as whole words, or whose own `latitude`/`longitude` lies within the distance (haversine, `src/lib/distance.ts`). A project with no coordinates matches by locality name only. Any other typed text matches by locality name as whole words ("Anna Nagar" also finds "Anna Nagar East"; "K Nagar" does not find "Ashok Nagar"). The coordinates are read by `getProjectKinds`, only when a place with a point is chosen; they are visitor-readable columns of `projects` (granted to signed-in visitors in 20261101140100), so there is **no migration**.
- **Zone names are not suggested by the box.** The box suggests only what the place provider gives. A visitor can still type "South Chennai" and press Enter (or follow an old link), and the zone rule applies.
- **The text box is for project names only** ("Search by project name"). It no longer matches the builder's name.
- **A new Builders field**: a multi-select autocomplete (`MultiCombobox`, built from the Radix Popover, cmdk and the Checkbox, the parts of `Combobox`). The visitor types to narrow, ticks several, and each chosen builder is a chip with its own remove button, in the rail and the sheet; the bar's chips list them too. Only builders that have projects in the current city are offered, with their project counts. The address keeps them by id (`builders=id1,id2`, at most 12, each id must be letters, digits and dashes); a value that does not fit, or an id the city's list does not have, is dropped. Several builders mean "any of them".
- **The budget steps are unchanged.**

## Consequences

- A project that gave no coordinates is found by a place's name only, never by distance. The distance behaviours (the radius test, the `getProjectKinds` read of the point, the "needs kinds" rule for a point, the unplaced-project fallback) depend on projects having coordinates; the name match does not.
- Choosing a place with a point makes the page read `getProjectKinds` for the list, as a budget or a type does.
- The place box calls `GET /api/places/autocomplete`: Ola Maps with a key; without one local and dev use a fixed list and staging and production answer "off" (the box then works as a text field); limited to 60 calls a minute per visitor and 30 in 10 seconds per network (`src/server/rate-limit/limits.ts`, scope `places`). The projects page adds callers of the same route and so shares that limit.
- `projects.list.allAreas` and `projectAreaOptions` are gone.
- **New words (not yet approved by the owner):** "Search by project name" (replaces "Search by project or builder"), "Builders", "Any builder", "{count} builder(s)", "Search builders", "Type a builder's name", "No builder matches", "Chosen builders", "Remove builder: {name}". "Locality", "Search a locality", "Tamil Nadu only for now." and "Search within" are the resale page's own, already approved.
